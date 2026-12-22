import { isSupabaseConfigured, supabase } from "./supabase";

export type AnalyticsEventType =
  | "visit"
  | "search"
  | "book_view"
  | "category_filter"
  | "language_switch";

export type DeviceType = "mobile" | "tablet" | "desktop";
export type PreferredLang = "ur" | "ar" | "en";
export type OsName = "Android" | "iOS" | "macOS" | "Windows" | "Linux" | "Other";
export type VisitorPlatform =
  | "android_app"
  | "android_web"
  | "ios_app"
  | "ios_web"
  | "desktop_web";

const VISITOR_ID_KEY = "haqqania_visitor_id";
const VISIT_COUNT_KEY = "haqqania_analytics_visit_count";
const VISITOR_INIT_KEY = "haqqania_analytics_initialized";
const FIRST_SEEN_KEY = "haqqania_analytics_first_seen";
const SESSION_VISIT_KEY = "haqqania_analytics_session_visited";

let sessionInitStarted = false;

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
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateVisitorId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = window.localStorage.getItem(VISITOR_ID_KEY)?.trim();
    if (existing && /^[0-9a-f-]{16,64}$/i.test(existing)) {
      return existing;
    }
    const created = generateUuid();
    window.localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return null;
  }
}

export function detectOsName(): OsName {
  if (typeof window === "undefined") return "Other";
  const nav = window.navigator;
  const ua = nav?.userAgent || "";
  const isIPadOS = nav?.platform === "MacIntel" && (nav?.maxTouchPoints ?? 0) > 1;

  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua) || isIPadOS) return "iOS";
  if (/Macintosh|Mac OS X|MacPPC|MacIntel/i.test(ua)) return "macOS";
  if (/Windows|Win32|Win64|WOW64/i.test(ua)) return "Windows";
  if (/Linux|X11|CrOS/i.test(ua)) return "Linux";
  return "Other";
}

export function isInstalledApp(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    const standaloneMatch = Boolean(window.matchMedia?.("(display-mode: standalone)").matches);
    const iosStandalone = nav?.standalone === true;
    const androidReferrer =
      typeof document !== "undefined" &&
      typeof document.referrer === "string" &&
      document.referrer.startsWith("android-app://");
    return standaloneMatch || iosStandalone || androidReferrer;
  } catch {
    return false;
  }
}

export function detectPlatform(osName: OsName = detectOsName()): VisitorPlatform {
  const installed = isInstalledApp();
  if (osName === "Android") {
    return installed ? "android_app" : "android_web";
  }
  if (osName === "iOS") {
    return installed ? "ios_app" : "ios_web";
  }
  return "desktop_web";
}

export function detectDeviceType(): DeviceType {
  if (typeof window === "undefined") return "desktop";
  const nav = window.navigator;
  const ua = nav?.userAgent || "";
  const isIPadOS = nav?.platform === "MacIntel" && (nav?.maxTouchPoints ?? 0) > 1;
  const isTabletUA =
    /iPad|Tablet|PlayBook|Silk/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua)) ||
    isIPadOS;

  if (isTabletUA) return "tablet";

  const isMobileUA =
    /Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  if (isMobileUA) return "mobile";

  if (window.innerWidth > 0 && window.innerWidth < 640) return "mobile";
  return "desktop";
}

export function getPreferredLanguage(explicit?: string | null): PreferredLang {
  if (explicit === "ur" || explicit === "ar" || explicit === "en") {
    return explicit;
  }
  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem("lang");
      if (stored === "ur" || stored === "ar" || stored === "en") {
        return stored;
      }
    } catch {}
    const docLang = document.documentElement?.lang;
    if (docLang === "ur" || docLang === "ar" || docLang === "en") {
      return docLang;
    }
  }
  return "ur";
}

export async function trackEvent(
  eventType: AnalyticsEventType,
  queryText?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  if (typeof window === "undefined" || !isSupabaseConfigured) return;
  try {
    const visitorId = getOrCreateVisitorId();
    if (!visitorId) return;

    const cleanQuery = typeof queryText === "string" ? queryText.trim() : null;
    await supabase.from("analytics_events").insert({
      visitor_id: visitorId,
      event_type: eventType,
      query_text: cleanQuery || null,
      metadata: metadata ?? {},
    });
  } catch {
    // Silent failure: analytics must never disrupt user experience
  }
}

export async function updateVisitorLanguage(lang: PreferredLang): Promise<void> {
  if (typeof window === "undefined" || !isSupabaseConfigured) return;
  try {
    const visitorId = getOrCreateVisitorId();
    if (!visitorId) return;

    await supabase
      .from("analytics_visitors")
      .update({
        preferred_language: lang,
        last_seen_at: new Date().toISOString(),
      })
      .eq("visitor_id", visitorId);
  } catch {
    // Silent failure
  }
}

export async function initVisitorSession(
  preferredLanguage?: string | null,
  path?: string
): Promise<void> {
  if (typeof window === "undefined" || !isSupabaseConfigured) return;
  if (sessionInitStarted) return;

  try {
    if (window.sessionStorage.getItem(SESSION_VISIT_KEY) === "true") {
      return;
    }
  } catch {}

  const visitorId = getOrCreateVisitorId();
  if (!visitorId) return;

  sessionInitStarted = true;
  try {
    window.sessionStorage.setItem(SESSION_VISIT_KEY, "true");
  } catch {}

  try {
    const nowIso = new Date().toISOString();
    const deviceType = detectDeviceType();
    const osName = detectOsName();
    const platform = detectPlatform(osName);
    const lang = getPreferredLanguage(preferredLanguage);

    let localPrevCount = 0;
    let wasInitializedLocally = false;
    let localFirstSeen: string | null = null;
    try {
      const rawCount = window.localStorage.getItem(VISIT_COUNT_KEY);
      const parsed = rawCount ? Number.parseInt(rawCount, 10) : 0;
      if (Number.isFinite(parsed) && parsed > 0) localPrevCount = parsed;
      wasInitializedLocally = window.localStorage.getItem(VISITOR_INIT_KEY) === "true";
      localFirstSeen = window.localStorage.getItem(FIRST_SEEN_KEY);
    } catch {}

    let serverVisitCount = 0;
    let serverFirstSeen: string | null = null;
    try {
      const { data } = await supabase
        .from("analytics_visitors")
        .select("visit_count,first_seen_at")
        .eq("visitor_id", visitorId)
        .maybeSingle();
      if (data) {
        if (typeof data.visit_count === "number" && data.visit_count > 0) {
          serverVisitCount = data.visit_count;
        }
        if (typeof data.first_seen_at === "string" && data.first_seen_at) {
          serverFirstSeen = data.first_seen_at;
        }
      }
    } catch {
      // RLS may disallow anonymous SELECT; rely on local state
    }

    const nextVisitCount = Math.max(serverVisitCount, localPrevCount) + 1;
    let visitorSaved = false;

    const sharedFields = {
      last_seen_at: nowIso,
      visit_count: nextVisitCount,
      device_type: deviceType,
      preferred_language: lang,
      platform,
      os_name: osName,
    };

    if (serverFirstSeen) {
      const { error } = await supabase
        .from("analytics_visitors")
        .update(sharedFields)
        .eq("visitor_id", visitorId);
      visitorSaved = !error;
    } else if (!wasInitializedLocally) {
      const { error } = await supabase.from("analytics_visitors").upsert(
        {
          visitor_id: visitorId,
          first_seen_at: nowIso,
          ...sharedFields,
        },
        { onConflict: "visitor_id" }
      );
      visitorSaved = !error;
      if (visitorSaved) {
        localFirstSeen = nowIso;
      }
    } else {
      const { error } = await supabase.from("analytics_visitors").upsert(
        {
          visitor_id: visitorId,
          ...sharedFields,
        },
        { onConflict: "visitor_id" }
      );
      if (!error) {
        visitorSaved = true;
      } else {
        const { error: retryErr } = await supabase.from("analytics_visitors").upsert(
          {
            visitor_id: visitorId,
            first_seen_at: localFirstSeen || nowIso,
            ...sharedFields,
          },
          { onConflict: "visitor_id" }
        );
        visitorSaved = !retryErr;
      }
    }

    if (visitorSaved) {
      try {
        window.localStorage.setItem(VISIT_COUNT_KEY, String(nextVisitCount));
        window.localStorage.setItem(VISITOR_INIT_KEY, "true");
        if (localFirstSeen) {
          window.localStorage.setItem(FIRST_SEEN_KEY, localFirstSeen);
        } else if (!window.localStorage.getItem(FIRST_SEEN_KEY)) {
          window.localStorage.setItem(FIRST_SEEN_KEY, nowIso);
        }
      } catch {}
    }

    await trackEvent("visit", undefined, {
      path: path || "/",
      device_type: deviceType,
      preferred_language: lang,
      platform,
      os_name: osName,
    });
  } catch {
    // Silent failure
  }
}
