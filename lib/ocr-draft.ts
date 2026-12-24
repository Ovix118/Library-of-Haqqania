import { LANGUAGES } from "@/lib/supabase";

export const OCR_BOOK_DRAFT_KEY = "haqqania_ocr_book_draft";

export type OcrBookDraft = {
  title: string | null;
  title_en?: string | null;
  author: string | null;
  author_en?: string | null;
  publisher: string | null;
  language: string | null;
  coverDataUrl: string | null;
  createdAt: number;
};

const SAFE_COVER_DATA_URL_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i;

function cleanText(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed ? trimmed.slice(0, 300) : null;
}

export function normalizeBookLanguage(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim();
  if (!v) return null;
  if (LANGUAGES.includes(v)) return v;

  const lower = v.toLowerCase();
  if (/^(?:ar|ara|arabic|العربية)$/.test(lower)) return "عربی";
  if (/^(?:ur|urd|urdu)$/.test(lower)) return "اردو";
  if (/^(?:en|eng|english|الإنجليزية)$/.test(lower)) return "انگریزی";
  if (/^(?:fa|fas|per|persian|farsi|الفارسية)$/.test(lower)) return "فارسی";
  if (/^(?:ps|pus|pashto|pukhto|البشتو)$/.test(lower)) return "پشتو";
  return null;
}

export function inferBookLanguage(opts: {
  language?: string | null;
  title?: string | null;
  author?: string | null;
  publisher?: string | null;
}): string | null {
  const explicit = normalizeBookLanguage(opts.language);
  if (explicit) return explicit;

  const sample = [opts.title, opts.author, opts.publisher].filter(Boolean).join(" ").trim();
  if (!sample) return null;

  // Pashto-specific letters
  if (/[ټډړڼږښځڅې]/.test(sample)) {
    return "پشتو";
  }

  // Distinct Urdu letters / common Urdu grammatical particles
  if (
    /[ٹڈڑںےھپچگ]/.test(sample) ||
    /(?:^|\s)(?:کی|کے|کا|میں|اور|سے|پر|کو|اردو|ترجمہ|مصنف|مرتب)(?:\s|$)/.test(sample)
  ) {
    return "اردو";
  }

  // Distinct Arabic orthography / keywords
  if (
    /[ةأإ]/.test(sample) ||
    /(?:^|\s)(?:في|من|على|عن|إلى|كتاب|تفسير|صحيح|سنن|مسند|دار|مكتبة|الإمام|الشيخ|العلامة|بن|ابن)(?:\s|$)/.test(
      sample
    )
  ) {
    return "عربی";
  }

  // Urdu-specific Unicode forms (ک, ہ, ی) without Arabic markers
  if (/[کہی]/.test(sample)) {
    return "اردو";
  }

  // General Arabic script fallback
  if (/\p{Script=Arabic}/u.test(sample)) {
    return "عربی";
  }

  // Latin script fallback
  if (/[A-Za-z]{2,}/.test(sample)) {
    return "انگریزی";
  }

  return null;
}

export function saveOcrBookDraft(draft: OcrBookDraft): void {
  if (typeof window === "undefined") return;
  const sanitizedCover =
    draft.coverDataUrl && SAFE_COVER_DATA_URL_RE.test(draft.coverDataUrl)
      ? draft.coverDataUrl
      : null;

  const payload: OcrBookDraft = {
    title: cleanText(draft.title),
    title_en: cleanText(draft.title_en),
    author: cleanText(draft.author),
    author_en: cleanText(draft.author_en),
    publisher: cleanText(draft.publisher),
    language: normalizeBookLanguage(draft.language),
    coverDataUrl: sanitizedCover,
    createdAt: Number.isFinite(draft.createdAt) ? draft.createdAt : Date.now(),
  };

  try {
    window.sessionStorage.setItem(OCR_BOOK_DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // If coverDataUrl exceeds sessionStorage quota, fall back to storing text fields only
    try {
      window.sessionStorage.setItem(
        OCR_BOOK_DRAFT_KEY,
        JSON.stringify({ ...payload, coverDataUrl: null })
      );
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

export function readOcrBookDraft(): OcrBookDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(OCR_BOOK_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OcrBookDraft> | null;
    if (!parsed || typeof parsed !== "object") return null;

    const coverDataUrl =
      typeof parsed.coverDataUrl === "string" && SAFE_COVER_DATA_URL_RE.test(parsed.coverDataUrl)
        ? parsed.coverDataUrl
        : null;

    const draft: OcrBookDraft = {
      title: cleanText(parsed.title),
      title_en: cleanText(parsed.title_en),
      author: cleanText(parsed.author),
      author_en: cleanText(parsed.author_en),
      publisher: cleanText(parsed.publisher),
      language: normalizeBookLanguage(parsed.language),
      coverDataUrl,
      createdAt: typeof parsed.createdAt === "number" ? parsed.createdAt : Date.now(),
    };

    if (
      !draft.title &&
      !draft.title_en &&
      !draft.author &&
      !draft.author_en &&
      !draft.publisher &&
      !draft.language &&
      !draft.coverDataUrl
    ) {
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

export function clearOcrBookDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(OCR_BOOK_DRAFT_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}
