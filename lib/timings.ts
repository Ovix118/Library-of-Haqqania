import { supabase } from "./supabase";

export type LibraryTimings = {
  open_days_ur: string;
  open_days_ar: string;
  open_days_en: string;
  morning_ur: string;
  morning_ar: string;
  morning_en: string;
  afternoon_ur: string;
  afternoon_ar: string;
  afternoon_en: string;
  evening_ur: string;
  evening_ar: string;
  evening_en: string;
  holiday_ur: string;
  holiday_ar: string;
  holiday_en: string;
};

export const DEFAULT_TIMINGS: LibraryTimings = {
  open_days_ur: "ہفتہ تا جمعرات (ہفتے میں 6 دن)",
  open_days_ar: "من السبت إلى الخميس (6 أيام في الأسبوع)",
  open_days_en: "Saturday to Thursday (6 days a week)",
  morning_ur: "صبح 9:30 تا دوپہر 12:00 بجے",
  morning_ar: "9:30 صباحاً – 12:00 ظهراً",
  morning_en: "9:30 AM – 12:00 PM",
  afternoon_ur: "دوپہر 2:00 تا شام 5:00 بجے",
  afternoon_ar: "2:00 ظهراً – 5:00 عصراً",
  afternoon_en: "2:00 PM – 5:00 PM",
  evening_ur: "شام 5:00 تا رات 8:00 بجے",
  evening_ar: "5:00 عصراً – 8:00 مساءً",
  evening_en: "5:00 PM – 8:00 PM",
  holiday_ur: "جمعہ کو کتب خانہ بند رہتا ہے",
  holiday_ar: "المكتبة مغلقة يوم الجمعة",
  holiday_en: "Closed on Fridays",
};

const TIMINGS_KEYS = Object.keys(DEFAULT_TIMINGS) as (keyof LibraryTimings)[];
const TIMINGS_SELECT = ["id", ...TIMINGS_KEYS].join(",");

export function mergeWithDefaultTimings(raw: Partial<Record<keyof LibraryTimings, string | null>> | null | undefined): LibraryTimings {
  const merged = { ...DEFAULT_TIMINGS };
  if (!raw) return merged;
  for (const key of TIMINGS_KEYS) {
    const val = raw[key];
    if (typeof val === "string" && val.trim()) {
      merged[key] = val.trim();
    }
  }
  return merged;
}

export async function fetchLibraryTimings(): Promise<LibraryTimings> {
  try {
    const { data, error } = await supabase
      .from("library_settings")
      .select(TIMINGS_SELECT)
      .eq("id", "timings")
      .maybeSingle();

    if (error || !data) {
      return { ...DEFAULT_TIMINGS };
    }
    return mergeWithDefaultTimings(data as unknown as Partial<Record<keyof LibraryTimings, string | null>>);
  } catch {
    return { ...DEFAULT_TIMINGS };
  }
}

export async function saveLibraryTimings(
  timings: LibraryTimings
): Promise<{ error: string | null }> {
  const payload: Record<string, string> = {
    id: "timings",
    updated_at: new Date().toISOString(),
  };
  for (const key of TIMINGS_KEYS) {
    payload[key] = (timings[key].trim() || DEFAULT_TIMINGS[key]).slice(0, 160);
  }

  try {
    const { error } = await supabase
      .from("library_settings")
      .upsert(payload, { onConflict: "id" });

    return { error: error ? error.message : null };
  } catch (err) {
    return { error: String((err as Error)?.message ?? "Network error") };
  }
}
