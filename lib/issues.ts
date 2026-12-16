import { supabase } from "./supabase";

export type AvailableBookOption = {
  id: string;
  title: string;
  author: string | null;
  shelf: string | null;
  serial_no: string | null;
  copies_total: number | null;
  copies_available: number | null;
};

export type BookIssueStatus = "issued" | "returned";

export type BookIssueBookRef = {
  id: string;
  title: string;
  author: string | null;
  shelf: string | null;
  serial_no: string | null;
  copies_total: number | null;
  copies_available: number | null;
};

export type BookIssue = {
  id: string;
  book_id: string;
  borrower_type: string;
  borrower_name: string;
  borrower_class_or_dept: string | null;
  borrower_phone: string | null;
  issued_date: string;
  due_date: string;
  returned_date: string | null;
  status: BookIssueStatus;
  notes: string | null;
  created_at: string;
  book: BookIssueBookRef | null;
};

export type CreateBookIssueInput = {
  book_id: string;
  borrower_type: string;
  borrower_name: string;
  borrower_class_or_dept?: string | null;
  borrower_phone?: string | null;
  issued_date: string;
  due_date: string;
  notes?: string | null;
};

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const parts = baseIso.split("-").map(Number);
  const dt =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isIssueOverdue(
  issue: Pick<BookIssue, "status" | "due_date">,
  todayIso = getLocalTodayIso()
): boolean {
  return issue.status === "issued" && Boolean(issue.due_date) && issue.due_date < todayIso;
}

function cleanText(val: string | null | undefined, maxLen = 240): string | null {
  if (typeof val !== "string") return null;
  const cleaned = val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLen);
}

export async function fetchAvailableBooks(
  search = ""
): Promise<{ rows: AvailableBookOption[]; error: string | null }> {
  try {
    let query = supabase
      .from("books")
      .select("id,title,author,shelf,serial_no,copies_total,copies_available")
      .gt("copies_available", 0)
      .order("title", { ascending: true })
      .limit(80);

    const trimmed = search.trim();
    if (trimmed) {
      const safe = trimmed.replace(/[,()]/g, " ").trim();
      if (safe) {
        query = query.or(
          `title.ilike.%${safe}%,title_roman.ilike.%${safe}%,author.ilike.%${safe}%,author_roman.ilike.%${safe}%,serial_no.ilike.%${safe}%,shelf.ilike.%${safe}%`
        );
      }
    }

    const { data, error } = await query;
    if (error) return { rows: [], error: error.message };
    return { rows: (data as AvailableBookOption[]) ?? [], error: null };
  } catch (err) {
    return { rows: [], error: String((err as Error)?.message ?? err) };
  }
}

export async function fetchBookIssues(): Promise<{
  rows: BookIssue[];
  error: string | null;
}> {
  try {
    const { data, error } = await supabase
      .from("book_issues")
      .select(
        "id,book_id,borrower_type,borrower_name,borrower_class_or_dept,borrower_phone,issued_date,due_date,returned_date,status,notes,created_at,books(id,title,author,shelf,serial_no,copies_total,copies_available)"
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) return { rows: [], error: error.message };

    const normalized: BookIssue[] = ((data ?? []) as Array<Record<string, unknown>>).map(
      (row) => {
        const rawBook = row.books;
        const book = Array.isArray(rawBook)
          ? ((rawBook[0] as BookIssueBookRef | undefined) ?? null)
          : ((rawBook as BookIssueBookRef | null | undefined) ?? null);
        return {
          id: String(row.id ?? ""),
          book_id: String(row.book_id ?? ""),
          borrower_type: String(row.borrower_type ?? "student"),
          borrower_name: String(row.borrower_name ?? ""),
          borrower_class_or_dept:
            row.borrower_class_or_dept != null ? String(row.borrower_class_or_dept) : null,
          borrower_phone: row.borrower_phone != null ? String(row.borrower_phone) : null,
          issued_date: String(row.issued_date ?? ""),
          due_date: String(row.due_date ?? ""),
          returned_date: row.returned_date != null ? String(row.returned_date) : null,
          status: row.status === "returned" ? "returned" : "issued",
          notes: row.notes != null ? String(row.notes) : null,
          created_at: String(row.created_at ?? ""),
          book,
        };
      }
    );

    return { rows: normalized, error: null };
  } catch (err) {
    return { rows: [], error: String((err as Error)?.message ?? err) };
  }
}

export async function issueBook(
  input: CreateBookIssueInput
): Promise<{ error: string | null }> {
  const bookId = cleanText(input.book_id, 64);
  const borrowerType = cleanText(input.borrower_type, 100);
  const borrowerName = cleanText(input.borrower_name, 160);
  const issuedDate = cleanText(input.issued_date, 20);
  const dueDate = cleanText(input.due_date, 20);

  if (!bookId || !borrowerType || !borrowerName || !issuedDate || !dueDate) {
    return { error: "REQUIRED" };
  }

  try {
    // 1. Re-verify copies_available > 0 on the selected book
    const { data: bookRow, error: bookErr } = await supabase
      .from("books")
      .select("id,copies_available")
      .eq("id", bookId)
      .maybeSingle();

    if (bookErr) return { error: bookErr.message };
    const currentAvail =
      typeof bookRow?.copies_available === "number" ? bookRow.copies_available : 0;
    if (!bookRow || currentAvail <= 0) {
      return { error: "NO_COPIES" };
    }

    // 2. Insert the new record into book_issues with status: 'issued'
    const { data: inserted, error: insertErr } = await supabase
      .from("book_issues")
      .insert({
        book_id: bookId,
        borrower_type: borrowerType,
        borrower_name: borrowerName,
        borrower_class_or_dept: cleanText(input.borrower_class_or_dept, 160),
        borrower_phone: cleanText(input.borrower_phone, 60),
        issued_date: issuedDate,
        due_date: dueDate,
        status: "issued",
        notes: cleanText(input.notes, 600),
      })
      .select("id")
      .single();

    if (insertErr || !inserted) {
      return { error: insertErr?.message ?? "Failed to insert book issue." };
    }

    // 3. Decrement copies_available by 1 on books (with optimistic match; rollback insert on failure)
    const nextAvail = Math.max(0, currentAvail - 1);
    const { data: updatedBook, error: updateErr } = await supabase
      .from("books")
      .update({ copies_available: nextAvail })
      .eq("id", bookId)
      .eq("copies_available", currentAvail)
      .select("id");

    if (updateErr || !updatedBook || updatedBook.length === 0) {
      await supabase.from("book_issues").delete().eq("id", inserted.id);
      return {
        error: updateErr?.message ?? "Book availability changed; please try again.",
      };
    }

    return { error: null };
  } catch (err) {
    return { error: String((err as Error)?.message ?? err) };
  }
}

export async function markBookReturned(
  issueId: string
): Promise<{ error: string | null }> {
  const cleanId = cleanText(issueId, 64);
  if (!cleanId) return { error: "Invalid issue ID." };

  try {
    const { data: issueRow, error: fetchErr } = await supabase
      .from("book_issues")
      .select("id,book_id,status")
      .eq("id", cleanId)
      .maybeSingle();

    if (fetchErr) return { error: fetchErr.message };
    if (!issueRow) return { error: "Issue record not found." };
    if (issueRow.status !== "issued") {
      return { error: "Book is already marked as returned." };
    }

    const today = getLocalTodayIso();
    const { data: updatedIssue, error: updateIssueErr } = await supabase
      .from("book_issues")
      .update({ status: "returned", returned_date: today })
      .eq("id", cleanId)
      .eq("status", "issued")
      .select("id");

    if (updateIssueErr || !updatedIssue || updatedIssue.length === 0) {
      return {
        error: updateIssueErr?.message ?? "Could not update issue record.",
      };
    }

    const { data: bookRow, error: bookFetchErr } = await supabase
      .from("books")
      .select("id,copies_total,copies_available")
      .eq("id", issueRow.book_id)
      .maybeSingle();

    if (!bookFetchErr && bookRow) {
      const avail =
        typeof bookRow.copies_available === "number" ? bookRow.copies_available : 0;
      const total =
        typeof bookRow.copies_total === "number" ? bookRow.copies_total : null;
      const nextAvail = total != null ? Math.min(total, avail + 1) : avail + 1;

      const { error: bookUpdateErr } = await supabase
        .from("books")
        .update({ copies_available: nextAvail })
        .eq("id", issueRow.book_id);

      if (bookUpdateErr) {
        return { error: bookUpdateErr.message };
      }
    }

    return { error: null };
  } catch (err) {
    return { error: String((err as Error)?.message ?? err) };
  }
}
