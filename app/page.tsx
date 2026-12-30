"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, BOOK_COLUMNS, SUBJECTS, LANGUAGES, isSupabaseConfigured } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import BookCard from "@/components/BookCard";
import PublicCoverRackScanner from "@/components/PublicCoverRackScanner";
import DailyHadithAudioButton from "@/components/DailyHadithAudioButton";
import {
  CATALOG_BOOK_UPDATED_EVENT,
  getMemoryCatalogBooks,
  mergeMemoryBooks,
  setMemoryCatalogBooks,
  type MemoryBook,
} from "@/lib/catalog-memory";
import {
  BUNDLED_HADITHS,
  pickTodaysHadithEntry,
  readCachedHadithWindow,
  syncApprovedHadithWindow,
  type DailyWisdomItem,
} from "@/lib/daily-wisdom";

type Stats = {
  titles: number;
  volumeCount: number;
  subjects: Record<string, number>;
  languages: string[];
};

const PAGE = 40;

function normalizeMetaLabel(val: string | null | undefined): string | null {
  if (!val) return null;
  const cleaned = val.trim().replace(/\s+/g, " ");
  if (!cleaned || cleaned.toLowerCase() === "null") return null;
  return cleaned;
}

function normalizeSearchText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ی")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ة/g, "ہ")
    .trim();
}

function toSafeCount(val: unknown): number {
  const num = Number(val ?? 0);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function computeStatsFromBooks(list: MemoryBook[]): Stats {
  let volumeCount = 0;
  const subjects: Record<string, number> = {};
  const languageSet = new Set<string>();

  for (const row of list) {
    const volWeight = Math.max(1, Math.trunc(toSafeCount(row.volumes)));
    const copyWeight = Math.max(1, Math.trunc(toSafeCount(row.copies_total)));
    volumeCount += volWeight * copyWeight;

    const subj = normalizeMetaLabel(row.subject);
    if (subj) {
      subjects[subj] = (subjects[subj] ?? 0) + 1;
    }

    const langVal = normalizeMetaLabel(row.language);
    if (langVal) {
      languageSet.add(langVal);
    }
  }

  return {
    titles: list.length,
    volumeCount,
    subjects,
    languages: [...languageSet],
  };
}

export default function Catalogue() {
  const { t, sub, lng, lang, numLocale } = useI18n();
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [onlyAvail, setOnlyAvail] = useState(false);
  const [sort, setSort] = useState<"title" | "new">("title");
  const [visibleCount, setVisibleCount] = useState(PAGE);

  // Strictly live in-memory state populated from Supabase public.books (zero mock/seed or localStorage)
  const [catalogBooks, setCatalogBooks] = useState<MemoryBook[]>(() => getMemoryCatalogBooks());
  const [loading, setLoading] = useState<boolean>(() => getMemoryCatalogBooks().length === 0);

  const [rpcMatchedIds, setRpcMatchedIds] = useState<{ sig: string; ids: Set<string> } | null>(null);
  const rpcReqIdRef = useRef(0);

  const lastTrackedSearchRef = useRef<string>("");
  const searchTrackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [dailyWisdom, setDailyWisdom] = useState<DailyWisdomItem>(() => BUNDLED_HADITHS[0]);

  // Instant first-paint from haqqania_hadith_window_v1 / BUNDLED_HADITHS; refresh when online & missing/stale/out-of-range
  useEffect(() => {
    let active = true;
    const cached = readCachedHadithWindow();
    setDailyWisdom(pickTodaysHadithEntry(cached));

    void syncApprovedHadithWindow(cached).then((freshCache) => {
      if (!active || !freshCache || freshCache.items.length === 0) return;
      setDailyWisdom(pickTodaysHadithEntry(freshCache));
    });

    return () => {
      active = false;
    };
  }, []);

  // Reset pagination window whenever search or filters change
  useEffect(() => {
    setVisibleCount(PAGE);
  }, [q, subject, language, onlyAvail, sort]);

  // Fetch live books directly from Supabase public.books on mount and when back online
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setCatalogBooks([]);
      setMemoryCatalogBooks([]);
      setLoading(false);
      return;
    }
    let active = true;

    const fetchLiveBooksFromSupabase = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        if (active) setLoading(false);
        return;
      }

      const BATCH_SIZE = 1000;
      const liveRows: MemoryBook[] = [];
      let offset = 0;

      try {
        while (active) {
          const { data, error } = await supabase
            .from("books")
            .select(BOOK_COLUMNS)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(offset, offset + BATCH_SIZE - 1);

          if (!active || error) break;

          const batch = (data as unknown as MemoryBook[] | null) ?? [];
          liveRows.push(...batch);
          if (batch.length < BATCH_SIZE) break;
          offset += BATCH_SIZE;
        }

        if (active) {
          setCatalogBooks(liveRows);
          setMemoryCatalogBooks(liveRows);
        }
      } catch {
        // Network error: leave empty/existing in-memory state cleanly without console noise
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchLiveBooksFromSupabase();

    const handleOnline = () => {
      void fetchLiveBooksFromSupabase();
    };

    window.addEventListener("online", handleOnline);
    const handleBookUpdated = (event: Event) => {
      const custom = event as CustomEvent<MemoryBook>;
      if (!active || !custom.detail?.id) return;
      setCatalogBooks((prev) => mergeMemoryBooks(prev, [custom.detail]));
    };
    window.addEventListener(CATALOG_BOOK_UPDATED_EVENT, handleBookUpdated);
    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener(CATALOG_BOOK_UPDATED_EVENT, handleBookUpdated);
    };
  }, []);

  // Derive volume-weighted total, subject counts, and available languages strictly from live Supabase results
  const stats = useMemo<Stats>(() => computeStatsFromBooks(catalogBooks), [catalogBooks]);

  // Sync search_books RPC when online and search/filter criteria are active
  useEffect(() => {
    const trimmed = q.trim();
    const hasCriteria = Boolean(trimmed || subject || language || onlyAvail);
    if (!hasCriteria || !isSupabaseConfigured || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      setRpcMatchedIds(null);
      return;
    }

    const sig = `${trimmed}::${subject ?? ""}::${language ?? ""}::${onlyAvail}`;
    const reqId = ++rpcReqIdRef.current;
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc("search_books", {
          search_query: trimmed,
          subject_filter: subject || null,
          language_filter: language || null,
          only_available: onlyAvail,
        });
        if (reqId !== rpcReqIdRef.current || error || !data) return;

        const rows = Array.isArray(data)
          ? (data as MemoryBook[])
          : ((data as { rows?: MemoryBook[] } | null)?.rows ?? []);

        if (rows.length > 0) {
          setCatalogBooks((prev) => {
            const merged = mergeMemoryBooks(prev, rows);
            setMemoryCatalogBooks(merged);
            return merged;
          });
        }
        setRpcMatchedIds({ sig, ids: new Set(rows.map((r) => String(r.id))) });
      } catch {
        // Offline or network error: keep instant in-memory results
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [q, subject, language, onlyAvail]);

  // Instant in-memory search, subject/language filter, availability filter, and sorting
  const filteredBooks = useMemo(() => {
    const trimmed = q.trim();
    const currentSig = `${trimmed}::${subject ?? ""}::${language ?? ""}::${onlyAvail}`;
    const rpcIds = rpcMatchedIds?.sig === currentSig ? rpcMatchedIds.ids : null;

    const normQuery = normalizeSearchText(q);
    const terms = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];

    const matched = catalogBooks.filter((b) => {
      if (subject && normalizeMetaLabel(b.subject) !== subject) return false;
      if (language && normalizeMetaLabel(b.language) !== language) return false;
      if (onlyAvail && (b.copies_available ?? 0) <= 0) return false;

      if (rpcIds && rpcIds.has(String(b.id))) return true;

      if (terms.length > 0) {
        const haystack = normalizeSearchText(
          [
            b.title,
            b.title_roman,
            b.author,
            b.author_roman,
            b.publisher,
            b.subject,
            b.serial_no,
            b.shelf,
          ]
            .filter(Boolean)
            .join(" ")
        );
        for (const term of terms) {
          if (!haystack.includes(term)) return false;
        }
      }
      return true;
    });

    const sorted = matched.slice();
    if (sort === "new") {
      sorted.sort((a, b) => {
        const tsA = Date.parse(a.updated_at || a.created_at || "") || 0;
        const tsB = Date.parse(b.updated_at || b.created_at || "") || 0;
        if (tsB !== tsA) return tsB - tsA;
        return a.title.localeCompare(b.title, lang);
      });
    } else {
      sorted.sort((a, b) => a.title.localeCompare(b.title, lang));
    }
    return sorted;
  }, [catalogBooks, q, subject, language, onlyAvail, sort, lang, rpcMatchedIds]);

  // Debounced analytics search event
  useEffect(() => {
    if (searchTrackTimerRef.current) {
      clearTimeout(searchTrackTimerRef.current);
      searchTrackTimerRef.current = null;
    }

    const trimmed = q.trim();
    if (!trimmed) {
      lastTrackedSearchRef.current = "";
      return;
    }

    const resolvedTotal = filteredBooks.length;
    const sig = `${trimmed}::${resolvedTotal}::${subject ?? ""}::${language ?? ""}::${onlyAvail}`;
    if (lastTrackedSearchRef.current === sig) return;

    searchTrackTimerRef.current = setTimeout(() => {
      lastTrackedSearchRef.current = sig;
      void trackEvent("search", trimmed, {
        query_text: trimmed,
        results_count: resolvedTotal,
        subject: subject ?? undefined,
        language: language ?? undefined,
        only_available: onlyAvail,
      });
    }, 750);

    return () => {
      if (searchTrackTimerRef.current) {
        clearTimeout(searchTrackTimerRef.current);
        searchTrackTimerRef.current = null;
      }
    };
  }, [q, filteredBooks.length, subject, language, onlyAvail]);

  // Instant in-memory subject facet counts when non-subject filters are active
  const filteredSubjects = useMemo<Record<string, number> | null>(() => {
    const normQuery = normalizeSearchText(q);
    const hasNonSubjectFilter = Boolean(normQuery || language || onlyAvail);
    if (!hasNonSubjectFilter) return null;

    const terms = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];
    const counts: Record<string, number> = {};

    for (const b of catalogBooks) {
      if (language && normalizeMetaLabel(b.language) !== language) continue;
      if (onlyAvail && (b.copies_available ?? 0) <= 0) continue;
      if (terms.length > 0) {
        const haystack = normalizeSearchText(
          [
            b.title,
            b.title_roman,
            b.author,
            b.author_roman,
            b.publisher,
            b.subject,
            b.serial_no,
            b.shelf,
          ]
            .filter(Boolean)
            .join(" ")
        );
        if (terms.some((term) => !haystack.includes(term))) continue;
      }
      const s = normalizeMetaLabel(b.subject);
      if (s) {
        counts[s] = (counts[s] ?? 0) + 1;
      }
    }
    return counts;
  }, [catalogBooks, q, language, onlyAvail]);

  const total = filteredBooks.length;
  const books = useMemo(() => filteredBooks.slice(0, visibleCount), [filteredBooks, visibleCount]);

  const loadMore = () => {
    setVisibleCount((prev) => prev + PAGE);
  };

  const n = (x: number | null | undefined) => (x ?? 0).toLocaleString(numLocale);
  const baseSubjectCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const [k, count] of Object.entries(stats.subjects ?? {})) {
      const trimmed = k.trim();
      if (trimmed && trimmed.toLowerCase() !== "null") {
        map.set(trimmed, (map.get(trimmed) ?? 0) + (count ?? 0));
      }
    }
    return map;
  }, [stats]);
  const subjectCounts = useMemo(() => {
    if (filteredSubjects === null) return baseSubjectCounts;
    const map = new Map<string, number>();
    for (const [k, count] of Object.entries(filteredSubjects)) {
      const trimmed = k.trim();
      if (trimmed && trimmed.toLowerCase() !== "null") {
        map.set(trimmed, (map.get(trimmed) ?? 0) + (count ?? 0));
      }
    }
    return map;
  }, [filteredSubjects, baseSubjectCounts]);
  const subjects = useMemo(() => {
    const known = new Set<string>([...baseSubjectCounts.keys(), ...subjectCounts.keys()]);
    if (subject) known.add(subject);
    for (const b of catalogBooks) {
      const s = normalizeMetaLabel(b.subject);
      if (s) known.add(s);
    }
    const standard = SUBJECTS.filter((s) => known.has(s));
    const custom = [...known]
      .filter((s) => !SUBJECTS.includes(s))
      .sort((a, b) => a.localeCompare(b, lang));
    return [...standard, ...custom];
  }, [baseSubjectCounts, subjectCounts, subject, catalogBooks, lang]);
  const showSubjectCount = filteredSubjects !== null || baseSubjectCounts.size > 0;
  const hasFilters = Boolean(q.trim() || subject || language || onlyAvail);
  const clearFilters = () => {
    setQ("");
    setSubject(null);
    setLanguage(null);
    setOnlyAvail(false);
  };
  const statsLanguages = (stats.languages ?? []).filter(Boolean);
  const languages = LANGUAGES.filter((l) => statsLanguages.includes(l)).concat(
    statsLanguages.filter((l) => !LANGUAGES.includes(l))
  );

  // Preserve default landing view first-row language ordering: 2 Urdu, 2 Arabic, 1 English
  const displayBooks = useMemo(() => {
    const isDefaultView = !hasFilters;
    if (!isDefaultView) return books;

    const getCat = (l: string | null | undefined) => {
      const val = (l ?? "").trim().toLowerCase();
      if (val === "ur" || val === "اردو" || val.includes("urdu")) return "ur";
      if (val === "ar" || val === "عربی" || val.includes("arabic")) return "ar";
      if (val === "en" || val === "english" || val.includes("eng")) return "en";
      return "other";
    };

    const urList = filteredBooks.filter((b) => getCat(b.language) === "ur");
    const arList = filteredBooks.filter((b) => getCat(b.language) === "ar");
    const enList = filteredBooks.filter((b) => getCat(b.language) === "en");

    const targetUr = urList.slice(0, 2);
    const targetAr = arList.slice(0, 2);
    const targetEn = enList.slice(0, 1);

    const pickedIds = new Set([...targetUr, ...targetAr, ...targetEn].map((b) => b.id));
    const orderedAll = [
      ...targetUr,
      ...targetAr,
      ...targetEn,
      ...filteredBooks.filter((b) => !pickedIds.has(b.id)),
    ];

    return orderedAll.slice(0, visibleCount);
  }, [books, filteredBooks, visibleCount, hasFilters]);

  const isAllActive = !hasFilters;

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition ${active ? "border-green-800 bg-green-800 text-white" : "border-line bg-card text-ink hover:border-green-700"}`;

  return (
    <>
      <section className="-mx-4 mb-6 border-b border-line bg-gradient-to-b from-green-900 to-green-800 px-4 pb-6 pt-5 text-white sm:rounded-b-2xl sm:px-6">
        <p className="nastaliq mx-auto max-w-2xl text-center text-xs leading-relaxed text-gold-soft/95 sm:text-sm sm:leading-normal">
          {t("tagline")}
        </p>
        <div className="mx-auto mt-3.5 flex max-w-2xl items-stretch gap-2.5">
          <div className="relative min-w-0 flex-1">
            <svg
              className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-muted ltr:left-4 rtl:right-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="catalog-search-input"
              name="catalogSearch"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPh")}
              className="h-[52px] w-full rounded-xl border-0 bg-card text-base text-ink shadow-lg placeholder:text-muted/70 ltr:pl-12 ltr:pr-4 rtl:pr-12 rtl:pl-4"
              aria-label="Search books by title, author, or publisher"
            />
          </div>
          <PublicCoverRackScanner books={catalogBooks} onSearchManually={(queryText) => setQ(queryText)} />
        </div>

        <div className="mx-auto mt-3.5 grid max-w-2xl grid-cols-1 items-stretch gap-3 md:grid-cols-12">
          <div className="flex min-h-[84px] flex-col justify-center gap-0.5 overflow-hidden rounded-xl border border-white/10 bg-[#062519]/80 px-4 py-2 text-start md:col-span-9 md:h-[92px]">
            <div className="flex items-center justify-between gap-2 text-[10px] leading-none">
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-medium text-amber-200/80">
                  {lang === "ur" && dailyWisdom.tag
                    ? dailyWisdom.tag
                    : dailyWisdom.kind === "hadith"
                      ? t("dailyHadithTag")
                      : t("dailyQuoteTag")}
                </span>
                <DailyHadithAudioButton
                  item={dailyWisdom}
                  onAudioUrlsResolved={(urls) =>
                    setDailyWisdom((prev) => ({
                      ...prev,
                      ...(urls.arabic_audio_url ? { arabic_audio_url: urls.arabic_audio_url } : {}),
                      ...(urls.urdu_audio_url ? { urdu_audio_url: urls.urdu_audio_url } : {}),
                    }))
                  }
                />
              </div>
              <span className="truncate text-emerald-100/50" dir="auto">
                {dailyWisdom.source[lang]}
                {dailyWisdom.grade ? ` · ${dailyWisdom.grade}` : ""}
              </span>
            </div>
            {dailyWisdom.arabic_text && (
              <p
                dir="rtl"
                title={dailyWisdom.arabic_text}
                className="arabic truncate text-lg font-medium leading-[1.45] text-[#f8f4e8] md:text-[20px]"
              >
                {dailyWisdom.arabic_text}
              </p>
            )}
            {(lang !== "ar" ||
              !dailyWisdom.arabic_text ||
              dailyWisdom.text[lang] !== dailyWisdom.arabic_text) && (
              <p
                dir={lang === "en" ? "ltr" : "rtl"}
                title={dailyWisdom.text[lang]}
                className="truncate text-xs leading-[1.4] text-emerald-50/75"
              >
                {dailyWisdom.text[lang]}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={clearFilters}
            aria-pressed={isAllActive}
            className="flex min-h-[84px] flex-col items-center justify-center rounded-xl border border-white/10 bg-[#062519]/80 px-4 py-2.5 text-center transition hover:bg-[#062519]/95 focus:outline-none focus:ring-2 focus:ring-white/20 md:col-span-3 md:h-[92px]"
          >
            {loading ? (
              <>
                <span className="h-6 w-16 animate-pulse rounded bg-white/15 md:h-[26px]" aria-hidden="true" />
                <span className="mt-1 text-[11px] leading-tight text-emerald-100/65">
                  {t("allBooksCard")}
                </span>
              </>
            ) : (
              <>
                <span className="latin text-2xl font-semibold leading-none text-[#e5c158] tabular-nums md:text-[26px]">
                  {n(stats.volumeCount)}
                </span>
                <span className="mt-1 text-[11px] leading-tight text-emerald-100/65">
                  {t("allBooksCard")}
                </span>
              </>
            )}
          </button>
        </div>
      </section>

      <div className="chips -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        <button className={chip(subject === null)} onClick={() => setSubject(null)}>{t("allSubjects")}</button>
        {subjects.map((s) => (
          <button
            key={s}
            className={chip(subject === s)}
            onClick={() => {
              const nextSubject = subject === s ? null : s;
              setSubject(nextSubject);
              if (nextSubject) {
                void trackEvent("category_filter", nextSubject, { category: nextSubject });
              }
            }}
          >
            {sub(s)}{showSubjectCount ? <> <span className="latin text-[11px] opacity-60">{n(subjectCounts.get(s) ?? 0)}</span></> : null}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select
          id="catalog-language-filter"
          name="languageFilter"
          aria-label="Filter by language"
          value={language ?? ""}
          onChange={(e) => setLanguage(e.target.value || null)}
          className="rounded-lg border border-line bg-card px-3 py-2 text-sm"
        >
          <option value="">{t("allLanguages")}</option>
          {languages.map((l) => <option key={l} value={l}>{lng(l)}</option>)}
        </select>
        <select
          id="catalog-sort-select"
          name="sortBy"
          aria-label="Sort books"
          value={sort}
          onChange={(e) => setSort(e.target.value as "title" | "new")}
          className="rounded-lg border border-line bg-card px-3 py-2 text-sm"
        >
          <option value="title">{t("sortTitle")}</option>
          <option value="new">{t("sortNew")}</option>
        </select>
        <label htmlFor="catalog-only-available" className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm">
          <input
            id="catalog-only-available"
            name="catalog-only-available"
            type="checkbox"
            checked={onlyAvail}
            onChange={(e) => setOnlyAvail(e.target.checked)}
            className="h-4 w-4 accent-green-800"
          />
          {t("onlyAvailable")}
        </label>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="rounded-lg border border-line bg-card px-3 py-2 text-sm text-green-800 transition-colors hover:bg-gold-soft/45"
          >
            {t("clearFilters")}
          </button>
        )}
        <span className="text-sm text-muted ltr:ml-auto rtl:mr-auto">{`${n(total)} ${t("results")}`}</span>
      </div>

      {loading && catalogBooks.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-line bg-card p-10 text-center text-muted">
          {t("loading")}
        </div>
      ) : displayBooks.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-line bg-card p-10 text-center text-muted">
          {hasFilters ? t("noResults") : t("emptyCatalog")}
        </div>
      ) : null}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {displayBooks.map((b) => <BookCard key={b.id} book={b} />)}
      </div>

      {displayBooks.length < total && (
        <div className="mt-6 text-center">
          <button onClick={loadMore} className="rounded-full border border-green-800 bg-card px-6 py-2.5 text-sm font-semibold text-green-800">
            {`${t("loadMore")} (${n(total - displayBooks.length)})`}
          </button>
        </div>
      )}
    </>
  );
}
