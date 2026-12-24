import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { ADMIN_SESSION_COOKIE, verifySupabaseAdminToken } from "@/lib/admin-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/webp", "image/png"]);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded max
const MAX_BASE64_LENGTH = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 128;
const MAX_CONTENT_LENGTH = 6 * 1024 * 1024;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

const SCAN_RATE_LIMIT = 20; // max 20 scans
const SCAN_RATE_WINDOW_MS = 10 * 60 * 1000; // per 10 minutes

type ExtractedBookCover = {
  title: string | null;
  title_en: string;
  author: string | null;
  author_en: string;
  publisher: string | null;
  language: string | null;
};

function cleanNullableString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (!s || s.toLowerCase() === "null" || s.toLowerCase() === "n/a") return null;
  return s.slice(0, 300);
}

function cleanRequiredString(val: unknown): string {
  return cleanNullableString(val) ?? "";
}

function matchesImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  // 1. Fail-closed admin authentication (Bearer token or same-origin verified HttpOnly admin cookie)
  const authHeader = request.headers.get("authorization") ?? "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const bearerToken = bearerMatch?.[1]?.trim();
  const cookieToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

  if (!bearerToken && cookieToken && !isSameOrigin(request)) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", error: "Invalid request origin." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const token = bearerToken || cookieToken;
  const auth = await verifySupabaseAdminToken(token);
  if (!auth.ok) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", error: auth.message },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  // 2. Per-admin / per-IP rate limiting to protect Gemini quota
  const ip = getClientIp(request.headers);
  const rate = checkRateLimit(
    `extract-cover:${auth.userId}:${ip}`,
    SCAN_RATE_LIMIT,
    SCAN_RATE_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED", error: "Too many scan requests. Please wait a few minutes." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  // 3. Reject obviously oversized requests before JSON parsing
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH) {
    return NextResponse.json(
      { code: "INVALID_IMAGE", error: "Image payload exceeds the 4 MB limit." },
      { status: 413 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error("[extract-book-cover] Missing GEMINI_API_KEY environment variable.");
    return NextResponse.json(
      { code: "SERVICE_UNAVAILABLE", error: "Cover scanning service is not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ code: "INVALID_IMAGE", error: "Invalid request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ code: "INVALID_IMAGE", error: "Invalid request body." }, { status: 400 });
  }

  const rawImage = typeof (body as { imageBase64?: unknown }).imageBase64 === "string"
    ? (body as { imageBase64: string }).imageBase64.trim()
    : "";
  let mimeType = typeof (body as { mimeType?: unknown }).mimeType === "string"
    ? (body as { mimeType: string }).mimeType.trim().toLowerCase()
    : "image/jpeg";

  if (!rawImage) {
    return NextResponse.json({ code: "INVALID_IMAGE", error: "No cover image provided." }, { status: 400 });
  }

  // Reject any non-image data: URI (e.g. data:text/html;base64,... or data:application/pdf;base64,...)
  let base64Data = rawImage;
  if (/^data:/i.test(rawImage)) {
    const dataUriMatch = rawImage.match(/^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!dataUriMatch) {
      return NextResponse.json(
        { code: "INVALID_IMAGE", error: "Only JPEG, PNG, and WebP image data URLs are supported." },
        { status: 400 }
      );
    }
    mimeType = dataUriMatch[1].toLowerCase();
    base64Data = dataUriMatch[2];
  }

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return NextResponse.json(
      { code: "INVALID_IMAGE", error: "Unsupported image format." },
      { status: 400 }
    );
  }

  base64Data = base64Data.replace(/\s+/g, "");

  if (base64Data.length === 0 || base64Data.length > MAX_BASE64_LENGTH) {
    return NextResponse.json(
      { code: "INVALID_IMAGE", error: "Image exceeds the 4 MB limit." },
      { status: 413 }
    );
  }

  if (!BASE64_RE.test(base64Data)) {
    return NextResponse.json(
      { code: "INVALID_IMAGE", error: "Invalid base64 image data." },
      { status: 400 }
    );
  }

  const decodedBuffer = Buffer.from(base64Data, "base64");
  if (decodedBuffer.length === 0 || decodedBuffer.length > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { code: "INVALID_IMAGE", error: "Image exceeds the 4 MB limit." },
      { status: 413 }
    );
  }

  if (!matchesImageMagicBytes(decodedBuffer, mimeType)) {
    return NextResponse.json(
      { code: "INVALID_IMAGE", error: "File contents do not match a valid JPEG, PNG, or WebP image." },
      { status: 400 }
    );
  }

  if (request.signal.aborted) {
    return NextResponse.json({ code: "ABORTED", error: "Request cancelled." }, { status: 499 });
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const promptText =
    "Read this book cover and return JSON in one pass:\n" +
    "- title: printed title in original script ('' if unreadable)\n" +
    "- title_en: REQUIRED Roman-Urdu/English transliteration of title (e.g. 'Farsi Zaban Ka Asaan Qaida'; '' only if no title)\n" +
    "- author: printed author/compiler in original script ('' if absent)\n" +
    "- author_en: REQUIRED Roman-Urdu/English transliteration of author ('' only if no author)\n" +
    "- publisher: printed publisher/maktaba in original script ('' if absent)\n" +
    "- language: one of 'Urdu', 'Arabic', 'Persian', 'Pashto', 'English', or ''\n" +
    "Never invent missing facts; return '' for absent fields.";

  const runExtraction = async () =>
    ai.interactions.create({
      model: "gemini-3.5-flash-lite",
      input: [
        {
          type: "image",
          mime_type: mimeType,
          data: base64Data,
        },
        {
          type: "text",
          text: promptText,
        },
      ],
      system_instruction:
        "Fast Islamic book-cover OCR and Roman-Urdu/English transliterator. Return concise JSON only without inventing unseen fields.",
      generation_config: {
        thinking_level: "minimal",
      },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Book title in original script, or '' if unreadable.",
            },
            title_en: {
              type: "string",
              description: "Required English/Roman-Urdu transliteration of title; '' only if no title visible.",
            },
            author: {
              type: "string",
              description: "Author name in original script, or '' if not visible.",
            },
            author_en: {
              type: "string",
              description: "Required English/Roman-Urdu transliteration of author; '' only if no author visible.",
            },
            publisher: {
              type: "string",
              description: "Publisher/Maktaba in original script, or '' if not visible.",
            },
            language: {
              type: "string",
              description: "Detected language: Urdu, Arabic, Persian, Pashto, English, or ''.",
            },
          },
          required: ["title", "title_en", "author", "author_en", "publisher", "language"],
        },
      },
      store: false,
    });

  try {
    let interaction;
    try {
      interaction = await runExtraction();
    } catch (firstErr) {
      if (request.signal.aborted) {
        return NextResponse.json({ code: "ABORTED", error: "Request cancelled." }, { status: 499 });
      }
      const msg = String((firstErr as Error)?.message ?? firstErr);
      if (/429|503|unavailable|overloaded/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 600));
        if (request.signal.aborted) {
          return NextResponse.json({ code: "ABORTED", error: "Request cancelled." }, { status: 499 });
        }
        interaction = await runExtraction();
      } else {
        throw firstErr;
      }
    }

    const rawText = (interaction.output_text ?? "").trim();
    if (!rawText) {
      console.error("[extract-book-cover] Empty text response from Gemini.");
      return NextResponse.json(
        { code: "SERVICE_UNAVAILABLE", error: "Could not read text from the cover image." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const extracted: ExtractedBookCover = {
      title: cleanNullableString(parsed.title),
      title_en: cleanRequiredString(parsed.title_en),
      author: cleanNullableString(parsed.author),
      author_en: cleanRequiredString(parsed.author_en),
      publisher: cleanNullableString(parsed.publisher),
      language: cleanNullableString(parsed.language),
    };

    return NextResponse.json({ data: extracted });
  } catch (err) {
    console.error("[extract-book-cover] Gemini extraction failed:", err);
    const rawMessage = String((err as Error)?.message ?? err ?? "");
    if (/429|RESOURCE_EXHAUSTED/i.test(rawMessage)) {
      return NextResponse.json(
        { code: "RATE_LIMITED", error: "Rate limit exceeded." },
        { status: 429 }
      );
    }
    if (/403|401|API_KEY_INVALID|PERMISSION_DENIED|NOT_FOUND|404/i.test(rawMessage)) {
      return NextResponse.json(
        { code: "SERVICE_UNAVAILABLE", error: "Cover scanning service unavailable." },
        { status: 502 }
      );
    }
    return NextResponse.json(
      { code: "SCAN_FAILED", error: "Failed to analyze book cover image." },
      { status: 500 }
    );
  }
}
