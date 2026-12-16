"use client";
import { ReactNode, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

export default function AdminGate({ children }: { children: ReactNode }) {
  const { t, numLocale } = useI18n();
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [issuedCount, setIssuedCount] = useState<number>(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data.session);
      })
      .catch(() => {
        if (active) setSession(null);
      });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => {
      if (active) setSession(s);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (session === undefined) return;
    if (!session) {
      setIsAdmin(null);
      fetch("/api/admin/session/", { method: "DELETE" }).catch(() => {});
      return;
    }

    setIsAdmin(null);
    (async () => {
      try {
        const res = await fetch("/api/admin/session/", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        if (!active) return;
        if (res.ok) {
          setIsAdmin(true);
          return;
        }
        if (res.status === 401 || res.status === 403) {
          setIsAdmin(false);
          return;
        }
        // Fallback to direct RPC check only if server route is temporarily unreachable
        const { data } = await supabase.rpc("is_admin");
        if (active) setIsAdmin(Boolean(data));
      } catch {
        try {
          const { data } = await supabase.rpc("is_admin");
          if (active) setIsAdmin(Boolean(data));
        } catch {
          if (active) setIsAdmin(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [session]);

  const handleSignOut = async () => {
    try {
      await fetch("/api/admin/session/", { method: "DELETE" });
    } catch {}
    await supabase.auth.signOut().catch(() => {});
  };

  const loadPendingCount = useCallback(async () => {
    try {
      const { count, error } = await supabase
        .from("book_donations")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (!error && typeof count === "number") {
        setPendingCount(count);
      }
    } catch {}
  }, []);

  const loadIssuedCount = useCallback(async () => {
    try {
      const { count, error } = await supabase
        .from("book_issues")
        .select("id", { count: "exact", head: true })
        .eq("status", "issued");
      if (!error && typeof count === "number") {
        setIssuedCount(count);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    loadPendingCount();
    loadIssuedCount();
    const onRefreshDonations = () => {
      loadPendingCount();
    };
    const onRefreshIssues = () => {
      loadIssuedCount();
    };
    window.addEventListener("donations-updated", onRefreshDonations);
    window.addEventListener("issues-updated", onRefreshIssues);
    return () => {
      window.removeEventListener("donations-updated", onRefreshDonations);
      window.removeEventListener("issues-updated", onRefreshIssues);
    };
  }, [isAdmin, loadPendingCount, loadIssuedCount]);

  if (session === undefined) return <p className="py-20 text-center text-muted">{t("loading")}</p>;

  if (!session) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr("");
          try {
            const { error } = await supabase.auth.signInWithPassword({
              email: email.trim(),
              password,
            });
            if (error) setErr(t("loginFail"));
          } catch {
            setErr(t("loginFail"));
          } finally {
            setBusy(false);
          }
        }}
        className="mx-auto mt-10 max-w-sm rounded-2xl border border-line bg-card p-6"
      >
        <h1 className="nastaliq mb-4 text-xl font-bold text-green-900">{t("admin")}</h1>
        <label className="mb-3 block text-sm">
          {t("email")}
          <input
            type="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5"
            autoComplete="username"
          />
        </label>
        <label className="mb-4 block text-sm">
          {t("password")}
          <input
            type="password"
            required
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5"
            autoComplete="current-password"
          />
        </label>
        {err && <p className="mb-3 text-sm text-no">{err}</p>}
        <button
          disabled={busy}
          className="w-full rounded-lg bg-green-800 py-2.5 font-semibold text-white disabled:opacity-60"
        >
          {busy ? t("loading") : t("login")}
        </button>
      </form>
    );
  }

  if (isAdmin === null) return <p className="py-20 text-center text-muted">{t("loading")}</p>;
  if (!isAdmin) {
    return (
      <div className="py-20 text-center">
        <p className="text-no">{t("notAdmin")}</p>
        <button onClick={handleSignOut} className="mt-4 text-sm text-green-800 underline">
          {t("logout")}
        </button>
      </div>
    );
  }

  const isManage =
    pathname === "/admin" ||
    pathname === "/admin/" ||
    pathname?.startsWith("/admin/edit") ||
    pathname?.startsWith("/admin/import");
  const isIssues = pathname?.startsWith("/admin/issues");
  const isQrLabels = pathname?.startsWith("/admin/qr-labels");
  const isStats = pathname?.startsWith("/admin/stats");
  const isDonations = pathname?.startsWith("/admin/donations");
  const isTimings = pathname?.startsWith("/admin/timings");
  const isHistory = pathname?.startsWith("/admin/history");
  const isSettingsAndLogs = Boolean(isStats || isDonations || isTimings || isHistory);

  const primaryTabCls = (active: boolean) =>
    `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition sm:text-sm ${
      active
        ? "bg-[#134E3A] text-white shadow-xs"
        : "text-green-900/85 hover:bg-gold-soft/45 hover:text-green-900"
    }`;

  const subTabCls = (active: boolean) =>
    `inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
      active
        ? "bg-card text-green-900 shadow-xs ring-1 ring-line"
        : "text-muted hover:text-green-900"
    }`;

  return (
    <div className="pt-5 print:pt-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-line pb-3 print:hidden">
        {/* 4 Primary Executive Tabs in one neat non-wrapping row */}
        <nav
          aria-label={t("admin")}
          className="chips flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto py-0.5"
        >
          <Link href="/admin/" className={primaryTabCls(Boolean(isManage))}>
            {t("adminTabBooks")}
          </Link>

          <Link href="/admin/issues/" className={primaryTabCls(Boolean(isIssues))}>
            <span>{t("adminTabIssues")}</span>
            {issuedCount > 0 && (
              <span
                className={`latin inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${
                  isIssues ? "bg-gold text-green-900" : "bg-green-800 text-white"
                }`}
              >
                {issuedCount.toLocaleString(numLocale)}
              </span>
            )}
          </Link>

          <Link href="/admin/qr-labels/" className={primaryTabCls(Boolean(isQrLabels))}>
            {t("adminTabQr")}
          </Link>

          <Link href="/admin/stats/" className={primaryTabCls(isSettingsAndLogs)}>
            <span>{t("adminTabSettings")}</span>
            {pendingCount > 0 && (
              <span
                className={`latin inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${
                  isSettingsAndLogs ? "bg-gold text-green-900" : "bg-gold text-green-900"
                }`}
              >
                {pendingCount.toLocaleString(numLocale)}
              </span>
            )}
          </Link>
        </nav>

        {/* Compact utility actions aligned on the opposite side */}
        <div className="flex shrink-0 items-center gap-2 ltr:ml-auto rtl:mr-auto">
          <span
            className="latin hidden max-w-44 truncate text-xs text-muted xl:inline-block"
            dir="ltr"
            title={session.user.email ?? undefined}
          >
            {session.user.email}
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-medium text-green-900 transition hover:bg-gold-soft/40"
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
                d="M14 5h5v5m0-5L10 14M19 13v5a1 1 0 01-1 1H6a1 1 0 01-1-1V6a1 1 0 011-1h5"
              />
            </svg>
            <span>{t("viewPublicSiteShort")}</span>
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper/70 px-2.5 py-1.5 text-xs font-medium text-ink transition hover:border-no/40 hover:bg-no-soft/60 hover:text-no"
          >
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3"
              />
            </svg>
            <span>{t("logoutShort")}</span>
          </button>
        </div>
      </div>

      {/* Sub-tabs inside Settings & Logs */}
      {isSettingsAndLogs && (
        <div className="mb-5 flex flex-wrap items-center gap-1 rounded-xl border border-line bg-paper/80 p-1 print:hidden">
          <Link href="/admin/stats/" className={subTabCls(Boolean(isStats))}>
            {t("adminStatsTab")}
          </Link>
          <Link href="/admin/donations/" className={subTabCls(Boolean(isDonations))}>
            <span>{t("donationsTab")}</span>
            {pendingCount > 0 && (
              <span className="latin inline-flex min-w-4.5 items-center justify-center rounded-full bg-gold px-1.5 py-0.5 text-[10px] font-bold leading-none text-green-900 tabular-nums">
                {pendingCount.toLocaleString(numLocale)}
              </span>
            )}
          </Link>
          <Link href="/admin/timings/" className={subTabCls(Boolean(isTimings))}>
            {t("timingsTab")}
          </Link>
          <Link href="/admin/history/" className={subTabCls(Boolean(isHistory))}>
            {t("activityLogTab")}
          </Link>
        </div>
      )}

      {children}
    </div>
  );
}
