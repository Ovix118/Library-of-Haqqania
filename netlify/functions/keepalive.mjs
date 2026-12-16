// Runs once a day on Netlify. A small read keeps the free Supabase project from
// pausing after 7 quiet days. It uses only the public key, which can read books and nothing else.
// Uses the same two public values as the website (set them in Netlify > Site configuration > Environment variables).
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default async () => {
  if (!URL_ || !KEY) throw new Error("NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are not set in Netlify");
  const res = await fetch(`${URL_}/rest/v1/rpc/library_stats`, {
    method: "POST",
    headers: { apikey: KEY, "content-type": "application/json" },
    body: "{}",
  });
  const body = await res.text();
  console.log(`keepalive ${res.status} ${body.slice(0, 120)}`);
  if (!res.ok) throw new Error(`keepalive failed: HTTP ${res.status}`);
  return new Response("ok");
};

export const config = { schedule: "17 6 * * *" }; // every day 06:17 UTC (11:17 Pakistan time)
