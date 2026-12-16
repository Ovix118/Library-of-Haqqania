"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n, Key } from "@/lib/i18n";
import { DEFAULT_TIMINGS, fetchLibraryTimings, LibraryTimings } from "@/lib/timings";
import AppQRCodeCard from "@/components/AppQRCodeCard";

const HIGHLIGHTS: { value: Key; label: Key; desc: Key; latinValue?: boolean }[] = [
  { value: "aboutStat1Value", label: "aboutStat1Label", desc: "aboutStat1Desc", latinValue: true },
  { value: "aboutStat2Value", label: "aboutStat2Label", desc: "aboutStat2Desc" },
  { value: "aboutStat3Value", label: "aboutStat3Label", desc: "aboutStat3Desc" },
  { value: "aboutStat4Value", label: "aboutStat4Label", desc: "aboutStat4Desc" },
];

const DISCIPLINES: { numUr: string; numEn: string; title: Key; desc: Key }[] = [
  { numUr: "۰۱", numEn: "01", title: "aboutDisc1Title", desc: "aboutDisc1Desc" },
  { numUr: "۰۲", numEn: "02", title: "aboutDisc2Title", desc: "aboutDisc2Desc" },
  { numUr: "۰۳", numEn: "03", title: "aboutDisc3Title", desc: "aboutDisc3Desc" },
  { numUr: "۰۴", numEn: "04", title: "aboutDisc4Title", desc: "aboutDisc4Desc" },
  { numUr: "۰۵", numEn: "05", title: "aboutDisc5Title", desc: "aboutDisc5Desc" },
];

type TimingFieldPrefix = "open_days" | "morning" | "afternoon" | "evening" | "holiday";

const TIMINGS: { label: Key; field: TimingFieldPrefix; closed?: boolean }[] = [
  { label: "aboutOpenDaysLabel", field: "open_days" },
  { label: "aboutMorningLabel", field: "morning" },
  { label: "aboutAfternoonLabel", field: "afternoon" },
  { label: "aboutEveningLabel", field: "evening" },
  { label: "aboutHolidayLabel", field: "holiday", closed: true },
];

export default function AboutPage() {
  const { t, lang, isRtl } = useI18n();
  const arrow = isRtl ? "→" : "←";
  const [timings, setTimings] = useState<LibraryTimings>(DEFAULT_TIMINGS);

  useEffect(() => {
    let active = true;
    fetchLibraryTimings().then((data) => {
      if (active) setTimings(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-10">
      {/* 1. Jamia & Library Heritage Hero */}
      <section className="-mx-4 border-b border-line bg-gradient-to-b from-green-900 to-green-800 px-4 pb-10 pt-5 text-white sm:rounded-b-2xl sm:px-8 sm:pb-12 sm:pt-7">
        <div className="mx-auto max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs sm:text-sm text-gold-soft/90 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              <span aria-hidden>{arrow}</span>
              <span>{t("back")}</span>
            </Link>
            <p className="text-xs text-gold-soft/85">{t("aboutKicker")}</p>
          </div>

          <h1
            className="nastaliq text-balance text-2xl font-bold text-white sm:text-4xl"
            style={{ lineHeight: lang === "ur" ? 1.9 : lang === "ar" ? 1.45 : 1.2 }}
          >
            {t("aboutTitle")}
          </h1>

          <div aria-hidden className="my-5 h-px w-16 bg-gold/75" />

          <p className="max-w-3xl text-sm leading-relaxed text-white/90 sm:text-base sm:leading-loose">
            {t("aboutLead")}
          </p>
        </div>
      </section>

      {/* 2. Collection Highlights (4 Stat Cards) */}
      <section aria-labelledby="highlights-heading">
        <h2
          id="highlights-heading"
          className="nastaliq mb-4 text-xl font-bold text-green-900 sm:text-2xl"
        >
          {t("aboutHighlightsTitle")}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
          {HIGHLIGHTS.map((item) => (
            <div
              key={item.value}
              className="flex flex-col rounded-xl border border-line bg-card p-5"
            >
              <div
                className={`text-xl font-bold text-green-900 sm:text-2xl tabular-nums ${
                  item.latinValue ? "latin" : lang === "ar" ? "arabic" : lang === "ur" ? "naskh" : "latin"
                }`}
                dir={item.latinValue ? "ltr" : undefined}
              >
                <span className={item.latinValue && isRtl ? "block text-right" : undefined}>
                  {t(item.value)}
                </span>
              </div>
              <div className="mt-2 text-sm font-semibold text-gold">{t(item.label)}</div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted sm:text-sm">
                {t(item.desc)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Key Disciplines & Archives */}
      <section aria-labelledby="disciplines-heading" className="rounded-2xl border border-line bg-card p-5 sm:p-8">
        <div className="border-b border-line pb-4">
          <h2
            id="disciplines-heading"
            className="nastaliq text-xl font-bold text-green-900 sm:text-2xl"
          >
            {t("aboutDisciplinesTitle")}
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">
            {t("aboutDisciplinesSub")}
          </p>
        </div>

        <ol className="mt-2 divide-y divide-line">
          {DISCIPLINES.map((d) => (
            <li
              key={d.title}
              className="grid gap-1.5 py-4 sm:grid-cols-[48px_220px_1fr] sm:items-baseline sm:gap-4"
            >
              <span className="text-xs font-semibold tracking-wider text-gold tabular-nums">
                {lang === "ur" ? d.numUr : d.numEn}
              </span>
              <h3 className="naskh text-base font-bold text-green-900">
                {t(d.title)}
              </h3>
              <p className="text-sm leading-relaxed text-muted">{t(d.desc)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 4. Library Timings & 5. Location & Contact */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* 4. Library Timings */}
        <section
          aria-labelledby="timings-heading"
          className="flex flex-col justify-between rounded-2xl border border-line bg-card p-5 sm:p-7 lg:col-span-7"
        >
          <div>
            <h2
              id="timings-heading"
              className="nastaliq text-xl font-bold text-green-900 sm:text-2xl"
            >
              {t("aboutTimingsTitle")}
            </h2>
            <dl className="mt-4 divide-y divide-line border-y border-line">
              {TIMINGS.map((row) => {
                const valueKey = `${row.field}_${lang}` as keyof LibraryTimings;
                return (
                  <div
                    key={row.field}
                    className="grid grid-cols-1 gap-1 py-3 text-sm sm:grid-cols-[170px_1fr] sm:gap-4"
                  >
                    <dt className="text-muted">{t(row.label)}</dt>
                    <dd
                      className={`font-semibold tabular-nums ${
                        row.closed ? "text-no" : "text-ink"
                      }`}
                    >
                      {timings[valueKey]}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
          <p className="mt-5 text-xs leading-relaxed text-muted sm:text-sm">
            {t("aboutAccessNote")}
          </p>
        </section>

        {/* 5. Location & Contact Card */}
        <section
          aria-labelledby="contact-heading"
          className="flex flex-col justify-between rounded-2xl border border-line bg-card p-5 sm:p-7 lg:col-span-5"
        >
          <div>
            <h2
              id="contact-heading"
              className="nastaliq text-xl font-bold text-green-900 sm:text-2xl"
            >
              {t("aboutContactTitle")}
            </h2>
            <dl className="mt-4 divide-y divide-line border-y border-line">
              <div className="py-3.5 text-sm">
                <dt className="text-xs font-semibold text-gold">{t("aboutAddressLabel")}</dt>
                <dd className="mt-1.5 leading-relaxed text-ink">{t("aboutAddressVal")}</dd>
              </div>
              <div className="py-3.5 text-sm">
                <dt className="text-xs font-semibold text-gold">{t("aboutEmailLabel")}</dt>
                <dd className="mt-1.5">
                  <a
                    href="mailto:haqqanialibrary@gmail.com"
                    dir="ltr"
                    className="latin inline-block font-semibold text-green-800 underline decoration-gold/80 underline-offset-4 transition-colors hover:text-green-900"
                  >
                    haqqanialibrary@gmail.com
                  </a>
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-green-800 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-900"
            >
              <span aria-hidden>{arrow}</span>
              <span>{t("aboutBrowseCta")}</span>
            </Link>
            <Link
              href="/donate/"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-green-800 px-5 py-2.5 text-sm font-semibold text-green-800 transition-colors hover:bg-gold-soft/45"
            >
              <span>{t("donateAboutCta")}</span>
            </Link>
          </div>
        </section>
      </div>

      {/* 6. Scan to Open on Mobile (Library App QR Card) */}
      <section
        aria-labelledby="app-qr-heading"
        className="grid grid-cols-1 items-center gap-6 rounded-2xl border border-line bg-card p-5 sm:p-8 lg:grid-cols-12"
      >
        <div className="space-y-3 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold">
            {t("appQrTitle")}
          </p>
          <h2
            id="app-qr-heading"
            className="nastaliq text-xl font-bold text-green-900 sm:text-2xl"
          >
            {t("appQrMobileTitle")}
          </h2>
          <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            {t("appQrMobileDesc")}
          </p>
          <p className="text-xs leading-relaxed text-muted">
            {t("appQrPosterHint")}
          </p>
        </div>
        <div className="mx-auto w-full max-w-sm lg:col-span-5">
          <AppQRCodeCard />
        </div>
      </section>
    </div>
  );
}
