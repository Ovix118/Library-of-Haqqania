import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CONTENT_LENGTH = 8 * 1024;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const AUDIO_BUCKET = "hadith-audio";
const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

// Audio TTS requires v1beta with dedicated module-scope client
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function cleanSpeechText(val: unknown, maxLen = 600): string {
  if (typeof val !== "string") return "";
  return val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function parseDaySlot(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    const n = Math.trunc(val);
    return n >= 0 && n <= 500_000 ? n : null;
  }
  if (typeof val === "string" && /^\d{1,6}$/.test(val.trim())) {
    const n = Number.parseInt(val.trim(), 10);
    return n >= 0 && n <= 500_000 ? n : null;
  }
  return null;
}

function isSafeHttpUrl(val: unknown): val is string {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  return trimmed.startsWith("https://") || trimmed.startsWith("http://");
}

function shortDigest(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex").slice(0, 16);
}

async function objectExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "HEAD", cache: "no-store" });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureAudioBucket(supabaseUrl: string, serviceRoleKey: string): Promise<void> {
  try {
    await fetch(`${supabaseUrl}/storage/v1/bucket`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: AUDIO_BUCKET,
        name: AUDIO_BUCKET,
        public: true,
        allowed_mime_types: ["audio/wav", "audio/mpeg", "audio/ogg"],
      }),
      cache: "no-store",
    });
  } catch {
    // Ignore if bucket already exists or Storage creation is restricted
  }
}

async function uploadWavToStorage(
  supabaseUrl: string,
  serviceRoleKey: string,
  objectPath: string,
  wavBuffer: Buffer
): Promise<string | null> {
  try {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/${AUDIO_BUCKET}/${objectPath}`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "audio/wav",
        "x-upsert": "true",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
      body: new Uint8Array(wavBuffer),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return `${supabaseUrl}/storage/v1/object/public/${AUDIO_BUCKET}/${objectPath}`;
  } catch {
    return null;
  }
}

async function synthesizeWav(text: string, language: "ar-SA" | "ur-PK"): Promise<Buffer | null> {
  if (!text) return null;

  const interaction = await audioAi.interactions.create({
    model: "gemini-3.8-flash-lite-tts",
    input: [
      {
        type: "text",
        text,
        annotations: [
          {
            type: "speech_metadata",
            style:
              language === "ar-SA"
                ? "Clear, measured, dignified classical Arabic scholarly recitation"
                : "Calm, clear, respectful Urdu narration",
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language,
          voice: "Charon",
        },
      ],
    },
    store: false,
  });

  const base64 = interaction.output_audio?.data;
  if (!base64) return null;
  return Buffer.from(base64, "base64");
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Forbidden request origin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(req.headers);
  const rate = checkRateLimit(`hadith-audio:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many audio requests. Please wait a moment." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSec),
        },
      }
    );
  }

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH) {
    return NextResponse.json(
      { ok: false, error: "Payload too large." },
      { status: 413, headers: NO_STORE_HEADERS }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON body." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { ok: false, error: "Request body must be a JSON object." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const body = rawBody as Record<string, unknown>;
  const daySlot = parseDaySlot(body.day_slot);
  let arabicText = cleanSpeechText(body.arabic_text, 600);
  let urduText = cleanSpeechText(body.urdu_text, 600);

  const supabaseUrl = (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  ).replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
  const canUseStorage = Boolean(supabaseUrl && serviceRoleKey);

  let arabicAudioUrl: string | null = null;
  let urduAudioUrl: string | null = null;
  let matchedDbSlot = false;

  // 1. Check authoritative DB row for pre-generated/cached URLs when day_slot is provided
  if (daySlot !== null && canUseStorage) {
    try {
      const dbRes = await fetch(
        `${supabaseUrl}/rest/v1/daily_hadiths?day_slot=eq.${daySlot}&is_approved=eq.true&is_active=eq.true&select=day_slot,arabic_text,text,arabic_audio_url,urdu_audio_url&limit=1`,
        {
          method: "GET",
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
          cache: "no-store",
        }
      );

      if (dbRes.ok) {
        const rows = (await dbRes.json()) as Array<{
          day_slot: number;
          arabic_text?: string | null;
          text?: string | null;
          arabic_audio_url?: string | null;
          urdu_audio_url?: string | null;
        }>;
        const row = rows[0];
        if (row) {
          matchedDbSlot = true;
          if (!arabicText && row.arabic_text) arabicText = cleanSpeechText(row.arabic_text, 600);
          if (!urduText && row.text) urduText = cleanSpeechText(row.text, 600);
          if (isSafeHttpUrl(row.arabic_audio_url)) arabicAudioUrl = row.arabic_audio_url;
          if (isSafeHttpUrl(row.urdu_audio_url)) urduAudioUrl = row.urdu_audio_url;
        }
      }
    } catch {
      // Ignore DB lookup errors and continue cleanly
    }
  }

  if (!arabicText && !urduText) {
    return NextResponse.json(
      { ok: false, error: "At least one of arabic_text or urdu_text is required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const hash = shortDigest(`${arabicText}||${urduText}`);
  const folder = matchedDbSlot && daySlot !== null ? `slot-${daySlot}-${hash}` : `entry-${hash}`;
  const arObjectPath = `${folder}/ar.wav`;
  const urObjectPath = `${folder}/ur.wav`;

  // 2. Check existing objects in public Supabase Storage bucket before generating
  if (canUseStorage) {
    const publicArCandidate = `${supabaseUrl}/storage/v1/object/public/${AUDIO_BUCKET}/${arObjectPath}`;
    const publicUrCandidate = `${supabaseUrl}/storage/v1/object/public/${AUDIO_BUCKET}/${urObjectPath}`;

    const [arExists, urExists] = await Promise.all([
      arabicText && !arabicAudioUrl ? objectExists(publicArCandidate) : Promise.resolve(false),
      urduText && !urduAudioUrl ? objectExists(publicUrCandidate) : Promise.resolve(false),
    ]);

    if (arExists) arabicAudioUrl = publicArCandidate;
    if (urExists) urduAudioUrl = publicUrCandidate;
  }

  const needArabic = Boolean(arabicText && !arabicAudioUrl);
  const needUrdu = Boolean(urduText && !urduAudioUrl);

  if (!needArabic && !needUrdu) {
    return NextResponse.json(
      { ok: true, cached: true, arabicAudioUrl, urduAudioUrl },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }

  // 3. Require server GEMINI_API_KEY only when synthesis is needed
  if (!process.env.GEMINI_API_KEY?.trim()) {
    return NextResponse.json(
      { ok: false, error: "TTS service is not configured on the server." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const [arWav, urWav] = await Promise.all([
      needArabic ? synthesizeWav(arabicText, "ar-SA") : Promise.resolve(null),
      needUrdu ? synthesizeWav(urduText, "ur-PK") : Promise.resolve(null),
    ]);

    if (canUseStorage && (arWav || urWav)) {
      await ensureAudioBucket(supabaseUrl, serviceRoleKey);
      const [uploadedAr, uploadedUr] = await Promise.all([
        arWav ? uploadWavToStorage(supabaseUrl, serviceRoleKey, arObjectPath, arWav) : Promise.resolve(null),
        urWav ? uploadWavToStorage(supabaseUrl, serviceRoleKey, urObjectPath, urWav) : Promise.resolve(null),
      ]);

      if (uploadedAr) arabicAudioUrl = uploadedAr;
      if (uploadedUr) urduAudioUrl = uploadedUr;

      // Best-effort DB column update if approved DB row matched
      if (matchedDbSlot && daySlot !== null && (uploadedAr || uploadedUr)) {
        void fetch(`${supabaseUrl}/rest/v1/daily_hadiths?day_slot=eq.${daySlot}`, {
          method: "PATCH",
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...(uploadedAr ? { arabic_audio_url: uploadedAr } : {}),
            ...(uploadedUr ? { urdu_audio_url: uploadedUr } : {}),
          }),
          cache: "no-store",
        }).catch(() => {});
      }
    }

    // Fall back to direct WAV data URLs if Storage upload is unavailable in this environment
    if (needArabic && !arabicAudioUrl && arWav) {
      arabicAudioUrl = `data:audio/wav;base64,${arWav.toString("base64")}`;
    }
    if (needUrdu && !urduAudioUrl && urWav) {
      urduAudioUrl = `data:audio/wav;base64,${urWav.toString("base64")}`;
    }

    if (!arabicAudioUrl && !urduAudioUrl) {
      return NextResponse.json(
        { ok: false, error: "Could not synthesize audio." },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { ok: true, cached: false, arabicAudioUrl, urduAudioUrl },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[/api/hadith-audio] TTS generation failed:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to generate Hadith audio." },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
