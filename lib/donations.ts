import { supabase } from "./supabase";

export type DonationStatus = "pending" | "received" | "added";

export const DONATION_STATUSES: DonationStatus[] = [
  "pending",
  "received",
  "added",
];

export type BookDonation = {
  id: string | number;
  donor_name: string;
  phone: string;
  email: string | null;
  city_address: string | null;
  title: string;
  author: string | null;
  publisher: string | null;
  subject: string | null;
  language: string | null;
  volumes: number | null;
  edition: string | null;
  publication_year: number | null;
  print_type: string | null;
  copies: number;
  notes: string | null;
  status: DonationStatus;
  created_at: string;
  updated_at?: string;
};

export type BookDonationInput = {
  donor_name: string;
  phone: string;
  email?: string | null;
  city_address?: string | null;
  title: string;
  author?: string | null;
  publisher?: string | null;
  subject?: string | null;
  language?: string | null;
  volumes?: number | null;
  edition?: string | null;
  publication_year?: number | null;
  print_type?: string | null;
  copies?: number | null;
  notes?: string | null;
};

export const DONATION_COLUMNS =
  "id,donor_name,phone,email,city_address,title,author,publisher,subject,language,volumes,edition,publication_year,print_type,copies,notes,status,created_at,updated_at";

function cleanText(val: string | null | undefined, maxLen = 240): string | null {
  if (typeof val !== "string") return null;
  const cleaned = val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

function cleanPositiveInt(
  val: number | null | undefined,
  min: number,
  max: number
): number | null {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const intVal = Math.trunc(val);
  if (intVal < min || intVal > max) return null;
  return intVal;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function submitBookDonation(
  input: BookDonationInput
): Promise<{ error: string | null }> {
  const donorName = cleanText(input.donor_name, 160);
  const phone = cleanText(input.phone, 60);
  const title = cleanText(input.title, 300);

  if (!donorName || !phone || !title) {
    return { error: "REQUIRED" };
  }

  const email = cleanText(input.email, 160);
  if (email && !isValidEmail(email)) {
    return { error: "INVALID_EMAIL" };
  }

  const copies = cleanPositiveInt(input.copies ?? 1, 1, 1000);
  if (copies === null) {
    return { error: "INVALID_COPIES" };
  }

  const volumes =
    input.volumes === null || input.volumes === undefined
      ? null
      : cleanPositiveInt(input.volumes, 1, 999);
  if (input.volumes !== null && input.volumes !== undefined && volumes === null) {
    return { error: "INVALID_VOLUMES" };
  }

  const publicationYear =
    input.publication_year === null || input.publication_year === undefined
      ? null
      : cleanPositiveInt(input.publication_year, 1, 2500);

  const payload = {
    donor_name: donorName,
    phone,
    email,
    city_address: cleanText(input.city_address, 300),
    title,
    author: cleanText(input.author, 200),
    publisher: cleanText(input.publisher, 200),
    subject: cleanText(input.subject, 120),
    language: cleanText(input.language, 60),
    volumes,
    edition: cleanText(input.edition, 120),
    publication_year: publicationYear,
    print_type: cleanText(input.print_type, 100),
    copies,
    notes: cleanText(input.notes, 1000),
    status: "pending" as const,
  };

  try {
    // Insert without .select() so anon callers do not need SELECT permission on donor PII
    const { error } = await supabase.from("book_donations").insert(payload);
    if (error) return { error: error.message };
    return { error: null };
  } catch (err) {
    return { error: String((err as Error)?.message ?? err) };
  }
}

export async function notifyDonationSubmission(
  input: BookDonationInput
): Promise<void> {
  try {
    const res = await fetch("/api/notify-donation/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      keepalive: true,
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const data = (await res.json()) as { error?: string };
        if (data?.error) detail = data.error;
      } catch {
        // Ignore JSON parse errors on error responses
      }
      console.warn(
        "[donations] Donation was saved, but email notification failed:",
        detail
      );
    }
  } catch (err) {
    console.warn(
      "[donations] Donation was saved, but email notification request failed:",
      (err as Error)?.message ?? err
    );
  }
}

export async function fetchBookDonations(): Promise<{
  rows: BookDonation[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from("book_donations")
      .select(DONATION_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) return { rows: [], error: error.message };
    return { rows: (data as BookDonation[]) ?? [], error: null };
  } catch (err) {
    return { rows: [], error: String((err as Error)?.message ?? err) };
  }
}

export async function updateBookDonationStatus(
  id: string | number,
  status: DonationStatus
): Promise<{ error: string | null }> {
  if (!DONATION_STATUSES.includes(status)) {
    return { error: "Invalid donation status" };
  }
  const targetId = typeof id === "string" ? id.trim() : id;
  try {
    const { error } = await supabase
      .from("book_donations")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", targetId);

    if (error) return { error: error.message };
    return { error: null };
  } catch (err) {
    return { error: String((err as Error)?.message ?? err) };
  }
}

export const DONATIONS_CHANGED_EVENT = "haqqania:donations-changed";

export function dispatchDonationsChanged(pendingCount?: number): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<{ pendingCount?: number }>(DONATIONS_CHANGED_EVENT, {
      detail: { pendingCount },
    })
  );
}

export async function fetchPendingDonationsCount(): Promise<number> {
  try {
    const { count, error } = await supabase
      .from("book_donations")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending");

    if (error || typeof count !== "number") return 0;
    return count;
  } catch {
    return 0;
  }
}

export async function deleteBookDonation(
  id: string | number
): Promise<{ error: string | null }> {
  if (
    id === null ||
    id === undefined ||
    (typeof id === "string" && id.trim() === "") ||
    (typeof id === "number" && !Number.isFinite(id))
  ) {
    return { error: "Missing donation ID" };
  }
  const targetId = typeof id === "string" ? id.trim() : id;
  try {
    const { error } = await supabase
      .from("book_donations")
      .delete()
      .eq("id", targetId);

    if (error) return { error: error.message };
    return { error: null };
  } catch (err) {
    return { error: String((err as Error)?.message ?? err) };
  }
}
