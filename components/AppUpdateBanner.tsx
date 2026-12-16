"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes

export default function AppUpdateBanner() {
  const { t } = useI18n();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    // In development mode, unregister any previously installed SW and clear old caches
    // so Next.js dev chunks are never served stale (preventing hydration mismatches).
    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {});
      if ("caches" in window) {
        caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((k) => k.startsWith("haqqania-"))
                .map((k) => caches.delete(k))
            )
          )
          .catch(() => {});
      }
      return;
    }

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let activeReg: ServiceWorkerRegistration | null = null;

    const markUpdateReady = (worker: ServiceWorker | null) => {
      if (cancelled || !worker) return;
      waitingWorkerRef.current = worker;
      setDismissed(false);
      setUpdateAvailable(true);
    };

    const trackInstalling = (reg: ServiceWorkerRegistration) => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed" && navigator.serviceWorker.controller) {
          markUpdateReady(reg.waiting ?? installing);
        }
      });
    };

    const onUpdateFound = () => {
      if (activeReg) trackInstalling(activeReg);
    };

    const checkForUpdate = () => {
      if (!activeReg) return;
      activeReg.update().catch(() => {});
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        checkForUpdate();
      }
    };

    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const registerServiceWorker = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (cancelled) return;

        activeReg = reg;
        registrationRef.current = reg;

        // If an updated SW is already waiting when the page loads
        if (reg.waiting && navigator.serviceWorker.controller) {
          markUpdateReady(reg.waiting);
        }

        // If an update is currently installing on load
        if (reg.installing) {
          trackInstalling(reg);
        }

        reg.addEventListener("updatefound", onUpdateFound);

        // Immediately check for updates on load, on tab visibility change, and every 15 minutes
        checkForUpdate();
        document.addEventListener("visibilitychange", onVisibilityChange);
        intervalId = setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL_MS);
      } catch {
        // Ignore registration errors in restricted previews or private browsing
      }
    };

    const onLoad = () => {
      registerServiceWorker();
    };

    if (document.readyState === "complete") {
      registerServiceWorker();
    } else {
      window.addEventListener("load", onLoad, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("load", onLoad);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      if (activeReg) {
        activeReg.removeEventListener("updatefound", onUpdateFound);
      }
      if (intervalId) {
        clearInterval(intervalId);
      }
    };
  }, []);

  const handleUpdateNow = () => {
    if (updating) return;
    setUpdating(true);

    const waiting = registrationRef.current?.waiting ?? waitingWorkerRef.current;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
      // Safety fallback in case controllerchange does not fire promptly
      setTimeout(() => {
        if (!reloadingRef.current) {
          reloadingRef.current = true;
          window.location.reload();
        }
      }, 2500);
    } else {
      reloadingRef.current = true;
      window.location.reload();
    }
  };

  if (!updateAvailable || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-4 z-50 mx-auto max-w-lg print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4AF37] bg-[#134E3A] px-4 py-3 text-[#FDFBF7] shadow-xl">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/60 bg-[#0F3D2E] text-[#D4AF37]">
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h5M20 20v-5h-5M5.64 18.36A9 9 0 0020 12M18.36 5.64A9 9 0 004 12"
              />
            </svg>
          </span>
          <p className="text-xs font-semibold leading-snug sm:text-sm">
            {t("updateAvailableMsg")}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={updating}
            onClick={handleUpdateNow}
            className="rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0F3D2E] transition hover:brightness-105 disabled:opacity-70 sm:text-sm"
          >
            {updating ? t("updatingApp") : t("updateNowBtn")}
          </button>
          <button
            type="button"
            disabled={updating}
            onClick={() => setDismissed(true)}
            aria-label={t("dismiss")}
            title={t("dismiss")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-base text-white/80 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
          >
            ×
          </button>
        </div>
      </div>
    </div>
  );
}
