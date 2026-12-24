"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, Book, BOOK_COLUMNS, SUBJECTS, LANGUAGES, isSupabaseConfigured } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import BookCard from "@/components/BookCard";
import PublicCoverRackScanner from "@/components/PublicCoverRackScanner";
import initialBooks from "@/data/catalog-seed.json";

type SeedBook = {
  id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  subject: string | null;
  language: string | null;
  rack_number: string | null;
  copies_total: number | null;
  copies_available: number | null;
  updated_at: string | null;
};

type MemoryBook = Book & {
  updated_at?: string | null;
};

type Stats = {
  titles: number;
  copies: number;
  available: number;
  subjects: Record<string, number>;
  languages: string[];
};

const PAGE = 40;

function seedToMemoryBook(item: SeedBook): MemoryBook {
  const ts = item.updated_at ?? "";
  return {
    id: item.id,
    title: item.title,
    title_roman: null,
    author: item.author ?? null,
    author_roman: null,
    publisher: item.publisher ?? null,
    subject: item.subject ?? null,
    language: item.language ?? null,
    edition: null,
    year: null,
    volumes: null,
    copies_total: item.copies_total ?? null,
    copies_available: item.copies_available ?? null,
    shelf: item.rack_number ?? null,
    cover_url: null,
    pdf_url: null,
    notes: null,
    created_at: ts,
    updated_at: item.updated_at ?? null,
    serial_no: null,
    series_no: null,
    subject_no: null,
    print_type: null,
    acquisition: null,
    date_added: null,
  };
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
  let copies = 0;
  let available = 0;
  const subjects: Record<string, number> = {};
  const languageSet = new Set<string>();

  for (const row of list) {
    copies += toSafeCount(row.copies_total);
    available += toSafeCount(row.copies_available);

    const subj = row.subject?.trim();
    if (subj && subj.toLowerCase() !== "null") {
      subjects[subj] = (subjects[subj] ?? 0) + 1;
    }

    const langVal = row.language?.trim();
    if (langVal && langVal.toLowerCase() !== "null") {
      languageSet.add(langVal);
    }
  }

  return {
    titles: list.length,
    copies,
    available,
    subjects,
    languages: [...languageSet],
  };
}

function mergeMemoryBooks(existing: MemoryBook[], incoming: MemoryBook[]): MemoryBook[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, MemoryBook>();
  for (const b of existing) {
    map.set(b.id, b);
  }
  for (const b of incoming) {
    const prev = map.get(b.id);
    map.set(b.id, {
      ...prev,
      ...b,
      updated_at: b.updated_at ?? b.created_at ?? prev?.updated_at ?? null,
    });
  }
  return Array.from(map.values());
}

function getLatestMemoryTimestamp(list: MemoryBook[]): string | null {
  let latestMs = 0;
  let latestIso: string | null = null;
  for (const b of list) {
    const candidate = b.updated_at || b.created_at;
    if (!candidate) continue;
    const ms = Date.parse(candidate);
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = candidate;
    }
  }
  return latestIso;
}

export default function Catalogue() {
  const { t, sub, lng, lang, numLocale } = useI18n();
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [onlyAvail, setOnlyAvail] = useState(false);
  const [sort, setSort] = useState<"title" | "new">("title");
  const [visibleCount, setVisibleCount] = useState(PAGE);

  // Strictly in-memory (RAM) catalog state initialized directly from bundled static JSON
  const [catalogBooks, setCatalogBooks] = useState<MemoryBook[]>(() =>
    (initialBooks as SeedBook[]).map(seedToMemoryBook)
  );
  const [remoteStats, setRemoteStats] = useState<Stats | null>(null);

  const catalogRef = useRef<MemoryBook[]>(catalogBooks);
  catalogRef.current = catalogBooks;

  const lastTrackedSearchRef = useRef<string>("");
  const searchTrackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reset pagination window whenever search or filters change
  useEffect(() => {
    setVisibleCount(PAGE);
  }, [q, subject, language, onlyAvail, sort]);

  // Live memory-only sync with Supabase when online (never writes to localStorage, IndexedDB, or Cache Storage)
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;

    const syncIncrementalBooksFromSupabase = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;

      const latestTs = getLatestMemoryTimestamp(catalogRef.current);
      const BATCH_SIZE = 1000;
      const syncedRows: MemoryBook[] = [];

      const fetchWithTimestampColumn = async (column: "updated_at" | "created_at") => {
        let offset = 0;
        const rowsOut: MemoryBook[] = [];
        const selectCols = column === "updated_at" ? `${BOOK_COLUMNS},updated_at` : BOOK_COLUMNS;

        while (active) {
          let req = supabase
            .from("books")
            .select(selectCols)
            .order(column, { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + BATCH_SIZE - 1);

          if (latestTs) {
            req = req.gt(column, latestTs);
          }

          const { data, error } = await req;
          if (!active) return { ok: false, missingColumn: false, rows: rowsOut };
          if (error) {
            const msg = error.message?.toLowerCase() ?? "";
            const missingCol =
              column === "updated_at" && (error.code === "42703" || msg.includes("updated_at"));
            return { ok: false, missingColumn: missingCol, rows: rowsOut };
          }

          const batch = (data as unknown as MemoryBook[] | null) ?? [];
          rowsOut.push(...batch);
          if (batch.length < BATCH_SIZE) break;
          offset += BATCH_SIZE;
        }

        return { ok: true, missingColumn: false, rows: rowsOut };
      };

      try {
        const primary = await fetchWithTimestampColumn("updated_at");
        if (primary.ok) {
          syncedRows.push(...primary.rows);
        } else if (primary.missingColumn) {
          const fallback = await fetchWithTimestampColumn("created_at");
          if (fallback.ok) {
            syncedRows.push(...fallback.rows);
          }
        }

        if (active && syncedRows.length > 0) {
          setCatalogBooks((prev) => mergeMemoryBooks(prev, syncedRows));
        }
      } catch {
        // Offline or network error: keep existing in-memory catalog untouched
      }
    };

    const syncStatsFromSupabase = async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      try {
        const { data, error } = await supabase.rpc("library_stats");
        const raw = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
        if (!active || error || !raw || typeof raw !== "object") return;

        const titles = toSafeCount(raw.titles ?? raw.total_titles);
        const copies = toSafeCount(raw.copies ?? raw.sum_copies_total ?? raw.total_copies);
        const available = toSafeCount(raw.available ?? raw.sum_copies_available ?? raw.available_copies);
        const subjects =
          raw.subjects && typeof raw.subjects === "object" && !Array.isArray(raw.subjects)
            ? (raw.subjects as Record<string, number>)
            : {};
        const languages = Array.isArray(raw.languages)
          ? raw.languages.filter((v): v is string => typeof v === "string")
          : [];

        if (titles > 0) {
          setRemoteStats({ titles, copies, available, subjects, languages });
        }
      } catch {
        // Fallback to in-memory computed stats gracefully
      }
    };

    void syncIncrementalBooksFromSupabase();
    void syncStatsFromSupabase();

    const handleOnline = () => {
      void syncIncrementalBooksFromSupabase();
      void syncStatsFromSupabase();
    };

    window.addEventListener("online", handleOnline);
    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Derive instant stats from in-memory catalog (preferring remote RPC totals when synced & larger)
  const memoryStats = useMemo(() => computeStatsFromBooks(catalogBooks), [catalogBooks]);
  const stats = useMemo<Stats>(() => {
    if (remoteStats && remoteStats.titles >= memoryStats.titles) {
      return remoteStats;
    }
    return memoryStats;
  }, [remoteStats, memoryStats]);

  // Instant in-memory search, subject/language filter, availability filter, and sorting
  const filteredBooks = useMemo(() => {
    const normQuery = normalizeSearchText(q);
    const terms = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];

    const matched = catalogBooks.filter((b) => {
      if (subject && b.subject?.trim() !== subject) return false;
      if (language && b.language?.trim() !== language) return false;
      if (onlyAvail && (b.copies_available ?? 0) <= 0) return false;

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
  }, [catalogBooks, q, subject, language, onlyAvail, sort, lang]);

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
      if (language && b.language?.trim() !== language) continue;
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
      const s = b.subject?.trim();
      if (s && s.toLowerCase() !== "null") {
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
      const s = b.subject?.trim();
      if (s && s.toLowerCase() !== "null") known.add(s);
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
    const isDefaultView = !q.trim() && !subject && !language && !onlyAvail;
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
  }, [books, filteredBooks, visibleCount, q, subject, language, onlyAvail]);

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition ${active ? "border-green-800 bg-green-800 text-white" : "border-line bg-card text-ink hover:border-green-700"}`;

  return (
    <>
      <section className="-mx-4 mb-6 border-b border-line bg-gradient-to-b from-green-900 to-green-800 px-4 pb-8 pt-6 text-white sm:rounded-b-2xl">
        <p className="nastaliq mx-auto max-w-2xl text-center text-sm text-gold-soft sm:text-base">{t("tagline")}</p>
        <div className="mx-auto mt-4 flex max-w-2xl items-stretch gap-2">
          <div className="relative min-w-0 flex-1">
            <svg className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-muted ltr:left-4 rtl:right-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input
              id="catalog-search-input"
              name="catalogSearch"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPh")}
              className="w-full rounded-xl border-0 bg-card py-3.5 text-base text-ink shadow-lg placeholder:text-muted/70 ltr:pl-12 ltr:pr-4 rtl:pr-12 rtl:pl-4"
              aria-label="Search books by title, author, or publisher"
            />
          </div>
          <PublicCoverRackScanner books={catalogBooks} onSearchManually={(queryText) => setQ(queryText)} />
        </div>
        <div className="mx-auto mt-5 grid max-w-2xl grid-cols-3 gap-2 text-center">
          {[[t("titles"), stats.titles], [t("copies"), stats.copies], [t("availableNow"), stats.available]].map(([label, val]) => (
            <div key={label as string} className="rounded-lg bg-white/8 px-2 py-2 ring-1 ring-white/10">
              <div className="latin text-xl font-bold text-gold">{n(val as number)}</div>
              <div className="text-[11px] text-white/75">{label}</div>
            </div>
          ))}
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

      {displayBooks.length === 0 && (
        <div className="mt-10 rounded-xl border border-dashed border-line bg-card p-10 text-center text-muted">{t("noResults")}</div>
      )}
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
