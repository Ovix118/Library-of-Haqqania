"use client";
import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Book } from "@/lib/supabase";
import { useI18n, Lang } from "@/lib/i18n";

export type QRBookInfo = Pick<
  Book,
  | "id"
  | "title"
  | "author"
  | "subject"
  | "publisher"
  | "volumes"
  | "print_type"
  | "shelf"
  | "copies_total"
  | "serial_no"
> & {
  title_roman?: string | null;
  author_roman?: string | null;
};

const QR_RACK_LABEL: Record<Lang, string> = {
  ur: "ریک نمبر",
  ar: "رقم الرف",
  en: "Rack",
};

export type QrTextBookInput = {
  title?: string | null;
  title_roman?: string | null;
  author?: string | null;
  author_roman?: string | null;
  subject?: string | null;
  shelf?: string | null;
};

export function formatBookQrText(book: QrTextBookInput): string {
  const lines: string[] = ["دار العلوم حقانیہ • کتب خانہ"];

  const title = book.title?.trim() || book.title_roman?.trim();
  const author = book.author?.trim() || book.author_roman?.trim();
  const subject = book.subject?.trim();
  const rack = book.shelf?.trim();

  if (title) lines.push(`کتاب: ${title}`);
  if (author) lines.push(`مصنف: ${author}`);
  if (subject) lines.push(`موضوع: ${subject}`);
  if (rack) lines.push(`ریک نمبر: ${rack}`);

  return lines.join("\n");
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  const usedCount = lines.join(" ").split(/\s+/).filter(Boolean).length;
  if (usedCount < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1).trim();
    }
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}

export default function BookQRCode({
  book,
  size = 240,
  compact = false,
}: {
  book: QRBookInfo;
  size?: number;
  compact?: boolean;
}) {
  const { t, lang, isRtl } = useI18n();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const qrText = formatBookQrText(book);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(qrText);
      } else {
        const ta = document.createElement("textarea");
        ta.value = qrText;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const handleDownload = async () => {
    const svg = svgRef.current;
    if (!svg || downloading) return;
    setDownloading(true);
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("width", "480");
      clone.setAttribute("height", "480");
      const svgMarkup = new XMLSerializer().serializeToString(clone);
      const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);

      let img: HTMLImageElement;
      try {
        img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = (err) => reject(err);
          el.src = svgUrl;
        });
      } finally {
        URL.revokeObjectURL(svgUrl);
      }

      // High-res printable sticker (680 x 860) with 480x480 QR square
      const width = 680;
      const height = 860;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setDownloading(false);
        return;
      }

      // Crisp white sticker background
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);

      // Institutional outer emerald & inner gold border
      ctx.strokeStyle = "#134E3A";
      ctx.lineWidth = 6;
      ctx.strokeRect(18, 18, width - 36, height - 36);
      ctx.strokeStyle = "#B2873A";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(28, 28, width - 56, height - 56);

      // Header institution name
      ctx.fillStyle = "#134E3A";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = isRtl ? "rtl" : "ltr";
      ctx.font = "700 24px 'Noto Naskh Arabic', 'IBM Plex Sans Arabic', sans-serif";
      ctx.fillText(t("brand"), width / 2, 66);

      // Subtle gold accent rule
      ctx.strokeStyle = "#B2873A";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(150, 94);
      ctx.lineTo(width - 150, 94);
      ctx.stroke();

      // Generous 480x480 QR code centered cleanly
      const qrBox = 480;
      const qrX = (width - qrBox) / 2;
      const qrY = 110;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, qrX, qrY, qrBox, qrBox);

      // Book title visibly below QR
      const safeTitle = book.title?.trim() || "—";
      const hasRtlChars = /[\u0600-\u06FF]/.test(safeTitle);
      ctx.direction = hasRtlChars ? "rtl" : "ltr";
      ctx.fillStyle = "#0D3B2C";
      ctx.font = "700 27px 'Noto Naskh Arabic', 'IBM Plex Sans Arabic', sans-serif";
      const titleLines = wrapCanvasText(ctx, safeTitle, width - 96, 2);
      let cursorY = 632;
      for (const line of titleLines) {
        ctx.fillText(line, width / 2, cursorY);
        cursorY += 40;
      }

      // Rack / shelf & serial metadata badge underneath title
      const metaParts: string[] = [];
      if (book.shelf) metaParts.push(`${QR_RACK_LABEL[lang]}: ${book.shelf}`);
      if (book.serial_no) metaParts.push(`#${book.serial_no}`);
      if (metaParts.length > 0) {
        const badgeText = metaParts.join("   ·   ");
        const badgeY = Math.max(cursorY + 18, 738);
        const badgeW = width - 110;
        const badgeH = 58;
        const badgeX = (width - badgeW) / 2;

        ctx.fillStyle = "#F6F1E6";
        ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        ctx.strokeStyle = "#B2873A";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

        ctx.direction = isRtl ? "rtl" : "ltr";
        ctx.fillStyle = "#134E3A";
        ctx.font = "700 23px 'IBM Plex Sans Arabic', 'Noto Naskh Arabic', sans-serif";
        ctx.fillText(badgeText, width / 2, badgeY + badgeH / 2 + 1);
      }

      const safePart = (book.serial_no || (book.id ?? "book").slice(0, 8)).replace(/[^a-zA-Z0-9_-]+/g, "-");
      const filename = `qr-book-${safePart}.png`;

      await new Promise<void>((resolve) => {
        canvas.toBlob((blob) => {
          const link = document.createElement("a");
          if (blob) {
            const url = URL.createObjectURL(blob);
            link.href = url;
            link.download = filename;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 2500);
          } else {
            link.href = canvas.toDataURL("image/png");
            link.download = filename;
            link.click();
          }
          resolve();
        }, "image/png");
      });
    } finally {
      setDownloading(false);
    }
  };

  if (compact) {
    return (
      <section className="mt-6 rounded-xl border border-line bg-paper/60 p-4">
        <div className="flex flex-col items-center gap-4 md:flex-row md:items-start">
          <div className="shrink-0 rounded-xl border border-line bg-white p-2.5 shadow-xs">
            <QRCodeSVG
              ref={svgRef}
              value={qrText}
              size={size}
              level="M"
              fgColor="#134E3A"
              bgColor="#FFFFFF"
              includeMargin
            />
          </div>
          <div className="min-w-0 flex-1 text-center md:text-start">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gold">{t("qrCode")}</h2>
            <p className="mt-1 text-sm text-muted">{t("qrScanHelp")}</p>
            <pre
              dir="rtl"
              className="mt-2.5 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-white px-3 py-2 text-start font-sans text-xs leading-relaxed text-ink"
            >
              {qrText}
            </pre>
            <div className="mt-3 flex flex-wrap justify-center gap-2 md:justify-start">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#134E3A] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                </svg>
                <span>{t("downloadQr")}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#134E3A] bg-white px-3.5 py-2 text-xs font-semibold text-[#134E3A] transition hover:bg-gold-soft/50"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  {copied ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  )}
                </svg>
                <span>{copied ? t("detailsCopied") : t("copyBookDetails")}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col items-center text-center">
      <div className="rounded-xl border border-line bg-white p-3 shadow-xs">
        <QRCodeSVG
          ref={svgRef}
          value={qrText}
          size={size}
          level="M"
          fgColor="#134E3A"
          bgColor="#FFFFFF"
          includeMargin
        />
      </div>
      <p dir="rtl" className="naskh mt-3 line-clamp-2 text-lg font-bold text-green-900">
        {book.title}
      </p>
      {(book.shelf || book.serial_no) && (
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2 text-xs">
          {book.shelf && (
            <span className="rounded-md border border-gold/40 bg-gold-soft px-2.5 py-1 font-semibold text-green-900">
              {QR_RACK_LABEL[lang]}: {book.shelf}
            </span>
          )}
          {book.serial_no && (
            <span className="latin rounded-md border border-line bg-paper px-2.5 py-1 font-semibold text-muted" dir="ltr">
              #{book.serial_no}
            </span>
          )}
        </div>
      )}
      <p className="mt-2 text-xs text-muted">{t("qrScanHelp")}</p>
      <pre
        dir="rtl"
        className="mt-2.5 max-h-36 w-full overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-paper px-3 py-2 text-start font-sans text-xs leading-relaxed text-ink"
      >
        {qrText}
      </pre>
      <div className="mt-4 flex w-full flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#134E3A] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
          </svg>
          <span>{t("downloadQr")}</span>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#134E3A] bg-white px-4 py-2.5 text-sm font-semibold text-[#134E3A] transition hover:bg-gold-soft/50"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {copied ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            )}
          </svg>
          <span>{copied ? t("detailsCopied") : t("copyBookDetails")}</span>
        </button>
      </div>
    </div>
  );
}
