import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_DELIVERY = new Set(["drop_off", "courier", "pickup"]);
const DELIVERY_LABELS: Record<string, string> = {
  drop_off: "Drop-off at Jamia / جامعہ میں خود پہنچانا",
  courier: "Courier / بذریعہ کوریئر",
  pickup: "Request Pickup / وصولی کی درخواست",
};

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"\r\n]+@[^\s@<>()[\]\\,;:"\r\n]+\.[^\s@<>()[\]\\,;:"\r\n]+$/;
const PHONE_DIGIT_RE = /[0-9\u0660-\u0669\u06F0-\u06F9]/g;
const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

const MAX_CONTENT_LENGTH = 32 * 1024; // 32 KB max JSON body
const DONATE_RATE_LIMIT = 5; // max 5 submissions per IP
const DONATE_RATE_WINDOW_MS = 15 * 60 * 1000; // per 15 minutes

function cleanString(value: unknown, maxLen: number, allowNewlines = false): string | null {
  if (typeof value !== "string") return null;
  let cleaned = value.replace(CONTROL_CHARS_RE, "");
  if (!allowNewlines) {
    cleaned = cleaned.replace(/[\r\n]+/g, " ");
  }
  const trimmed = cleaned.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n\x00-\x1F\x7F]+/g, " ").trim().slice(0, 200);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(req: NextRequest) {
  // 1. Per-IP sliding-window rate limit to prevent spam floods & email abuse
  const ip = getClientIp(req.headers);
  const rate = checkRateLimit(`donate-book:${ip}`, DONATE_RATE_LIMIT, DONATE_RATE_WINDOW_MS);
  if (!rate.allowed) {
    return NextResponse.json(
      { code: "RATE_LIMITED", error: "Too many submissions. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSec) },
      }
    );
  }

  // 2. Reject oversized payloads before JSON parsing
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_CONTENT_LENGTH) {
    return NextResponse.json({ error: "Request payload is too large." }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  // 3. Silent honeypot rejection for spam bots
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  // 4. Strict length caps & sanitization on all user-submitted fields
  const donor_name = cleanString(body.donor_name, 120);
  const donor_phone = cleanString(body.donor_phone, 40);
  const book_title = cleanString(body.book_title, 240);

  if (!donor_name || !donor_phone || !book_title) {
    return NextResponse.json(
      { error: "Donor name, phone/WhatsApp number, and book title are required." },
      { status: 400 }
    );
  }

  const digitCount = (donor_phone.match(PHONE_DIGIT_RE) ?? []).length;
  if (digitCount < 6) {
    return NextResponse.json(
      { error: "Please provide a valid phone or WhatsApp number." },
      { status: 400 }
    );
  }

  const donor_email = cleanString(body.donor_email, 160);
  if (donor_email && !EMAIL_RE.test(donor_email)) {
    return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
  }

  const city_address = cleanString(body.city_address, 240);
  const author = cleanString(body.author, 160);
  const subject = cleanString(body.subject, 120);
  const book_type = cleanString(body.book_type, 80);
  const notes = cleanString(body.notes, 1000, true);

  let volumes: number | null = null;
  if (body.volumes !== null && body.volumes !== undefined && body.volumes !== "") {
    const rawNum = typeof body.volumes === "number" ? body.volumes : Number(String(body.volumes).trim());
    if (!Number.isInteger(rawNum) || rawNum < 1 || rawNum > 10000) {
      return NextResponse.json({ error: "Volumes must be a positive whole number." }, { status: 400 });
    }
    volumes = rawNum;
  }

  const rawDelivery = cleanString(body.delivery_method, 40) ?? "drop_off";
  const delivery_method = ALLOWED_DELIVERY.has(rawDelivery) ? rawDelivery : "drop_off";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json({ error: "Database connection is not configured." }, { status: 503 });
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const record = {
    donor_name,
    donor_phone,
    donor_email,
    city_address,
    book_title,
    author,
    subject,
    volumes,
    book_type,
    delivery_method,
    notes,
    status: "pending",
  };

  const { error: dbError } = await supabase.from("book_donations").insert(record);
  if (dbError) {
    console.error("Failed to insert book donation:", dbError.message);
    return NextResponse.json({ error: "Failed to save donation submission." }, { status: 500 });
  }

  // Send Gmail alert if configured; never fail the request if email sending fails
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailAppPassword = process.env.GMAIL_APP_PASSWORD?.trim();

  if (gmailUser && gmailAppPassword) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: gmailUser,
          pass: gmailAppPassword,
        },
      });

      const deliveryLabel = DELIVERY_LABELS[delivery_method] ?? delivery_method;
      const rows: [string, string][] = [
        ["Donor Name / نام ہدیہ کنندہ", donor_name],
        ["Phone / WhatsApp", donor_phone],
        ["Email", donor_email ?? "—"],
        ["City / Address", city_address ?? "—"],
        ["Book Title(s) / کتاب کا نام", book_title],
        ["Author / مصنف", author ?? "—"],
        ["Subject / فن", subject ?? "—"],
        ["Volumes / جلدیں", volumes !== null ? String(volumes) : "—"],
        ["Type / مطبوعہ یا قلمی", book_type ?? "—"],
        ["Delivery Method / ترسیل", deliveryLabel],
        ["Notes / مزید تفصیلات", notes ?? "—"],
      ];

      const textBody = [
        "New Book Donation — Darul Uloom Haqqania Central Library",
        "========================================================",
        ...rows.map(([label, val]) => `${label}: ${val}`),
      ].join("\n");

      const htmlRows = rows
        .map(
          ([label, val]) =>
            `<tr><td style="padding:8px 12px;border-bottom:1px solid #e3dccb;color:#5e6b63;font-weight:600;vertical-align:top;width:210px;">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e3dccb;color:#1d2a24;white-space:pre-wrap;">${escapeHtml(val)}</td></tr>`
        )
        .join("");

      const htmlBody = `
        <div style="font-family:system-ui,-apple-system,sans-serif;background:#f6f1e6;padding:24px;">
          <div style="max-width:640px;margin:0 auto;background:#fffdf8;border:1px solid #e3dccb;border-radius:12px;overflow:hidden;">
            <div style="background:#0d3b2c;color:#ffffff;padding:20px 24px;border-bottom:3px solid #b2873a;">
              <h2 style="margin:0;font-size:18px;color:#ffffff;">New Book Donation Submission</h2>
              <p style="margin:4px 0 0;font-size:13px;color:#f1e4c4;">Central Library, Darul Uloom Haqqania — Akora Khattak</p>
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:14px;">
              <tbody>${htmlRows}</tbody>
            </table>
          </div>
        </div>
      `;

      await transporter.sendMail({
        from: sanitizeHeader(gmailUser),
        to: "haqqanialibrary@gmail.com",
        replyTo: donor_email ? sanitizeHeader(donor_email) : undefined,
        subject: sanitizeHeader(`New Book Donation: ${book_title}`),
        text: textBody,
        html: htmlBody,
      });
    } catch (mailError) {
      console.error("Donation email notification failed:", mailError);
    }
  }

  return NextResponse.json({ ok: true }, { status: 201 });
}
