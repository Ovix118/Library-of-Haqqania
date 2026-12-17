"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

const ENTER_HOLD_MS = 3750;
const FADE_OUT_MS = 750; // Total duration: 3750 + 750 = 4500ms (4.5s)

type SplashPhase = "entering" | "holding" | "fading" | "done";

export default function OpeningSplash() {
  const { t, lang, isRtl } = useI18n();
  const [phase, setPhase] = useState<SplashPhase>("entering");
  const fadeStartedRef = useRef(false);
  const holdTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);

  const startFadeOut = useCallback(() => {
    if (fadeStartedRef.current) return;
    fadeStartedRef.current = true;

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    setPhase("fading");

    unmountTimerRef.current = window.setTimeout(() => {
      setPhase("done");
    }, FADE_OUT_MS);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    let raf1 = 0;
    let raf2 = 0;

    if (prefersReducedMotion) {
      setPhase("holding");
    } else {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (!fadeStartedRef.current) {
            setPhase("holding");
          }
        });
      });
    }

    holdTimerRef.current = window.setTimeout(() => {
      startFadeOut();
    }, ENTER_HOLD_MS);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        startFadeOut();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (unmountTimerRef.current !== null) window.clearTimeout(unmountTimerRef.current);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [startFadeOut]);

  if (phase === "done") return null;

  const isEntering = phase === "entering";
  const isFading = phase === "fading";
  const isHolding = phase === "holding";

  const titleFontCls =
    lang === "ur" ? "nastaliq" : lang === "ar" ? "arabic" : "latin";
  const titleLineHeight = lang === "ur" ? 1.85 : lang === "ar" ? 1.45 : 1.2;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t("splashAriaLabel")}
      dir={isRtl ? "rtl" : "ltr"}
      onClick={startFadeOut}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0D3B2C] px-6 text-center transition-opacity duration-700 ease-out print:hidden ${
        isFading
          ? "pointer-events-none opacity-0"
          : "cursor-pointer opacity-100"
      }`}
    >
      {/* Emerald & gold ambient backdrop glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(26,106,79,0.52)_0%,rgba(13,59,44,0.96)_58%,#08251B_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "radial-gradient(circle at 25% 25%, rgba(212,175,55,0.22) 0 1.5px, transparent 2.5px), radial-gradient(circle at 75% 75%, rgba(212,175,55,0.22) 0 1.5px, transparent 2.5px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Animated content container */}
      <div
        className={`relative z-10 flex max-w-xl flex-col items-center transition-all ease-out motion-reduce:transform-none ${
          isFading
            ? "duration-700 -translate-y-3 scale-[1.03] opacity-0"
            : isHolding
              ? "duration-[1100ms] translate-y-0 scale-100 opacity-100"
              : "duration-[1100ms] translate-y-3 scale-95 opacity-0"
        }`}
      >
        {/* Library emblem / Mihrab & open book crest */}
        <div className="relative flex items-center justify-center">
          <div
            aria-hidden="true"
            className="splash-pulse-ring pointer-events-none absolute -inset-4 rounded-full border border-[#D4AF37]/35 bg-[#12513C]/35 shadow-[0_0_54px_rgba(18,81,60,0.75),0_0_26px_rgba(212,175,55,0.24)]"
          />

          <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#D4AF37]/85 bg-[#134E3A] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.42)] ring-4 ring-[#134E3A]/60 sm:h-32 sm:w-32">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 512 512"
              className="h-full w-full rounded-full"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="openingSplashBg" cx="50%" cy="32%" r="70%">
                  <stop offset="0%" stopColor="#196149" />
                  <stop offset="100%" stopColor="#134E3A" />
                </radialGradient>
                <linearGradient id="openingSplashGold" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#F1E4C4" />
                  <stop offset="50%" stopColor="#D4AF37" />
                  <stop offset="100%" stopColor="#B2873A" />
                </linearGradient>
              </defs>

              <circle cx="256" cy="256" r="256" fill="url(#openingSplashBg)" />

              {/* Pointed Islamic Arch (Mihrab) */}
              <path
                d="M 116 420 L 116 236 C 116 156, 178 106, 256 72 C 334 106, 396 156, 396 236 L 396 420 Z"
                fill="#0D3B2C"
                fillOpacity="0.48"
                stroke="url(#openingSplashGold)"
                strokeWidth="11"
                strokeLinejoin="round"
              />

              {/* Inner hairline arch */}
              <path
                d="M 136 404 L 136 240 C 136 172, 188 128, 256 98 C 324 128, 376 172, 376 240 L 376 404"
                fill="none"
                stroke="#D4AF37"
                strokeOpacity="0.55"
                strokeWidth="3.5"
                strokeLinecap="round"
              />

              {/* Geometric 8-point star */}
              <g transform="translate(256 168)" fill="#D4AF37">
                <rect x="-15" y="-15" width="30" height="30" rx="2" />
                <rect x="-15" y="-15" width="30" height="30" rx="2" transform="rotate(45)" />
                <circle r="7" fill="#134E3A" />
              </g>

              {/* Open Book inside archway */}
              <g
                stroke="url(#openingSplashGold)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d="M 256 248 C 228 232, 186 228, 156 238 L 156 346 C 186 336, 228 340, 256 358 Z"
                  fill="#FDFBF7"
                  fillOpacity="0.12"
                />
                <path
                  d="M 256 248 C 284 232, 326 228, 356 238 L 356 346 C 326 336, 284 340, 256 358 Z"
                  fill="#FDFBF7"
                  fillOpacity="0.12"
                />
              </g>

              {/* Subtle lines on open book pages */}
              <g
                stroke="#D4AF37"
                strokeOpacity="0.72"
                strokeWidth="4.5"
                strokeLinecap="round"
              >
                <path d="M 178 266 C 198 261, 218 263, 236 271" fill="none" />
                <path d="M 178 292 C 198 287, 218 289, 236 297" fill="none" />
                <path d="M 178 318 C 198 313, 218 315, 236 323" fill="none" />
                <path d="M 334 266 C 314 261, 294 263, 276 271" fill="none" />
                <path d="M 334 292 C 314 287, 294 289, 276 297" fill="none" />
                <path d="M 334 318 C 314 313, 294 315, 276 323" fill="none" />
              </g>

              {/* Rehal cradle base */}
              <path
                d="M 148 370 Q 256 392 364 370"
                fill="none"
                stroke="url(#openingSplashGold)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <circle cx="256" cy="398" r="5.5" fill="#D4AF37" />
            </svg>
          </div>
        </div>

        {/* Main Library Name */}
        <h1
          className={`${titleFontCls} mt-7 text-3xl font-bold text-[#FDFBF7] drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)] transition-all delay-150 duration-[1000ms] ease-out motion-reduce:transform-none motion-reduce:delay-0 sm:text-4xl md:text-5xl ${
            isEntering ? "translate-y-2 opacity-0" : "translate-y-0 opacity-100"
          }`}
          style={{ lineHeight: titleLineHeight }}
        >
          {t("shortBrand")}
        </h1>

        {/* Gold / Emerald Shimmer Accent Line */}
        <div
          aria-hidden="true"
          className={`splash-shimmer-line mt-4 h-[2px] rounded-full transition-all delay-300 duration-700 ease-out motion-reduce:delay-0 ${
            isEntering ? "w-12 opacity-0" : "w-48 opacity-100 sm:w-64"
          }`}
        />

        {/* Subtitle */}
        <p
          className={`mt-3.5 flex items-center gap-2 text-sm font-semibold text-[#F1E4C4]/90 transition-all delay-500 duration-700 ease-out motion-reduce:transform-none motion-reduce:delay-0 sm:text-base ${
            isEntering ? "translate-y-1.5 opacity-0" : "translate-y-0 opacity-100"
          }`}
        >
          <span>{t("library")}</span>
          <span aria-hidden="true" className="text-[#D4AF37]">•</span>
          <span>{t("place")}</span>
        </p>
      </div>
    </div>
  );
}
