// Supabase Edge Function (Deno): refill-daily-hadiths
// Schedule daily at 19:00 UTC (00:00 Asia/Karachi): "0 19 * * *"
// Required server-only secrets: CRON_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GEMINI_API_KEY

const REFILL_THRESHOLD_DAYS = 30;
const BATCH_SIZE = 30;

type ExistingRow = {
  day_slot: number;
  text: string;
  arabic_text?: string | null;
  source?: string | null;
};

function getKarachiDayIndex(now = new Date()): number {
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

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const hashA = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(a)));
  const hashB = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(b)));
  let diff = 0;
  for (let i = 0; i < hashA.length; i++) diff |= hashA[i] ^ hashB[i];
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const cronSecret = Deno.env.get("CRON_SECRET")?.trim() ?? "";
  const authHeader = req.headers.get("authorization") ?? "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const bearerToken = bearerMatch?.[1]?.trim() ?? "";
  const headerSecret = req.headers.get("x-cron-secret")?.trim() ?? "";

  const authed =
    (await constantTimeEqual(bearerToken, cronSecret)) ||
    (await constantTimeEqual(headerSecret, cronSecret));

  if (!authed) {
    return new Response(JSON.stringify({ code: "UNAUTHORIZED", error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL")?.trim() ?? "").replace(/\/+$/, "");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim() ?? "";
  const geminiApiKey = Deno.env.get("GEMINI_API_KEY")?.trim() ?? "";
  const autoApprove = Deno.env.get("DAILY_HADITH_AUTO_APPROVE")?.trim() === "true";

  if (!supabaseUrl || !serviceRoleKey || !geminiApiKey) {
    return new Response(
      JSON.stringify({ code: "SERVICE_UNAVAILABLE", error: "Server configuration incomplete." }),
      { status: 503, headers: { "Content-Type": "application/json" } }
    );
  }

  const dbHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json",
  };

  const todayIndex = getKarachiDayIndex();

  const maxRes = await fetch(
    `${supabaseUrl}/rest/v1/daily_hadiths?select=day_slot&order=day_slot.desc&limit=1`,
    { headers: dbHeaders }
  );
  if (!maxRes.ok) {
    return new Response(
      JSON.stringify({ code: "SUPABASE_QUERY_FAILED", status: maxRes.status }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  const maxRows = (await maxRes.json()) as Array<{ day_slot: number }>;
  const maxDaySlot =
    maxRows.length > 0 && Number.isFinite(Number(maxRows[0].day_slot))
      ? Math.trunc(Number(maxRows[0].day_slot))
      : null;

  const aheadRes = await fetch(
    `${supabaseUrl}/rest/v1/daily_hadiths?select=id&day_slot=gt.${todayIndex}`,
    { method: "HEAD", headers: { ...dbHeaders, Prefer: "count=exact" } }
  );

  let remainingAhead = 0;
  const contentRange = aheadRes.headers.get("content-range") ?? "";
  const match = contentRange.match(/\/(\d+)$/);
  if (match) {
    remainingAhead = Number.parseInt(match[1], 10);
  } else if (maxDaySlot !== null && maxDaySlot > todayIndex) {
    remainingAhead = maxDaySlot - todayIndex;
  }

  if (remainingAhead >= REFILL_THRESHOLD_DAYS) {
    return new Response(
      JSON.stringify({
        ok: true,
        refilled: false,
        created: 0,
        todayIndex,
        maxDaySlot,
        remainingAhead,
        startSlot: null,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  const recentRes = await fetch(
    `${supabaseUrl}/rest/v1/daily_hadiths?select=day_slot,text,arabic_text,source&order=day_slot.desc&limit=150`,
    { headers: dbHeaders }
  );
  if (!recentRes.ok) {
    return new Response(
      JSON.stringify({ code: "SUPABASE_QUERY_FAILED", status: recentRes.status }),
      { status: 502, headers: { "Content-Type": "application/json" } }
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

  const prompt =
    `Generate ${BATCH_SIZE} distinct, authentic Islamic entries (around 75% Prophetic Ahadith and 25% verified classical scholarly quotes) ` +
    `for Darul Uloom Haqqania Library, centered on seeking sacred knowledge, books, sincerity, and humility.\n` +
    `- tag: "آج کی حدیث" or "آج کا قول"\n` +
    `- arabic_text: REQUIRED authentic original Arabic Hadith text (or classical Arabic quote) with proper harakat/tashkeel\n` +
    `- text: clear 1-2 sentence Urdu translation\n` +
    `- source: accurate book & number or scholar attribution in Urdu\n` +
    `- grade: authenticity grade (e.g. "صحیح", "متفق علیہ", "حسن") or "قولِ سلف"` +
    (exclusionList.length > 0
      ? `\n\nDo NOT repeat, duplicate, or closely paraphrase any existing entries:\n${exclusionList.join("\n")}`
      : "");

  const geminiRes = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": geminiApiKey,
      "User-Agent": "aistudio-build",
    },
    body: JSON.stringify({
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
                  tag: { type: "string", enum: ["آج کی حدیث", "آج کا قول"] },
                  arabic_text: { type: "string" },
                  text: { type: "string" },
                  source: { type: "string" },
                  grade: { type: "string" },
                },
                required: ["tag", "arabic_text", "text", "source", "grade"],
              },
            },
          },
          required: ["entries"],
        },
      },
      store: false,
    }),
  });

  if (!geminiRes.ok) {
    return new Response(
      JSON.stringify({ code: "GEMINI_FAILED", status: geminiRes.status }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  const interaction = (await geminiRes.json()) as {
    output_text?: string;
    outputs?: Array<{ type?: string; text?: string }>;
  };
  const rawText =
    (interaction.output_text ??
      interaction.outputs?.filter((o) => o.type === "text").map((o) => o.text ?? "").join("") ??
      "").trim();

  let rawEntries: unknown[] = [];
  try {
    const parsed = JSON.parse(rawText) as { entries?: unknown[] } | unknown[];
    rawEntries = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.entries) ? parsed.entries : [];
  } catch {
    return new Response(JSON.stringify({ code: "GEMINI_INVALID_JSON" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  const startSlot = maxDaySlot !== null && maxDaySlot >= todayIndex ? maxDaySlot + 1 : todayIndex;
  const rowsToInsert: Array<Record<string, unknown>> = [];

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
      continue;
    }
    if (fpText) seenFingerprints.add(fpText);
    if (fpArabic) seenFingerprints.add(fpArabic);

    rowsToInsert.push({
      day_slot: startSlot + rowsToInsert.length,
      tag,
      arabic_text,
      text,
      source,
      grade,
      is_active: true,
      is_approved: autoApprove,
    });
    if (rowsToInsert.length >= BATCH_SIZE) break;
  }

  if (rowsToInsert.length === 0) {
    return new Response(
      JSON.stringify({ ok: true, refilled: false, created: 0, todayIndex, maxDaySlot, remainingAhead }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  const insertRes = await fetch(`${supabaseUrl}/rest/v1/daily_hadiths?on_conflict=day_slot`, {
    method: "POST",
    headers: {
      ...dbHeaders,
      Prefer: "resolution=ignore-duplicates,return=representation",
    },
    body: JSON.stringify(rowsToInsert),
  });

  if (!insertRes.ok) {
    return new Response(
      JSON.stringify({ code: "SUPABASE_INSERT_FAILED", status: insertRes.status }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  const inserted = (await insertRes.json()) as Array<{ day_slot: number }>;
  return new Response(
    JSON.stringify({
      ok: true,
      refilled: inserted.length > 0,
      created: inserted.length,
      todayIndex,
      maxDaySlot,
      remainingAhead,
      startSlot,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
