"use client";
import { useCallback, useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

const GITHUB_RELEASE_API =
  "https://api.github.com/repos/Ovix118/Haqqania-Library/releases/tags/v1.0.0";

type AnalyticsSummary = {
  installedTotal: number;
  installedAndroid: number;
  installedIos: number;
  totalVisitors: number;
  activeLast7Days: number;
  apkDownloads: number;
};

const ZERO_SUMMARY: AnalyticsSummary = {
  installedTotal: 0,
  installedAndroid: 0,
  installedIos: 0,
  totalVisitors: 0,
  activeLast7Days: 0,
  apkDownloads: 0,
};

export default function AppAnalyticsCard() {
  const { t, numLocale } = useI18n();
  const [stats, setStats] = useState<AnalyticsSummary>(ZERO_SUMMARY);
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const fetchSupabaseCounts = async () => {
      if (!isSupabaseConfigured) {
        return {
          installedTotal: 0,
          installedAndroid: 0,
          installedIos: 0,
          totalVisitors: 0,
          activeLast7Days: 0,
        };
      }
      try {
        const [totalRes, installedRes, androidRes, iosRes, active7Res] = await Promise.all([
          supabase.from("app_analytics").select("device_id", { count: "exact", head: true }),
          supabase
            .from("app_analytics")
            .select("device_id", { count: "exact", head: true })
            .eq("is_installed", true),
          supabase
            .from("app_analytics")
            .select("device_id", { count: "exact", head: true })
            .eq("is_installed", true)
            .eq("platform", "android_app"),
          supabase
            .from("app_analytics")
            .select("device_id", { count: "exact", head: true })
            .eq("is_installed", true)
            .eq("platform", "ios_app"),
          supabase
            .from("app_analytics")
            .select("device_id", { count: "exact", head: true })
            .gte("last_seen", sevenDaysAgo),
        ]);

        return {
          totalVisitors: !totalRes.error && typeof totalRes.count === "number" ? totalRes.count : 0,
          installedTotal:
            !installedRes.error && typeof installedRes.count === "number" ? installedRes.count : 0,
          installedAndroid:
            !androidRes.error && typeof androidRes.count === "number" ? androidRes.count : 0,
          installedIos: !iosRes.error && typeof iosRes.count === "number" ? iosRes.count : 0,
          activeLast7Days:
            !active7Res.error && typeof active7Res.count === "number" ? active7Res.count : 0,
        };
      } catch {
        return {
          installedTotal: 0,
          installedAndroid: 0,
          installedIos: 0,
          totalVisitors: 0,
          activeLast7Days: 0,
        };
      }
    };

    const fetchGithubDownloads = async (): Promise<number> => {
      try {
        const res = await fetch(GITHUB_RELEASE_API, {
          headers: { Accept: "application/vnd.github+json" },
          signal,
        });
        if (!res.ok) return 0;
        const data = (await res.json()) as {
          assets?: Array<{ name?: string; download_count?: unknown }>;
        };
        const assets = Array.isArray(data?.assets) ? data.assets : [];
        const apkAsset =
          assets.find((a) => typeof a.name === "string" && a.name.toLowerCase().endsWith(".apk")) ??
          assets[0];
        const count = apkAsset?.download_count;
        return typeof count === "number" && Number.isFinite(count) && count >= 0 ? count : 0;
      } catch {
        return 0;
      }
    };

    const [dbStats, apkDownloads] = await Promise.all([
      fetchSupabaseCounts(),
      fetchGithubDownloads(),
    ]);

    if (signal?.aborted) return;

    setStats({
      ...dbStats,
      apkDownloads,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadStats(controller.signal);
    return () => controller.abort();
  }, [loadStats]);

  const fmt = (val: number) => val.toLocaleString(numLocale);

  const webVisitors = Math.max(
    0,
    stats.totalVisitors - stats.installedAndroid - stats.installedIos
  );
  const breakdownTotal = stats.installedAndroid + stats.installedIos + webVisitors;
  const pct = (part: number) =>
    breakdownTotal > 0 ? Math.round((part / breakdownTotal) * 100) : 0;

  const androidWidth = breakdownTotal > 0 ? (stats.installedAndroid / breakdownTotal) * 100 : 0;
  const iosWidth = breakdownTotal > 0 ? (stats.installedIos / breakdownTotal) * 100 : 0;
  const webWidth = breakdownTotal > 0 ? Math.max(0, 100 - androidWidth - iosWidth) : 0;

  return (
    <section aria-label={t("analyticsCardTitle")} className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="nastaliq text-xl font-bold text-green-900 sm:text-2xl">
            {t("analyticsCardTitle")}
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            {t("analyticsSubtitle")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3.5 py-2 text-xs font-semibold text-green-900 shadow-xs transition hover:bg-gold-soft/45 disabled:opacity-60 sm:text-sm"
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

      {/* 4 Balanced KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. Installed App Users */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-card p-4 text-start shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ok-soft text-[#134E3A]"
            >
              {/* Smartphone icon */}
              <svg
                className="h-4.5 w-4.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
                <path strokeLinecap="round" d="M10.5 18h3" />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">
              {t("analyticsInstalledUsers")}
            </p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-green-900">
            {fmt(stats.installedTotal)}
          </p>
          <div className="mt-3 inline-flex w-fit flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border border-line/80 bg-paper/75 px-2 py-1 text-[11px] font-medium text-muted">
            <span>
              {t("analyticsAndroid")}:{" "}
              <strong className="latin font-semibold tabular-nums text-ink">
                {fmt(stats.installedAndroid)}
              </strong>
            </span>
            <span aria-hidden="true" className="text-gold">
              •
            </span>
            <span>
              {t("analyticsIphone")}:{" "}
              <strong className="latin font-semibold tabular-nums text-ink">
                {fmt(stats.installedIos)}
              </strong>
            </span>
          </div>
        </div>

        {/* 2. Total Visitors */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-card p-4 text-start shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-paper text-green-900"
            >
              {/* Users icon */}
              <svg
                className="h-4.5 w-4.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2m7-10a4 4 0 100-8 4 4 0 000 8zm13 10v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"
                />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">
              {t("analyticsTotalVisitors")}
            </p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-green-900">
            {fmt(stats.totalVisitors)}
          </p>
          <p className="mt-3 text-[11px] text-muted">
            {t("analyticsWebBrowser")}:{" "}
            <strong className="latin font-semibold tabular-nums text-ink">
              {fmt(webVisitors)}
            </strong>
          </p>
        </div>

        {/* 3. Active Last 7 Days */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-card p-4 text-start shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ok-soft/90 text-ok"
            >
              {/* Activity icon */}
              <svg
                className="h-4.5 w-4.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M22 12h-4l-3 9-6-18-3 9H2"
                />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">
              {t("analyticsActive7d")}
            </p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-ok">
            {fmt(stats.activeLast7Days)}
          </p>
          <p className="mt-3 text-[11px] text-muted">
            <span className="latin font-semibold tabular-nums text-ink">
              {stats.totalVisitors > 0
                ? `${Math.min(100, Math.round((stats.activeLast7Days / stats.totalVisitors) * 100))}%`
                : "0%"}
            </span>{" "}
            {t("analyticsTotalVisitors")}
          </p>
        </div>

        {/* 4. APK Downloads */}
        <div className="flex flex-col justify-between rounded-xl border border-gold/55 bg-gold-soft/20 p-4 text-start shadow-xs">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-[#134E3A]"
            >
              {/* Download icon */}
              <svg
                className="h-4.5 w-4.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 3v11m0 0l-3.5-3.5M12 14l3.5-3.5M5 17v1.5A2.5 2.5 0 007.5 21h9a2.5 2.5 0 002.5-2.5V17"
                />
              </svg>
            </span>
            <p className="text-xs font-semibold text-muted">
              {t("analyticsApkShort")}
            </p>
          </div>
          <p className="latin mt-3 text-3xl font-bold leading-none tabular-nums text-[#134E3A]">
            {fmt(stats.apkDownloads)}
          </p>
          <p className="latin mt-3 text-[11px] font-medium text-muted" dir="ltr">
            GitHub Release v1.0.0
          </p>
        </div>
      </div>

      {/* Platform Breakdown Bar & Summary */}
      <div className="rounded-xl border border-line bg-card p-4 shadow-xs sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="naskh text-sm font-bold text-green-900 sm:text-base">
            {t("analyticsPlatformBreakdown")}
          </h2>
          <span className="latin text-xs font-semibold tabular-nums text-muted">
            {fmt(breakdownTotal)} {t("analyticsTotalVisitors")}
          </span>
        </div>

        {/* Horizontal Ratio Bar */}
        <div className="overflow-hidden rounded-full border border-line/80 bg-paper">
          <svg
            viewBox="0 0 100 6"
            preserveAspectRatio="none"
            className="block h-3.5 w-full"
            role="img"
            aria-label={t("analyticsPlatformBreakdown")}
          >
            <rect x="0" y="0" width="100" height="6" fill="transparent" />
            {androidWidth > 0 && (
              <rect x="0" y="0" width={androidWidth} height="6" fill="#134E3A" />
            )}
            {iosWidth > 0 && (
              <rect x={androidWidth} y="0" width={iosWidth} height="6" fill="#D4AF37" />
            )}
            {webWidth > 0 && (
              <rect
                x={androidWidth + iosWidth}
                y="0"
                width={webWidth}
                height="6"
                fill="#7A8A82"
              />
            )}
          </svg>
        </div>

        {breakdownTotal === 0 ? (
          <p className="mt-3 text-xs text-muted">{t("analyticsNoDataYet")}</p>
        ) : null}

        {/* 3-Item Platform Legend */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#134E3A]"
              />
              <span className="text-xs font-semibold text-ink">
                {t("analyticsAndroidApp")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="latin text-sm font-bold tabular-nums text-green-900">
                {fmt(stats.installedAndroid)}
              </span>
              <span className="latin text-[11px] font-medium tabular-nums text-muted">
                ({pct(stats.installedAndroid)}%)
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#D4AF37]"
              />
              <span className="text-xs font-semibold text-ink">
                {t("analyticsIosApp")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="latin text-sm font-bold tabular-nums text-green-900">
                {fmt(stats.installedIos)}
              </span>
              <span className="latin text-[11px] font-medium tabular-nums text-muted">
                ({pct(stats.installedIos)}%)
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-line/70 bg-paper/55 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#7A8A82]"
              />
              <span className="text-xs font-semibold text-ink">
                {t("analyticsWebBrowser")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="latin text-sm font-bold tabular-nums text-green-900">
                {fmt(webVisitors)}
              </span>
              <span className="latin text-[11px] font-medium tabular-nums text-muted">
                ({pct(webVisitors)}%)
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
