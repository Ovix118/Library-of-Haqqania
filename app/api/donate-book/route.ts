import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CONTENT_LENGTH = 32 * 1024;
const DONATION_NOTIFY_LIMIT = 10;
const DONATION_NOTIFY_WINDOW_MS = 10 * 60 * 1000;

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

function cleanSingleLine(val: unknown, maxLen = 240): string | null {
  if (typeof val !== "string") return null;
  const cleaned = val
    .replace(/[\r\n\x00-\x1F\x7F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

function cleanMultiline(val: unknown, maxLen = 1000): string | null {
  if (typeof val !== "string") return null;
  const cleaned = val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

function cleanPositiveInt(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return null;
  const intVal = Math.trunc(n);
  if (intVal < min || intVal > max) return null;
  return intVal;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@<>()[\]\\,;:\s"]+@[^\s@<>()[\]\\,;:\s"]+\.[^\s@<>()[\]\\,;:\s"]{2,}$/.test(
    email
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Invalid request origin." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ip = getClientIp(req.headers);
  const rate = checkRateLimit(
    `donate-notify:${ip}`,
    DONATION_NOTIFY_LIMIT,
    DONATION_NOTIFY_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many notification requests. Please wait a few minutes." },
      {
        status: 429,
        headers: {
          "Retry-After": String(rate.retryAfterSec),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH) {
    return NextResponse.json(
      { ok: false, error: "Request payload too large." },
      { status: 413, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { ok: false, error: "Invalid request body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const raw = body as Record<string, unknown>;
  const donorName = cleanSingleLine(raw.donor_name, 160);
  const phone = cleanSingleLine(raw.phone, 60);
  const title = cleanSingleLine(raw.title, 300);

  if (!donorName || !phone || !title) {
    return NextResponse.json(
      { ok: false, error: "Missing required donation details." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const emailRaw = cleanSingleLine(raw.email, 160);
  const donorEmail = emailRaw && isValidEmail(emailRaw) ? emailRaw : null;
  const cityAddress = cleanSingleLine(raw.city_address, 300);
  const author = cleanSingleLine(raw.author, 200);
  const publisher = cleanSingleLine(raw.publisher, 200);
  const subject = cleanSingleLine(raw.subject, 120);
  const language = cleanSingleLine(raw.language, 60);
  const volumes = cleanPositiveInt(raw.volumes, 1, 999);
  const edition = cleanSingleLine(raw.edition, 120);
  const publicationYear = cleanPositiveInt(raw.publication_year, 1, 2500);
  const printType = cleanSingleLine(raw.print_type, 100);
  const copies = cleanPositiveInt(raw.copies, 1, 1000) ?? 1;
  const notes = cleanMultiline(raw.notes, 1000);

  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.trim();
  const notificationEmail =
    process.env.NOTIFICATION_EMAIL?.trim() || gmailUser || "";

  if (!gmailUser || !gmailAppPassword || !notificationEmail || !isValidEmail(notificationEmail)) {
    console.warn(
      "[donate-book] Skipping SMTP notification: GMAIL_USER, GMAIL_APP_PASSWORD, or NOTIFICATION_EMAIL is not configured."
    );
    return NextResponse.json(
      { ok: false, skipped: true, error: "SMTP notification is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const details: [string, string][] = [
    ["Book Title", title],
    ["Author", author ?? "—"],
    ["Publisher", publisher ?? "—"],
    ["Subject", subject ?? "—"],
    ["Language", language ?? "—"],
    ["Volumes", volumes != null ? String(volumes) : "—"],
    ["Edition", edition ?? "—"],
    ["Publication Year", publicationYear != null ? String(publicationYear) : "—"],
    ["Print Type", printType ?? "—"],
    ["Copies", String(copies)],
    ["Donor Name", donorName],
    ["Phone / WhatsApp", phone],
    ["Donor Email", donorEmail ?? "—"],
    ["City / Address", cityAddress ?? "—"],
    ["Notes", notes ?? "—"],
  ];

  const textBody = [
    "New Book Donation / Waqf Submission — Haqqania Library",
    "",
    ...details.map(([label, value]) => `${label}: ${value}`),
  ].join("\n");

  const htmlRows = details
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 12px;border:1px solid #e3dccb;font-weight:600;color:#0d3b2c;background:#f6f1e6;width:180px;">${escapeHtml(
          label
        )}</td><td style="padding:8px 12px;border:1px solid #e3dccb;color:#1d2a24;white-space:pre-wrap;">${escapeHtml(
          value
        )}</td></tr>`
    )
    .join("");

  const htmlBody = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;margin:0 auto;color:#1d2a24;">
      <div style="background:#0d3b2c;color:#ffffff;padding:16px 20px;border-radius:10px 10px 0 0;">
        <h2 style="margin:0;font-size:18px;">New Book Donation / Waqf Request</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#f1e4c4;">Darul Uloom Haqqania Central Library</p>
      </div>
      <div style="border:1px solid #e3dccb;border-top:0;padding:16px;background:#fffdf8;border-radius:0 0 10px 10px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tbody>${htmlRows}</tbody>
        </table>
      </div>
    </div>
  `;

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailAppPassword,
      },
    });

    await transporter.sendMail({
      from: `"Haqqania Library" <${gmailUser}>`,
      to: notificationEmail,
      ...(donorEmail ? { replyTo: donorEmail } : {}),
      subject: `New Book Donation: ${title}`,
      text: textBody,
      html: htmlBody,
    });

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[donate-book] Failed to send SMTP notification:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to send email notification." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
