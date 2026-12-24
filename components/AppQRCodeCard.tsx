"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { useI18n } from "@/lib/i18n";

const APP_QR_STORAGE_KEY = "haqqania_app_qr_url";
const APP_QR_EVENT = "haqqania-app-qr-url-changed";
const FALLBACK_APP_URL = "https://haqqanialibrary.netlify.app";

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function wrapLines(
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
  return lines;
}

export default function AppQRCodeCard({
  allowUrlEdit = false,
  compact = false,
}: {
  allowUrlEdit?: boolean;
  compact?: boolean;
}) {
  const { t, isRtl, lang } = useI18n();
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [defaultUrl, setDefaultUrl] = useState(FALLBACK_APP_URL);
  const [customUrl, setCustomUrl] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState("");
  const [urlSaved, setUrlSaved] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [printingPoster, setPrintingPoster] = useState(false);

  const syncFromStorage = useCallback(() => {
    const origin =
      typeof window !== "undefined" && window.location.origin
        ? window.location.origin
        : FALLBACK_APP_URL;
    setDefaultUrl(origin);
    try {
      const saved = localStorage.getItem(APP_QR_STORAGE_KEY)?.trim() ?? "";
      if (saved && isValidHttpUrl(saved)) {
        setCustomUrl(saved);
        setUrlInput(saved);
      } else {
        setCustomUrl("");
        setUrlInput(origin);
      }
    } catch {
      setCustomUrl("");
      setUrlInput(origin);
    }
  }, []);

  useEffect(() => {
    syncFromStorage();
    const onSync = () => syncFromStorage();
    window.addEventListener(APP_QR_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.removeEventListener(APP_QR_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [syncFromStorage]);

  useEffect(() => {
    if (!printingPoster) return;
    document.documentElement.setAttribute("data-print-mode", "app-qr-poster");

    const cleanup = () => {
      document.documentElement.removeAttribute("data-print-mode");
      setPrintingPoster(false);
    };

    window.addEventListener("afterprint", cleanup);
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("afterprint", cleanup);
      document.documentElement.removeAttribute("data-print-mode");
    };
  }, [printingPoster]);

  const effectiveUrl = customUrl || defaultUrl;
  const displayUrl = effectiveUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "");

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError("");
    setUrlSaved(false);
    const trimmed = urlInput.trim().replace(/\/+$/, "");
    if (!trimmed) {
      try {
        localStorage.removeItem(APP_QR_STORAGE_KEY);
      } catch {}
      setCustomUrl("");
      setUrlInput(defaultUrl);
      setUrlSaved(true);
      window.dispatchEvent(new Event(APP_QR_EVENT));
      setTimeout(() => setUrlSaved(false), 2200);
      return;
    }
    if (!isValidHttpUrl(trimmed)) {
      setUrlError(t("appQrUrlInvalid"));
      return;
    }
    try {
      localStorage.setItem(APP_QR_STORAGE_KEY, trimmed);
    } catch {}
    setCustomUrl(trimmed);
    setUrlInput(trimmed);
    setUrlSaved(true);
    window.dispatchEvent(new Event(APP_QR_EVENT));
    setTimeout(() => setUrlSaved(false), 2200);
  };

  const handleResetUrl = () => {
    setUrlError("");
    try {
      localStorage.removeItem(APP_QR_STORAGE_KEY);
    } catch {}
    setCustomUrl("");
    setUrlInput(defaultUrl);
    setUrlSaved(true);
    window.dispatchEvent(new Event(APP_QR_EVENT));
    setTimeout(() => setUrlSaved(false), 2200);
  };

  const handleDownloadPng = async () => {
    const svg = svgRef.current;
    if (!svg || downloading) return;
    setDownloading(true);
    try {
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      clone.setAttribute("width", "540");
      clone.setAttribute("height", "540");
      const svgMarkup = new XMLSerializer().serializeToString(clone);
      const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = (err) => reject(err);
        el.src = svgUrl;
      });

      // Crisp 1000 x 1200 px printable poster PNG
      const width = 1000;
      const height = 1200;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        setDownloading(false);
        return;
      }

      // Warm cream card base
      ctx.fillStyle = "#F6F1E6";
      ctx.fillRect(0, 0, width, height);

      // Emerald outer frame & gold inner frame
      ctx.strokeStyle = "#134E3A";
      ctx.lineWidth = 14;
      ctx.strokeRect(26, 26, width - 52, height - 52);

      ctx.strokeStyle = "#D4AF37";
      ctx.lineWidth = 3;
      ctx.strokeRect(42, 42, width - 84, height - 84);

      // Top emerald banner block
      const headerX = 44;
      const headerY = 44;
      const headerW = width - 88;
      const headerH = 212;
      ctx.fillStyle = "#134E3A";
      ctx.fillRect(headerX, headerY, headerW, headerH);

      // Gold accent bottom rule on banner
      ctx.fillStyle = "#D4AF37";
      ctx.fillRect(headerX, headerY + headerH - 5, headerW, 5);

      // Library title & location in banner
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = isRtl ? "rtl" : "ltr";
      ctx.fillStyle = "#FFFFFF";
      ctx.font =
        lang === "en"
          ? "700 38px Inter, system-ui, sans-serif"
          : "700 40px 'Noto Naskh Arabic', 'IBM Plex Sans Arabic', sans-serif";
      const headerLines = wrapLines(ctx, t("appQrDigitalLibrary"), headerW - 80, 2);
      if (headerLines.length === 1) {
        ctx.fillText(headerLines[0], width / 2, headerY + 86);
      } else {
        ctx.fillText(headerLines[0], width / 2, headerY + 66);
        ctx.fillText(headerLines[1], width / 2, headerY + 118);
      }

      ctx.fillStyle = "#D4AF37";
      ctx.font =
        lang === "en"
          ? "600 22px Inter, system-ui, sans-serif"
          : "600 24px 'IBM Plex Sans Arabic', 'Noto Naskh Arabic', sans-serif";
      ctx.fillText(t("place"), width / 2, headerY + 168);

      // Pure white framed QR box
      const qrCardSize = 572;
      const qrCardX = (width - qrCardSize) / 2;
      const qrCardY = 304;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(qrCardX, qrCardY, qrCardSize, qrCardSize);
      ctx.strokeStyle = "#D4AF37";
      ctx.lineWidth = 3;
      ctx.strokeRect(qrCardX, qrCardY, qrCardSize, qrCardSize);

      const qrSize = 516;
      const qrX = (width - qrSize) / 2;
      const qrY = qrCardY + (qrCardSize - qrSize) / 2;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
      URL.revokeObjectURL(svgUrl);

      // Call-to-action text below QR
      ctx.direction = isRtl ? "rtl" : "ltr";
      ctx.fillStyle = "#134E3A";
      ctx.font =
        lang === "en"
          ? "700 34px Inter, system-ui, sans-serif"
          : "700 36px 'Noto Naskh Arabic', 'IBM Plex Sans Arabic', sans-serif";
      const ctaLines = wrapLines(ctx, t("appQrScanCta"), width - 150, 2);
      let textY = 944;
      for (const line of ctaLines) {
        ctx.fillText(line, width / 2, textY);
        textY += 46;
      }

      // Gold decorative divider above URL
      ctx.strokeStyle = "#D4AF37";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(width / 2 - 120, 1024);
      ctx.lineTo(width / 2 + 120, 1024);
      ctx.stroke();

      // URL pill-free cream-white frame at bottom
      const urlBoxW = width - 168;
      const urlBoxH = 66;
      const urlBoxX = (width - urlBoxW) / 2;
      const urlBoxY = 1054;
      ctx.fillStyle = "#FFFDF8";
      ctx.fillRect(urlBoxX, urlBoxY, urlBoxW, urlBoxH);
      ctx.strokeStyle = "#D4AF37";
      ctx.lineWidth = 2;
      ctx.strokeRect(urlBoxX, urlBoxY, urlBoxW, urlBoxH);

      ctx.direction = "ltr";
      ctx.fillStyle = "#134E3A";
      ctx.font = "600 24px Inter, system-ui, sans-serif";
      const truncatedUrl =
        effectiveUrl.length > 52 ? `${effectiveUrl.slice(0, 49)}…` : effectiveUrl;
      ctx.fillText(truncatedUrl, width / 2, urlBoxY + urlBoxH / 2 + 1);

      const filename = "darul-uloom-haqqania-library-qr.png";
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

  const qrSize = compact ? 176 : 204;

  return (
    <>
      <div className="overflow-hidden rounded-2xl border-2 border-[#134E3A]/85 bg-[#F6F1E6] shadow-sm">
        {/* Emerald & Gold Institutional Header */}
        <div className="border-b-2 border-[#D4AF37] bg-[#134E3A] px-5 py-4 text-center text-white">
          <h3 className="naskh text-lg font-bold leading-snug text-white sm:text-xl">
            {t("appQrDigitalLibrary")}
          </h3>
          <p className="mt-0.5 text-xs font-medium tracking-wide text-[#D4AF37]">
            {t("place")}
          </p>
        </div>

        {/* Body with QR Code + CTA + Actions */}
        <div className="flex flex-col items-center px-5 py-6 text-center">
          <div className="rounded-xl border-2 border-[#D4AF37]/80 bg-white p-3 shadow-xs">
            <QRCodeSVG
              ref={svgRef}
              value={effectiveUrl}
              size={qrSize}
              level="H"
              fgColor="#134E3A"
              bgColor="#FFFFFF"
              includeMargin
            />
          </div>

          <p className="mt-4 text-base font-bold text-[#134E3A]">
            {t("appQrScanCta")}
          </p>

          <p
            dir="ltr"
            className="latin mt-2 max-w-full truncate rounded-lg border border-[#D4AF37]/60 bg-[#FFFDF8] px-3 py-1.5 text-xs font-semibold text-[#134E3A] select-all"
            title={effectiveUrl}
          >
            {displayUrl}
          </p>

          {/* Optional Custom URL Override (Admin only) */}
          {allowUrlEdit && (
            <form
              onSubmit={handleSaveUrl}
              className="mt-4 w-full rounded-xl border border-line bg-[#FFFDF8] p-3 text-start"
            >
              <label htmlFor="app-qr-custom-url" className="block text-xs font-semibold text-green-900">
                {t("appQrCustomUrlLabel")}
                <input
                  id="app-qr-custom-url"
                  name="app-qr-custom-url"
                  type="url"
                  dir="ltr"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    if (urlError) setUrlError("");
                  }}
                  placeholder={defaultUrl}
                  className="latin mt-1.5 w-full rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink"
                />
              </label>
              {urlError && <p className="mt-1.5 text-xs text-no">{urlError}</p>}
              {urlSaved && !urlError && (
                <p className="mt-1.5 text-xs font-semibold text-ok">{t("appQrUrlSaved")}</p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="rounded-lg bg-[#134E3A] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-green-900"
                >
                  {t("save")}
                </button>
                {customUrl && (
                  <button
                    type="button"
                    onClick={handleResetUrl}
                    className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-gold-soft/50"
                  >
                    {t("appQrResetUrl")}
                  </button>
                )}
              </div>
            </form>
          )}

          {/* One-click Download PNG & Print Standee buttons */}
          <div className="mt-5 flex w-full flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#134E3A] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-green-900 disabled:opacity-60 sm:text-sm"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2"
                />
              </svg>
              <span>{t("downloadQr")}</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintingPoster(true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#134E3A] bg-[#FFFDF8] px-4 py-2.5 text-xs font-semibold text-[#134E3A] transition hover:bg-gold-soft/60 sm:text-sm"
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 9V4h12v5M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v6H6v-6z"
                />
              </svg>
              <span>{t("appQrPrintPoster")}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated A4/A5 Print Standee Poster Portal (hidden on screen, isolated on print) */}
      {printingPoster &&
        typeof document !== "undefined" &&
        createPortal(
          <div id="app-qr-print-poster" className="hidden">
            <div className="mx-auto w-full max-w-[148mm] overflow-hidden rounded-2xl border-[4px] border-[#134E3A] bg-[#F6F1E6] p-3">
              <div className="overflow-hidden rounded-xl border-2 border-[#D4AF37] bg-[#F6F1E6]">
                <div className="border-b-[3px] border-[#D4AF37] bg-[#134E3A] px-6 py-6 text-center text-white">
                  <h1 className="naskh text-2xl font-bold leading-snug text-white">
                    {t("appQrDigitalLibrary")}
                  </h1>
                  <p className="mt-1 text-sm font-semibold text-[#D4AF37]">
                    {t("place")}
                  </p>
                </div>

                <div className="flex flex-col items-center px-6 py-8 text-center">
                  <div className="rounded-xl border-2 border-[#D4AF37] bg-white p-4">
                    <QRCodeSVG
                      value={effectiveUrl}
                      size={280}
                      level="H"
                      fgColor="#134E3A"
                      bgColor="#FFFFFF"
                      includeMargin
                    />
                  </div>

                  <p className="mt-6 text-xl font-bold text-[#134E3A]">
                    {t("appQrScanCta")}
                  </p>
                  <p className="mt-2 max-w-sm text-sm text-muted">
                    {t("appQrMobileDesc")}
                  </p>

                  <div className="my-5 h-0.5 w-28 bg-[#D4AF37]" />

                  <p
                    dir="ltr"
                    className="latin rounded-lg border border-[#D4AF37] bg-[#FFFDF8] px-5 py-2 text-sm font-bold text-[#134E3A]"
                  >
                    {effectiveUrl}
                  </p>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
