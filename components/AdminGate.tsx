"use client";
import { ReactNode, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { DONATIONS_CHANGED_EVENT, fetchPendingDonationsCount } from "@/lib/donations";
import { useI18n } from "@/lib/i18n";

export default function AdminGate({ children }: { children: ReactNode }) {
  const { t, numLocale } = useI18n();
  const pathname = usePathname();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [pendingDonations, setPendingDonations] = useState(0);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const sessionUserIdRef = useRef<string | null | undefined>(undefined);
  const resolvedAdminUserIdRef = useRef<string | null>(null);
  const syncedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      setShowPassword(false);
    };
  }, [pathname]);

  useEffect(() => {
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        sessionUserIdRef.current = data.session?.user?.id ?? null;
        setSession(data.session);
      })
      .catch(() => {
        if (!active) return;
        sessionUserIdRef.current = null;
        setSession(null);
      });

    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      const nextUserId = nextSession?.user?.id ?? null;

      // Ignore repeated SIGNED_IN / TOKEN_REFRESHED for the same user (e.g. tab focus)
      if (sessionUserIdRef.current !== undefined && nextUserId === sessionUserIdRef.current) {
        if (
          event === "TOKEN_REFRESHED" &&
          nextSession?.access_token &&
          nextSession.access_token !== syncedTokenRef.current
        ) {
          syncedTokenRef.current = nextSession.access_token;
          fetch("/api/admin/session/", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${nextSession.access_token}`,
            },
          }).catch(() => {});
        }
        return;
      }

      sessionUserIdRef.current = nextUserId;
      setSession(nextSession);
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
      resolvedAdminUserIdRef.current = null;
      syncedTokenRef.current = null;
      setIsAdmin(null);
      fetch("/api/admin/session/", { method: "DELETE" }).catch(() => {});
      return;
    }

    const userId = session.user.id;
    // Keep existing admin state intact if this user was already verified
    if (resolvedAdminUserIdRef.current === userId) {
      return;
    }

    setIsAdmin(null);
    (async () => {
      try {
        syncedTokenRef.current = session.access_token;
        const res = await fetch("/api/admin/session/", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        });
        if (!active) return;
        if (res.ok) {
          resolvedAdminUserIdRef.current = userId;
          setIsAdmin(true);
          return;
        }
        if (res.status === 401 || res.status === 403) {
          resolvedAdminUserIdRef.current = userId;
          setIsAdmin(false);
          return;
        }
        // Fallback to direct RPC check only if server route is temporarily unreachable
        const { data } = await supabase.rpc("is_admin");
        if (active) {
          resolvedAdminUserIdRef.current = userId;
          setIsAdmin(Boolean(data));
        }
      } catch {
        try {
          const { data } = await supabase.rpc("is_admin");
          if (active) {
            resolvedAdminUserIdRef.current = userId;
            setIsAdmin(Boolean(data));
          }
        } catch {
          if (active) {
            resolvedAdminUserIdRef.current = userId;
            setIsAdmin(false);
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!isAdmin) {
      setPendingDonations(0);
      return;
    }

    let active = true;
    const refreshCount = async () => {
      const count = await fetchPendingDonationsCount();
      if (active) setPendingDonations(count);
    };

    void refreshCount();

    const onDonationsChanged = (event: Event) => {
      const custom = event as CustomEvent<{ pendingCount?: number }>;
      if (typeof custom.detail?.pendingCount === "number") {
        setPendingDonations(custom.detail.pendingCount);
      } else {
        void refreshCount();
      }
    };

    window.addEventListener(DONATIONS_CHANGED_EVENT, onDonationsChanged);

    const channel = supabase
      .channel("admin-pending-donations")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "book_donations" },
        () => {
          void refreshCount();
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener(DONATIONS_CHANGED_EVENT, onDonationsChanged);
      void supabase.removeChannel(channel);
    };
  }, [isAdmin, pathname]);

  const handleSignOut = async () => {
    try {
      await fetch("/api/admin/session/", { method: "DELETE" });
    } catch {}
    await supabase.auth.signOut().catch(() => {});
  };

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
            if (error) {
              setErr(t("loginFail"));
            } else {
              setShowPassword(false);
            }
          } catch {
            setErr(t("loginFail"));
          } finally {
            setBusy(false);
          }
        }}
        className="mx-auto mt-10 max-w-sm rounded-2xl border border-line bg-card p-6"
      >
        <h1 className="nastaliq mb-4 text-xl font-bold text-green-900">{t("admin")}</h1>
        <label htmlFor="admin-login-email" className="mb-3 block text-sm">
          {t("email")}
          <input
            id="admin-login-email"
            name="admin-login-email"
            type="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5"
            autoComplete="username"
          />
        </label>
        <label htmlFor="admin-login-password" className="mb-4 block text-sm">
          {t("password")}
          <div dir="ltr" className="relative mt-1">
            <input
              id="admin-login-password"
              name="admin-login-password"
              type={showPassword ? "text" : "password"}
              required
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-line bg-white py-2.5 ps-3 pe-10"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? t("hidePassword") : t("showPassword")}
              title={showPassword ? t("hidePassword") : t("showPassword")}
              aria-pressed={showPassword}
              className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted transition hover:bg-paper hover:text-green-900 focus:outline-none focus:ring-2 focus:ring-gold"
            >
              {showPassword ? (
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 3l18 18M10.58 10.58a2 2 0 102.83 2.83M9.88 5.09A9.77 9.77 0 0112 5c4.48 0 8.27 2.94 9.54 7a9.97 9.97 0 01-2.04 3.36M6.61 6.61A9.97 9.97 0 002.46 12c1.27 4.06 5.06 7 9.54 7a9.74 9.74 0 004.39-1.03"
                  />
                </svg>
              ) : (
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M2.46 12C3.73 7.94 7.52 5 12 5s8.27 2.94 9.54 7c-1.27 4.06-5.06 7-9.54 7s-8.27-2.94-9.54-7z"
                  />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
            </button>
          </div>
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
  const isDonations = pathname?.startsWith("/admin/donations");
  const isQrLabels = pathname?.startsWith("/admin/qr-labels");
  const isAnalytics = pathname?.startsWith("/admin/analytics");
  const isStats = pathname?.startsWith("/admin/stats");
  const isTimings = pathname?.startsWith("/admin/timings");
  const isHistory = pathname?.startsWith("/admin/history");
  const isSettingsAndLogs = Boolean(isStats || isTimings || isHistory);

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
        {/* Primary Executive Tabs in one neat non-wrapping row */}
        <nav
          aria-label={t("admin")}
          className="chips flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto py-0.5"
        >
          <Link href="/admin/" className={primaryTabCls(Boolean(isManage))}>
            {t("adminTabBooks")}
          </Link>

          <Link href="/admin/issues/" className={primaryTabCls(Boolean(isIssues))}>
            {t("adminTabIssues")}
          </Link>

          <Link href="/admin/donations/" className={primaryTabCls(Boolean(isDonations))}>
            <span>{t("adminTabDonations")}</span>
            {pendingDonations > 0 && (
              <span
                aria-label={t("donationStatusPending")}
                className={`latin inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${
                  isDonations
                    ? "bg-gold-soft text-green-900"
                    : "bg-no text-white"
                }`}
              >
                {pendingDonations.toLocaleString(numLocale)}
              </span>
            )}
          </Link>

          <Link href="/admin/qr-labels/" className={primaryTabCls(Boolean(isQrLabels))}>
            {t("adminTabQr")}
          </Link>

          <Link href="/admin/analytics/" className={primaryTabCls(Boolean(isAnalytics))}>
            {t("adminTabAnalytics")}
          </Link>

          <Link href="/admin/stats/" className={primaryTabCls(isSettingsAndLogs)}>
            <span>{t("adminTabSettings")}</span>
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
