"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, Book, BOOK_COLUMNS, isSupabaseConfigured } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { inferBookLanguage, saveOcrBookDraft } from "@/lib/ocr-draft";

type ExtractedCoverData = {
  title: string | null;
  title_en?: string | null;
  author: string | null;
  author_en?: string | null;
  publisher: string | null;
  language?: string | null;
  subject?: string | null;
  volumes?: string | null;
  print_type?: string | null;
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

    const maxSide = 1024;
    const longestSide = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = longestSide > maxSide ? maxSide / longestSide : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");

    // Create a compact preview data URL safe for sessionStorage draft transfer
    const draftMaxSide = 640;
    const draftScale = longestSide > draftMaxSide ? draftMaxSide / longestSide : 1;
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
        coverDataUrl = draftCanvas.toDataURL("image/jpeg", 0.75);
      }
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not encode JPEG."))),
        "image/jpeg",
        0.75
      );
    });
    const previewUrl = URL.createObjectURL(blob);
    return { base64, previewUrl, coverDataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

const MATCH_STOPWORDS = new Set([
  "کتاب",
  "شرح",
  "ترجمہ",
  "جلد",
  "حصہ",
  "کا",
  "کی",
  "کے",
  "میں",
  "اور",
  "فی",
  "من",
  "علی",
  "عن",
  "ال",
  "مولانا",
  "حضرت",
  "صاحب",
  "علامہ",
  "الشیخ",
  "kitab",
  "sharh",
  "tarjuma",
  "jild",
  "ka",
  "ki",
  "ke",
  "mein",
  "aur",
  "al",
  "ul",
  "fi",
  "of",
  "the",
  "and",
  "in",
  "maulana",
  "hazrat",
  "sahab",
  "allama",
  "sheikh",
]);

function normalizeForCompare(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "") // strip Arabic diacritics
    .replace(/[أإآ]/g, "ا")
    .replace(/[ىيئ]/g, "ی")
    .replace(/ؤ/g, "و")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ہ")
    .replace(/['’`-]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeRomanFuzzy(text: string): string {
  return text
    .replace(/([aeiou])\1+/g, "$1")
    .replace(/\b(?:al|ul|el)\s+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }
  let hits = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const cnt = bigramsA.get(bg) ?? 0;
    if (cnt > 0) {
      hits += 1;
      bigramsA.set(bg, cnt - 1);
    }
  }
  return (2 * hits) / (a.length - 1 + (b.length - 1));
}

function getSignificantTokens(norm: string): string[] {
  return norm
    .split(" ")
    .filter((w) => w.length >= 2 && !MATCH_STOPWORDS.has(w));
}

function scorePair(query: string, candidate: string, isRoman: boolean): number {
  if (!query || !candidate) return 0;
  const qNorm = isRoman ? normalizeRomanFuzzy(query) : query;
  const cNorm = isRoman ? normalizeRomanFuzzy(candidate) : candidate;
  if (!qNorm || !cNorm) return 0;

  if (qNorm === cNorm) return 120;
  if (qNorm.length >= 4 && cNorm.length >= 4 && (cNorm.includes(qNorm) || qNorm.includes(cNorm))) {
    const ratio = Math.min(qNorm.length, cNorm.length) / Math.max(qNorm.length, cNorm.length);
    if (ratio >= 0.45 || Math.min(qNorm.length, cNorm.length) >= 6) {
      return 75;
    }
  }

  const qTokens = getSignificantTokens(qNorm);
  const cTokens = new Set(getSignificantTokens(cNorm));
  let tokenScore = 0;
  if (qTokens.length > 0 && cTokens.size > 0) {
    let hits = 0;
    for (const tok of qTokens) {
      if (cTokens.has(tok)) {
        hits += 1;
      } else if (tok.length >= 4) {
        for (const cTok of cTokens) {
          if (cTok.length >= 4 && (cTok.includes(tok) || tok.includes(cTok))) {
            hits += 0.75;
            break;
          }
        }
      }
    }
    const overlapRatio = hits / Math.max(qTokens.length, 1);
    if (hits >= 2 || (hits >= 1 && overlapRatio >= 0.5)) {
      tokenScore = Math.round(overlapRatio * 65);
    }
  }

  const dice = diceSimilarity(qNorm, cNorm);
  const diceScore = dice >= 0.58 ? Math.round(dice * 78) : 0;
  return Math.max(tokenScore, diceScore);
}

type PreparedQuery = {
  titles: { text: string; isRoman: boolean }[];
  authors: { text: string; isRoman: boolean }[];
};

function prepareExtractedQuery(extracted: ExtractedCoverData): PreparedQuery {
  const titles: { text: string; isRoman: boolean }[] = [];
  const authors: { text: string; isRoman: boolean }[] = [];

  const tNative = normalizeForCompare(extracted.title);
  const tEn = normalizeForCompare(extracted.title_en);
  if (tNative) titles.push({ text: tNative, isRoman: /^[a-z0-9\s]+$/.test(tNative) });
  if (tEn && tEn !== tNative) titles.push({ text: tEn, isRoman: true });

  const aNative = normalizeForCompare(extracted.author);
  const aEn = normalizeForCompare(extracted.author_en);
  if (aNative) authors.push({ text: aNative, isRoman: /^[a-z0-9\s]+$/.test(aNative) });
  if (aEn && aEn !== aNative) authors.push({ text: aEn, isRoman: true });

  return { titles, authors };
}

function scoreBookMatch(book: Book, prepared: PreparedQuery): number {
  const bookTitle = normalizeForCompare(book.title);
  const bookTitleRoman = normalizeForCompare(book.title_roman);
  const bookAuthor = normalizeForCompare(book.author);
  const bookAuthorRoman = normalizeForCompare(book.author_roman);

  let bestTitleScore = 0;
  for (const qTitle of prepared.titles) {
    if (bookTitle) {
      bestTitleScore = Math.max(bestTitleScore, scorePair(qTitle.text, bookTitle, qTitle.isRoman));
    }
    if (bookTitleRoman) {
      bestTitleScore = Math.max(bestTitleScore, scorePair(qTitle.text, bookTitleRoman, true));
    }
  }

  let bestAuthorScore = 0;
  for (const qAuthor of prepared.authors) {
    if (bookAuthor) {
      bestAuthorScore = Math.max(bestAuthorScore, scorePair(qAuthor.text, bookAuthor, qAuthor.isRoman));
    }
    if (bookAuthorRoman) {
      bestAuthorScore = Math.max(bestAuthorScore, scorePair(qAuthor.text, bookAuthorRoman, true));
    }
  }

  // Require meaningful title confidence whenever title was extracted to avoid author-only false positives
  if (prepared.titles.length > 0 && bestTitleScore < 35) {
    return 0;
  }

  const authorBonus = bestAuthorScore >= 60 ? 30 : bestAuthorScore >= 35 ? 16 : 0;
  if (prepared.titles.length === 0) {
    return bestAuthorScore >= 55 ? bestAuthorScore : 0;
  }

  return bestTitleScore + authorBonus;
}

function findLocalBookMatches(books: Book[], extracted: ExtractedCoverData): Book[] {
  if (books.length === 0) return [];
  const prepared = prepareExtractedQuery(extracted);
  if (prepared.titles.length === 0 && prepared.authors.length === 0) return [];

  const ranked: { book: Book; score: number }[] = [];
  for (const book of books) {
    const score = scoreBookMatch(book, prepared);
    if (score >= 42) {
      ranked.push({ book, score });
    }
  }

  ranked.sort((a, b) => b.score - a.score);
  return ranked.slice(0, 3).map((item) => item.book);
}

async function searchBooksForCover(extracted: ExtractedCoverData, signal?: AbortSignal): Promise<Book[]> {
  const title = (extracted.title || "").trim();
  const titleEn = (extracted.title_en || "").trim();
  const author = (extracted.author || "").trim();
  const authorEn = (extracted.author_en || "").trim();
  if (!title && !titleEn && !author && !authorEn) return [];
  if (signal?.aborted) return [];

  const candidateMap = new Map<string, Book>();
  const addRows = (rows: Book[] | null | undefined) => {
    for (const row of rows ?? []) {
      if (row?.id && !candidateMap.has(row.id)) {
        candidateMap.set(row.id, row);
      }
    }
  };

  const queriesToRun: Promise<void>[] = [];
  const primaryTitle = title || titleEn;

  if (primaryTitle) {
    queriesToRun.push(
      (async () => {
        try {
          if (signal?.aborted) return;
          const { data } = await supabase.rpc("search_books", {
            search_query: primaryTitle,
            subject_filter: null,
            language_filter: null,
            only_available: false,
          });
          const rows = Array.isArray(data)
            ? (data as Book[])
            : ((data as { rows?: Book[] } | null)?.rows ?? []);
          addRows(rows);
        } catch {}
      })()
    );
  }

  const titleTerms = new Set<string>();
  for (const t of [title, titleEn]) {
    const safe = t.replace(/[,()]/g, " ").trim();
    if (safe) titleTerms.add(safe);
    const shortPhrase = t.split(/[:\-—،]/)[0]?.trim() || "";
    const safeShort = shortPhrase.replace(/[,()]/g, " ").trim();
    if (safeShort && safeShort.length >= 3) titleTerms.add(safeShort);
    const firstWords = t.split(/\s+/).slice(0, 3).join(" ").trim();
    const safeWords = firstWords.replace(/[,()]/g, " ").trim();
    if (safeWords && safeWords.length >= 3) titleTerms.add(safeWords);
  }

  for (const term of titleTerms) {
    queriesToRun.push(
      (async () => {
        try {
          if (signal?.aborted) return;
          const { data } = await supabase
            .from("books")
            .select(BOOK_COLUMNS)
            .or(`title.ilike.%${term}%,title_roman.ilike.%${term}%`)
            .limit(10);
          addRows(data as Book[] | null);
        } catch {}
      })()
    );
  }

  for (const a of [author, authorEn]) {
    const safeAuthor = a.replace(/[,()]/g, " ").trim();
    if (safeAuthor && safeAuthor.length >= 3) {
      queriesToRun.push(
        (async () => {
          try {
            if (signal?.aborted) return;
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
  if (signal?.aborted) return [];

  const candidates = [...candidateMap.values()];
  if (candidates.length === 0) return [];

  const prepared = prepareExtractedQuery(extracted);
  const ranked = candidates
    .map((book) => ({ book, score: scoreBookMatch(book, prepared) }))
    .filter((item) => item.score >= 38)
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, 3).map((item) => item.book);
}

export default function PublicCoverRackScanner({
  books = [],
  onSearchManually,
}: {
  books?: Book[];
  onSearchManually: (queryText: string) => void;
}) {
  const { t, lang, numLocale } = useI18n();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [modal, setModal] = useState<ScanModalState>({ kind: "closed" });
  const previewRef = useRef<string | null>(null);
  const booksRef = useRef<Book[]>(books);
  booksRef.current = books;
  const abortControllerRef = useRef<AbortController | null>(null);
  const scanSeqRef = useRef(0);

  const revokePreview = () => {
    if (previewRef.current) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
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
    abortControllerRef.current?.abort();
    scanSeqRef.current += 1;
    setModal({ kind: "closed" });
    revokePreview();
  };

  const triggerCamera = () => {
    inputRef.current?.click();
  };

  const handleFileSelected = async (file?: File) => {
    if (!file) return;

    abortControllerRef.current?.abort();
    const seq = ++scanSeqRef.current;

    if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
      setModal({ kind: "error", previewUrl: null, message: t("scanErrImage") });
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setModal({ kind: "scanning", previewUrl: null });

    try {
      const compressed = await compressCoverToJpeg(file);
      if (seq !== scanSeqRef.current || controller.signal.aborted) {
        URL.revokeObjectURL(compressed.previewUrl);
        return;
      }

      revokePreview();
      previewRef.current = compressed.previewUrl;
      setModal({ kind: "scanning", previewUrl: compressed.previewUrl });

      const { data: sessionData } = await supabase.auth.getSession();
      if (seq !== scanSeqRef.current || controller.signal.aborted) return;

      const accessToken = sessionData.session?.access_token;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/extract-book-cover", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: "image/jpeg",
        }),
      });

      if (seq !== scanSeqRef.current || controller.signal.aborted) return;

      const payload = (await res.json().catch(() => ({}))) as {
        data?: ExtractedCoverData;
        code?: string;
        error?: string;
      };

      if (seq !== scanSeqRef.current || controller.signal.aborted) return;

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
      if (!extracted.title && !extracted.title_en && !extracted.author && !extracted.author_en) {
        setModal({
          kind: "error",
          previewUrl: compressed.previewUrl,
          message: t("scanNoDetails"),
        });
        return;
      }

      // 1. Local-first: immediate fuzzy matching (Urdu + English transliteration) against in-memory catalog
      const localMatches = findLocalBookMatches(booksRef.current, extracted);
      const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;

      if (localMatches.length > 0) {
        setModal({
          kind: "matched",
          previewUrl: compressed.previewUrl,
          extracted,
          matches: localMatches,
        });

        // Optimistically keep UI instant; quietly refresh matched IDs from Supabase if online
        if (isOnline && isSupabaseConfigured) {
          void (async () => {
            try {
              const ids = localMatches.map((b) => b.id);
              const { data } = await supabase.from("books").select(BOOK_COLUMNS).in("id", ids);
              if (seq !== scanSeqRef.current || controller.signal.aborted || !data?.length) return;
              const freshById = new Map((data as Book[]).map((b) => [b.id, b]));
              const updatedMatches = localMatches.map((m) => freshById.get(m.id) ?? m);
              setModal((prev) =>
                prev.kind === "matched" && seq === scanSeqRef.current
                  ? { ...prev, matches: updatedMatches }
                  : prev
              );
            } catch {
              // Keep optimistic local matches silently
            }
          })();
        }
        return;
      }

      // 2. Secondary online lookup ONLY when local catalog has no confident match
      if (isOnline && isSupabaseConfigured) {
        const remoteMatches = await searchBooksForCover(extracted, controller.signal);
        if (seq !== scanSeqRef.current || controller.signal.aborted) return;

        if (remoteMatches.length > 0) {
          setModal({
            kind: "matched",
            previewUrl: compressed.previewUrl,
            extracted,
            matches: remoteMatches,
          });
          return;
        }
      }

      setModal({
        kind: "nomatch",
        previewUrl: compressed.previewUrl,
        coverDataUrl: compressed.coverDataUrl,
        extracted,
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        seq !== scanSeqRef.current ||
        (err as Error)?.name === "AbortError"
      ) {
        return;
      }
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
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={triggerCamera}
                    className="rounded-lg border border-green-800 bg-card px-3.5 py-1.5 text-xs font-semibold text-green-900 transition hover:bg-gold-soft/45"
                  >
                    {t("publicScanAnother")}
                  </button>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-lg border border-line px-3.5 py-1.5 text-xs text-muted transition hover:bg-paper"
                  >
                    {t("cancel")}
                  </button>
                </div>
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
                        title_en: modal.extracted.title_en ?? null,
                        author: modal.extracted.author,
                        author_en: modal.extracted.author_en ?? null,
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
