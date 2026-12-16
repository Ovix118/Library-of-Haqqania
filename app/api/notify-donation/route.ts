import { NextRequest, NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CONTENT_LENGTH = 32 * 1024;
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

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
      { ok: false, error: "Forbidden request origin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const ip = getClientIp(req.headers);
  const rate = checkRateLimit(
    `notify-donation:${ip}`,
    RATE_LIMIT_MAX,
    RATE_LIMIT_WINDOW_MS
  );
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many notification requests. Please wait a few minutes." },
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
      { ok: false, error: "Invalid JSON request body." },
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
  const donorName = cleanSingleLine(body.donor_name, 160);
  const phone = cleanSingleLine(body.phone, 60);
  const title = cleanSingleLine(body.title, 300);

  if (!donorName || !phone || !title) {
    return NextResponse.json(
      {
        ok: false,
        error: "Missing required fields: donor_name, phone, and title are required.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const emailRaw = cleanSingleLine(body.email, 160);
  const donorEmail = emailRaw && isValidEmail(emailRaw) ? emailRaw : null;
  const cityAddress = cleanSingleLine(body.city_address, 300);
  const author = cleanSingleLine(body.author, 200);
  const publisher = cleanSingleLine(body.publisher, 200);
  const subject = cleanSingleLine(body.subject, 120);
  const language = cleanSingleLine(body.language, 60);
  const volumes = cleanPositiveInt(body.volumes, 1, 999);
  const edition = cleanSingleLine(body.edition, 120);
  const publicationYear = cleanPositiveInt(body.publication_year, 1, 2500);
  const printType = cleanSingleLine(body.print_type, 100);
  const copies = cleanPositiveInt(body.copies, 1, 1000) ?? 1;
  const notes = cleanMultiline(body.notes, 1000);

  const gmailUser = process.env.GMAIL_USER?.trim() ?? "";
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.trim() ?? "";
  const notificationEmail = process.env.NOTIFICATION_EMAIL?.trim() ?? "";

  const missingVars: string[] = [];
  if (!gmailUser) missingVars.push("GMAIL_USER");
  if (!gmailAppPassword) missingVars.push("GMAIL_APP_PASSWORD");
  if (!notificationEmail) missingVars.push("NOTIFICATION_EMAIL");

  if (missingVars.length > 0) {
    console.error(
      `[/api/notify-donation] Missing required SMTP environment variable(s): ${missingVars.join(", ")}`
    );
    return NextResponse.json(
      {
        ok: false,
        error: "Email notification service is not configured on the server.",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  if (!isValidEmail(gmailUser) || !isValidEmail(notificationEmail)) {
    console.error(
      "[/api/notify-donation] Invalid GMAIL_USER or NOTIFICATION_EMAIL address format."
    );
    return NextResponse.json(
      {
        ok: false,
        error: "Email notification configuration is invalid.",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const rows: [string, string][] = [
    ["Book Title", title],
    ["Author", author ?? "—"],
    ["Publisher", publisher ?? "—"],
    ["Subject", subject ?? "—"],
    ["Language", language ?? "—"],
    ["Volumes", volumes !== null ? String(volumes) : "—"],
    ["Edition", edition ?? "—"],
    ["Publication Year", publicationYear !== null ? String(publicationYear) : "—"],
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
    "======================================================",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
  ].join("\n");

  const htmlRows = rows
    .map(
      ([label, value]) =>
        `<tr>
          <th scope="row" style="text-align:left;padding:9px 12px;border:1px solid #e3dccb;background:#f6f1e6;color:#0d3b2c;font-weight:600;width:180px;vertical-align:top;">${escapeHtml(
            label
          )}</th>
          <td style="padding:9px 12px;border:1px solid #e3dccb;color:#1d2a24;white-space:pre-wrap;vertical-align:top;">${escapeHtml(
            value
          )}</td>
        </tr>`
    )
    .join("");

  const htmlBody = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:640px;margin:0 auto;color:#1d2a24;">
      <div style="background:#0d3b2c;color:#ffffff;padding:18px 22px;border-radius:10px 10px 0 0;">
        <h2 style="margin:0;font-size:18px;line-height:1.3;">New Book Donation / Waqf Request</h2>
        <p style="margin:4px 0 0;font-size:13px;color:#f1e4c4;">Darul Uloom Haqqania Central Library</p>
      </div>
      <div style="border:1px solid #e3dccb;border-top:0;padding:18px;background:#fffdf8;border-radius:0 0 10px 10px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;line-height:1.5;">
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

    const info = await transporter.sendMail({
      from: `"Haqqania Library" <${gmailUser}>`,
      to: notificationEmail,
      ...(donorEmail ? { replyTo: donorEmail } : {}),
      subject: `New Book Donation / Waqf: ${title}`,
      text: textBody,
      html: htmlBody,
    });

    return NextResponse.json(
      { ok: true, messageId: info.messageId },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[/api/notify-donation] Gmail SMTP sendMail failed:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to send donation notification email." },
      { status: 502, headers: NO_STORE_HEADERS }
    );
  }
}
