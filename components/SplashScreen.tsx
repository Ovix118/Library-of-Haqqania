"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

const SPLASH_SESSION_KEY = "haqqania_splash_shown";
const SPLASH_HOLD_MS = 1100;
const SPLASH_FADE_MS = 400;

type SplashPhase = "idle" | "entering" | "visible" | "fading" | "done";

export default function SplashScreen() {
  const { t, lang } = useI18n();
  const [phase, setPhase] = useState<SplashPhase>("idle");
  const triggeredRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!triggeredRef.current) {
      let alreadyShown = false;
      try {
        alreadyShown = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "true";
      } catch {
        alreadyShown = false;
      }
      if (alreadyShown) {
        setPhase("done");
        return;
      }
      triggeredRef.current = true;
      try {
        window.sessionStorage.setItem(SPLASH_SESSION_KEY, "true");
      } catch {
        // Ignore storage restrictions in private browsing
      }
    }

    const prefersReducedMotion =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    setPhase(prefersReducedMotion ? "visible" : "entering");

    let raf1 = 0;
    let raf2 = 0;
    if (!prefersReducedMotion) {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setPhase("visible");
        });
      });
    }

    const fadeTimer = window.setTimeout(() => {
      setPhase("fading");
    }, SPLASH_HOLD_MS);

    const unmountTimer = window.setTimeout(() => {
      setPhase("done");
    }, SPLASH_HOLD_MS + SPLASH_FADE_MS);

    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, []);

  if (phase === "idle" || phase === "done") return null;

  const isVisible = phase === "visible" || phase === "fading";
  const isFading = phase === "fading";
  const titleFontCls = lang === "ar" ? "arabic" : lang === "ur" ? "naskh" : "latin";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t("splashAriaLabel")}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0F172A] px-6 text-center transition-opacity duration-[400ms] ease-out print:hidden ${
        isFading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle emerald & gold radial backdrop aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(19,78,58,0.42)_0%,rgba(15,23,42,0.94)_58%,#0F172A_100%)]"
      />

      <div className="relative z-10 flex flex-col items-center">
        {/* Centered Haqqania Library emblem with glowing emerald/gold ring */}
        <div
          className={`relative flex items-center justify-center transition-all duration-500 ease-out motion-reduce:transition-opacity ${
            isVisible
              ? "scale-100 opacity-100"
              : "scale-95 opacity-0 motion-reduce:scale-100"
          }`}
        >
          {/* Ambient pulsing emerald & gold halo */}
          <div
            aria-hidden="true"
            className="splash-pulse-ring pointer-events-none absolute -inset-4 rounded-full border border-[#D4AF37]/30 bg-[#134E3A]/30 shadow-[0_0_52px_rgba(19,78,58,0.7),0_0_24px_rgba(212,175,55,0.22)]"
          />

          {/* Crisp outer gold hairline ring */}
          <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#D4AF37]/80 bg-[#134E3A] p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.45)] ring-4 ring-[#134E3A]/55 sm:h-32 sm:w-32">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 512 512"
              className="h-full w-full rounded-full"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="splashBgGlow" cx="50%" cy="32%" r="70%">
                  <stop offset="0%" stopColor="#196149" />
                  <stop offset="100%" stopColor="#134E3A" />
                </radialGradient>
                <linearGradient id="splashGoldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#E7C869" />
                  <stop offset="50%" stopColor="#D4AF37" />
                  <stop offset="100%" stopColor="#B58E26" />
                </linearGradient>
              </defs>

              <circle cx="256" cy="256" r="256" fill="url(#splashBgGlow)" />

              {/* Pointed Islamic Arch (Mihrab) */}
              <path
                d="M 116 420 L 116 236 C 116 156, 178 106, 256 72 C 334 106, 396 156, 396 236 L 396 420 Z"
                fill="#0D3B2C"
                fillOpacity="0.48"
                stroke="url(#splashGoldGrad)"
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

              {/* Geometric 8-point star above open book */}
              <g transform="translate(256 168)" fill="#D4AF37">
                <rect x="-15" y="-15" width="30" height="30" rx="2" />
                <rect x="-15" y="-15" width="30" height="30" rx="2" transform="rotate(45)" />
                <circle r="7" fill="#134E3A" />
              </g>

              {/* Open Book (Kitab) inside archway */}
              <g
                stroke="url(#splashGoldGrad)"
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

              {/* Subtle text lines on open book pages */}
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

              {/* Book cradle / Rehal accent base */}
              <path
                d="M 148 370 Q 256 392 364 370"
                fill="none"
                stroke="url(#splashGoldGrad)"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <circle cx="256" cy="398" r="5.5" fill="#D4AF37" />
            </svg>
          </div>
        </div>

        {/* Library title + golden shimmer divider */}
        <div
          className={`mt-7 flex flex-col items-center transition-all delay-150 duration-500 ease-out motion-reduce:delay-0 motion-reduce:transition-opacity ${
            isVisible
              ? "translate-y-0 opacity-100"
              : "translate-y-1.5 opacity-0 motion-reduce:translate-y-0"
          }`}
        >
          <p
            className={`${titleFontCls} text-xl font-bold tracking-wide text-[#FDFBF7] sm:text-2xl`}
          >
            {t("splashTitle")}
          </p>

          {/* Subtle golden shimmer divider line */}
          <div
            aria-hidden="true"
            className="splash-shimmer-line mt-3.5 h-[2px] w-44 rounded-full sm:w-56"
          />

          <p className="mt-2.5 text-xs font-medium tracking-wider text-[#E7C869]/80 sm:text-sm">
            {t("place")}
          </p>
        </div>
      </div>
    </div>
  );
}
