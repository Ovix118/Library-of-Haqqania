import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { RefillConfigError, refillDailyHadithsQueue } from "@/lib/daily-hadith-generator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isValidCronSecret(provided: string | undefined, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

async function handleRefill(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization") ?? "";
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  const bearerToken = bearerMatch?.[1]?.trim();
  const headerSecret = request.headers.get("x-cron-secret")?.trim();

  if (
    !isValidCronSecret(bearerToken, cronSecret) &&
    !isValidCronSecret(headerSecret, cronSecret)
  ) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const result = await refillDailyHadithsQueue({ signal: request.signal });
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof RefillConfigError) {
      return NextResponse.json(
        { code: err.code, error: err.message },
        { status: err.status, headers: { "Cache-Control": "no-store" } }
      );
    }
    console.error("[cron/refill-daily-hadiths] Failed:", err);
    return NextResponse.json(
      { code: "REFILL_FAILED", error: "Failed to refill daily hadiths queue." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function GET(request: NextRequest) {
  return handleRefill(request);
}

export async function POST(request: NextRequest) {
  return handleRefill(request);
}
