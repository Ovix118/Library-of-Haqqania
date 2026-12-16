"use client";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  BookIssue,
  BorrowerRoleChoice,
  IssueBookSummary,
  IssueFilter,
  classifyBorrowerType,
  formatIssueDate,
  getLocalIsoDate,
  isIssueOverdue,
  toDateOnly,
} from "@/lib/issues";
import { useI18n } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";

type SearchBooksResponse = {
  total: number;
  rows: IssueBookSummary[];
};

const ISSUE_COLUMNS =
  "id,book_id,borrower_type,borrower_name,borrower_class_or_dept,borrower_phone,issued_date,due_date,returned_date,status,notes,created_at";
const BOOK_SUMMARY_COLUMNS =
  "id,title,title_roman,author,shelf,serial_no,copies_available,copies_total";

function IssuesManager() {
  const { t, numLocale, dateLocale } = useI18n();

  // Today's local date for defaults & overdue calculation
  const [todayIso] = useState<string>(() => getLocalIsoDate(0));

  // Ledger state
  const [issues, setIssues] = useState<BookIssue[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [filter, setFilter] = useState<IssueFilter>("issued");
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [returningId, setReturningId] = useState<string | null>(null);

  // Toast notification state
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Issue-a-book form state
  const [bookSearch, setBookSearch] = useState("");
  const [bookOptions, setBookOptions] = useState<IssueBookSummary[]>([]);
  const [bookLoading, setBookLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [selectedBook, setSelectedBook] = useState<IssueBookSummary | null>(null);
  const autocompleteRef = useRef<HTMLDivElement | null>(null);
  const bookSearchReqId = useRef(0);

  const [roleChoice, setRoleChoice] = useState<BorrowerRoleChoice>("student");
  const [customRole, setCustomRole] = useState("");
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerDept, setBorrowerDept] = useState("");
  const [borrowerPhone, setBorrowerPhone] = useState("");
  const [issuedDate, setIssuedDate] = useState<string>(() => getLocalIsoDate(0));
  const [dueDate, setDueDate] = useState<string>(() => getLocalIsoDate(14));
  const [notes, setNotes] = useState("");
  const [formErr, setFormErr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const returningRef = useRef<string | null>(null);

  const n = (x: number) => x.toLocaleString(numLocale);

  const showToast = useCallback((kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Load all book_issues with book metadata (supports both FK join and fallback lookup)
  const loadIssues = useCallback(async () => {
    setLoadErr("");
    try {
      const joined = await supabase
        .from("book_issues")
        .select(`${ISSUE_COLUMNS},book:books(${BOOK_SUMMARY_COLUMNS})`)
        .order("created_at", { ascending: false });

      if (!joined.error && joined.data) {
        const normalized: BookIssue[] = (joined.data as Record<string, unknown>[]).map((row) => {
          const rawBook = row.book;
          const bookObj = Array.isArray(rawBook)
            ? ((rawBook[0] as IssueBookSummary | undefined) ?? null)
            : ((rawBook as IssueBookSummary | null) ?? null);
          return {
            ...(row as Omit<BookIssue, "book">),
            book: bookObj,
          };
        });
        setIssues(normalized);
        return;
      }

      // Fallback when PostgREST foreign-key relationship isn't cached or named differently
      const plain = await supabase
        .from("book_issues")
        .select(ISSUE_COLUMNS)
        .order("created_at", { ascending: false });

      if (plain.error) {
        setLoadErr(plain.error.message);
        setIssues([]);
        return;
      }

      const rawRows = (plain.data ?? []) as BookIssue[];
      const bookIds = Array.from(
        new Set(rawRows.map((r) => r.book_id).filter((id): id is string => Boolean(id)))
      );

      let booksMap = new Map<string, IssueBookSummary>();
      if (bookIds.length > 0) {
        const { data: bookRows } = await supabase
          .from("books")
          .select(BOOK_SUMMARY_COLUMNS)
          .in("id", bookIds);
        if (bookRows) {
          booksMap = new Map((bookRows as IssueBookSummary[]).map((b) => [b.id, b]));
        }
      }

      setIssues(
        rawRows.map((r) => ({
          ...r,
          book: booksMap.get(r.book_id) ?? null,
        }))
      );
    } catch (e) {
      setLoadErr(String((e as Error)?.message ?? e));
      setIssues([]);
    }
  }, []);

  // Search available books (copies_available > 0) for the autocomplete selector
  const loadAvailableBooks = useCallback(async (query: string) => {
    const req = ++bookSearchReqId.current;
    setBookLoading(true);
    try {
      const trimmed = query.trim();
      const { data, error } = await supabase.rpc("search_books", {
        q: trimmed,
        only_available: true,
        sort: "title",
        p_limit: 25,
        p_offset: 0,
      });

      if (req !== bookSearchReqId.current) return;

      if (!error && data) {
        const rows = ((data as SearchBooksResponse).rows ?? []).filter(
          (b) => (b.copies_available ?? 0) > 0
        );
        if (rows.length > 0 || !trimmed) {
          setBookOptions(rows);
          setActiveIndex(-1);
          return;
        }
      }

      // Direct table fallback (also matches rack/shelf & serial_no)
      let fb = supabase
        .from("books")
        .select(BOOK_SUMMARY_COLUMNS)
        .gt("copies_available", 0)
        .order("title", { ascending: true })
        .limit(25);
      if (trimmed) {
        const safe = trimmed.replace(/[,()]/g, " ");
        fb = fb.or(`title.ilike.%${safe}%,author.ilike.%${safe}%,shelf.ilike.%${safe}%,serial_no.ilike.%${safe}%`);
      }
      const fallbackRes = await fb;
      if (req !== bookSearchReqId.current) return;
      setBookOptions(((fallbackRes.data ?? []) as IssueBookSummary[]).filter((b) => (b.copies_available ?? 0) > 0));
      setActiveIndex(-1);
    } catch {
      if (req === bookSearchReqId.current) setBookOptions([]);
    } finally {
      if (req === bookSearchReqId.current) setBookLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  useEffect(() => {
    const tm = setTimeout(() => {
      loadAvailableBooks(bookSearch);
    }, bookSearch ? 200 : 0);
    return () => clearTimeout(tm);
  }, [bookSearch, loadAvailableBooks]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (
        autocompleteRef.current &&
        !autocompleteRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleSelectBook = (book: IssueBookSummary) => {
    setSelectedBook(book);
    setBookSearch("");
    setDropdownOpen(false);
    setActiveIndex(-1);
    setFormErr("");
  };

  const handleIssueSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFormErr("");

    if (!selectedBook) {
      setFormErr(t("issuesErrBookReq"));
      return;
    }

    const trimmedCustomRole = customRole.trim();
    if (roleChoice === "custom" && !trimmedCustomRole) {
      setFormErr(t("issuesErrCustomRoleReq"));
      return;
    }

    const trimmedName = borrowerName.trim();
    if (!trimmedName) {
      setFormErr(t("issuesErrNameReq"));
      return;
    }

    if (issuedDate && dueDate && dueDate < issuedDate) {
      setFormErr(t("issuesErrDates"));
      return;
    }

    const resolvedBorrowerType =
      roleChoice === "custom" ? trimmedCustomRole : roleChoice;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      // 1. Re-verify copies_available > 0 right before issuing
      const { data: latestBook, error: checkErr } = await supabase
        .from("books")
        .select("id, copies_available, copies_total")
        .eq("id", selectedBook.id)
        .single();

      if (checkErr || !latestBook) {
        setFormErr(checkErr?.message || t("issuesErrGeneric"));
        return;
      }

      const currentAvail = latestBook.copies_available ?? 0;
      if (currentAvail <= 0) {
        setFormErr(t("issuesErrNoCopies"));
        setSelectedBook(null);
        loadAvailableBooks(bookSearch);
        return;
      }

      // 2. Insert new borrowing record into book_issues
      const { data: inserted, error: insertErr } = await supabase
        .from("book_issues")
        .insert({
          book_id: selectedBook.id,
          borrower_type: resolvedBorrowerType,
          borrower_name: trimmedName,
          borrower_class_or_dept: borrowerDept.trim() || null,
          borrower_phone: borrowerPhone.trim() || null,
          issued_date: issuedDate || getLocalIsoDate(0),
          due_date: dueDate || getLocalIsoDate(14),
          status: "issued",
          notes: notes.trim() || null,
        })
        .select("id")
        .single();

      if (insertErr) {
        setFormErr(insertErr.message || t("issuesErrGeneric"));
        return;
      }

      // 3. Decrement copies_available by 1 on books table
      const nextAvail = Math.max(0, currentAvail - 1);
      const { error: decErr } = await supabase
        .from("books")
        .update({ copies_available: nextAvail })
        .eq("id", selectedBook.id);

      if (decErr) {
        // Roll back the inserted issue record if decrementing copies failed
        if (inserted?.id) {
          await supabase.from("book_issues").delete().eq("id", inserted.id);
        }
        setFormErr(decErr.message || t("issuesErrGeneric"));
        return;
      }

      // 4. Reset form, notify, and refresh both lists immediately
      setSelectedBook(null);
      setBookSearch("");
      setRoleChoice("student");
      setCustomRole("");
      setBorrowerName("");
      setBorrowerDept("");
      setBorrowerPhone("");
      setIssuedDate(getLocalIsoDate(0));
      setDueDate(getLocalIsoDate(14));
      setNotes("");
      showToast("ok", t("issuesToastIssued"));
      window.dispatchEvent(new Event("issues-updated"));
      await Promise.all([loadIssues(), loadAvailableBooks("")]);
    } catch (err) {
      setFormErr(String((err as Error)?.message ?? t("issuesErrGeneric")));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleMarkReturned = async (issue: BookIssue) => {
    if (issue.status !== "issued" || returningRef.current || returningId) return;
    returningRef.current = issue.id;
    setReturningId(issue.id);
    setLoadErr("");

    try {
      const returnDateIso = getLocalIsoDate(0);

      // 1. Update book_issues row (guarded with status='issued' to avoid double returns)
      const { data: updatedRows, error: updErr } = await supabase
        .from("book_issues")
        .update({
          status: "returned",
          returned_date: returnDateIso,
        })
        .eq("id", issue.id)
        .eq("status", "issued")
        .select("id");

      if (updErr) {
        setLoadErr(updErr.message || t("issuesErrGeneric"));
        showToast("err", updErr.message || t("issuesErrGeneric"));
        return;
      }

      // 2. Increment copies_available on books table (capped at copies_total)
      if (updatedRows && updatedRows.length > 0 && issue.book_id) {
        const { data: bookRow, error: bookFetchErr } = await supabase
          .from("books")
          .select("id, copies_available, copies_total")
          .eq("id", issue.book_id)
          .single();

        if (!bookFetchErr && bookRow) {
          const curAvail = bookRow.copies_available ?? 0;
          const totalCopies = bookRow.copies_total;
          const nextAvail =
            totalCopies != null
              ? Math.min(totalCopies, curAvail + 1)
              : curAvail + 1;

          const { error: incErr } = await supabase
            .from("books")
            .update({ copies_available: nextAvail })
            .eq("id", issue.book_id);

          if (incErr) {
            setLoadErr(incErr.message);
          }
        }
      }

      // 3. Notify and refresh both lists immediately
      showToast("ok", t("issuesToastReturned"));
      window.dispatchEvent(new Event("issues-updated"));
      await Promise.all([loadIssues(), loadAvailableBooks(bookSearch)]);
    } catch (err) {
      const msg = String((err as Error)?.message ?? t("issuesErrGeneric"));
      setLoadErr(msg);
      showToast("err", msg);
    } finally {
      returningRef.current = null;
      setReturningId(null);
    }
  };

  // Derived summary counts
  const counts = useMemo(() => {
    const list = issues ?? [];
    let issued = 0;
    let overdue = 0;
    let returned = 0;
    for (const item of list) {
      if (item.status === "returned") {
        returned++;
      } else {
        issued++;
        if (isIssueOverdue(item, todayIso)) overdue++;
      }
    }
    return { issued, overdue, returned, all: list.length };
  }, [issues, todayIso]);

  // Filtered + searched ledger rows
  const filteredIssues = useMemo(() => {
    const list = issues ?? [];
    const q = ledgerQuery.trim().toLowerCase();

    return list.filter((item) => {
      if (filter === "issued" && item.status !== "issued") return false;
      if (filter === "overdue" && !isIssueOverdue(item, todayIso)) return false;
      if (filter === "returned" && item.status !== "returned") return false;

      if (!q) return true;
      const haystack = [
        item.borrower_name,
        item.borrower_phone,
        item.borrower_class_or_dept,
        item.borrower_type,
        item.book?.title,
        item.book?.title_roman,
        item.book?.author,
        item.book?.shelf,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [issues, filter, ledgerQuery, todayIso]);

  // Dynamic borrower input labels & placeholders
  const nameLabel =
    roleChoice === "student"
      ? t("issuesNameStudent")
      : roleChoice === "teacher"
        ? t("issuesNameTeacher")
        : t("issuesNameCustom");

  const deptLabel =
    roleChoice === "student"
      ? t("issuesDeptStudent")
      : roleChoice === "teacher"
        ? t("issuesDeptTeacher")
        : t("issuesDeptCustom");

  const deptPlaceholder =
    roleChoice === "student"
      ? t("issuesDeptStudentPh")
      : roleChoice === "teacher"
        ? t("issuesDeptTeacherPh")
        : t("issuesDeptCustomPh");

  const renderRoleBadge = (rawRole: string | null | undefined) => {
    const classified = classifyBorrowerType(rawRole);
    if (classified.kind === "student") {
      return (
        <span className="inline-flex shrink-0 items-center rounded-full border border-ok/25 bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok">
          {t("issuesRoleStudent")}
        </span>
      );
    }
    if (classified.kind === "teacher") {
      return (
        <span className="inline-flex shrink-0 items-center rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-[11px] font-semibold text-[#7A5919]">
          {t("issuesRoleTeacher")}
        </span>
      );
    }
    return (
      <span
        dir="auto"
        className="inline-flex max-w-[140px] shrink-0 items-center truncate rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
      >
        {classified.customText}
      </span>
    );
  };

  const filterBtnCls = (active: boolean) =>
    `shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? "border-green-800 bg-green-800 text-white"
        : "border-line bg-card text-ink hover:border-green-700"
    }`;

  return (
    <div className="space-y-6 pb-10">
      {/* Confirmation Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-semibold shadow-lg ltr:right-5 rtl:left-5 ${
            toast.kind === "ok"
              ? "border-green-800 bg-green-900 text-white"
              : "border-no bg-no text-white"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t("close")}
            className="rounded px-1.5 py-0.5 text-xs text-white/80 hover:bg-white/15 hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* Header & Summary Badges */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="nastaliq text-xl font-bold text-green-900 sm:text-2xl">
            {t("issuesPageTitle")}
          </h1>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setFilter("issued")}
            className={`rounded-xl border px-3.5 py-2.5 text-start transition ${
              filter === "issued"
                ? "border-green-800 bg-ok-soft/60"
                : "border-line bg-card hover:border-green-700/60"
            }`}
          >
            <span className="block text-[11px] font-medium text-muted">
              {t("issuesStatIssued")}
            </span>
            <span className="latin mt-0.5 block text-lg font-bold text-green-900 tabular-nums sm:text-xl">
              {n(counts.issued)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter("overdue")}
            className={`rounded-xl border px-3.5 py-2.5 text-start transition ${
              filter === "overdue"
                ? "border-no bg-no-soft/80"
                : counts.overdue > 0
                  ? "border-no/40 bg-no-soft/35 hover:border-no"
                  : "border-line bg-card hover:border-green-700/60"
            }`}
          >
            <span className="block text-[11px] font-medium text-no">
              {t("issuesStatOverdue")}
            </span>
            <span className="latin mt-0.5 block text-lg font-bold text-no tabular-nums sm:text-xl">
              {n(counts.overdue)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter("returned")}
            className={`rounded-xl border px-3.5 py-2.5 text-start transition ${
              filter === "returned"
                ? "border-gold bg-gold-soft/50"
                : "border-line bg-card hover:border-green-700/60"
            }`}
          >
            <span className="block text-[11px] font-medium text-muted">
              {t("issuesStatReturned")}
            </span>
            <span className="latin mt-0.5 block text-lg font-bold text-ink tabular-nums sm:text-xl">
              {n(counts.returned)}
            </span>
          </button>
        </div>
      </div>

      {/* Issue a Book Form */}
      <section
        aria-labelledby="issue-book-heading"
        className="rounded-xl border border-line bg-card p-5 sm:p-6"
      >
        <h2
          id="issue-book-heading"
          className="nastaliq border-b border-line pb-3 text-lg font-bold text-green-900"
        >
          {t("issuesFormTitle")}
        </h2>

        <form onSubmit={handleIssueSubmit} className="mt-4 space-y-5">
          {/* 1. Searchable Book Selector */}
          <div ref={autocompleteRef} className="relative">
            <label className="block text-sm font-semibold text-ink">
              {t("issuesSelectBook")} <span className="text-no">*</span>
            </label>

            {selectedBook ? (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-green-800/35 bg-ok-soft/40 px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="naskh font-bold text-green-900">
                    {selectedBook.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {[
                      selectedBook.author,
                      selectedBook.shelf ? `${t("issuesRackLabel")}: ${selectedBook.shelf}` : null,
                      selectedBook.serial_no ? `#${selectedBook.serial_no}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {" · "}
                    <span className="font-semibold text-ok tabular-nums">
                      {n(selectedBook.copies_available ?? 0)} {t("issuesCopiesLeft")}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBook(null);
                    setDropdownOpen(true);
                  }}
                  className="shrink-0 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-green-800 transition hover:border-green-800"
                >
                  {t("issuesChangeBook")}
                </button>
              </div>
            ) : (
              <div className="relative mt-1.5">
                <input
                  type="text"
                  value={bookSearch}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setBookSearch(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (!dropdownOpen && (e.key === "ArrowDown" || e.key === "Enter")) {
                      setDropdownOpen(true);
                      return;
                    }
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActiveIndex((prev) =>
                        bookOptions.length > 0 ? (prev + 1) % bookOptions.length : -1
                      );
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActiveIndex((prev) =>
                        bookOptions.length > 0
                          ? (prev - 1 + bookOptions.length) % bookOptions.length
                          : -1
                      );
                    } else if (e.key === "Enter" && dropdownOpen && activeIndex >= 0 && bookOptions[activeIndex]) {
                      e.preventDefault();
                      handleSelectBook(bookOptions[activeIndex]);
                    } else if (e.key === "Escape") {
                      setDropdownOpen(false);
                    }
                  }}
                  placeholder={t("issuesBookSearchPh")}
                  className="w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/80"
                  role="combobox"
                  aria-expanded={dropdownOpen}
                  aria-autocomplete="list"
                  aria-controls="available-books-listbox"
                />

                {dropdownOpen && (
                  <div
                    id="available-books-listbox"
                    role="listbox"
                    className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-card shadow-lg"
                  >
                    {bookLoading ? (
                      <p className="px-4 py-3 text-xs text-muted">{t("loading")}</p>
                    ) : bookOptions.length === 0 ? (
                      <p className="px-4 py-3 text-xs text-muted">{t("issuesNoAvailBooks")}</p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {bookOptions.map((book, idx) => {
                          const meta = [
                            book.author,
                            book.shelf ? `${t("issuesRackLabel")}: ${book.shelf}` : null,
                            book.serial_no ? `#${book.serial_no}` : null,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                          return (
                            <li key={book.id}>
                              <button
                                type="button"
                                role="option"
                                aria-selected={idx === activeIndex}
                                onClick={() => handleSelectBook(book)}
                                className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start transition ${
                                  idx === activeIndex ? "bg-gold-soft/50" : "hover:bg-paper/80"
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <p dir="auto" className="naskh line-clamp-1 text-sm font-bold text-green-900">
                                    {book.title}
                                  </p>
                                  {meta && (
                                    <p className="line-clamp-1 text-xs text-muted">{meta}</p>
                                  )}
                                </div>
                                <span className="latin shrink-0 text-xs font-semibold text-ok tabular-nums">
                                  {n(book.copies_available ?? 0)} {t("issuesCopiesLeft")}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Borrower Type Selector (Student / Teacher / Other Custom) */}
          <div>
            <span className="block text-sm font-semibold text-ink">
              {t("issuesBorrowerType")} <span className="text-no">*</span>
            </span>
            <div
              role="radiogroup"
              aria-label={t("issuesBorrowerType")}
              className="mt-1.5 inline-flex flex-wrap gap-2"
            >
              {(
                [
                  { id: "student", label: t("issuesRoleStudent") },
                  { id: "teacher", label: t("issuesRoleTeacher") },
                  { id: "custom", label: t("issuesRoleCustom") },
                ] as const
              ).map((opt) => {
                const active = roleChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setRoleChoice(opt.id);
                      setFormErr("");
                    }}
                    className={`min-h-10 shrink-0 whitespace-nowrap rounded-lg border px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                      active
                        ? "border-green-800 bg-green-800 text-white"
                        : "border-line bg-white text-ink hover:border-green-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {roleChoice === "custom" && (
              <div className="mt-3 max-w-md">
                <label className="block text-xs font-semibold text-ink sm:text-sm">
                  {t("issuesCustomRoleLabel")} <span className="text-no">*</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder={t("issuesCustomRolePh")}
                    className="mt-1 w-full rounded-lg border border-gold bg-white px-3.5 py-2 text-sm text-ink placeholder:text-muted/80"
                  />
                </label>
              </div>
            )}
          </div>

          {/* 3. Dynamic Borrower Details & Dates */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs font-semibold text-ink sm:text-sm">
              {nameLabel} <span className="text-no">*</span>
              <input
                type="text"
                required
                maxLength={120}
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
                placeholder={t("issuesNamePh")}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-normal text-ink placeholder:text-muted/80"
              />
            </label>

            <label className="block text-xs font-semibold text-ink sm:text-sm">
              {deptLabel}
              <input
                type="text"
                maxLength={120}
                value={borrowerDept}
                onChange={(e) => setBorrowerDept(e.target.value)}
                placeholder={deptPlaceholder}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-normal text-ink placeholder:text-muted/80"
              />
            </label>

            <label className="block text-xs font-semibold text-ink sm:text-sm">
              {t("issuesPhone")}
              <input
                type="tel"
                dir="ltr"
                maxLength={40}
                value={borrowerPhone}
                onChange={(e) => setBorrowerPhone(e.target.value)}
                placeholder={t("issuesPhonePh")}
                className="latin mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-normal text-ink placeholder:text-muted/80"
              />
            </label>

            <label className="block text-xs font-semibold text-ink sm:text-sm">
              {t("issuesIssuedDate")} <span className="text-no">*</span>
              <input
                type="date"
                required
                dir="ltr"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="latin mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-normal text-ink tabular-nums"
              />
            </label>

            <label className="block text-xs font-semibold text-ink sm:text-sm">
              {t("issuesDueDate")} <span className="text-no">*</span>
              <input
                type="date"
                required
                dir="ltr"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="latin mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-normal text-ink tabular-nums"
              />
            </label>

            <label className="block text-xs font-semibold text-ink sm:text-sm">
              {t("issuesNotes")}
              <input
                type="text"
                maxLength={250}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("issuesNotesPh")}
                className="mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2 text-sm font-normal text-ink placeholder:text-muted/80"
              />
            </label>
          </div>

          {formErr && (
            <p role="alert" className="rounded-lg bg-no-soft px-3.5 py-2.5 text-sm text-no">
              {formErr}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-10 rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
            >
              {submitting ? t("issuesSubmitting") : t("issuesSubmitBtn")}
            </button>
          </div>
        </form>
      </section>

      {/* Active & Past Issues Ledger */}
      <section aria-labelledby="issues-ledger-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="issues-ledger-heading" className="nastaliq text-lg font-bold text-green-900">
            {t("issuesLedgerTitle")}
          </h2>
          <span className="text-xs text-muted tabular-nums sm:text-sm">
            {issues ? `${n(filteredIssues.length)} ${t("results")}` : t("loading")}
          </span>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilter("issued")}
              className={filterBtnCls(filter === "issued")}
            >
              {t("issuesStatIssued")} ({n(counts.issued)})
            </button>
            <button
              type="button"
              onClick={() => setFilter("overdue")}
              className={filterBtnCls(filter === "overdue")}
            >
              {t("issuesStatOverdue")} ({n(counts.overdue)})
            </button>
            <button
              type="button"
              onClick={() => setFilter("returned")}
              className={filterBtnCls(filter === "returned")}
            >
              {t("issuesStatReturned")} ({n(counts.returned)})
            </button>
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={filterBtnCls(filter === "all")}
            >
              {t("issuesFilterAll")} ({n(counts.all)})
            </button>
          </div>

          <input
            type="search"
            value={ledgerQuery}
            onChange={(e) => setLedgerQuery(e.target.value)}
            placeholder={t("issuesSearchPh")}
            className="w-full rounded-lg border border-line bg-card px-3.5 py-2 text-sm text-ink placeholder:text-muted/80 sm:w-auto sm:min-w-64 sm:flex-1"
          />
        </div>

        {loadErr && (
          <p role="alert" className="rounded-lg bg-no-soft px-3.5 py-2.5 text-sm text-no">
            {loadErr}
          </p>
        )}

        {!issues ? (
          <div className="rounded-xl border border-line bg-card p-10 text-center text-sm text-muted">
            {t("loading")}
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-card p-10 text-center text-sm text-muted">
            {t("issuesEmpty")}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-card">
            {/* Desktop Ledger Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line bg-paper/75 text-xs font-semibold text-muted">
                    <th className="px-4 py-3 text-start">{t("issuesColBook")}</th>
                    <th className="px-4 py-3 text-start">{t("issuesColBorrower")}</th>
                    <th className="px-4 py-3 text-start">{t("issuesColDates")}</th>
                    <th className="px-4 py-3 text-end">{t("issuesColAction")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filteredIssues.map((item) => {
                    const overdue = isIssueOverdue(item, todayIso);
                    const bookMeta = [
                      item.book?.author,
                      item.book?.shelf
                        ? `${t("issuesRackLabel")}: ${item.book.shelf}`
                        : null,
                      item.book?.serial_no ? `#${item.book.serial_no}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ");

                    return (
                      <tr
                        key={item.id}
                        className={`align-top transition-colors ${
                          overdue ? "bg-no-soft/35 hover:bg-no-soft/50" : "hover:bg-paper/45"
                        }`}
                      >
                        <td className="max-w-xs px-4 py-3.5">
                          <p dir="auto" className="naskh font-bold leading-snug text-green-900">
                            {item.book?.title || t("issuesUnknownBook")}
                          </p>
                          {bookMeta && (
                            <p className="mt-0.5 text-xs text-muted">{bookMeta}</p>
                          )}
                          {item.notes && (
                            <p dir="auto" className="mt-1 text-xs text-muted/90">
                              {t("notes")}: {item.notes}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span dir="auto" className="font-semibold text-ink">
                              {item.borrower_name}
                            </span>
                            {renderRoleBadge(item.borrower_type)}
                          </div>
                          {item.borrower_class_or_dept && (
                            <p dir="auto" className="mt-0.5 text-xs text-muted">
                              {item.borrower_class_or_dept}
                            </p>
                          )}
                          {item.borrower_phone && (
                            <p className="mt-0.5 text-xs">
                              <a
                                href={`tel:${item.borrower_phone.replace(/[^\d+]/g, "")}`}
                                dir="ltr"
                                className="latin font-medium text-green-800 hover:underline tabular-nums"
                              >
                                {item.borrower_phone}
                              </a>
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5 text-muted">
                              <span>{t("issuesIssuedDate")}:</span>
                              <span className="latin font-medium text-ink tabular-nums" dir="ltr">
                                {formatIssueDate(item.issued_date, dateLocale)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className={overdue ? "font-semibold text-no" : "text-muted"}>
                                {t("issuesDueDate")}:
                              </span>
                              <span
                                className={`latin font-semibold tabular-nums ${
                                  overdue ? "text-no" : "text-ink"
                                }`}
                                dir="ltr"
                              >
                                {formatIssueDate(item.due_date, dateLocale)}
                              </span>
                              {overdue && (
                                <span className="inline-flex items-center rounded-full border border-no/30 bg-no-soft px-2 py-0.5 text-[11px] font-bold text-no">
                                  {t("issuesOverdueBadge")}
                                </span>
                              )}
                            </div>
                            {item.status === "returned" && item.returned_date && (
                              <div className="flex items-center gap-1.5 text-ok">
                                <span>{t("issuesReturnedDate")}:</span>
                                <span className="latin font-semibold tabular-nums" dir="ltr">
                                  {formatIssueDate(item.returned_date, dateLocale)}
                                </span>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-end">
                          {item.status === "issued" ? (
                            <button
                              type="button"
                              disabled={returningId === item.id}
                              onClick={() => handleMarkReturned(item)}
                              className="min-h-9 rounded-lg bg-green-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-green-900 disabled:opacity-55"
                            >
                              {returningId === item.id
                                ? t("issuesReturning")
                                : t("issuesMarkReturned")}
                            </button>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-ok/25 bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok">
                              {t("issuesStatReturned")}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Ledger Cards */}
            <ul className="divide-y divide-line md:hidden">
              {filteredIssues.map((item) => {
                const overdue = isIssueOverdue(item, todayIso);
                const bookMeta = [
                  item.book?.author,
                  item.book?.shelf
                    ? `${t("issuesRackLabel")}: ${item.book.shelf}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <li
                    key={item.id}
                    className={`p-4 ${overdue ? "bg-no-soft/35" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p dir="auto" className="naskh font-bold leading-snug text-green-900">
                          {item.book?.title || t("issuesUnknownBook")}
                        </p>
                        {bookMeta && (
                          <p className="mt-0.5 text-xs text-muted">{bookMeta}</p>
                        )}
                      </div>
                      {overdue && (
                        <span className="shrink-0 rounded-full border border-no/30 bg-no-soft px-2 py-0.5 text-[11px] font-bold text-no">
                          {t("issuesOverdueBadge")}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
                      <span dir="auto" className="font-semibold text-ink">
                        {item.borrower_name}
                      </span>
                      {renderRoleBadge(item.borrower_type)}
                    </div>

                    {(item.borrower_class_or_dept || item.borrower_phone) && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        {item.borrower_class_or_dept && (
                          <span dir="auto">{item.borrower_class_or_dept}</span>
                        )}
                        {item.borrower_class_or_dept && item.borrower_phone && (
                          <span aria-hidden="true">·</span>
                        )}
                        {item.borrower_phone && (
                          <a
                            href={`tel:${item.borrower_phone.replace(/[^\d+]/g, "")}`}
                            dir="ltr"
                            className="latin font-medium text-green-800 hover:underline tabular-nums"
                          >
                            {item.borrower_phone}
                          </a>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                      <span>
                        {t("issuesIssuedDate")}:{" "}
                        <strong className="latin text-ink tabular-nums" dir="ltr">
                          {formatIssueDate(item.issued_date, dateLocale)}
                        </strong>
                      </span>
                      <span className={overdue ? "text-no" : ""}>
                        {t("issuesDueDate")}:{" "}
                        <strong
                          className={`latin tabular-nums ${overdue ? "text-no" : "text-ink"}`}
                          dir="ltr"
                        >
                          {formatIssueDate(item.due_date, dateLocale)}
                        </strong>
                      </span>
                      {item.status === "returned" && toDateOnly(item.returned_date) && (
                        <span className="text-ok">
                          {t("issuesReturnedDate")}:{" "}
                          <strong className="latin tabular-nums" dir="ltr">
                            {formatIssueDate(item.returned_date, dateLocale)}
                          </strong>
                        </span>
                      )}
                    </div>

                    {item.notes && (
                      <p dir="auto" className="mt-2 text-xs text-muted">
                        {t("notes")}: {item.notes}
                      </p>
                    )}

                    <div className="mt-3 pt-2.5 border-t border-line/70 flex items-center justify-end">
                      {item.status === "issued" ? (
                        <button
                          type="button"
                          disabled={returningId === item.id}
                          onClick={() => handleMarkReturned(item)}
                          className="min-h-10 w-full rounded-lg bg-green-800 px-4 py-2 text-xs font-semibold text-white transition hover:bg-green-900 disabled:opacity-55 sm:w-auto"
                        >
                          {returningId === item.id
                            ? t("issuesReturning")
                            : t("issuesMarkReturned")}
                        </button>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-ok/25 bg-ok-soft px-2.5 py-1 text-xs font-semibold text-ok">
                          {t("issuesStatReturned")}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <AdminGate>
      <IssuesManager />
    </AdminGate>
  );
}
