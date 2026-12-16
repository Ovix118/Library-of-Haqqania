export type IssueStatus = "issued" | "returned";

export type BorrowerRoleChoice = "student" | "teacher" | "custom";

export type IssueFilter = "issued" | "overdue" | "returned" | "all";

export type IssueBookSummary = {
  id: string;
  title: string;
  title_roman?: string | null;
  author: string | null;
  shelf: string | null;
  serial_no?: string | null;
  copies_available: number | null;
  copies_total: number | null;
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
  status: IssueStatus;
  notes: string | null;
  created_at: string;
  book?: IssueBookSummary | null;
};

/**
 * Returns YYYY-MM-DD in the user's local timezone so dates match the madrasa's
 * wall calendar (PKT / UTC+5) rather than shifting across midnight in UTC.
 */
export function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Normalize an ISO date or timestamp string to YYYY-MM-DD for reliable date comparisons.
 */
export function toDateOnly(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 10);
}

/**
 * A loan is overdue when it is still issued and its due date is strictly before today.
 */
export function isIssueOverdue(
  issue: Pick<BookIssue, "status" | "due_date">,
  todayIso: string
): boolean {
  if (issue.status !== "issued") return false;
  const due = toDateOnly(issue.due_date);
  return Boolean(due && due < todayIso);
}

/**
 * Format a YYYY-MM-DD string for display in the active UI locale without timezone drift.
 */
export function formatIssueDate(
  isoDate: string | null | undefined,
  locale: string
): string {
  const clean = toDateOnly(isoDate);
  if (!clean) return "—";
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return clean;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  try {
    return dt.toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return clean;
  }
}

/**
 * Classify stored borrower_type into built-in presets or custom role text.
 */
export function classifyBorrowerType(
  raw: string | null | undefined
): { kind: "student" | "teacher" | "custom"; customText: string } {
  const normalized = (raw ?? "").trim();
  const lower = normalized.toLowerCase();
  if (!normalized || lower === "student") {
    return { kind: "student", customText: "" };
  }
  if (lower === "teacher") {
    return { kind: "teacher", customText: "" };
  }
  return { kind: "custom", customText: normalized };
}
