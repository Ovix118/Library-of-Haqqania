// Scheduled daily at 19:00 UTC (00:00 midnight Asia/Karachi) to refill public.daily_hadiths when <30 slots remain ahead.
const CRON_SECRET = process.env.CRON_SECRET?.trim();
const EDGE_URL = process.env.SUPABASE_REFILL_DAILY_HADITHS_URL?.trim();
const SITE_URL = (process.env.URL || process.env.DEPLOY_PRIME_URL || "").trim().replace(/\/+$/, "");

const refillDailyHadiths = async () => {
  if (!CRON_SECRET) {
    throw new Error("CRON_SECRET is not configured in Netlify environment variables");
  }

  const targetUrl = EDGE_URL || (SITE_URL ? `${SITE_URL}/api/cron/refill-daily-hadiths` : "");
  if (!targetUrl) {
    throw new Error("No target URL configured for refill-daily-hadiths");
  }

  const res = await fetch(targetUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CRON_SECRET}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  });

  const text = await res.text();
  console.log(`refill-daily-hadiths ${res.status} ${text.slice(0, 160)}`);
  if (!res.ok) {
    throw new Error(`refill-daily-hadiths failed: HTTP ${res.status}`);
  }
  return new Response("ok");
};

export default refillDailyHadiths;

export const config = { schedule: "0 19 * * *" }; // daily 19:00 UTC (00:00 Asia/Karachi)
