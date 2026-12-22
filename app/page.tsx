"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, Book, BOOK_COLUMNS, SUBJECTS, LANGUAGES } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import BookCard from "@/components/BookCard";
import PublicCoverRackScanner from "@/components/PublicCoverRackScanner";

type Stats = { titles: number; copies: number; available: number; subjects: Record<string, number>; languages: string[] };
type Page = { total: number; rows: Book[] };
const PAGE = 40;

export default function Catalogue() {
  const { t, sub, lng, lang, numLocale } = useI18n();
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState<string | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [onlyAvail, setOnlyAvail] = useState(false);
  const [sort, setSort] = useState<"title" | "new">("title");
  const [books, setBooks] = useState<Book[] | null>(null);
  const [total, setTotal] = useState(0);
  const [more, setMore] = useState(false);
  const [stats, setStats] = useState<Stats>({ titles: 0, copies: 0, available: 0, subjects: {}, languages: [] });
  const [filteredSubjects, setFilteredSubjects] = useState<Record<string, number> | null>(null);
  const reqId = useRef(0);
  const facetReqId = useRef(0);
  const lastTrackedSearchRef = useRef<string>("");
  const searchTrackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;

    const toSafeCount = (val: unknown): number => {
      const num = Number(val ?? 0);
      return Number.isFinite(num) && num >= 0 ? num : 0;
    };

    const loadPaginatedBookStats = async (): Promise<Stats | null> => {
      const BATCH_SIZE = 1000;
      let offset = 0;
      let titles = 0;
      let copies = 0;
      let available = 0;
      const subjects: Record<string, number> = {};
      const languageSet = new Set<string>();

      while (active) {
        const { data: rows, error: batchError } = await supabase
          .from("books")
          .select("copies_total,copies_available,subject,language")
          .order("id", { ascending: true })
          .range(offset, offset + BATCH_SIZE - 1);

        if (batchError || !rows) return null;

        for (const row of rows as Array<{
          copies_total: number | null;
          copies_available: number | null;
          subject: string | null;
          language: string | null;
        }>) {
          titles += 1;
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

        if (rows.length < BATCH_SIZE) break;
        offset += BATCH_SIZE;
      }

      return {
        titles,
        copies,
        available,
        subjects,
        languages: [...languageSet],
      };
    };

    (async () => {
      try {
        const { data, error } = await supabase.rpc("library_stats");
        const raw = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;

        if (!error && raw && typeof raw === "object") {
          const titles = toSafeCount(raw.titles ?? raw.total_titles);
          const copies = toSafeCount(raw.copies ?? raw.sum_copies_total ?? raw.total_copies);
          const available = toSafeCount(raw.available ?? raw.sum_copies_available ?? raw.available_copies);
          const subjects =
            raw.subjects && typeof raw.subjects === "object" && !Array.isArray(raw.subjects)
              ? (raw.subjects as Record<string, number>)
              : {};
          const languages = Array.isArray(raw.languages)
            ? (raw.languages.filter((v): v is string => typeof v === "string"))
            : [];

          // If the RPC returned complete non-zero totals, use them directly; otherwise verify across all rows
          if (titles > 0 && copies > 0 && available > 0) {
            if (active) setStats({ titles, copies, available, subjects, languages });
            return;
          }
        }

        const directStats = await loadPaginatedBookStats();
        if (active && directStats) {
          setStats(directStats);
          return;
        }

        const { count } = await supabase.from("books").select("id", { count: "exact", head: true });
        if (active && typeof count === "number") {
          setStats((prev) => ({ ...prev, titles: count }));
        }
      } catch {
        // Keep zero-initialized stats gracefully if offline
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const queryBooksDirect = async (offset: number): Promise<Page | null> => {
    const trimmed = q.trim();
    let req = supabase
      .from("books")
      .select(BOOK_COLUMNS, { count: "exact" });

    if (subject) req = req.eq("subject", subject);
    if (language) req = req.eq("language", language);
    if (onlyAvail) req = req.gt("copies_available", 0);

    if (trimmed) {
      const safe = trimmed.replace(/[,()]/g, " ").trim();
      if (safe) {
        req = req.or(
          `title.ilike.%${safe}%,title_roman.ilike.%${safe}%,author.ilike.%${safe}%,author_roman.ilike.%${safe}%,publisher.ilike.%${safe}%,serial_no.ilike.%${safe}%,shelf.ilike.%${safe}%`
        );
      }
    }

    if (sort === "new") {
      req = req.order("created_at", { ascending: false }).order("id", { ascending: false });
    } else {
      req = req.order("title", { ascending: true }).order("created_at", { ascending: false });
    }

    const { data, count, error } = await req.range(offset, offset + PAGE - 1);
    if (error || !data) return null;
    const rows = data as Book[];
    return { total: count ?? rows.length, rows };
  };

  const fetchPage = async (offset: number): Promise<Page> => {
    const trimmed = q.trim();

    // When sorting by newest without a search term, query public.books ordered by created_at DESC
    // directly so newly imported/created books always surface first regardless of date_added or NULL fields.
    if (sort === "new" && !trimmed) {
      const direct = await queryBooksDirect(offset);
      if (direct) return direct;
    }

    const { data, error } = await supabase.rpc("search_books", {
      q: trimmed,
      f_subject: subject,
      f_language: language,
      only_available: onlyAvail,
      sort,
      p_limit: PAGE,
      p_offset: offset,
    });

    const rpcPage = !error && data ? (data as Page) : null;
    if (rpcPage && rpcPage.rows.length > 0) {
      return rpcPage;
    }

    const fallback = await queryBooksDirect(offset);
    if (fallback && (fallback.rows.length > 0 || !rpcPage)) {
      return fallback;
    }

    return rpcPage ?? { total: 0, rows: [] };
  };

  useEffect(() => {
    const id = ++reqId.current;
    if (searchTrackTimerRef.current) {
      clearTimeout(searchTrackTimerRef.current);
      searchTrackTimerRef.current = null;
    }
    const timer = setTimeout(async () => {
      try {
        const pg = await fetchPage(0);
        if (id !== reqId.current) return;
        const resolvedTotal = Number(pg.total ?? pg.rows.length);
        setBooks(pg.rows);
        setTotal(resolvedTotal);

        const trimmed = q.trim();
        if (trimmed) {
          const sig = `${trimmed}::${resolvedTotal}::${subject ?? ""}::${language ?? ""}::${onlyAvail}`;
          if (lastTrackedSearchRef.current !== sig) {
            searchTrackTimerRef.current = setTimeout(() => {
              if (id !== reqId.current) return;
              lastTrackedSearchRef.current = sig;
              void trackEvent("search", trimmed, {
                query_text: trimmed,
                results_count: resolvedTotal,
                subject: subject ?? undefined,
                language: language ?? undefined,
                only_available: onlyAvail,
              });
            }, 750);
          }
        } else {
          lastTrackedSearchRef.current = "";
        }
      } catch {
        if (id === reqId.current) setBooks((prev) => prev ?? []);
      }
    }, q ? 250 : 0);
    return () => {
      clearTimeout(timer);
      if (searchTrackTimerRef.current) {
        clearTimeout(searchTrackTimerRef.current);
        searchTrackTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, subject, language, onlyAvail, sort]);

  useEffect(() => {
    const trimmed = q.trim();
    const hasNonSubjectFilter = Boolean(trimmed || language || onlyAvail);

    if (!hasNonSubjectFilter) {
      facetReqId.current += 1;
      setFilteredSubjects(null);
      return;
    }

    const id = ++facetReqId.current;
    const timer = setTimeout(async () => {
      try {
        const BATCH_SIZE = 1000;
        const counts: Record<string, number> = {};

        const addRowSubject = (subjVal: string | null | undefined) => {
          const s = subjVal?.trim();
          if (s && s.toLowerCase() !== "null") {
            counts[s] = (counts[s] ?? 0) + 1;
          }
        };

        if (trimmed) {
          let offset = 0;
          let gotRpcRows = false;

          while (true) {
            const { data, error } = await supabase.rpc("search_books", {
              q: trimmed,
              f_subject: null,
              f_language: language,
              only_available: onlyAvail,
              sort: "title",
              p_limit: 1000,
              p_offset: offset,
            });
            if (id !== facetReqId.current) return;
            const pg = !error && data ? (data as Page) : null;
            if (!pg || pg.rows.length === 0) break;

            gotRpcRows = true;
            for (const row of pg.rows) addRowSubject(row.subject);
            if (pg.rows.length < 1000 || offset + pg.rows.length >= pg.total) break;
            offset += pg.rows.length;
          }

          if (gotRpcRows) {
            if (id === facetReqId.current) setFilteredSubjects(counts);
            return;
          }
        }

        const safe = trimmed.replace(/[,()]/g, " ").trim();
        let directOffset = 0;
        while (true) {
          let req = supabase.from("books").select("subject");
          if (language) req = req.eq("language", language);
          if (onlyAvail) req = req.gt("copies_available", 0);
          if (safe) {
            req = req.or(
              `title.ilike.%${safe}%,title_roman.ilike.%${safe}%,author.ilike.%${safe}%,author_roman.ilike.%${safe}%,publisher.ilike.%${safe}%,serial_no.ilike.%${safe}%,shelf.ilike.%${safe}%`
            );
          }

          const { data: rows, error } = await req
            .order("id", { ascending: true })
            .range(directOffset, directOffset + BATCH_SIZE - 1);

          if (id !== facetReqId.current) return;
          if (error || !rows) break;

          for (const row of rows as Array<{ subject: string | null }>) {
            addRowSubject(row.subject);
          }

          if (rows.length < BATCH_SIZE) break;
          directOffset += BATCH_SIZE;
        }

        if (id === facetReqId.current) setFilteredSubjects(counts);
      } catch {
        // Keep previous facet counts gracefully on transient errors
      }
    }, trimmed ? 250 : 0);

    return () => clearTimeout(timer);
  }, [q, language, onlyAvail]);

  const loadMore = async () => {
    if (!books) return;
    const id = reqId.current;
    setMore(true);
    try {
      const pg = await fetchPage(books.length);
      if (id === reqId.current) setBooks((b) => [...(b ?? []), ...pg.rows]);
    } catch {
      // Preserve loaded books on transient network error
    } finally {
      setMore(false);
    }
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
    for (const b of books ?? []) {
      const s = b.subject?.trim();
      if (s && s.toLowerCase() !== "null") known.add(s);
    }
    const standard = SUBJECTS.filter((s) => known.has(s));
    const custom = [...known]
      .filter((s) => !SUBJECTS.includes(s))
      .sort((a, b) => a.localeCompare(b, lang));
    return [...standard, ...custom];
  }, [baseSubjectCounts, subjectCounts, subject, books, lang]);
  const showSubjectCount = filteredSubjects !== null || baseSubjectCounts.size > 0;
  const hasFilters = Boolean(q.trim() || subject || language || onlyAvail);
  const clearFilters = () => { setQ(""); setSubject(null); setLanguage(null); setOnlyAvail(false); };
  const statsLanguages = (stats.languages ?? []).filter(Boolean);
  const languages = LANGUAGES.filter((l) => statsLanguages.includes(l)).concat(statsLanguages.filter((l) => !LANGUAGES.includes(l)));

  const displayBooks = useMemo(() => {
    if (!books) return null;
    const isDefaultView = !q.trim() && !subject && !language && !onlyAvail;
    if (!isDefaultView) return books;

    const getCat = (l: string | null | undefined) => {
      const val = (l ?? "").trim().toLowerCase();
      if (val === "ur" || val === "اردو" || val.includes("urdu")) return "ur";
      if (val === "ar" || val === "عربی" || val.includes("arabic")) return "ar";
      if (val === "en" || val === "english" || val.includes("eng")) return "en";
      return "other";
    };

    const urList = books.filter(b => getCat(b.language) === "ur");
    const arList = books.filter(b => getCat(b.language) === "ar");
    const enList = books.filter(b => getCat(b.language) === "en");

    const targetUr = urList.slice(0, 2);
    const targetAr = arList.slice(0, 2);
    const targetEn = enList.slice(0, 1);

    const pickedIds = new Set([...targetUr, ...targetAr, ...targetEn].map(b => b.id));
    const remaining = books.filter(b => !pickedIds.has(b.id));

    return [...targetUr, ...targetAr, ...targetEn, ...remaining];
  }, [books, q, subject, language, onlyAvail]);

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
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("searchPh")}
              className="w-full rounded-xl border-0 bg-card py-3.5 text-base text-ink shadow-lg placeholder:text-muted/70 ltr:pl-12 ltr:pr-4 rtl:pr-12 rtl:pl-4"
              aria-label={t("searchPh")}
            />
          </div>
          <PublicCoverRackScanner onSearchManually={(queryText) => setQ(queryText)} />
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
        <select value={language ?? ""} onChange={(e) => setLanguage(e.target.value || null)} className="rounded-lg border border-line bg-card px-3 py-2 text-sm">
          <option value="">{t("allLanguages")}</option>
          {languages.map((l) => <option key={l} value={l}>{lng(l)}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as "title" | "new")} className="rounded-lg border border-line bg-card px-3 py-2 text-sm">
          <option value="title">{t("sortTitle")}</option>
          <option value="new">{t("sortNew")}</option>
        </select>
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-line bg-card px-3 py-2 text-sm">
          <input type="checkbox" checked={onlyAvail} onChange={(e) => setOnlyAvail(e.target.checked)} className="h-4 w-4 accent-green-800" />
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
        <span className="text-sm text-muted ltr:ml-auto rtl:mr-auto">{books ? `${n(total)} ${t("results")}` : t("loading")}</span>
      </div>

      {books && books.length === 0 && (
        <div className="mt-10 rounded-xl border border-dashed border-line bg-card p-10 text-center text-muted">{t("noResults")}</div>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {(displayBooks ?? []).map((b) => <BookCard key={b.id} book={b} />)}
        {!books && Array.from({ length: 10 }).map((_, i) => <div key={i} className="aspect-[3/5] animate-pulse rounded-lg bg-line/60" />)}
      </div>

      {books && books.length < total && (
        <div className="mt-6 text-center">
          <button onClick={loadMore} disabled={more} className="rounded-full border border-green-800 bg-card px-6 py-2.5 text-sm font-semibold text-green-800 disabled:opacity-60">
            {more ? t("loading") : `${t("loadMore")} (${n(total - books.length)})`}
          </button>
        </div>
      )}

    </>
  );
}
