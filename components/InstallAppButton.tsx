"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

const APK_DOWNLOAD_URL =
  "https://github.com/Ovix118/Haqqania-Library/releases/download/v1.0.0/Haqqania.Library.apk";
const APK_FILENAME = "Haqqania.Library.apk";

export default function InstallAppButton() {
  const { t } = useI18n();
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia("(display-mode: standalone)");
    const checkStandalone = () =>
      mediaQuery.matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsStandalone(checkStandalone());

    const onChange = () => setIsStandalone(checkStandalone());
    mediaQuery.addEventListener?.("change", onChange);
    return () => {
      mediaQuery.removeEventListener?.("change", onChange);
    };
  }, []);

  if (isStandalone) return null;

  return (
    <div className="flex w-full justify-center border-t border-line/70 pt-3 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
      <div className="inline-flex flex-col items-center">
        <a
          href={APK_DOWNLOAD_URL}
          download={APK_FILENAME}
          className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-[#D4AF37]/85 bg-[#134E3A] px-3.5 py-2 text-xs font-semibold text-[#FDFBF7] shadow-xs transition hover:bg-[#0F3D2E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
        >
          {/* Crisp Download Icon */}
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
              d="M12 3v11m0 0l-3.5-3.5M12 14l3.5-3.5M5 17v1.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V17"
            />
          </svg>
          <span>{t("downloadAndroidApk")}</span>
        </a>
        <span
          dir="ltr"
          className="latin mt-1 text-[10px] font-medium tracking-wide text-muted"
        >
          {t("downloadAndroidApkSub")}
        </span>
      </div>
    </div>
  );
}
