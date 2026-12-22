"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { initVisitorSession } from "@/lib/analytics";

const SESSION_PING_KEY = "haqqania_pinged";
const DEVICE_ID_KEY = "haqqania_device_id";
const LOCAL_VISIT_COUNT_KEY = "haqqania_visit_count";

type AnalyticsPlatform = "android_app" | "ios_app" | "web";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  // Last-resort RFC-4122-shaped fallback
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function getOrCreateDeviceId(): string | null {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY)?.trim();
    if (existing && /^[0-9a-f-]{16,64}$/i.test(existing)) {
      return existing;
    }
    const created = generateUuid();
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return null;
  }
}

function detectEnvironment(): { isInstalled: boolean; platform: AnalyticsPlatform } {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isInstalled =
    Boolean(window.matchMedia?.("(display-mode: standalone)").matches) ||
    nav.standalone === true;

  const ua = nav.userAgent || "";
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  const platform: AnalyticsPlatform = isInstalled
    ? isIOS
      ? "ios_app"
      : isAndroid
        ? "android_app"
        : "web"
    : "web";

  return { isInstalled, platform };
}

export default function AnalyticsTracker() {
  const pathname = usePathname();
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isSupabaseConfigured) return;
    if (!pathname || pathname === "/admin" || pathname.startsWith("/admin/")) return;

    void initVisitorSession(undefined, pathname);

    if (inFlightRef.current) return;

    let alreadyPinged = false;
    try {
      alreadyPinged = window.sessionStorage.getItem(SESSION_PING_KEY) === "true";
    } catch {
      alreadyPinged = false;
    }
    if (alreadyPinged) return;

    const deviceId = getOrCreateDeviceId();
    if (!deviceId) return;

    inFlightRef.current = true;
    try {
      window.sessionStorage.setItem(SESSION_PING_KEY, "true");
    } catch {
      // Ignore private browsing storage limits
    }

    const { isInstalled, platform } = detectEnvironment();

    void (async () => {
      try {
        let localPrev = 0;
        try {
          const raw = window.localStorage.getItem(LOCAL_VISIT_COUNT_KEY);
          const parsed = raw ? Number.parseInt(raw, 10) : 0;
          if (Number.isFinite(parsed) && parsed > 0) localPrev = parsed;
        } catch {}

        // Read existing visit_count when SELECT is permitted; otherwise fall back to local counter
        let serverPrev = 0;
        try {
          const { data } = await supabase
            .from("app_analytics")
            .select("visit_count")
            .eq("device_id", deviceId)
            .maybeSingle();
          if (data && typeof data.visit_count === "number" && data.visit_count > 0) {
            serverPrev = data.visit_count;
          }
        } catch {
          // Silent fallback when RLS restricts public SELECT
        }

        const nextVisitCount = Math.max(serverPrev, localPrev) + 1;

        const { error } = await supabase.from("app_analytics").upsert(
          {
            device_id: deviceId,
            platform,
            is_installed: isInstalled,
            last_seen: new Date().toISOString(),
            visit_count: nextVisitCount,
          },
          { onConflict: "device_id" }
        );

        if (!error) {
          try {
            window.localStorage.setItem(LOCAL_VISIT_COUNT_KEY, String(nextVisitCount));
          } catch {}
        }
      } catch {
        // Silent tracker: never interrupt public browsing
      }
    })();
  }, [pathname]);

  return null;
}
