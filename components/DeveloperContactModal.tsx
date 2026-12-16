"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/lib/i18n";

const DEVELOPER_AVATAR_SRC = "/images/awais.jpg";
const WHATSAPP_HREF =
  "https://wa.me/923705251550?text=Assalam-o-Alaikum%20Awais%20Ahmad%2C%20I%20saw%20the%20Haqqania%20Library%20app%20and%20would%20like%20to%20discuss%20a%20website%20or%20app.";
const EMAIL_ADDRESS = "awaisbsns1815@gmail.com";
const MAILTO_HREF = `mailto:${EMAIL_ADDRESS}?subject=App%20%2F%20Website%20Development%20Inquiry`;

export default function DeveloperContactModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!open || typeof document === "undefined") return null;

  const handleCopyEmail = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(EMAIL_ADDRESS);
      } else {
        const ta = document.createElement("textarea");
        ta.value = EMAIL_ADDRESS;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const nameFontCls = lang === "ur" ? "nastaliq" : lang === "ar" ? "arabic" : "latin";
  const introTextCls =
    lang === "ur"
      ? "naskh text-[16px] leading-[2.05] text-[#1D2A24] sm:text-[17px]"
      : lang === "ar"
        ? "arabic text-[15.5px] leading-[1.95] text-[#1D2A24] sm:text-base"
        : "latin text-[15px] leading-[1.75] text-[#1D2A24] sm:text-base";
  const monogram = lang === "en" ? "AA" : "ا ا";

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="developer-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px] print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#D4AF37]/70 bg-[#FDFBF7] shadow-2xl"
      >
        {/* Slim Top Institutional Emerald Bar */}
        <div className="flex items-center justify-end bg-gradient-to-b from-[#134E3A] to-[#0F3D2E] px-4 py-2.5">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/25 bg-white/10 text-base text-white/90 transition hover:bg-white/20"
          >
            ×
          </button>
        </div>

        <div className="px-5 pb-6 pt-6 sm:px-7 sm:pb-7">
          {/* Primary Section — Centered Unclipped Profile Photo, Name, Origin & Introduction */}
          <div className="relative z-20 flex flex-col items-center text-center">
            {imgError ? (
              <div
                aria-hidden="true"
                className="grid h-28 w-28 place-items-center rounded-full border-4 border-[#FAF6EE] bg-[#134E3A] text-2xl font-bold tracking-wider text-[#D4AF37] shadow-lg ring-2 ring-[#D4AF37]"
              >
                {monogram}
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={DEVELOPER_AVATAR_SRC}
                alt={t("devModalName")}
                onError={() => setImgError(true)}
                className="h-28 w-28 rounded-full border-4 border-[#FAF6EE] bg-[#FAF6EE] object-cover object-top shadow-lg ring-2 ring-[#D4AF37]"
              />
            )}

            <h2
              id="developer-modal-title"
              className={`${nameFontCls} mt-3 text-xl font-bold text-[#134E3A] sm:text-2xl`}
              style={{ lineHeight: lang === "ur" ? 1.8 : 1.3 }}
            >
              {t("devModalName")}
            </h2>
            <p className="mt-0.5 flex items-center justify-center gap-1.5 text-xs font-medium text-[#5E6B63] sm:text-sm">
              <svg
                className="h-3.5 w-3.5 shrink-0 text-[#B2873A]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 21s-6-5.3-6-10a6 6 0 1112 0c0 4.7-6 10-6 10z"
                />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
              <span>{t("devModalOrigin")}</span>
            </p>
          </div>

          {/* Prominent Standalone Introduction Card */}
          <div className="mt-5 rounded-xl border border-[#D4AF37]/45 bg-[#F6F1E6]/75 px-5 py-5 sm:px-6 sm:py-6">
            <div aria-hidden="true" className="mb-3.5 h-0.5 w-12 rounded-full bg-[#D4AF37]" />
            <p className={introTextCls}>{t("devModalIntro")}</p>
          </div>

          {/* Separated Lower Section — Contact & Custom Development */}
          <div className="mt-6 border-t border-[#134E3A]/15 pt-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#9A742E]">
              {t("devModalContactHeading")}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4E5E56] sm:text-sm">
              {t("devModalContactLead")}
            </p>

            <div className="mt-4 space-y-2.5">
              {/* 1. WhatsApp Direct Link */}
              <a
                href={WHATSAPP_HREF}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#134E3A] bg-[#134E3A] px-4 py-3 text-white transition hover:bg-[#0F3D2E]"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold sm:text-sm">
                  <svg
                    className="h-4 w-4 shrink-0 text-[#D4AF37]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 11.5a8.5 8.5 0 01-12.5 7.5L3 20.5l1.6-5.2A8.5 8.5 0 1121 11.5z"
                    />
                  </svg>
                  <span>{t("devModalWhatsapp")}</span>
                </span>
                <span className="latin text-xs font-bold tracking-wide text-[#F1E4C4] sm:text-sm" dir="ltr">
                  +92 370 5251550
                </span>
              </a>

              {/* 2. Gmail Direct Link + 1-Click Copy Button */}
              <div className="flex items-stretch gap-2">
                <a
                  href={MAILTO_HREF}
                  className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-[#134E3A]/30 bg-white px-3.5 py-2.5 text-[#134E3A] transition hover:border-[#134E3A] hover:bg-[#F6F1E6]/60"
                >
                  <span className="flex shrink-0 items-center gap-2 text-xs font-semibold sm:text-sm">
                    <svg
                      className="h-4 w-4 shrink-0 text-[#9A742E]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <rect x="3" y="5" width="18" height="14" rx="2" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="m3 7 9 6 9-6" />
                    </svg>
                    <span>{t("devModalGmail")}</span>
                  </span>
                  <span className="latin truncate text-xs font-semibold text-[#1D2A24]" dir="ltr">
                    {EMAIL_ADDRESS}
                  </span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyEmail}
                  aria-label={t("devModalCopyEmail")}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                    copied
                      ? "border-[#134E3A] bg-[#134E3A] text-white"
                      : "border-[#D4AF37] bg-[#F6F1E6] text-[#134E3A] hover:bg-[#D4AF37]/25"
                  }`}
                >
                  <svg
                    className="h-3.5 w-3.5 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    {copied ? (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    ) : (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                      />
                    )}
                  </svg>
                  <span>{copied ? t("devModalCopiedEmail") : t("devModalCopyEmail")}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
