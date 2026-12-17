"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import LanguageMenu from "./LanguageMenu";

export default function Header() {
  const { t, lang } = useI18n();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isAbout = pathname?.startsWith("/about");
  const isDonate = pathname?.startsWith("/donate");
  const isAdmin = pathname?.startsWith("/admin");

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="pattern text-white print:hidden">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2.5 px-4 py-3 md:gap-x-3 md:gap-y-2 lg:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="order-1 flex min-w-0 items-center gap-2 justify-self-start md:gap-3">
          <span
            aria-hidden
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-gold/60 bg-green-800 text-gold sm:h-9 sm:w-9 md:h-10 md:w-10"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 md:h-5 md:w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5c-.8 0-1.5-.7-1.5-1.5v-13ZM20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5v-13Z" />
            </svg>
          </span>
          <span className="flex min-w-0 items-center gap-x-1 whitespace-nowrap text-[11px] font-semibold text-gold-soft min-[390px]:text-sm sm:gap-x-1.5 sm:text-base md:text-lg">
            <span>{t("library")}</span>
            <span aria-hidden>·</span>
            <span>{t("place")}</span>
          </span>
        </Link>

        <Link
          href="/"
          className="order-3 col-span-2 justify-self-center pt-1 pb-1.5 text-center md:py-0 lg:order-2 lg:col-span-1"
        >
          <span
            className="nastaliq block text-center text-2xl font-bold text-white sm:text-3xl md:text-4xl"
            style={{ lineHeight: lang === "ur" ? 1.75 : lang === "ar" ? 1.4 : 1.2 }}
          >
            {t("shortBrand")}
          </span>
        </Link>

        <div className="order-2 flex shrink-0 items-center justify-end gap-1.5 justify-self-end sm:gap-2.5 lg:order-3">
          <nav className="hidden md:flex md:items-center md:gap-2.5" aria-label={t("navMenu")}>
            <Link
              href="/donate/"
              aria-current={isDonate ? "page" : undefined}
              className={`whitespace-nowrap px-2 py-1.5 text-sm transition-colors ${isDonate ? "text-gold-soft underline decoration-gold underline-offset-4" : "text-white/90 hover:text-gold-soft hover:underline underline-offset-4"}`}
            >
              {t("donateNav")}
            </Link>
            <Link
              href="/about/"
              aria-current={isAbout ? "page" : undefined}
              className={`whitespace-nowrap px-2 py-1.5 text-sm transition-colors ${isAbout ? "text-gold-soft underline decoration-gold underline-offset-4" : "text-white/90 hover:text-gold-soft hover:underline underline-offset-4"}`}
            >
              {t("aboutNav")}
            </Link>
            <Link
              href="/admin/"
              aria-current={isAdmin ? "page" : undefined}
              className="whitespace-nowrap rounded-full border border-white/25 px-2.5 py-1.5 text-xs hover:bg-white/10"
            >
              {t("admin")}
            </Link>
          </nav>

          <LanguageMenu />

          <div ref={menuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-controls="mobile-header-menu"
              aria-label={t("navMenu")}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-green-800/70 text-white transition hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-gold"
            >
              {menuOpen ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>

            {menuOpen && (
              <nav
                id="mobile-header-menu"
                aria-label={t("navMenu")}
                className="absolute top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-line bg-card p-1.5 text-ink shadow-xl ltr:right-0 rtl:left-0"
              >
                <Link
                  href="/donate/"
                  onClick={() => setMenuOpen(false)}
                  aria-current={isDonate ? "page" : undefined}
                  className={`flex items-center rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                    isDonate
                      ? "bg-gold-soft/75 text-green-900"
                      : "text-ink hover:bg-gold-soft/45 hover:text-green-900"
                  }`}
                >
                  {t("donateNav")}
                </Link>
                <Link
                  href="/about/"
                  onClick={() => setMenuOpen(false)}
                  aria-current={isAbout ? "page" : undefined}
                  className={`mt-0.5 flex items-center rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                    isAbout
                      ? "bg-gold-soft/75 text-green-900"
                      : "text-ink hover:bg-gold-soft/45 hover:text-green-900"
                  }`}
                >
                  {t("aboutNav")}
                </Link>
                <div className="my-1.5 border-t border-line/80" />
                <Link
                  href="/admin/"
                  onClick={() => setMenuOpen(false)}
                  aria-current={isAdmin ? "page" : undefined}
                  className={`flex items-center rounded-lg px-3.5 py-2.5 text-sm font-semibold transition ${
                    isAdmin
                      ? "bg-green-900 text-white"
                      : "bg-paper text-green-900 hover:bg-gold-soft/55"
                  }`}
                >
                  {t("admin")}
                </Link>
              </nav>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
