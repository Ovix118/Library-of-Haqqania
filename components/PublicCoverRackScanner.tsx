"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, Book, BOOK_COLUMNS } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { inferBookLanguage, saveOcrBookDraft } from "@/lib/ocr-draft";

type ExtractedCoverData = {
  title: string | null;
  author: string | null;
  publisher: string | null;
  subject: string | null;
  volumes: string | null;
  print_type: string | null;
  language?: string | null;
};

type ScanModalState =
  | { kind: "closed" }
  | { kind: "scanning"; previewUrl: string | null }
  | { kind: "matched"; previewUrl: string | null; extracted: ExtractedCoverData; matches: Book[] }
  | { kind: "nomatch"; previewUrl: string | null; coverDataUrl: string | null; extracted: ExtractedCoverData }
  | { kind: "error"; previewUrl: string | null; message: string };

async function compressCoverToJpeg(
  file: File
): Promise<{ base64: string; previewUrl: string; coverDataUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });

    const maxWidth = 1200;
    const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");

    // Create a compact preview data URL safe for sessionStorage draft transfer
    const draftMaxWidth = 640;
    const draftScale = img.naturalWidth > draftMaxWidth ? draftMaxWidth / img.naturalWidth : 1;
    const draftW = Math.max(1, Math.round(img.naturalWidth * draftScale));
    const draftH = Math.max(1, Math.round(img.naturalHeight * draftScale));
    let coverDataUrl = dataUrl;
    if (draftW < targetW || draftH < targetH) {
      const draftCanvas = document.createElement("canvas");
      draftCanvas.width = draftW;
      draftCanvas.height = draftH;
      const draftCtx = draftCanvas.getContext("2d");
      if (draftCtx) {
        draftCtx.drawImage(img, 0, 0, draftW, draftH);
        coverDataUrl = draftCanvas.toDataURL("image/jpeg", 0.76);
      }
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not encode JPEG."))),
        "image/jpeg",
        0.8
      );
    });
    const previewUrl = URL.createObjectURL(blob);
    return { base64, previewUrl, coverDataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function normalizeForCompare(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // strip Arabic diacritics
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ی")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ہ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreBookMatch(book: Book, extractedTitle: string, extractedAuthor: string): number {
  const normBookTitle = normalizeForCompare(book.title);
  const normBookRoman = normalizeForCompare(book.title_roman);
  const normBookAuthor = normalizeForCompare(book.author);
  const normTitle = normalizeForCompare(extractedTitle);
  const normAuthor = normalizeForCompare(extractedAuthor);

  let score = 0;
  if (normTitle) {
    if (normBookTitle === normTitle || normBookRoman === normTitle) {
      score += 100;
    } else if (normBookTitle.includes(normTitle) || normTitle.includes(normBookTitle)) {
      score += 60;
    } else if (normBookRoman && (normBookRoman.includes(normTitle) || normTitle.includes(normBookRoman))) {
      score += 50;
    } else {
      const titleWords = normTitle.split(" ").filter((w) => w.length >= 2);
      const bookWords = new Set([...normBookTitle.split(" "), ...normBookRoman.split(" ")]);
      let wordHits = 0;
      for (const w of titleWords) {
        if (bookWords.has(w)) wordHits += 1;
      }
      score += wordHits * 15;
    }
  }

  if (normAuthor && normBookAuthor) {
    if (normBookAuthor.includes(normAuthor) || normAuthor.includes(normBookAuthor)) {
      score += 30;
    } else {
      const authorWords = normAuthor.split(" ").filter((w) => w.length >= 2);
      for (const w of authorWords) {
        if (normBookAuthor.includes(w)) score += 8;
      }
    }
  }

  return score;
}

async function searchBooksForCover(extracted: ExtractedCoverData): Promise<Book[]> {
  const title = (extracted.title ?? "").trim();
  const author = (extracted.author ?? "").trim();
  if (!title && !author) return [];

  const candidateMap = new Map<string, Book>();
  const addRows = (rows: Book[] | null | undefined) => {
    for (const row of rows ?? []) {
      if (row?.id && !candidateMap.has(row.id)) {
        candidateMap.set(row.id, row);
      }
    }
  };

  const queriesToRun: Promise<void>[] = [];

  if (title) {
    queriesToRun.push(
      (async () => {
        try {
          const { data } = await supabase.rpc("search_books", {
            q: title,
            f_subject: null,
            f_language: null,
            only_available: false,
            sort: "title",
            p_limit: 12,
            p_offset: 0,
          });
          const rows = (data as { rows?: Book[] } | null)?.rows;
          addRows(rows);
        } catch {}
      })()
    );

    const safeTitle = title.replace(/[,()]/g, " ").trim();
    if (safeTitle) {
      queriesToRun.push(
        (async () => {
          try {
            const { data } = await supabase
              .from("books")
              .select(BOOK_COLUMNS)
              .or(`title.ilike.%${safeTitle}%,title_roman.ilike.%${safeTitle}%`)
              .limit(12);
            addRows(data as Book[] | null);
          } catch {}
        })()
      );
    }

    // Also try shortened main phrase (before colon/dash) or first 3 words if title is long
    const shortPhrase = title.split(/[:\-—،]/)[0]?.trim() || "";
    const firstWords = title.split(/\s+/).slice(0, 3).join(" ").trim();
    for (const alt of [shortPhrase, firstWords]) {
      const safeAlt = alt.replace(/[,()]/g, " ").trim();
      if (safeAlt && safeAlt.length >= 3 && safeAlt !== safeTitle) {
        queriesToRun.push(
          (async () => {
            try {
              const { data } = await supabase
                .from("books")
                .select(BOOK_COLUMNS)
                .or(`title.ilike.%${safeAlt}%,title_roman.ilike.%${safeAlt}%`)
                .limit(10);
              addRows(data as Book[] | null);
            } catch {}
          })()
        );
      }
    }
  }

  if (author) {
    const safeAuthor = author.replace(/[,()]/g, " ").trim();
    if (safeAuthor && safeAuthor.length >= 3) {
      queriesToRun.push(
        (async () => {
          try {
            const { data } = await supabase
              .from("books")
              .select(BOOK_COLUMNS)
              .or(`author.ilike.%${safeAuthor}%,author_roman.ilike.%${safeAuthor}%`)
              .limit(10);
            addRows(data as Book[] | null);
          } catch {}
        })()
      );
    }
  }

  await Promise.all(queriesToRun);

  const candidates = [...candidateMap.values()];
  if (candidates.length === 0) return [];

  const ranked = candidates
    .map((book) => ({ book, score: scoreBookMatch(book, title, author) }))
    .filter((item) => item.score > 0 || candidates.length <= 3)
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, 3).map((item) => item.book);
}

export default function PublicCoverRackScanner({
  onSearchManually,
}: {
  onSearchManually: (queryText: string) => void;
}) {
  const { t, lang, numLocale } = useI18n();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [modal, setModal] = useState<ScanModalState>({ kind: "closed" });
  const previewRef = useRef<string | null>(null);

  const revokePreview = () => {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      revokePreview();
    };
  }, []);

  useEffect(() => {
    if (modal.kind === "closed" || modal.kind === "scanning") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal({ kind: "closed" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal.kind]);

  const closeModal = () => {
    setModal({ kind: "closed" });
    revokePreview();
  };

  const triggerCamera = () => {
    if (modal.kind === "scanning") return;
    inputRef.current?.click();
  };

  const handleFileSelected = async (file?: File) => {
    if (!file || modal.kind === "scanning") return;

    if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
      setModal({ kind: "error", previewUrl: null, message: t("scanErrImage") });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    setModal({ kind: "scanning", previewUrl: null });

    try {
      const compressed = await compressCoverToJpeg(file);
      revokePreview();
      previewRef.current = compressed.previewUrl;
      setModal({ kind: "scanning", previewUrl: compressed.previewUrl });

      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/extract-book-cover", {
        method: "POST",
        headers,
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: "image/jpeg",
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        data?: ExtractedCoverData;
        code?: string;
        error?: string;
      };

      if (!res.ok || !payload.data) {
        let msg = t("scanError");
        if (payload.code === "UNAUTHORIZED" || res.status === 401 || res.status === 403) {
          msg = t("scanErrAuth");
        } else if (payload.code === "RATE_LIMITED" || res.status === 429) {
          msg = t("scanErrRateLimit");
        } else if (payload.code === "INVALID_IMAGE" || res.status === 400 || res.status === 413) {
          msg = t("scanErrImage");
        } else if (payload.code === "SERVICE_UNAVAILABLE" || res.status === 502 || res.status === 503) {
          msg = t("scanErrService");
        }
        setModal({ kind: "error", previewUrl: compressed.previewUrl, message: msg });
        return;
      }

      const extracted = payload.data;
      if (!extracted.title && !extracted.author) {
        setModal({
          kind: "error",
          previewUrl: compressed.previewUrl,
          message: t("scanNoDetails"),
        });
        return;
      }

      const matches = await searchBooksForCover(extracted);
      if (matches.length > 0) {
        setModal({
          kind: "matched",
          previewUrl: compressed.previewUrl,
          extracted,
          matches,
        });
      } else {
        setModal({
          kind: "nomatch",
          previewUrl: compressed.previewUrl,
          coverDataUrl: compressed.coverDataUrl,
          extracted,
        });
      }
    } catch {
      setModal({ kind: "error", previewUrl: previewRef.current, message: t("scanError") });
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const fmtNum = (n: number) => n.toLocaleString(numLocale, { useGrouping: false });

  return (
    <>
      <button
        type="button"
        onClick={triggerCamera}
        title={t("publicScanRackTooltip")}
        aria-label={t("publicScanRackTooltip")}
        className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-gold/80 bg-gold text-green-900 shadow-lg transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-gold-soft"
      >
        <svg
          className="h-6 w-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 8a2 2 0 012-2h2l1.5-2h7L17 6h2a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V8z"
          />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      </button>

      <input
        id="public-cover-ocr-file"
        name="public-cover-ocr-file"
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label={t("publicScanRackTooltip")}
        className="hidden"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      {modal.kind !== "closed" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("publicScanModalTitle")}
          onClick={(e) => {
            if (e.target === e.currentTarget && modal.kind !== "scanning") {
              closeModal();
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gold/50 bg-card p-5 text-ink shadow-2xl sm:p-6">
            {modal.kind !== "scanning" && (
              <button
                type="button"
                onClick={closeModal}
                aria-label={t("close")}
                className="absolute top-3.5 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-paper text-muted transition hover:bg-gold-soft hover:text-green-900 ltr:right-3.5 rtl:left-3.5"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}

            {/* Scanning Overlay */}
            {modal.kind === "scanning" && (
              <div className="flex flex-col items-center py-8 text-center">
                {modal.previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={modal.previewUrl}
                    alt={t("publicScanRackTooltip")}
                    className="mb-4 h-36 w-28 rounded-xl border border-gold/50 object-cover shadow-md"
                  />
                )}
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-900 text-gold shadow-sm">
                  <svg className="h-6 w-6 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
                    <path className="opacity-95" fill="currentColor" d="M4 12a8 8 0 018-8v3.5a4.5 4.5 0 00-4.5 4.5H4z" />
                  </svg>
                </div>
                <p className="nastaliq mt-4 text-lg font-bold text-green-900">
                  {t("publicScanLoading")}
                </p>
              </div>
            )}

            {/* Matched Result(s) */}
            {modal.kind === "matched" && (
              <div>
                <div className="flex items-center gap-3 pb-3 border-b border-line">
                  {modal.previewUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={modal.previewUrl}
                      alt={t("publicScanModalTitle")}
                      className="h-14 w-11 shrink-0 rounded-lg border border-line object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <h2 className="nastaliq text-lg font-bold text-green-900">
                      {t("publicScanModalTitle")}
                    </h2>
                    {modal.extracted.title && (
                      <p className="truncate text-xs text-muted">
                        {t("publicScanDetectedTitle")}: <span className="font-semibold text-ink">{modal.extracted.title}</span>
                      </p>
                    )}
                  </div>
                </div>

                {modal.matches.length > 1 && (
                  <p className="mt-3 text-xs font-semibold text-muted">
                    {t("publicScanMultipleHint")}
                  </p>
                )}

                <div className="mt-3 space-y-3">
                  {modal.matches.map((book, idx) => {
                    const authorLine = lang === "en" ? book.author_roman || book.author : book.author;
                    const hasCopies = book.copies_available != null || book.copies_total != null;
                    const avail = book.copies_available ?? 0;
                    const totalCopies = book.copies_total ?? avail;
                    const isAvailable = avail > 0;

                    return (
                      <div
                        key={book.id}
                        className={`rounded-xl border p-4 ${
                          idx === 0
                            ? "border-gold/70 bg-gradient-to-br from-paper to-card shadow-xs"
                            : "border-line bg-paper/45"
                        }`}
                      >
                        <h3 dir="rtl" className="naskh text-lg font-bold leading-snug text-green-900">
                          {book.title}
                        </h3>
                        {authorLine && (
                          <p className="mt-0.5 text-sm font-medium text-ink/80">{authorLine}</p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-gold bg-gold-soft px-3 py-1.5 text-sm font-bold text-green-900">
                            <svg className="h-4 w-4 shrink-0 text-green-900" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16M6 6v12m12-12v12" />
                            </svg>
                            <span>
                              {book.shelf
                                ? `${t("publicScanRackLabel")} ${book.shelf}`
                                : t("publicScanRackUnassigned")}
                            </span>
                          </span>

                          {hasCopies && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                                isAvailable
                                  ? "border-ok/25 bg-ok-soft text-ok"
                                  : "border-no/25 bg-no-soft text-no"
                              }`}
                            >
                              <span>{isAvailable ? t("available") : t("unavailable")}</span>
                              <span className="latin font-bold tabular-nums opacity-85" dir="ltr">
                                {fmtNum(avail)} / {fmtNum(totalCopies)}
                              </span>
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Link
                            href={`/book/${encodeURIComponent(book.id)}/`}
                            onClick={closeModal}
                            className="inline-flex items-center justify-center rounded-lg bg-green-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-green-900 sm:text-sm"
                          >
                            {t("publicScanOpenDetails")}
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                  <button
                    type="button"
                    onClick={triggerCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-green-800 bg-card px-4 py-2 text-sm font-semibold text-green-900 transition hover:bg-gold-soft/50"
                  >
                    {t("publicScanAnother")}
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-line px-4 py-2 text-sm text-muted transition hover:bg-paper"
                  >
                    {t("close")}
                  </button>
                </div>
              </div>
            )}

            {/* No Match Found */}
            {modal.kind === "nomatch" && (
              <div className="pt-2">
                <h2 className="nastaliq text-lg font-bold text-green-900">
                  {t("publicScanNoMatchTitle")}
                </h2>
                {(modal.extracted.title || modal.extracted.author || modal.extracted.publisher || modal.previewUrl) && (
                  <div className="mt-3 flex items-start gap-3 rounded-xl border border-gold/50 bg-gold-soft/45 p-3">
                    {modal.previewUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={modal.previewUrl}
                        alt={modal.extracted.title || t("publicScanModalTitle")}
                        className="h-16 w-12 shrink-0 rounded-lg border border-gold/40 object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-muted">{t("publicScanDetectedTitle")}</p>
                      {modal.extracted.title && (
                        <p dir="auto" className="naskh mt-0.5 text-base font-bold text-green-900">
                          {modal.extracted.title}
                        </p>
                      )}
                      {modal.extracted.author && (
                        <p dir="auto" className="mt-0.5 text-xs text-ink/85">
                          {modal.extracted.author}
                        </p>
                      )}
                      {modal.extracted.publisher && (
                        <p dir="auto" className="mt-0.5 text-xs text-muted">
                          {t("publicScanDetectedPublisher")}: {modal.extracted.publisher}
                        </p>
                      )}
                    </div>
                  </div>
                )}
                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {t("publicScanNoMatchDesc")}
                </p>

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const detectedLanguage = inferBookLanguage({
                        language: modal.extracted.language,
                        title: modal.extracted.title,
                        author: modal.extracted.author,
                        publisher: modal.extracted.publisher,
                      });
                      saveOcrBookDraft({
                        title: modal.extracted.title,
                        author: modal.extracted.author,
                        publisher: modal.extracted.publisher,
                        language: detectedLanguage,
                        coverDataUrl: modal.coverDataUrl,
                        createdAt: Date.now(),
                      });
                      closeModal();
                      router.push("/admin/?from=cover-ocr");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gold bg-[#134E3A] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-green-900"
                  >
                    <svg
                      className="h-4 w-4 text-gold"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                    </svg>
                    <span>{t("publicScanAddBook")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const fallbackQuery = (modal.extracted.title || modal.extracted.author || "").trim();
                      closeModal();
                      if (fallbackQuery) onSearchManually(fallbackQuery);
                    }}
                    className="rounded-lg border border-green-800 bg-card px-4 py-2.5 text-sm font-semibold text-green-900 transition hover:bg-gold-soft/45"
                  >
                    {t("publicScanSearchManually")}
                  </button>
                  <button
                    type="button"
                    onClick={triggerCamera}
                    className="rounded-lg border border-line bg-paper px-4 py-2.5 text-sm font-medium text-muted transition hover:bg-gold-soft/35 hover:text-green-900"
                  >
                    {t("publicScanAnother")}
                  </button>
                </div>
              </div>
            )}

            {/* Error State */}
            {modal.kind === "error" && (
              <div className="pt-2">
                <h2 className="nastaliq text-lg font-bold text-green-900">
                  {t("publicScanModalTitle")}
                </h2>
                <p className="mt-3 rounded-xl border border-no/25 bg-no-soft p-3.5 text-sm font-medium text-no">
                  {modal.message}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={triggerCamera}
                    className="rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-900"
                  >
                    {t("publicScanAnother")}
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-line px-4 py-2 text-sm text-muted transition hover:bg-paper"
                  >
                    {t("close")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
