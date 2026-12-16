"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_KEY = "haqqania_pwa_install_dismissed";

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isAppleMobile =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
    setIsIOS(isAppleMobile);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export default function PWAInstallButton() {
  const { t } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowIOSGuide(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showIOSGuide]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  if (isInstalled || dismissed) return null;
  if (!isInstallable && !isIOS) return null;

  return (
    <>
      <div className="inline-flex items-center overflow-hidden rounded-lg border border-[#134E3A] bg-[#134E3A] text-white shadow-xs">
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              install();
            } else {
              setShowIOSGuide(true);
            }
          }}
          title={isIOS && !isInstallable ? t("installIosHint") : t("installApp")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-900"
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]"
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
          <span>{t("installApp")}</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label={t("dismiss")}
          title={t("dismiss")}
          className="border-white/20 px-2 py-1.5 text-xs text-white/75 transition hover:bg-green-900 hover:text-white ltr:border-l rtl:border-r"
        >
          ×
        </button>
      </div>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("installIosTitle")}
          onClick={() => setShowIOSGuide(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px] print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-line bg-card p-5 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h3 className="text-base font-bold text-green-900">{t("installIosTitle")}</h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t("close")}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-paper text-base text-muted hover:text-ink"
              >
                ×
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-ink">
              <div className="flex items-start gap-2.5">
                <span className="latin mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-bold text-[#134E3A]">
                  1
                </span>
                <p className="leading-relaxed">{t("installIosStep1")}</p>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="latin mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-bold text-[#134E3A]">
                  2
                </span>
                <p className="leading-relaxed">{t("installIosStep2")}</p>
              </div>
            </div>

            <p className="mt-4 rounded-lg border border-[#D4AF37]/50 bg-gold-soft/40 px-3 py-2 text-center text-xs font-semibold text-[#134E3A]">
              {t("installIosHint")}
            </p>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-lg bg-[#134E3A] py-2.5 text-sm font-semibold text-white transition hover:bg-green-900"
            >
              {t("close")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineNotice() {
  const { t } = useI18n();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  if (online) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 z-40 rounded-lg border border-[#D4AF37] bg-[#134E3A] px-3.5 py-2 text-xs font-semibold text-white shadow-lg ltr:left-4 rtl:right-4 print:hidden"
    >
      {t("offlineNotice")}
    </div>
  );
}
