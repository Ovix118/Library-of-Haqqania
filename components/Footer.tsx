"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import AppQRModal from "./AppQRModal";
import InstallAppButton from "./InstallAppButton";
import DeveloperContactModal from "./DeveloperContactModal";

export default function Footer() {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [qrOpen, setQrOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const nameFontCls = lang === "ar" ? "arabic" : lang === "ur" ? "naskh" : "latin";

  return (
    <>
      <footer className="mt-auto border-t border-line bg-card/85 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-sm">
          <div className="min-w-0">
            <p className="naskh font-bold text-green-900">{t("brand")}</p>
            <p className="text-xs text-muted">
              {t("place")} · {t("footer")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-green-800">
            <Link href="/" className="hover:underline underline-offset-4">
              {t("catalogueNav")}
            </Link>
            <Link href="/about/" className="hover:underline underline-offset-4">
              {t("aboutNav")}
            </Link>
            <Link href="/donate/" className="hover:underline underline-offset-4">
              {t("donateNav")}
            </Link>
            {isHome && (
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/80 bg-gold-soft/45 px-3 py-1.5 text-xs font-semibold text-[#134E3A] transition hover:bg-gold-soft"
              >
                <svg
                  className="h-3.5 w-3.5 shrink-0 text-[#134E3A]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 3h3m3 0h-3m0-3v6"
                  />
                </svg>
                <span>{t("appQrBtn")}</span>
              </button>
            )}
          </div>

          {isHome && <InstallAppButton />}
        </div>

        <div className="border-t border-line/80 bg-paper/60">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-3.5 text-center sm:flex-row sm:text-start">
            <p className="text-xs text-muted">{t("footerCopyright")}</p>
            <p className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 text-xs text-muted sm:justify-end">
              <span>{t("devCreditLabel")}</span>
              <button
                type="button"
                onClick={() => setDevOpen(true)}
                className={`${nameFontCls} cursor-pointer whitespace-nowrap rounded px-1 py-0.5 text-sm font-bold tracking-wide text-[#134E3A] underline decoration-[#D4AF37]/80 decoration-2 underline-offset-4 transition hover:bg-gold-soft/40 hover:text-green-900 focus:outline-none focus:ring-2 focus:ring-[#D4AF37]`}
              >
                {t("devCreditName")}
              </button>
            </p>
          </div>
        </div>
      </footer>

      {isHome && <AppQRModal open={qrOpen} onClose={() => setQrOpen(false)} />}
      <DeveloperContactModal open={devOpen} onClose={() => setDevOpen(false)} />
    </>
  );
}
