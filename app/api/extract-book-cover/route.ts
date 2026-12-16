import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { SUBJECTS } from "@/lib/supabase";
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
  author: string | null;
  publisher: string | null;
  subject: string | null;
  volumes: string | null;
  print_type: string | null;
};

function cleanNullableString(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (!s || s.toLowerCase() === "null" || s.toLowerCase() === "n/a") return null;
  return s.slice(0, 300);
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

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const subjectList = SUBJECTS.join("، ");
  const promptText = [
    "Examine this photograph of a book cover (which may be in Urdu, Arabic, Persian, Pashto, or English).",
    "Extract ONLY the bibliographic details that are clearly visible on the cover.",
    "Rules:",
    "- title: Full book title exactly as printed on the cover, preserving original script (Urdu/Arabic/English). Return null if unreadable.",
    "- author: Author, compiler, or commentator name if visibly printed on the cover; otherwise null.",
    "- publisher: Publisher / Maktaba / Dar al-Nashr name if visibly printed on the cover; otherwise null.",
    `- subject: Best matching subject category ONLY if clearly evident from the title or cover text. Prefer one of the library's Urdu subject names when applicable (${subjectList}), or another concise subject (e.g. طب، نحو و صرف) if clearly indicated; otherwise null.`,
    "- volumes: Volume number or total volumes ONLY if printed on the cover (e.g. 'جلد اول', '2', '4'); otherwise null.",
    "- print_type: Print edition, city/press edition, or manuscript label ONLY if printed on the cover (e.g. 'بیروت', 'دیوبند', 'قدیمی', 'مطبوعہ', 'قلمی'); otherwise null.",
    "- NEVER guess, invent, or fill in details that are not visible on the cover. Use null for missing fields.",
  ].join("\n");

  const runExtraction = async () =>
    ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          { text: promptText },
        ],
      },
      config: {
        systemInstruction:
          "You are an expert Islamic library cataloguer skilled in reading Urdu Nastaliq, Arabic Naskh/Thuluth, Persian, and English book covers. Never hallucinate or fabricate unseen metadata; return null for any field not clearly visible on the cover.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              nullable: true,
              description: "Full book title exactly as printed on the cover in its original script, or null if not visible.",
            },
            author: {
              type: Type.STRING,
              nullable: true,
              description: "Author or commentator name if visibly printed on the cover, otherwise null.",
            },
            publisher: {
              type: Type.STRING,
              nullable: true,
              description: "Publisher or Maktaba name if visibly printed on the cover, otherwise null.",
            },
            subject: {
              type: Type.STRING,
              nullable: true,
              description: "Best matching subject category if clearly evident from the cover, otherwise null.",
            },
            volumes: {
              type: Type.STRING,
              nullable: true,
              description: "Volume number or volume count printed on the cover, otherwise null.",
            },
            print_type: {
              type: Type.STRING,
              nullable: true,
              description: "Edition or print type printed on the cover (e.g. بیروت, دیوبند, قدیمی, مطبوعہ, قلمی), otherwise null.",
            },
          },
          required: ["title", "author", "publisher", "subject", "volumes", "print_type"],
        },
      },
    });

  try {
    let response;
    try {
      response = await runExtraction();
    } catch (firstErr) {
      const msg = String((firstErr as Error)?.message ?? firstErr);
      if (/429|503|unavailable|overloaded/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 900));
        response = await runExtraction();
      } else {
        throw firstErr;
      }
    }

    const rawText = (response.text ?? "").trim();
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
      author: cleanNullableString(parsed.author),
      publisher: cleanNullableString(parsed.publisher),
      subject: cleanNullableString(parsed.subject),
      volumes: cleanNullableString(parsed.volumes),
      print_type: cleanNullableString(parsed.print_type),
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
