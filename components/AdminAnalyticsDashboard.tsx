"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

type DateRange = "today" | "7d" | "30d" | "all";

type VisitorRow = {
  visitor_id: string;
  first_seen_at: string | null;
  last_seen_at: string | null;
  visit_count: number | null;
  device_type: string | null;
  preferred_language: string | null;
  platform: string | null;
  os_name: string | null;
};

type EventRow = {
  id?: string | number;
  visitor_id: string | null;
  event_type: string | null;
  query_text: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

const BATCH_SIZE = 1000;

function toLocalDateKey(input: Date | string | null | undefined): string {
  if (!input) return "";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getRangeStart(range: DateRange): Date | null {
  if (range === "all") return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (range === "today") return startOfToday;
  if (range === "7d") return new Date(startOfToday.getTime() - 6 * 86_400_000);
  return new Date(startOfToday.getTime() - 29 * 86_400_000);
}

function normalizeLangCode(raw: string | null | undefined): "ur" | "ar" | "en" | null {
  const val = (raw ?? "").trim().toLowerCase();
  if (!val) return null;
  if (val === "ur" || val === "urdu" || val === "اردو") return "ur";
  if (val === "ar" || val === "arabic" || val === "عربی" || val === "العربية") return "ar";
  if (val === "en" || val === "english" || val === "انگریزی" || val === "الإنجليزية") return "en";
  return null;
}

function normalizeDeviceType(raw: string | null | undefined): "mobile" | "desktop" | "tablet" {
  const val = (raw ?? "").trim().toLowerCase();
  if (val === "mobile") return "mobile";
  if (val === "tablet") return "tablet";
  return "desktop";
}

export default function AdminAnalyticsDashboard() {
  const { t, numLocale, dateLocale, isRtl } = useI18n();
  const [range, setRange] = useState<DateRange>("7d");
  const [visitors, setVisitors] = useState<VisitorRow[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [queryFilter, setQueryFilter] = useState<"all" | "zero">("all");

  const loadData = useCallback(async (selectedRange: DateRange) => {
    setLoading(true);
    setErr("");
    if (!isSupabaseConfigured) {
      setVisitors([]);
      setEvents([]);
      setLoading(false);
      return;
    }

    const rangeStart = getRangeStart(selectedRange);
    const rangeStartIso = rangeStart ? rangeStart.toISOString() : null;

    try {
      const fetchAllVisitors = async (): Promise<VisitorRow[]> => {
        const all: VisitorRow[] = [];
        let offset = 0;
        while (true) {
          let q = supabase
            .from("analytics_visitors")
            .select("visitor_id,first_seen_at,last_seen_at,visit_count,device_type,preferred_language,platform,os_name")
            .order("last_seen_at", { ascending: false })
            .range(offset, offset + BATCH_SIZE - 1);
          if (rangeStartIso) {
            q = q.gte("last_seen_at", rangeStartIso);
          }
          const { data, error } = await q;
          if (error) throw error;
          const rows = (data ?? []) as VisitorRow[];
          all.push(...rows);
          if (rows.length < BATCH_SIZE) break;
          offset += BATCH_SIZE;
        }
        return all;
      };

      const fetchAllEvents = async (): Promise<EventRow[]> => {
        const all: EventRow[] = [];
        let offset = 0;
        while (true) {
          let q = supabase
            .from("analytics_events")
            .select("id,visitor_id,event_type,query_text,metadata,created_at")
            .order("created_at", { ascending: false })
            .range(offset, offset + BATCH_SIZE - 1);
          if (rangeStartIso) {
            q = q.gte("created_at", rangeStartIso);
          }
          const { data, error } = await q;
          if (error) throw error;
          const rows = (data ?? []) as EventRow[];
          all.push(...rows);
          if (rows.length < BATCH_SIZE) break;
          offset += BATCH_SIZE;
        }
        return all;
      };

      const [vRows, eRows] = await Promise.all([fetchAllVisitors(), fetchAllEvents()]);
      setVisitors(vRows);
      setEvents(eRows);
    } catch (e) {
      setErr(String((e as Error)?.message ?? e) || t("siteAnalyticsLoadErr"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void loadData(range);
  }, [range, loadData]);

  const metrics = useMemo(() => {
    const rangeStart = getRangeStart(range);
    const rangeStartMs = rangeStart ? rangeStart.getTime() : null;

    // 1. Visitor metrics
    const totalVisitors = visitors.length;
    let newVisitors = 0;
    let returningVisitors = 0;

    const langCounts = { ur: 0, ar: 0, en: 0 };
    const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 };
    const platformCounts = {
      android_app: 0,
      android_web: 0,
      ios_app: 0,
      ios_web: 0,
      desktop_web: 0,
    };
    const osCounts = new Map<string, number>();

    let earliestMs = Number.POSITIVE_INFINITY;

    for (const v of visitors) {
      const firstMs = v.first_seen_at ? new Date(v.first_seen_at).getTime() : NaN;
      const lastMs = v.last_seen_at ? new Date(v.last_seen_at).getTime() : NaN;
      if (Number.isFinite(firstMs)) earliestMs = Math.min(earliestMs, firstMs);
      if (Number.isFinite(lastMs)) earliestMs = Math.min(earliestMs, lastMs);

      const visits = Number(v.visit_count ?? 1);
      if (rangeStartMs === null || (Number.isFinite(firstMs) && firstMs >= rangeStartMs)) {
        newVisitors += 1;
      }
      if (visits > 1 && (rangeStartMs === null || (Number.isFinite(lastMs) && lastMs >= rangeStartMs))) {
        returningVisitors += 1;
      }

      const normLang = normalizeLangCode(v.preferred_language) ?? "ur";
      langCounts[normLang] += 1;

      const normDevice = normalizeDeviceType(v.device_type);
      deviceCounts[normDevice] += 1;

      const rawOs = v.os_name?.trim();
      if (rawOs) {
        osCounts.set(rawOs, (osCounts.get(rawOs) ?? 0) + 1);
      }

      const rawPlat = v.platform?.trim().toLowerCase();
      if (
        rawPlat === "android_app" ||
        rawPlat === "android_web" ||
        rawPlat === "ios_app" ||
        rawPlat === "ios_web" ||
        rawPlat === "desktop_web"
      ) {
        platformCounts[rawPlat] += 1;
      } else if (rawOs === "Android") {
        platformCounts.android_web += 1;
      } else if (rawOs === "iOS") {
        platformCounts.ios_web += 1;
      } else if (
        normDevice === "desktop" ||
        rawOs === "Windows" ||
        rawOs === "macOS" ||
        rawOs === "Linux"
      ) {
        platformCounts.desktop_web += 1;
      }
    }

    // 2. Event metrics
    let totalSearches = 0;
    let totalBookViews = 0;

    const dailyMap = new Map<string, { visits: number; searches: number }>();
    const queryMap = new Map<
      string,
      { query: string; count: number; zeroCount: number; lastResults: number | null }
    >();
    const bookMap = new Map<string, { bookId: string; title: string; views: number }>();

    for (const ev of events) {
      const evMs = ev.created_at ? new Date(ev.created_at).getTime() : NaN;
      if (Number.isFinite(evMs)) earliestMs = Math.min(earliestMs, evMs);

      const dayKey = toLocalDateKey(ev.created_at);
      const ensureDay = () => {
        if (!dayKey) return null;
        let bucket = dailyMap.get(dayKey);
        if (!bucket) {
          bucket = { visits: 0, searches: 0 };
          dailyMap.set(dayKey, bucket);
        }
        return bucket;
      };

      if (ev.event_type === "visit") {
        const b = ensureDay();
        if (b) b.visits += 1;
      } else if (ev.event_type === "search") {
        totalSearches += 1;
        const b = ensureDay();
        if (b) b.searches += 1;

        const meta = (ev.metadata && typeof ev.metadata === "object" ? ev.metadata : {}) as Record<string, unknown>;
        const rawQuery = (ev.query_text ?? (typeof meta.query_text === "string" ? meta.query_text : "")).trim();
        if (rawQuery) {
          const normKey = rawQuery.toLowerCase();
          const hasResultsNum = typeof meta.results_count === "number" || typeof meta.results_count === "string";
          const resultsCount = hasResultsNum ? Number(meta.results_count) : null;
          const isZero = resultsCount !== null && Number.isFinite(resultsCount) && resultsCount === 0;

          const existing = queryMap.get(normKey);
          if (existing) {
            existing.count += 1;
            if (isZero) existing.zeroCount += 1;
          } else {
            queryMap.set(normKey, {
              query: rawQuery,
              count: 1,
              zeroCount: isZero ? 1 : 0,
              lastResults: resultsCount !== null && Number.isFinite(resultsCount) ? resultsCount : null,
            });
          }
        }
      } else if (ev.event_type === "book_view") {
        totalBookViews += 1;
        const meta = (ev.metadata && typeof ev.metadata === "object" ? ev.metadata : {}) as Record<string, unknown>;
        const bookId = typeof meta.book_id === "string" ? meta.book_id.trim() : "";
        const title =
          typeof meta.title === "string" && meta.title.trim()
            ? meta.title.trim()
            : ev.query_text?.trim() || bookId;
        const key = bookId || title;
        if (key) {
          const existing = bookMap.get(key);
          if (existing) {
            existing.views += 1;
          } else {
            bookMap.set(key, { bookId, title: title || bookId, views: 1 });
          }
        }
      }
    }

    // 3. Days in range for Avg Searches / Day & Daily Activity timeline
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    let daysInRange = 1;
    if (range === "today") daysInRange = 1;
    else if (range === "7d") daysInRange = 7;
    else if (range === "30d") daysInRange = 30;
    else if (Number.isFinite(earliestMs)) {
      const earliestDate = new Date(earliestMs);
      const earliestDayStart = new Date(
        earliestDate.getFullYear(),
        earliestDate.getMonth(),
        earliestDate.getDate(),
        0,
        0,
        0,
        0
      );
      daysInRange = Math.max(1, Math.round((todayStart.getTime() - earliestDayStart.getTime()) / 86_400_000) + 1);
    }

    const avgSearchesPerDay = totalSearches / daysInRange;

    // Build chronological daily series
    const dailySeries: Array<{ dateKey: string; visits: number; searches: number }> = [];
    if (range === "today") {
      const key = toLocalDateKey(todayStart);
      const bucket = dailyMap.get(key) ?? { visits: 0, searches: 0 };
      dailySeries.push({ dateKey: key, ...bucket });
    } else if (range === "7d" || range === "30d") {
      const count = range === "7d" ? 7 : 30;
      for (let i = count - 1; i >= 0; i--) {
        const d = new Date(todayStart.getTime() - i * 86_400_000);
        const key = toLocalDateKey(d);
        const bucket = dailyMap.get(key) ?? { visits: 0, searches: 0 };
        dailySeries.push({ dateKey: key, ...bucket });
      }
    } else {
      const keys = [...dailyMap.keys()].sort();
      const recentKeys = keys.slice(-30);
      for (const key of recentKeys) {
        const bucket = dailyMap.get(key)!;
        dailySeries.push({ dateKey: key, ...bucket });
      }
    }

    const topQueries = [...queryMap.values()]
      .sort((a, b) => b.count - a.count || b.zeroCount - a.zeroCount)
      .slice(0, 20);

    const zeroResultQueries = [...queryMap.values()]
      .filter((q) => q.zeroCount > 0 || q.lastResults === 0)
      .sort((a, b) => b.zeroCount - a.zeroCount || b.count - a.count)
      .slice(0, 20);

    const topBooks = [...bookMap.values()]
      .sort((a, b) => b.views - a.views)
      .slice(0, 10);

    const sortedOs = [...osCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));

    return {
      totalVisitors,
      newVisitors,
      returningVisitors,
      totalSearches,
      avgSearchesPerDay,
      totalBookViews,
      dailySeries,
      topQueries,
      zeroResultQueries,
      topBooks,
      langCounts,
      deviceCounts,
      platformCounts,
      sortedOs,
    };
  }, [visitors, events, range]);

  const fmt = (val: number) => val.toLocaleString(numLocale);
  const fmtAvg = (val: number) =>
    val.toLocaleString(numLocale, { minimumFractionDigits: 0, maximumFractionDigits: 1 });

  const formatDayShort = (key: string) => {
    const d = new Date(key + "T00:00:00");
    if (Number.isNaN(d.getTime())) return key;
    return d.toLocaleDateString(dateLocale, { month: "short", day: "numeric" });
  };

  const rangeOptions: Array<{ key: DateRange; label: string }> = [
    { key: "today", label: t("siteAnalyticsRangeToday") },
    { key: "7d", label: t("siteAnalyticsRange7d") },
    { key: "30d", label: t("siteAnalyticsRange30d") },
    { key: "all", label: t("siteAnalyticsRangeAll") },
  ];

  const maxDailyVal = Math.max(
    1,
    ...metrics.dailySeries.map((d) => Math.max(d.visits, d.searches))
  );

  const displayedQueries =
    queryFilter === "zero" ? metrics.zeroResultQueries : metrics.topQueries;

  const langTotal = metrics.langCounts.ur + metrics.langCounts.ar + metrics.langCounts.en;
  const pct = (part: number, total: number) =>
    total > 0 ? Math.round((part / total) * 100) : 0;

  const deviceTotal =
    metrics.deviceCounts.mobile + metrics.deviceCounts.desktop + metrics.deviceCounts.tablet;

  const appleIosTotal = metrics.platformCounts.ios_app + metrics.platformCounts.ios_web;
  const platformTotal =
    metrics.platformCounts.android_app +
    metrics.platformCounts.android_web +
    appleIosTotal +
    metrics.platformCounts.desktop_web;

  return (
    <section aria-label={t("siteAnalyticsTitle")} className="space-y-5">
      {/* Header & Date Range Selector */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="nastaliq text-xl font-bold text-green-900 sm:text-2xl">
            {t("siteAnalyticsTitle")}
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            {t("siteAnalyticsSubtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t("siteAnalyticsTitle")}
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-paper/80 p-1"
          >
            {rangeOptions.map((opt) => {
              const active = range === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setRange(opt.key)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "bg-[#134E3A] text-white shadow-xs"
                      : "text-muted hover:text-green-900"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void loadData(range)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 text-xs font-semibold text-green-900 shadow-xs transition hover:bg-gold-soft/45 disabled:opacity-60 sm:text-sm"
          >
            <svg
              className={`h-4 w-4 shrink-0 text-[#134E3A] ${loading ? "animate-spin" : ""}`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 4v5h5M20 20v-5h-5M5.6 15A7.5 7.5 0 0019 12.5M18.4 9A7.5 7.5 0 005 11.5"
              />
            </svg>
            <span>{t("analyticsRefresh")}</span>
          </button>
        </div>
      </div>

      {err && (
        <div
          role="alert"
          className="rounded-xl border border-no/30 bg-no-soft px-4 py-3 text-sm text-no"
        >
          {err}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {/* Total Visitors */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-paper text-green-900 ring-1 ring-line">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m7-10a4 4 0 100-8 4 4 0 000 8zm13 10v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75" />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">{t("siteAnalyticsTotalVisitors")}</p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-green-900">
            {loading ? "—" : fmt(metrics.totalVisitors)}
          </p>
        </div>

        {/* New Visitors */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ok-soft text-ok">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M8.5 11a4 4 0 100-8 4 4 0 000 8zM20 8v6M23 11h-6" />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">{t("siteAnalyticsNewVisitors")}</p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-ok">
            {loading ? "—" : fmt(metrics.newVisitors)}
          </p>
        </div>

        {/* Returning Visitors */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-card p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-green-900">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 01-4 4H3" />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">{t("siteAnalyticsReturningVisitors")}</p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-green-900">
            {loading ? "—" : fmt(metrics.returningVisitors)}
          </p>
        </div>

        {/* Total Searches & Avg Searches / Day */}
        <div className="flex flex-col justify-between rounded-xl border border-gold/50 bg-gold-soft/20 p-4 shadow-xs">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-green-900">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="m20 20-3.5-3.5" />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">{t("siteAnalyticsTotalSearches")}</p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-green-900">
            {loading ? "—" : fmt(metrics.totalSearches)}
          </p>
          <p className="mt-2 text-[11px] text-muted">
            {t("siteAnalyticsAvgSearchesDay")}:{" "}
            <strong className="latin font-semibold tabular-nums text-ink">
              {loading ? "—" : fmtAvg(metrics.avgSearchesPerDay)}
            </strong>
          </p>
        </div>

        {/* Total Book Views */}
        <div className="col-span-2 flex flex-col justify-between rounded-xl border border-line bg-card p-4 shadow-xs sm:col-span-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ok-soft/80 text-green-900">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2 6s1.5-2 5-2 5 2 5 2v14s-1.5-1-5-1-5 1-5 1V6zM12 6s1.5-2 5-2 5 2 5 2v14s-1.5-1-5-1-5 1-5 1V6z" />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">{t("siteAnalyticsTotalBookViews")}</p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-green-900">
            {loading ? "—" : fmt(metrics.totalBookViews)}
          </p>
        </div>
      </div>

      {/* Daily Activity Chart */}
      <div className="rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="naskh text-sm font-bold text-green-900 sm:text-base">
              {t("siteAnalyticsDailyActivity")}
            </h2>
            <p className="text-xs text-muted">{t("siteAnalyticsUniquePerDayHint")}</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#12513c]" aria-hidden="true" />
              <span>{t("siteAnalyticsVisitsLabel")}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#b2873a]" aria-hidden="true" />
              <span>{t("siteAnalyticsSearchesLabel")}</span>
            </span>
          </div>
        </div>

        {loading ? (
          <div className="h-44 animate-pulse rounded-lg bg-line/40" />
        ) : metrics.dailySeries.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">{t("siteAnalyticsNoEvents")}</p>
        ) : (
          <div className="overflow-x-auto pb-1">
            <div
              className="flex h-44 items-end gap-1.5 sm:gap-2"
              style={{ minWidth: metrics.dailySeries.length > 14 ? `${metrics.dailySeries.length * 28}px` : undefined }}
            >
              {metrics.dailySeries.map((day) => {
                const visitH = day.visits > 0 ? Math.max(6, Math.round((day.visits / maxDailyVal) * 100)) : 0;
                const searchH = day.searches > 0 ? Math.max(6, Math.round((day.searches / maxDailyVal) * 100)) : 0;
                return (
                  <div
                    key={day.dateKey}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${formatDayShort(day.dateKey)} — ${t("siteAnalyticsVisitsLabel")}: ${day.visits}, ${t("siteAnalyticsSearchesLabel")}: ${day.searches}`}
                  >
                    <div className="flex h-32 w-full max-w-[34px] items-end justify-center gap-0.5 border-b border-line/80 px-0.5">
                      <div
                        className="w-1/2 rounded-t bg-[#12513c] transition-all group-hover:opacity-85"
                        style={{ height: `${visitH}%` }}
                      />
                      <div
                        className="w-1/2 rounded-t bg-[#b2873a] transition-all group-hover:opacity-85"
                        style={{ height: `${searchH}%` }}
                      />
                    </div>
                    <span className="latin whitespace-nowrap text-[10px] text-muted">
                      {formatDayShort(day.dateKey)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Top Search Queries & Most Viewed Books */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top Search Queries */}
        <div className="flex flex-col rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="naskh text-sm font-bold text-green-900 sm:text-base">
                {t("siteAnalyticsTopQueries")}
              </h2>
              <p className="mt-0.5 text-[11px] text-muted">{t("siteAnalyticsMissingHint")}</p>
            </div>
            <div className="inline-flex rounded-lg border border-line bg-paper/80 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setQueryFilter("all")}
                className={`rounded-md px-2.5 py-1 font-semibold transition ${
                  queryFilter === "all" ? "bg-card text-green-900 shadow-xs" : "text-muted"
                }`}
              >
                {t("siteAnalyticsAllQueries")}
              </button>
              <button
                type="button"
                onClick={() => setQueryFilter("zero")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  queryFilter === "zero" ? "bg-no-soft text-no shadow-xs" : "text-muted"
                }`}
              >
                <span>{t("siteAnalyticsZeroResultsOnly")}</span>
                {metrics.zeroResultQueries.length > 0 && (
                  <span className="latin rounded-full bg-no px-1.5 text-[10px] text-white">
                    {fmt(metrics.zeroResultQueries.length)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-9 animate-pulse rounded-lg bg-line/40" />
              ))}
            </div>
          ) : displayedQueries.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              {queryFilter === "zero" ? t("siteAnalyticsNoZeroQueries") : t("siteAnalyticsNoEvents")}
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {displayedQueries.map((item) => {
                const isZero = item.zeroCount > 0 || item.lastResults === 0;
                return (
                  <li
                    key={item.query}
                    className={`flex items-center justify-between gap-3 py-2.5 px-2 rounded-lg ${
                      isZero ? "bg-no-soft/35" : ""
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-semibold text-ink">
                        {item.query}
                      </span>
                      {isZero && (
                        <span className="shrink-0 rounded-full border border-no/30 bg-no-soft px-2 py-0.5 text-[10px] font-bold text-no">
                          {t("siteAnalyticsZeroResultBadge")}
                        </span>
                      )}
                    </div>
                    <span className="latin shrink-0 text-xs font-bold tabular-nums text-green-900">
                      {fmt(item.count)} <span className="font-normal text-muted">{t("siteAnalyticsTimesUnit")}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Most Viewed Books */}
        <div className="flex flex-col rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
          <h2 className="naskh mb-3 text-sm font-bold text-green-900 sm:text-base">
            {t("siteAnalyticsMostViewedBooks")}
          </h2>

          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-9 animate-pulse rounded-lg bg-line/40" />
              ))}
            </div>
          ) : metrics.topBooks.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">{t("siteAnalyticsNoEvents")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {metrics.topBooks.map((item, idx) => {
                const maxViews = metrics.topBooks[0]?.views || 1;
                const barPct = Math.max(8, Math.round((item.views / maxViews) * 100));
                return (
                  <li key={item.bookId || item.title} className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="latin inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold-soft text-xs font-bold text-green-900">
                          {idx + 1}
                        </span>
                        {item.bookId ? (
                          <Link
                            href={`/book/${encodeURIComponent(item.bookId)}/`}
                            dir="rtl"
                            className="naskh truncate text-sm font-bold text-green-900 hover:underline"
                          >
                            {item.title}
                          </Link>
                        ) : (
                          <span dir="rtl" className="naskh truncate text-sm font-bold text-green-900">
                            {item.title}
                          </span>
                        )}
                      </div>
                      <span className="latin shrink-0 text-xs font-bold tabular-nums text-green-900">
                        {fmt(item.views)} <span className="font-normal text-muted">{t("siteAnalyticsViewsUnit")}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-paper">
                      <div
                        className={`h-full rounded-full bg-[#12513c] ${isRtl ? "mr-0 ml-auto" : ""}`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Language Breakdown & Device Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Language Breakdown */}
        <div className="rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="naskh text-sm font-bold text-green-900 sm:text-base">
              {t("siteAnalyticsLanguageBreakdown")}
            </h2>
            <span className="latin text-xs font-semibold tabular-nums text-muted">
              {fmt(langTotal)} {t("siteAnalyticsTotalVisitors")}
            </span>
          </div>

          <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-line/80 bg-paper">
            {langTotal > 0 && (
              <>
                <div
                  className="bg-[#12513c]"
                  style={{ width: `${(metrics.langCounts.ur / langTotal) * 100}%` }}
                />
                <div
                  className="bg-[#b2873a]"
                  style={{ width: `${(metrics.langCounts.ar / langTotal) * 100}%` }}
                />
                <div
                  className="bg-[#5e6b63]"
                  style={{ width: `${(metrics.langCounts.en / langTotal) * 100}%` }}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[
              { label: t("langUrdu"), count: metrics.langCounts.ur, color: "bg-[#12513c]" },
              { label: t("langArabic"), count: metrics.langCounts.ar, color: "bg-[#b2873a]" },
              { label: t("langEnglish"), count: metrics.langCounts.en, color: "bg-[#5e6b63]" },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${row.color}`} aria-hidden="true" />
                  <span className="text-xs font-semibold text-ink">{row.label}</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="latin text-sm font-bold tabular-nums text-green-900">
                    {fmt(row.count)}
                  </span>
                  <span className="latin text-[11px] text-muted">
                    ({pct(row.count, langTotal)}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Device Breakdown */}
        <div className="rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="naskh text-sm font-bold text-green-900 sm:text-base">
              {t("siteAnalyticsDeviceBreakdown")}
            </h2>
            <span className="latin text-xs font-semibold tabular-nums text-muted">
              {fmt(deviceTotal)} {t("siteAnalyticsTotalVisitors")}
            </span>
          </div>

          <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-line/80 bg-paper">
            {deviceTotal > 0 && (
              <>
                <div
                  className="bg-[#12513c]"
                  style={{ width: `${(metrics.deviceCounts.mobile / deviceTotal) * 100}%` }}
                />
                <div
                  className="bg-[#b2873a]"
                  style={{ width: `${(metrics.deviceCounts.desktop / deviceTotal) * 100}%` }}
                />
                <div
                  className="bg-[#5e6b63]"
                  style={{ width: `${(metrics.deviceCounts.tablet / deviceTotal) * 100}%` }}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {[
              { label: t("siteAnalyticsDeviceMobile"), count: metrics.deviceCounts.mobile, color: "bg-[#12513c]" },
              { label: t("siteAnalyticsDeviceDesktop"), count: metrics.deviceCounts.desktop, color: "bg-[#b2873a]" },
              { label: t("siteAnalyticsDeviceTablet"), count: metrics.deviceCounts.tablet, color: "bg-[#5e6b63]" },
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${row.color}`} aria-hidden="true" />
                  <span className="text-xs font-semibold text-ink">{row.label}</span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="latin text-sm font-bold tabular-nums text-green-900">
                    {fmt(row.count)}
                  </span>
                  <span className="latin text-[11px] text-muted">
                    ({pct(row.count, deviceTotal)}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Platform & OS Breakdown */}
      <div className="rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="naskh text-sm font-bold text-green-900 sm:text-base">
            {t("siteAnalyticsPlatformBreakdown")}
          </h2>
          <span className="latin text-xs font-semibold tabular-nums text-muted">
            {fmt(platformTotal)} {t("siteAnalyticsTotalVisitors")}
          </span>
        </div>

        <div className="flex h-3.5 w-full overflow-hidden rounded-full border border-line/80 bg-paper">
          {platformTotal > 0 && (
            <>
              <div
                className="bg-[#12513c]"
                style={{ width: `${(metrics.platformCounts.android_app / platformTotal) * 100}%` }}
              />
              <div
                className="bg-[#1a6a4f]"
                style={{ width: `${(metrics.platformCounts.android_web / platformTotal) * 100}%` }}
              />
              <div
                className="bg-[#b2873a]"
                style={{ width: `${(appleIosTotal / platformTotal) * 100}%` }}
              />
              <div
                className="bg-[#5e6b63]"
                style={{ width: `${(metrics.platformCounts.desktop_web / platformTotal) * 100}%` }}
              />
            </>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {/* Android App / APK */}
          <div className="flex flex-col justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#12513c]" aria-hidden="true" />
                <span className="text-xs font-semibold text-ink">
                  {t("siteAnalyticsPlatformAndroidApp")}
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="latin text-sm font-bold tabular-nums text-green-900">
                  {fmt(metrics.platformCounts.android_app)}
                </span>
                <span className="latin text-[11px] text-muted">
                  ({pct(metrics.platformCounts.android_app, platformTotal)}%)
                </span>
              </div>
            </div>
          </div>

          {/* Android Web */}
          <div className="flex flex-col justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#1a6a4f]" aria-hidden="true" />
                <span className="text-xs font-semibold text-ink">
                  {t("siteAnalyticsPlatformAndroidWeb")}
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="latin text-sm font-bold tabular-nums text-green-900">
                  {fmt(metrics.platformCounts.android_web)}
                </span>
                <span className="latin text-[11px] text-muted">
                  ({pct(metrics.platformCounts.android_web, platformTotal)}%)
                </span>
              </div>
            </div>
          </div>

          {/* Apple / iOS */}
          <div className="flex flex-col justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#b2873a]" aria-hidden="true" />
                <span className="text-xs font-semibold text-ink">
                  {t("siteAnalyticsPlatformAppleIos")}
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="latin text-sm font-bold tabular-nums text-green-900">
                  {fmt(appleIosTotal)}
                </span>
                <span className="latin text-[11px] text-muted">
                  ({pct(appleIosTotal, platformTotal)}%)
                </span>
              </div>
            </div>
            {metrics.platformCounts.ios_app > 0 && (
              <p className="mt-1 text-[11px] text-muted">
                <span className="latin font-semibold tabular-nums text-green-900">
                  {fmt(metrics.platformCounts.ios_app)}
                </span>{" "}
                {t("siteAnalyticsPlatformIosHomeApp")}
              </p>
            )}
          </div>

          {/* Desktop Web */}
          <div className="flex flex-col justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#5e6b63]" aria-hidden="true" />
                <span className="text-xs font-semibold text-ink">
                  {t("siteAnalyticsPlatformDesktopWeb")}
                </span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="latin text-sm font-bold tabular-nums text-green-900">
                  {fmt(metrics.platformCounts.desktop_web)}
                </span>
                <span className="latin text-[11px] text-muted">
                  ({pct(metrics.platformCounts.desktop_web, platformTotal)}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {metrics.sortedOs.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
            <span className="text-[11px] font-semibold text-muted">
              {t("siteAnalyticsOsBreakdownLabel")}:
            </span>
            {metrics.sortedOs.map((os) => (
              <span
                key={os.name}
                className="latin inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink"
              >
                <span>{os.name}</span>
                <strong className="font-bold tabular-nums text-green-900">{fmt(os.count)}</strong>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
