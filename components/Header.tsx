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
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-3 lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="order-1 flex min-w-0 items-center gap-3 justify-self-start">
          <span aria-hidden className="hidden h-10 w-10 shrink-0 min-[380px]:grid place-items-center rounded-full border border-gold/60 bg-green-800 text-gold">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5c-.8 0-1.5-.7-1.5-1.5v-13ZM20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5v-13Z"/></svg>
          </span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold text-gold-soft sm:text-base md:text-lg">
            <span>{t("library")}</span>
            <span aria-hidden>·</span>
            <span>{t("place")}</span>
          </span>
        </Link>

        <Link
          href="/"
          className="order-3 col-span-2 justify-self-center text-center lg:order-2 lg:col-span-1"
        >
          <span
            className="nastaliq block text-center text-2xl font-bold text-white sm:text-3xl md:text-4xl"
            style={{ lineHeight: lang === "ur" ? 1.75 : lang === "ar" ? 1.4 : 1.2 }}
          >
            {t("shortBrand")}
          </span>
        </Link>

        <nav className="order-2 flex shrink-0 flex-wrap items-center justify-end gap-1.5 justify-self-end sm:gap-2.5 lg:order-3">
          <Link
            href="/donate/"
            aria-current={isDonate ? "page" : undefined}
            className={`whitespace-nowrap px-1.5 py-1.5 text-xs sm:px-2 sm:text-sm transition-colors ${isDonate ? "text-gold-soft underline decoration-gold underline-offset-4" : "text-white/90 hover:text-gold-soft hover:underline underline-offset-4"}`}
          >
            {t("donateNav")}
          </Link>
          <Link
            href="/about/"
            aria-current={isAbout ? "page" : undefined}
            className={`whitespace-nowrap px-1.5 py-1.5 text-xs sm:px-2 sm:text-sm transition-colors ${isAbout ? "text-gold-soft underline decoration-gold underline-offset-4" : "text-white/90 hover:text-gold-soft hover:underline underline-offset-4"}`}
          >
            {t("aboutNav")}
          </Link>
          <Link href="/admin/" className="whitespace-nowrap rounded-full border border-white/25 px-2.5 py-1.5 text-xs hover:bg-white/10">{t("admin")}</Link>
          <LanguageMenu />
        </nav>
      </div>
    </header>
  );
}
