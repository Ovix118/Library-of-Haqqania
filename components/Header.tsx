"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import LanguageMenu from "./LanguageMenu";

export default function Header() {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const isAbout = pathname?.startsWith("/about");
  const isDonate = pathname?.startsWith("/donate");
  return (
    <header className="pattern text-white print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="hidden h-10 w-10 shrink-0 min-[380px]:grid place-items-center rounded-full border border-gold/60 bg-green-800 text-gold">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5c-.8 0-1.5-.7-1.5-1.5v-13ZM20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5v-13Z"/></svg>
          </span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="nastaliq block truncate text-[16px] font-bold sm:text-xl" style={{ lineHeight: lang === "ur" ? 1.75 : lang === "ar" ? 1.45 : 1.25 }}>{t("shortBrand")}</span>
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] leading-5 text-gold-soft/85">
              <span>{t("library")}</span><span aria-hidden>·</span><span>{t("place")}</span>
            </span>
          </span>
        </Link>
        <nav className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2.5">
          <Link
            href="/about/"
            aria-current={isAbout ? "page" : undefined}
            className={`whitespace-nowrap px-1.5 py-1.5 text-xs sm:px-2 sm:text-sm transition-colors ${isAbout ? "text-gold-soft underline decoration-gold underline-offset-4" : "text-white/90 hover:text-gold-soft hover:underline underline-offset-4"}`}
          >
            {t("aboutNav")}
          </Link>
          <Link
            href="/donate/"
            aria-current={isDonate ? "page" : undefined}
            className={`whitespace-nowrap px-1.5 py-1.5 text-xs sm:px-2 sm:text-sm transition-colors ${isDonate ? "text-gold-soft underline decoration-gold underline-offset-4" : "text-white/90 hover:text-gold-soft hover:underline underline-offset-4"}`}
          >
            {t("donateNav")}
          </Link>
          <Link href="/admin/" className="whitespace-nowrap rounded-full border border-white/25 px-2.5 py-1.5 text-xs hover:bg-white/10">{t("admin")}</Link>
          <LanguageMenu />
        </nav>
      </div>
    </header>
  );
}
