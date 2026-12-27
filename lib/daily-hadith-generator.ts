import { GoogleGenAI } from "@google/genai";

export type RefillDailyHadithsResult = {
  ok: true;
  refilled: boolean;
  created: number;
  todayIndex: number;
  maxDaySlot: number | null;
  remainingAhead: number;
  startSlot: number | null;
  skippedDuplicates: number;
};

type ExistingRow = {
  day_slot: number;
  text: string;
  arabic_text?: string | null;
  source?: string | null;
};

type GeneratedEntry = {
  tag: string;
  arabic_text: string;
  text: string;
  source: string;
  grade: string;
};

const REFILL_THRESHOLD_DAYS = 30;
const BATCH_SIZE = 30;

export function getKarachiDayIndex(now: Date = new Date()): number {
  const pktYmd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const [y, m, d] = pktYmd.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normalizeFingerprint(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ىي]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ہ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export class RefillConfigError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function refillDailyHadithsQueue(options?: {
  signal?: AbortSignal;
}): Promise<RefillDailyHadithsResult> {
  const supabaseUrl = (process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "")
    .replace(/\/+$/, "");
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
  const autoApprove = process.env.DAILY_HADITH_AUTO_APPROVE === "true";

  if (!supabaseUrl || !serviceRoleKey) {
    throw new RefillConfigError(
      503,
      "SUPABASE_UNCONFIGURED",
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured on the server."
    );
  }

  if (!geminiApiKey) {
    throw new RefillConfigError(503, "GEMINI_UNCONFIGURED", "GEMINI_API_KEY is not configured on the server.");
  }

  const dbHeaders: Record<string, string> = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
  };

  const todayIndex = getKarachiDayIndex();

  // 1. Check highest day_slot and count upcoming slots ahead of today's Asia/Karachi day index
  const maxRes = await fetch(
    `${supabaseUrl}/rest/v1/daily_hadiths?select=day_slot&order=day_slot.desc&limit=1`,
    {
      method: "GET",
      headers: dbHeaders,
      cache: "no-store",
      signal: options?.signal,
    }
  );

  if (!maxRes.ok) {
    const errText = await maxRes.text();
    throw new RefillConfigError(
      502,
      "SUPABASE_QUERY_FAILED",
      `Failed to query highest day_slot (${maxRes.status}): ${errText.slice(0, 180)}`
    );
  }

  const maxRows = (await maxRes.json()) as Array<{ day_slot: number }>;
  const maxDaySlot =
    maxRows.length > 0 && Number.isFinite(Number(maxRows[0].day_slot))
      ? Math.trunc(Number(maxRows[0].day_slot))
      : null;

  const aheadRes = await fetch(
    `${supabaseUrl}/rest/v1/daily_hadiths?select=id&day_slot=gt.${todayIndex}`,
    {
      method: "HEAD",
      headers: {
        ...dbHeaders,
        Prefer: "count=exact",
      },
      cache: "no-store",
      signal: options?.signal,
    }
  );

  let remainingAhead = 0;
  const contentRange = aheadRes.headers.get("content-range") ?? "";
  const rangeTotalMatch = contentRange.match(/\/(\d+)$/);
  if (rangeTotalMatch) {
    remainingAhead = Number.parseInt(rangeTotalMatch[1], 10);
  } else if (maxDaySlot !== null && maxDaySlot > todayIndex) {
    remainingAhead = maxDaySlot - todayIndex;
  }

  if (remainingAhead >= REFILL_THRESHOLD_DAYS) {
    return {
      ok: true,
      refilled: false,
      created: 0,
      todayIndex,
      maxDaySlot,
      remainingAhead,
      startSlot: null,
      skippedDuplicates: 0,
    };
  }

  // 2. Fetch existing text & arabic_text values to avoid generating duplicates
  const recentRes = await fetch(
    `${supabaseUrl}/rest/v1/daily_hadiths?select=day_slot,text,arabic_text,source&order=day_slot.desc&limit=150`,
    {
      method: "GET",
      headers: dbHeaders,
      cache: "no-store",
      signal: options?.signal,
    }
  );

  if (!recentRes.ok) {
    const errText = await recentRes.text();
    throw new RefillConfigError(
      502,
      "SUPABASE_QUERY_FAILED",
      `Failed to read existing daily_hadiths (${recentRes.status}): ${errText.slice(0, 180)}`
    );
  }

  const existingRows = (await recentRes.json()) as ExistingRow[];
  const seenFingerprints = new Set<string>();
  const exclusionList: string[] = [];

  for (const row of existingRows) {
    const fpText = normalizeFingerprint(row.text);
    const fpArabic = normalizeFingerprint(row.arabic_text);
    if (fpText) seenFingerprints.add(fpText.slice(0, 100));
    if (fpArabic) seenFingerprints.add(fpArabic.slice(0, 100));

    const snippet = cleanText(row.text || row.arabic_text, 100);
    const src = cleanText(row.source, 60);
    if (snippet && exclusionList.length < 90) {
      exclusionList.push(`- ${snippet}${src ? ` (${src})` : ""}`);
    }
  }

  // 3. Generate 30 distinct, authentic Hadith/quote entries via gemini-2.5-flash Structured Output
  const ai = new GoogleGenAI({
    apiKey: geminiApiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  const exclusionPrompt =
    exclusionList.length > 0
      ? `\n\nDo NOT repeat, duplicate, or closely paraphrase any of these existing entries:\n${exclusionList.join("\n")}`
      : "";

  const prompt =
    `Generate ${BATCH_SIZE} distinct, authentic Islamic entries (around 75% Prophetic Ahadith and 25% verified classical scholarly quotes) ` +
    `for Darul Uloom Haqqania Library's daily plaque, centered on seeking sacred knowledge, books, sincerity, good character, and humility.\n\n` +
    `Requirements for each entry:\n` +
    `- tag: "آج کی حدیث" for Prophetic Ahadith or "آج کا قول" for scholarly quotes\n` +
    `- arabic_text: REQUIRED authentic Arabic matn of the Hadith (or classical Arabic quote) with proper harakat/tashkeel where appropriate\n` +
    `- text: clear, concise Urdu translation of arabic_text (1-2 sentences suitable for a compact 2-line display)\n` +
    `- source: accurate book and hadith number in Urdu (e.g. "صحیح بخاری: 71", "صحیح مسلم: 2699", "سنن ترمذی: 2685") or scholar attribution (e.g. "امام شافعی رحمہ اللہ")\n` +
    `- grade: authenticity grade in Urdu for Ahadith (e.g. "صحیح", "متفق علیہ", "حسن") or "قولِ سلف" for classical scholarly quotes\n` +
    `- Every single one of the ${BATCH_SIZE} entries must be unique.` +
    exclusionPrompt;

  const callGemini = async () =>
    ai.interactions.create({
      model: "gemini-2.5-flash",
      input: prompt,
      system_instruction:
        "You are a careful Islamic Hadith and classical scholarship specialist for Darul Uloom Haqqania. Return strictly valid JSON matching the schema with authentic vocalized Arabic matn (arabic_text) and clear Urdu translation (text).",
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            entries: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  tag: {
                    type: "string",
                    enum: ["آج کی حدیث", "آج کا قول"],
                    description: "Category tag in Urdu: آج کی حدیث or آج کا قول.",
                  },
                  arabic_text: {
                    type: "string",
                    description:
                      "Authentic original Arabic Hadith text (or classical Arabic quote) with proper harakat/tashkeel.",
                  },
                  text: {
                    type: "string",
                    description: "Clear 1-2 sentence Urdu translation.",
                  },
                  source: {
                    type: "string",
                    description: "Authentic Hadith book/number or scholar source in Urdu.",
                  },
                  grade: {
                    type: "string",
                    description: "Authenticity grade (e.g. صحیح, متفق علیہ, حسن) or قولِ سلف.",
                  },
                },
                required: ["tag", "arabic_text", "text", "source", "grade"],
              },
            },
          },
          required: ["entries"],
        },
      },
      store: false,
    });

  let interaction;
  try {
    interaction = await callGemini();
  } catch (err) {
    if (options?.signal?.aborted) {
      throw new RefillConfigError(499, "ABORTED", "Request cancelled.");
    }
    const msg = String((err as Error)?.message ?? err);
    if (/429|503|unavailable|overloaded/i.test(msg)) {
      await new Promise((r) => setTimeout(r, 800));
      interaction = await callGemini();
    } else {
      throw err;
    }
  }

  const rawText = (interaction.output_text ?? "").trim();
  if (!rawText) {
    throw new RefillConfigError(502, "GEMINI_EMPTY_RESPONSE", "Gemini returned an empty response.");
  }

  let rawEntries: unknown[] = [];
  try {
    const parsed = JSON.parse(rawText) as { entries?: unknown[] } | unknown[];
    rawEntries = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.entries)
        ? parsed.entries
        : [];
  } catch {
    throw new RefillConfigError(502, "GEMINI_INVALID_JSON", "Failed to parse Gemini JSON output.");
  }

  const uniqueEntries: GeneratedEntry[] = [];
  let skippedDuplicates = 0;

  for (const raw of rawEntries) {
    if (!raw || typeof raw !== "object") continue;
    const rec = raw as Record<string, unknown>;
    const tagRaw = cleanText(rec.tag, 40);
    const tag = tagRaw === "آج کا قول" ? "آج کا قول" : "آج کی حدیث";
    const arabic_text = cleanText(rec.arabic_text, 480);
    const text = cleanText(rec.text, 480);
    const source = cleanText(rec.source, 160);
    const grade = cleanText(rec.grade, 80);

    if (!arabic_text || !text || !source) continue;

    const fpText = normalizeFingerprint(text).slice(0, 100);
    const fpArabic = normalizeFingerprint(arabic_text).slice(0, 100);
    if ((fpText && seenFingerprints.has(fpText)) || (fpArabic && seenFingerprints.has(fpArabic))) {
      skippedDuplicates += 1;
      continue;
    }
    if (fpText) seenFingerprints.add(fpText);
    if (fpArabic) seenFingerprints.add(fpArabic);

    uniqueEntries.push({ tag, arabic_text, text, source, grade });
    if (uniqueEntries.length >= BATCH_SIZE) break;
  }

  if (uniqueEntries.length === 0) {
    return {
      ok: true,
      refilled: false,
      created: 0,
      todayIndex,
      maxDaySlot,
      remainingAhead,
      startSlot: null,
      skippedDuplicates,
    };
  }

  // 4. Insert sequentially starting at max(day_slot) + 1 (or todayIndex if empty/past)
  const startSlot = maxDaySlot !== null && maxDaySlot >= todayIndex ? maxDaySlot + 1 : todayIndex;

  const payload = uniqueEntries.map((entry, idx) => ({
    day_slot: startSlot + idx,
    tag: entry.tag,
    arabic_text: entry.arabic_text,
    text: entry.text,
    source: entry.source,
    grade: entry.grade,
    is_active: true,
    is_approved: autoApprove,
  }));

  const insertRes = await fetch(`${supabaseUrl}/rest/v1/daily_hadiths?on_conflict=day_slot`, {
    method: "POST",
    headers: {
      ...dbHeaders,
      Prefer: "resolution=ignore-duplicates,return=representation",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: options?.signal,
  });

  if (!insertRes.ok) {
    const errText = await insertRes.text();
    throw new RefillConfigError(
      502,
      "SUPABASE_INSERT_FAILED",
      `Failed to insert daily_hadiths (${insertRes.status}): ${errText.slice(0, 180)}`
    );
  }

  const inserted = (await insertRes.json()) as Array<{ day_slot: number }>;

  return {
    ok: true,
    refilled: inserted.length > 0,
    created: inserted.length,
    todayIndex,
    maxDaySlot,
    remainingAhead,
    startSlot,
    skippedDuplicates,
  };
}
