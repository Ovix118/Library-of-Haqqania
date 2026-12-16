import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      global: {
        fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
      },
    })
  : createClient("https://placeholder.supabase.co", "placeholder-anon-key", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async () =>
          new Response(JSON.stringify({ message: "Supabase environment variables are not configured." }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }),
      },
    });

export type Book = {
  id: string;
  title: string;
  title_roman: string | null;
  author: string | null;
  author_roman: string | null;
  publisher: string | null;
  subject: string | null;
  language: string | null;
  edition: string | null;
  year: number | null;
  volumes: number | null;
  copies_total: number | null;
  copies_available: number | null;
  shelf: string | null;
  cover_url: string | null;
  pdf_url: string | null;
  notes: string | null;
  created_at: string;
  serial_no: string | null;
  series_no: string | null;
  subject_no: string | null;
  print_type: string | null;
  acquisition: string | null;
  date_added: string | null;
};

export const SUBJECTS = [
  "تفسیر", "اصول تفسیر", "حدیث", "شروحات حدیث", "اصول حدیث", "فقہ", "فتاویٰ", "اصول فقہ",
  "عقائد", "سیرت", "تاریخ", "نحو", "صرف", "بلاغت", "منطق", "ادب", "تصوف و اخلاق", "متفرق",
];
export const LANGUAGES = ["عربی", "اردو", "فارسی", "پشتو", "انگریزی"];

export const SUBJECT_EN: Record<string, string> = {
  "تفسیر": "Tafsir", "اصول تفسیر": "Usul al-Tafsir", "حدیث": "Hadith", "شروحات حدیث": "Hadith commentary",
  "اصول حدیث": "Usul al-Hadith", "فقہ": "Fiqh", "فتاویٰ": "Fatawa", "اصول فقہ": "Usul al-Fiqh",
  "عقائد": "Aqaid", "سیرت": "Sirah", "تاریخ": "History", "نحو": "Nahw", "صرف": "Sarf",
  "بلاغت": "Balaghah", "منطق": "Mantiq", "ادب": "Adab", "تصوف و اخلاق": "Tasawwuf", "متفرق": "Other",
};
export const LANGUAGE_EN: Record<string, string> = {
  "عربی": "Arabic", "اردو": "Urdu", "فارسی": "Persian", "پشتو": "Pashto", "انگریزی": "English",
};

export const BOOK_COLUMNS =
  "id,title,title_roman,author,author_roman,publisher,subject,language,edition,year,volumes,copies_total,copies_available,shelf,cover_url,pdf_url,notes,created_at,serial_no,series_no,subject_no,print_type,acquisition,date_added";

export const PRINT_TYPES = ["مطبوعہ", "قلمی"];
export const ACQUISITIONS = ["قیمتاً", "وقفاً"];
export const VALUE_EN: Record<string, string> = {
  "مطبوعہ": "Printed", "قلمی": "Manuscript", "قیمتاً": "Purchased", "وقفاً": "Waqf (donated)",
};
