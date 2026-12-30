"use client";
import { useEffect, useState } from "react";
import { supabase, Book, BOOK_COLUMNS, LANGUAGES, ACQUISITIONS } from "@/lib/supabase";
import {
  findMemoryCatalogBook,
  upsertMemoryBook,
  type MemoryBook,
} from "@/lib/catalog-memory";
import { useI18n, Key } from "@/lib/i18n";
import Cover from "@/components/Cover";
import SubjectField from "@/components/SubjectField";
import BookCoverScanner, { ExtractedCoverData } from "@/components/BookCoverScanner";
import { clearOcrBookDraft, inferBookLanguage, readOcrBookDraft } from "@/lib/ocr-draft";

const ORDINAL_VOLUMES: [RegExp, number][] = [
  [/(?:اول|أول|الأول|پہلی|\bfirst\b|\bvol\.?\s*1\b)/i, 1],
  [/(?:دوم|ثانی|الثاني|دوسری|\bsecond\b|\bvol\.?\s*2\b)/i, 2],
  [/(?:سوم|ثالث|الثالث|تیسری|\bthird\b|\bvol\.?\s*3\b)/i, 3],
  [/(?:چہارم|رابع|الرابع|چوتھی|\bfourth\b|\bvol\.?\s*4\b)/i, 4],
  [/(?:پنجم|خامس|الخامس|پانچویں|\bfifth\b|\bvol\.?\s*5\b)/i, 5],
  [/(?:ششم|سادس|السادس|چھٹی|\bsixth\b|\bvol\.?\s*6\b)/i, 6],
  [/(?:ہفتم|سابع|السابع|ساتویں|\bseventh\b|\bvol\.?\s*7\b)/i, 7],
  [/(?:ہشتم|ثامن|الثامن|آٹھویں|\beighth\b|\bvol\.?\s*8\b)/i, 8],
  [/(?:نہم|تاسع|التاسع|نویں|\bninth\b|\bvol\.?\s*9\b)/i, 9],
  [/(?:دہم|عاشر|العاشر|دسویں|\btenth\b|\bvol\.?\s*10\b)/i, 10],
];

function parseExtractedVolumes(raw: string | null): number | null {
  if (!raw) return null;
  const ascii = raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  const numMatch = ascii.match(/\d+/);
  if (numMatch) {
    const n = Number(numMatch[0]);
    if (Number.isInteger(n) && n > 0 && n <= 999) return n;
  }
  for (const [pattern, num] of ORDINAL_VOLUMES) {
    if (pattern.test(raw)) return num;
  }
  return null;
}

type Form = Omit<Book, "id" | "created_at">;

const createEmptyForm = (): Form => ({
  title: "",
  title_roman: "",
  author: "",
  author_roman: "",
  publisher: "",
  subject: null,
  language: null,
  edition: "",
  year: null,
  volumes: 1,
  copies_total: 1,
  copies_available: 1,
  shelf: "",
  cover_url: null,
  pdf_url: "",
  notes: "",
  serial_no: "",
  series_no: "",
  subject_no: "",
  print_type: "",
  acquisition: null,
  date_added: null,
});

function bookToForm(book: Book): Form {
  return {
    title: book.title ?? "",
    title_roman: book.title_roman ?? "",
    author: book.author ?? "",
    author_roman: book.author_roman ?? "",
    publisher: book.publisher ?? "",
    subject: book.subject ?? null,
    language: book.language ?? null,
    edition: book.edition ?? "",
    year: book.year ?? null,
    volumes: book.volumes ?? 1,
    copies_total: book.copies_total ?? 1,
    copies_available: book.copies_available ?? 1,
    shelf: book.shelf ?? "",
    cover_url: book.cover_url ?? null,
    pdf_url: book.pdf_url ?? "",
    notes: book.notes ?? "",
    serial_no: book.serial_no ?? "",
    series_no: book.series_no ?? "",
    subject_no: book.subject_no ?? "",
    print_type: book.print_type ?? "",
    acquisition: book.acquisition ?? null,
    date_added: book.date_added ?? null,
  };
}

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.82));
}

export type BookEditFormProps = {
  bookId?: string | null;
  initialBook?: Book | null;
  preFill?: {
    title?: string | null;
    author?: string | null;
    subject?: string | null;
    volumes?: string | null;
    print_type?: string | null;
  };
  onSaved: (savedBook: MemoryBook, isNew: boolean) => void;
  onCancel: () => void;
  headingId?: string;
  showCloseButton?: boolean;
};

export default function BookEditForm({
  bookId,
  initialBook,
  preFill,
  onSaved,
  onCancel,
  headingId,
  showCloseButton = false,
}: BookEditFormProps) {
  const effectiveId = (bookId ?? initialBook?.id ?? null)?.trim() || null;
  const { t, lng, val } = useI18n();

  const [f, setF] = useState<Form>(() => {
    if (initialBook) {
      return bookToForm(initialBook);
    }
    if (effectiveId) {
      const memHit = findMemoryCatalogBook(effectiveId);
      if (memHit) return bookToForm(memHit);
      return createEmptyForm();
    }
    const base = createEmptyForm();
    if (preFill?.title?.trim()) base.title = preFill.title.trim();
    if (preFill?.author?.trim()) base.author = preFill.author.trim();
    if (preFill?.subject?.trim()) base.subject = preFill.subject.trim();
    if (preFill?.volumes?.trim()) {
      const parsedVol = Number(preFill.volumes.trim());
      if (Number.isInteger(parsedVol) && parsedVol > 0) base.volumes = parsedVol;
    }
    if (preFill?.print_type?.trim()) base.print_type = preFill.print_type.trim();
    return base;
  });

  const [loaded, setLoaded] = useState<boolean>(
    () => Boolean(initialBook || !effectiveId || findMemoryCatalogBook(effectiveId))
  );
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [hasOcrDraft, setHasOcrDraft] = useState(false);
  const [ocrCoverPreviewUrl, setOcrCoverPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (initialBook) {
      setF(bookToForm(initialBook));
      setLoaded(true);
      return;
    }

    let active = true;
    if (!effectiveId) {
      const draft = readOcrBookDraft();
      const today = new Date().toISOString().slice(0, 10);
      if (draft) {
        setHasOcrDraft(true);
        setOcrCoverPreviewUrl(draft.coverDataUrl ?? null);
        setF((prev) => ({
          ...prev,
          title: prev.title || draft.title || "",
          title_roman: prev.title_roman || draft.title_en || "",
          author: prev.author || draft.author || "",
          author_roman: prev.author_roman || draft.author_en || "",
          publisher: prev.publisher || draft.publisher || "",
          language: prev.language ?? draft.language ?? null,
          shelf: "",
          subject: null,
          volumes: prev.volumes ?? 1,
          copies_total: prev.copies_total ?? 1,
          copies_available: prev.copies_available ?? 1,
          year: null,
          notes: "",
          date_added: prev.date_added || today,
        }));
      } else {
        setF((prev) => (prev.date_added ? prev : { ...prev, date_added: today }));
      }
      setLoaded(true);
      return;
    }

    (async () => {
      try {
        const { data } = await supabase
          .from("books")
          .select(BOOK_COLUMNS)
          .eq("id", effectiveId)
          .maybeSingle();
        if (active && data) {
          setF(bookToForm(data as unknown as Book));
        }
      } catch {
        // Leave existing/default state and finish loading cleanly
      } finally {
        if (active) setLoaded(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [effectiveId, initialBook]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  const clearDraft = () => {
    clearOcrBookDraft();
    setHasOcrDraft(false);
    setOcrCoverPreviewUrl(null);
    setF({
      ...createEmptyForm(),
      date_added: new Date().toISOString().slice(0, 10),
    });
  };

  const upload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setErr("");
    try {
      const blob = await shrink(file);
      const path = `${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage
        .from("covers")
        .upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      setOcrCoverPreviewUrl(null);
      set("cover_url", supabase.storage.from("covers").getPublicUrl(path).data.publicUrl);
    } catch (e) {
      setErr(String((e as Error).message ?? e));
    }
    setUploading(false);
  };

  const applyScannedCover = (extracted: ExtractedCoverData) => {
    const parsedVol = parseExtractedVolumes(extracted.volumes ?? null);
    const detectedLanguage = inferBookLanguage({
      language: extracted.language,
      title: extracted.title,
      author: extracted.author,
      publisher: extracted.publisher,
    });
    setF((prev) => ({
      ...prev,
      title: extracted.title?.trim() || prev.title,
      title_roman: extracted.title_en?.trim() || prev.title_roman,
      author: extracted.author?.trim() || prev.author,
      author_roman: extracted.author_en?.trim() || prev.author_roman,
      publisher: extracted.publisher?.trim() || prev.publisher,
      language: detectedLanguage ?? prev.language,
      subject: extracted.subject ?? prev.subject,
      volumes: parsedVol ?? prev.volumes ?? 1,
      print_type: extracted.print_type ?? prev.print_type,
      copies_total: prev.copies_total ?? 1,
      copies_available: prev.copies_available ?? 1,
    }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || uploading) return;
    setErr("");
    if (!f.title.trim()) return setErr(t("required"));

    const total = f.copies_total;
    const avail = f.copies_available;
    if (total != null && (!Number.isInteger(total) || total < 1)) {
      return setErr(t("copiesTotalMinErr"));
    }
    if (avail != null && (!Number.isInteger(avail) || avail < 0)) {
      return setErr(t("copiesAvailMinErr"));
    }
    if (total != null && avail != null && avail > total) {
      return setErr(t("copiesErr"));
    }
    if (f.volumes != null && (!Number.isInteger(f.volumes) || f.volumes < 1)) {
      return setErr(t("volumesMinErr"));
    }
    if (f.pdf_url && f.pdf_url.trim() && !/^https:\/\/[^\s<>"']+$/i.test(f.pdf_url.trim())) {
      return setErr(t("badLink"));
    }

    const safeTotal = total != null ? Math.max(1, Math.trunc(total)) : null;
    const safeAvail =
      avail != null
        ? safeTotal != null
          ? Math.min(safeTotal, Math.max(0, Math.trunc(avail)))
          : Math.max(0, Math.trunc(avail))
        : null;

    setBusy(true);
    try {
      const clean = Object.fromEntries(
        Object.entries(f).map(([k, v]) => [
          k,
          typeof v === "string" ? (k === "title" ? v.trim() : v.trim() || null) : v,
        ])
      ) as Form;
      clean.copies_total = safeTotal;
      clean.copies_available = safeAvail;
      clean.volumes = f.volumes != null ? Math.max(1, Math.trunc(f.volumes)) : null;
      clean.year = f.year != null && Number.isFinite(f.year) ? Math.trunc(f.year) : null;

      if (!clean.cover_url && ocrCoverPreviewUrl) {
        const res = await fetch(ocrCoverPreviewUrl);
        const blob = await res.blob();
        const path = `${crypto.randomUUID()}.jpg`;
        const { error: uploadErr } = await supabase.storage
          .from("covers")
          .upload(path, blob, { contentType: "image/jpeg" });
        if (uploadErr) {
          return setErr(uploadErr.message);
        }
        clean.cover_url = supabase.storage.from("covers").getPublicUrl(path).data.publicUrl;
      }
      if (clean.cover_url == null) {
        delete clean.cover_url;
      }

      const dbRes = effectiveId
        ? await supabase
            .from("books")
            .update(clean)
            .eq("id", effectiveId)
            .select(BOOK_COLUMNS)
            .maybeSingle()
        : await supabase
            .from("books")
            .insert(clean)
            .select(BOOK_COLUMNS)
            .maybeSingle();

      if (dbRes.error) {
        if (dbRes.error.message.includes("pdf_url_https")) return setErr(t("badLink"));
        if (dbRes.error.message.includes("books_serial_unique")) return setErr(t("serialTaken"));
        return setErr(dbRes.error.message);
      }

      if (!effectiveId) {
        clearOcrBookDraft();
      }

      const fallbackSaved: MemoryBook = {
        ...(initialBook ?? {}),
        ...clean,
        id: String((dbRes.data as { id?: string } | null)?.id ?? effectiveId ?? ""),
        created_at:
          (dbRes.data as { created_at?: string } | null)?.created_at ??
          initialBook?.created_at ??
          new Date().toISOString(),
        ...(dbRes.data as Partial<MemoryBook> | null),
      };

      if (fallbackSaved.id) {
        upsertMemoryBook(fallbackSaved, { prependIfNew: !effectiveId });
      }
      onSaved(fallbackSaved, !effectiveId);
    } catch (saveErr) {
      setErr(String((saveErr as Error)?.message ?? saveErr));
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) return <p className="py-20 text-center text-muted">{t("loading")}</p>;

  const BOOK_FIELD_IDS: Partial<Record<keyof Form, string>> = {
    serial_no: "book-serial-no",
    series_no: "book-series-no",
    subject_no: "book-subject-no",
    title_roman: "book-title-roman",
    author: "book-author",
    author_roman: "book-author-roman",
    publisher: "book-publisher",
    shelf: "book-rack-number",
    edition: "book-edition",
    pdf_url: "book-pdf-url",
    volumes: "book-volumes",
    copies_total: "book-copies-total",
    copies_available: "book-copies-available",
    year: "book-year",
  };
  const fieldIdFor = (k: keyof Form) => BOOK_FIELD_IDS[k] ?? `book-${k.replace(/_/g, "-")}`;

  const input = "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5";
  const text = (k: keyof Form, label: Key, opts: { dir?: "ltr" | "rtl"; full?: boolean } = {}) => {
    const fieldId = fieldIdFor(k);
    return (
      <label htmlFor={fieldId} className={`block text-sm ${opts.full ? "sm:col-span-2" : ""}`}>
        {t(label)}
        <input
          id={fieldId}
          name={fieldId}
          dir={opts.dir}
          value={(f[k] as string) ?? ""}
          onChange={(e) => set(k, e.target.value as never)}
          className={input}
        />
      </label>
    );
  };
  const num = (
    k: "volumes" | "copies_total" | "copies_available" | "year",
    label: Key,
    opts: { min?: number; max?: number; required?: boolean } = {}
  ) => {
    const fieldId = fieldIdFor(k);
    return (
      <label htmlFor={fieldId} className="block text-sm">
        {t(label)}
        <input
          id={fieldId}
          name={fieldId}
          type="number"
          inputMode="numeric"
          step={1}
          min={opts.min}
          max={opts.max}
          required={opts.required}
          dir="ltr"
          value={f[k] ?? ""}
          onChange={(e) => {
            const next = e.target.value === "" ? null : Number(e.target.value);
            if (k === "copies_total" && next != null && Number.isFinite(next)) {
              const clampedTotal = Math.max(1, Math.trunc(next));
              setF((p) => ({
                ...p,
                copies_total: clampedTotal,
                copies_available:
                  p.copies_available != null
                    ? Math.min(clampedTotal, Math.max(0, p.copies_available))
                    : clampedTotal,
              }));
              return;
            }
            if (k === "copies_available" && next != null && Number.isFinite(next)) {
              setF((p) => {
                const maxAvail = p.copies_total != null ? Math.max(1, Math.trunc(p.copies_total)) : Infinity;
                return {
                  ...p,
                  copies_available: Math.min(maxAvail, Math.max(0, Math.trunc(next))),
                };
              });
              return;
            }
            set(k, next as never);
          }}
          className={input}
        />
      </label>
    );
  };

  return (
    <form onSubmit={save} className="rounded-2xl border border-line bg-card p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h1 id={headingId} className="nastaliq text-xl font-bold text-green-900">
          {effectiveId ? t("editBook") : t("newBook")}
        </h1>
        {showCloseButton && (
          <button
            type="button"
            disabled={busy || uploading}
            onClick={onCancel}
            aria-label={t("close")}
            title={t("close")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-paper/70 text-lg text-ink transition hover:bg-gold-soft/40 disabled:opacity-50"
          >
            ×
          </button>
        )}
      </div>
      {!effectiveId && hasOcrDraft && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/60 bg-gold-soft/45 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-green-900">{t("ocrDraftBannerTitle")}</p>
            <p className="mt-0.5 text-xs text-ink/80">{t("ocrDraftBannerDesc")}</p>
          </div>
          <button
            type="button"
            onClick={clearDraft}
            className="shrink-0 rounded-lg border border-green-800 bg-card px-3 py-1.5 text-xs font-semibold text-green-900 transition hover:bg-paper"
          >
            {t("ocrDraftClear")}
          </button>
        </div>
      )}
      {!effectiveId && (
        <BookCoverScanner
          onExtracted={applyScannedCover}
          onUseAsCover={upload}
          uploadingCover={uploading}
          hasCustomCover={Boolean(f.cover_url)}
        />
      )}
      <div className="grid gap-6 md:grid-cols-[200px_1fr]">
        <div>
          <div className="mx-auto w-40 md:w-full">
            {!f.cover_url && ocrCoverPreviewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={ocrCoverPreviewUrl}
                alt={f.title || "—"}
                className="aspect-[3/4] w-full rounded-md object-cover shadow-sm"
              />
            ) : (
              <Cover book={{ ...f, title: f.title || "—" }} />
            )}
          </div>
          <label
            htmlFor="book-cover-file"
            className="mt-3 block cursor-pointer rounded-lg border border-dashed border-green-700 px-3 py-2.5 text-center text-sm text-green-800"
          >
            {uploading ? t("loading") : t("cover")}
            <input
              id="book-cover-file"
              name="book-cover-file"
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
          <p className="mt-1 text-center text-[11px] text-muted">{t("coverHelp")}</p>
          {(f.cover_url || ocrCoverPreviewUrl) && (
            <button
              type="button"
              onClick={() => {
                set("cover_url", null);
                setOcrCoverPreviewUrl(null);
              }}
              className="mt-2 w-full text-xs text-no"
            >
              {t("removeCover")}
            </button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset className="grid gap-4 rounded-xl border border-gold/50 bg-gold-soft/30 p-3 sm:col-span-2 sm:grid-cols-3">
            <legend className="px-1 text-xs font-semibold text-gold">{t("register")}</legend>
            {text("serial_no", "serialNo", { dir: "ltr" })}
            {text("series_no", "seriesNo", { dir: "ltr" })}
            {text("subject_no", "subjectNo", { dir: "ltr" })}
            <label htmlFor="book-print-type" className="block text-sm">
              {t("printType")}
              <input
                id="book-print-type"
                name="book-print-type"
                type="text"
                dir="auto"
                value={f.print_type ?? ""}
                placeholder={t("printTypePh")}
                onChange={(e) => set("print_type", e.target.value)}
                className={`${input} placeholder:text-muted/70`}
              />
            </label>
            <label htmlFor="book-acquisition" className="block text-sm">
              {t("acquisition")}
              <select
                id="book-acquisition"
                name="book-acquisition"
                value={f.acquisition ?? ""}
                onChange={(e) => set("acquisition", e.target.value || null)}
                className={input}
              >
                <option value="">{t("notSet")}</option>
                {f.acquisition && !ACQUISITIONS.includes(f.acquisition) && (
                  <option value={f.acquisition}>{val(f.acquisition)}</option>
                )}
                {ACQUISITIONS.map((a) => (
                  <option key={a} value={a}>
                    {val(a)}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="book-date-added" className="block text-sm">
              {t("dateAdded")}
              <input
                id="book-date-added"
                name="book-date-added"
                type="date"
                dir="ltr"
                value={f.date_added ?? ""}
                onChange={(e) => set("date_added", e.target.value || null)}
                className={input}
              />
            </label>
          </fieldset>
          <label htmlFor="book-title" className="block text-sm sm:col-span-2">
            {t("title")} *
            <input
              id="book-title"
              name="book-title"
              dir="rtl"
              required
              value={f.title}
              onChange={(e) => set("title", e.target.value)}
              className={`${input} naskh text-lg`}
            />
          </label>
          {text("title_roman", "titleRoman", { dir: "ltr", full: true })}
          {text("author", "author", { dir: "rtl" })}
          {text("author_roman", "authorRoman", { dir: "ltr" })}
          {text("publisher", "publisher", { full: true })}
          <SubjectField
            idPrefix="book-subject"
            labelKey="subject"
            value={f.subject}
            onChange={(v) => set("subject", v)}
            inputClassName={input}
          />
          <label htmlFor="book-language" className="block text-sm">
            {t("language")}
            <select
              id="book-language"
              name="book-language"
              value={f.language ?? ""}
              onChange={(e) => set("language", e.target.value || null)}
              className={input}
            >
              <option value="">{t("notSet")}</option>
              {f.language && !LANGUAGES.includes(f.language) && (
                <option value={f.language}>{lng(f.language)}</option>
              )}
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {lng(l)}
                </option>
              ))}
            </select>
          </label>
          {num("copies_total", "copiesTotal", { min: 1 })}
          {num("copies_available", "copiesAvail", { min: 0, max: f.copies_total ?? undefined })}
          {num("volumes", "volumes", { min: 1 })}
          {text("shelf", "shelf")}
          {num("year", "year", { min: 1, max: 2500 })}
          {text("edition", "edition")}
          {text("pdf_url", "pdfUrl", { dir: "ltr", full: true })}
          <label htmlFor="book-notes" className="block text-sm sm:col-span-2">
            {t("notes")}
            <textarea
              id="book-notes"
              name="book-notes"
              rows={2}
              value={f.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
              className={input}
            />
          </label>
        </div>
      </div>
      {err && <p className="mt-4 text-sm text-no">{err}</p>}
      <div className="mt-6 flex gap-2">
        <button
          disabled={busy || uploading}
          className="rounded-lg bg-green-800 px-6 py-2.5 font-semibold text-white disabled:opacity-60"
        >
          {busy ? t("saving") : t("save")}
        </button>
        <button
          type="button"
          disabled={busy || uploading}
          onClick={onCancel}
          className="rounded-lg border border-line px-6 py-2.5 disabled:opacity-50"
        >
          {t("cancel")}
        </button>
      </div>
    </form>
  );
}
