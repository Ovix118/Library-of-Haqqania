"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import AdminGate from "@/components/AdminGate";
import { Key, useI18n } from "@/lib/i18n";
import {
  addDaysIso,
  AvailableBookOption,
  BookIssue,
  fetchAvailableBooks,
  fetchBookIssues,
  getLocalTodayIso,
  isIssueOverdue,
  issueBook,
  markBookReturned,
} from "@/lib/issues";

type BorrowerMode = "student" | "teacher" | "custom";
type LedgerFilter = "issued" | "overdue" | "returned" | "all";

function IssuesManager() {
  const { t, dateLocale, numLocale } = useI18n();

  const today = useMemo(() => getLocalTodayIso(), []);
  const defaultDue = useMemo(() => addDaysIso(today, 14), [today]);

  // Ledger state
  const [issues, setIssues] = useState<BookIssue[] | null>(null);
  const [filter, setFilter] = useState<LedgerFilter>("issued");
  const [ledgerQ, setLedgerQ] = useState("");
  const [returningId, setReturningId] = useState<string | null>(null);

  // Book autocomplete picker state
  const [bookSearch, setBookSearch] = useState("");
  const [bookOptions, setBookOptions] = useState<AvailableBookOption[]>([]);
  const [booksLoading, setBooksLoading] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState<AvailableBookOption | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  // Issue form state
  const [borrowerMode, setBorrowerMode] = useState<BorrowerMode>("student");
  const [customRole, setCustomRole] = useState("");
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerDept, setBorrowerDept] = useState("");
  const [borrowerPhone, setBorrowerPhone] = useState("");
  const [issuedDate, setIssuedDate] = useState(today);
  const [dueDate, setDueDate] = useState(defaultDue);
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");

  const loadIssues = useCallback(async () => {
    const { rows, error } = await fetchBookIssues();
    if (error) {
      setErr(error);
      setIssues((prev) => prev ?? []);
      return;
    }
    setIssues(rows);
  }, []);

  const loadBooks = useCallback(async (queryText: string) => {
    setBooksLoading(true);
    const { rows, error } = await fetchAvailableBooks(queryText);
    setBooksLoading(false);
    if (!error) {
      setBookOptions(rows);
    }
  }, []);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadBooks(bookSearch);
    }, bookSearch ? 220 : 0);
    return () => clearTimeout(timer);
  }, [bookSearch, loadBooks]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const counts = useMemo(() => {
    let issued = 0;
    let overdue = 0;
    let returned = 0;
    const list = issues ?? [];
    for (const item of list) {
      if (item.status === "returned") {
        returned += 1;
      } else {
        issued += 1;
        if (isIssueOverdue(item, today)) {
          overdue += 1;
        }
      }
    }
    return {
      issued,
      overdue,
      returned,
      all: list.length,
    };
  }, [issues, today]);

  const filteredIssues = useMemo(() => {
    const query = ledgerQ.trim().toLowerCase();
    return (issues ?? []).filter((item) => {
      if (filter === "issued" && item.status !== "issued") return false;
      if (filter === "overdue" && !isIssueOverdue(item, today)) return false;
      if (filter === "returned" && item.status !== "returned") return false;

      if (!query) return true;
      return [
        item.borrower_name,
        item.borrower_phone,
        item.borrower_class_or_dept,
        item.borrower_type,
        item.book?.title,
        item.book?.author,
        item.book?.serial_no,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(query));
    });
  }, [issues, filter, ledgerQ, today]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErr("");
    setToast("");

    if (!selectedBook || !borrowerName.trim() || !issuedDate || !dueDate) {
      setErr(t("issueErrRequired"));
      return;
    }

    const resolvedRole =
      borrowerMode === "custom" ? customRole.trim() : borrowerMode;
    if (borrowerMode === "custom" && !resolvedRole) {
      setErr(t("issueErrCustomRole"));
      return;
    }

    setSubmitting(true);
    const { error } = await issueBook({
      book_id: selectedBook.id,
      borrower_type: resolvedRole,
      borrower_name: borrowerName,
      borrower_class_or_dept: borrowerDept || null,
      borrower_phone: borrowerPhone || null,
      issued_date: issuedDate,
      due_date: dueDate,
      notes: notes || null,
    });
    setSubmitting(false);

    if (error) {
      if (error === "REQUIRED") setErr(t("issueErrRequired"));
      else if (error === "NO_COPIES") setErr(t("issueErrNoCopies"));
      else setErr(error);
      return;
    }

    setSelectedBook(null);
    setBookSearch("");
    setCustomRole("");
    setBorrowerName("");
    setBorrowerDept("");
    setBorrowerPhone("");
    setIssuedDate(today);
    setDueDate(defaultDue);
    setNotes("");
    setToast(t("issueSuccessToast"));

    await Promise.all([loadIssues(), loadBooks("")]);
  };

  const handleMarkReturned = async (id: string) => {
    if (returningId) return;
    setReturningId(id);
    setErr("");
    setToast("");
    const { error } = await markBookReturned(id);
    setReturningId(null);
    if (error) {
      setErr(error);
      return;
    }
    setToast(t("issueReturnSuccessToast"));
    await Promise.all([loadIssues(), loadBooks(bookSearch)]);
  };

  const fmtDate = (d: string | null) => {
    if (!d) return "—";
    const parsed = new Date(`${d}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const fmtNum = (n: number) => n.toLocaleString(numLocale);

  const nameLabelKey: Key =
    borrowerMode === "student"
      ? "issueBorrowerNameStudent"
      : borrowerMode === "teacher"
      ? "issueBorrowerNameTeacher"
      : "issueBorrowerNameCustom";

  const deptLabelKey: Key =
    borrowerMode === "student"
      ? "issueBorrowerDeptStudent"
      : borrowerMode === "teacher"
      ? "issueBorrowerDeptTeacher"
      : "issueBorrowerDeptCustom";

  const renderRoleBadge = (rawType: string) => {
    const clean = rawType.trim();
    if (clean === "student") {
      return (
        <span className="inline-flex items-center rounded-full border border-emerald-700/25 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
          {t("issueRoleStudent")}
        </span>
      );
    }
    if (clean === "teacher") {
      return (
        <span className="inline-flex items-center rounded-full border border-gold/50 bg-gold-soft px-2 py-0.5 text-[11px] font-semibold text-green-900">
          {t("issueRoleTeacher")}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
        {clean}
      </span>
    );
  };

  const inputCls =
    "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-green-800 focus:outline-none";

  return (
    <div className="space-y-6">
      {/* Header & Summary Badges */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="nastaliq text-2xl font-bold text-green-900">
            {t("issuesTitle")}
          </h1>
          <p className="mt-1 text-sm text-muted">{t("issuesSubtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-700/25 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
            <span>{t("issuesStatIssued")}</span>
            <span className="latin rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
              {fmtNum(counts.issued)}
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-no/30 bg-no-soft px-3.5 py-2 text-xs font-semibold text-no">
            <span>{t("issuesStatOverdue")}</span>
            <span className="latin rounded-full bg-no px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
              {fmtNum(counts.overdue)}
            </span>
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl border border-line bg-card px-3.5 py-2 text-xs font-semibold text-ink">
            <span>{t("issuesStatReturned")}</span>
            <span className="latin rounded-full bg-green-900/10 px-2 py-0.5 text-[11px] font-bold text-green-900 tabular-nums">
              {fmtNum(counts.returned)}
            </span>
          </div>
        </div>
      </div>

      {err && (
        <p role="alert" className="rounded-lg bg-no-soft px-3.5 py-2.5 text-sm text-no">
          {err}
        </p>
      )}
      {toast && (
        <p role="status" className="rounded-lg bg-ok-soft px-3.5 py-2.5 text-sm font-medium text-ok">
          {toast}
        </p>
      )}

      {/* Issue a Book Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-line bg-card p-4 sm:p-6"
      >
        <h2 className="nastaliq text-lg font-bold text-green-900 sm:text-xl">
          {t("issueBookHeading")}
        </h2>

        {/* Searchable Book Picker */}
        <div ref={pickerRef} className="relative">
          <label
            htmlFor={selectedBook ? undefined : "issue-book-search"}
            className="block text-sm font-medium text-ink"
          >
            {t("issueSelectBook")} *
          </label>

          {selectedBook ? (
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#134E3A]/40 bg-gold-soft/35 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <p dir="auto" className="naskh font-bold text-green-900">
                  {selectedBook.title}
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {[
                    selectedBook.author,
                    selectedBook.shelf
                      ? `${t("shelf")}: ${selectedBook.shelf}`
                      : null,
                    `${t("issueCopiesLeft")}: ${fmtNum(
                      selectedBook.copies_available ?? 0
                    )}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedBook(null);
                  setDropdownOpen(true);
                }}
                className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-green-900 transition hover:bg-paper"
              >
                {t("issueChangeBook")}
              </button>
            </div>
          ) : (
            <div className="relative mt-1">
              <input
                id="issue-book-search"
                name="issue-book-search"
                type="search"
                value={bookSearch}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setBookSearch(e.target.value);
                  setDropdownOpen(true);
                }}
                placeholder={t("issueBookSearchPh")}
                className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-green-800 focus:outline-none"
              />
              {dropdownOpen && (
                <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-card shadow-lg">
                  {booksLoading ? (
                    <p className="p-3 text-center text-xs text-muted">
                      {t("loading")}
                    </p>
                  ) : bookOptions.length === 0 ? (
                    <p className="p-3 text-center text-xs text-muted">
                      {t("issueNoBooksAvail")}
                    </p>
                  ) : (
                    <ul className="divide-y divide-line">
                      {bookOptions.map((b) => (
                        <li key={b.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBook(b);
                              setDropdownOpen(false);
                              if (err) setErr("");
                            }}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start transition hover:bg-gold-soft/45"
                          >
                            <div className="min-w-0 flex-1">
                              <p dir="auto" className="naskh truncate text-sm font-bold text-green-900">
                                {b.title}
                              </p>
                              <p className="truncate text-xs text-muted">
                                {[
                                  b.author,
                                  b.shelf ? `${t("shelf")}: ${b.shelf}` : null,
                                  b.serial_no ? `#${b.serial_no}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <span className="latin shrink-0 rounded-full bg-ok-soft px-2 py-0.5 text-[11px] font-bold text-ok">
                              {t("issueCopiesLeft")}: {fmtNum(b.copies_available ?? 0)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Borrower Type Selector */}
        <div>
          <span className="block text-sm font-medium text-ink">
            {t("issueBorrowerType")} *
          </span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {(
              [
                ["student", "issueRoleStudent"],
                ["teacher", "issueRoleTeacher"],
                ["custom", "issueRoleCustom"],
              ] as [BorrowerMode, Key][]
            ).map(([mode, labelKey]) => {
              const active = borrowerMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setBorrowerMode(mode);
                    if (err) setErr("");
                  }}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? "border-[#134E3A] bg-[#134E3A] text-white shadow-2xs"
                      : "border-line bg-white text-ink hover:border-green-700"
                  }`}
                >
                  {t(labelKey)}
                </button>
              );
            })}
          </div>

          {borrowerMode === "custom" && (
            <label htmlFor="issue-custom-role" className="mt-3 block text-sm">
              <span>{t("issueCustomRoleLabel")} *</span>
              <input
                id="issue-custom-role"
                name="issue-custom-role"
                type="text"
                required
                dir="auto"
                maxLength={100}
                value={customRole}
                placeholder={t("issueCustomRolePh")}
                onChange={(e) => setCustomRole(e.target.value)}
                className={`${inputCls} placeholder:text-muted/70`}
              />
            </label>
          )}
        </div>

        {/* Dynamic Borrower & Date Fields */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label htmlFor="issue-borrower-name" className="block text-sm">
            <span>{t(nameLabelKey)} *</span>
            <input
              id="issue-borrower-name"
              name="issue-borrower-name"
              type="text"
              required
              dir="auto"
              maxLength={160}
              value={borrowerName}
              onChange={(e) => setBorrowerName(e.target.value)}
              className={inputCls}
            />
          </label>

          <label htmlFor="issue-borrower-dept" className="block text-sm">
            <span>{t(deptLabelKey)}</span>
            <input
              id="issue-borrower-dept"
              name="issue-borrower-dept"
              type="text"
              dir="auto"
              maxLength={160}
              value={borrowerDept}
              onChange={(e) => setBorrowerDept(e.target.value)}
              className={inputCls}
            />
          </label>

          <label htmlFor="issue-borrower-phone" className="block text-sm">
            <span>{t("issueBorrowerPhone")}</span>
            <input
              id="issue-borrower-phone"
              name="issue-borrower-phone"
              type="tel"
              dir="ltr"
              maxLength={60}
              value={borrowerPhone}
              placeholder="+92 300 0000000"
              onChange={(e) => setBorrowerPhone(e.target.value)}
              className={`${inputCls} latin placeholder:text-muted/70`}
            />
          </label>

          <label htmlFor="issue-date" className="block text-sm">
            <span>{t("issueDateLabel")} *</span>
            <input
              id="issue-date"
              name="issue-date"
              type="date"
              required
              dir="ltr"
              value={issuedDate}
              onChange={(e) => setIssuedDate(e.target.value)}
              className={`${inputCls} latin`}
            />
          </label>

          <label htmlFor="issue-due-date" className="block text-sm">
            <span>{t("dueDateLabel")} *</span>
            <input
              id="issue-due-date"
              name="issue-due-date"
              type="date"
              required
              dir="ltr"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={`${inputCls} latin`}
            />
          </label>

          <label htmlFor="issue-notes" className="block text-sm">
            <span>{t("notes")}</span>
            <input
              id="issue-notes"
              name="issue-notes"
              type="text"
              dir="auto"
              maxLength={600}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#134E3A] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
          >
            {submitting ? t("issueSubmitting") : t("issueSubmitBtn")}
          </button>
        </div>
      </form>

      {/* Active & Past Issues Ledger */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="nastaliq text-lg font-bold text-green-900 sm:text-xl">
            {t("issueLedgerHeading")}
          </h2>
          <button
            type="button"
            onClick={() => void loadIssues()}
            className="rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-green-900 transition hover:bg-gold-soft/45"
          >
            {t("analyticsRefresh")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ["issued", "issuesStatIssued"],
              ["overdue", "issuesStatOverdue"],
              ["returned", "issuesStatReturned"],
              ["all", "issuesFilterAll"],
            ] as [LedgerFilter, Key][]
          ).map(([key, labelKey]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? "border-[#134E3A] bg-[#134E3A] text-white"
                    : "border-line bg-card text-ink hover:border-green-700"
                }`}
              >
                <span>{t(labelKey)}</span>
                <span className="latin text-[11px] opacity-80">
                  ({fmtNum(counts[key])})
                </span>
              </button>
            );
          })}

          <input
            id="issue-ledger-search"
            name="issue-ledger-search"
            aria-label={t("issueLedgerSearchPh")}
            type="search"
            value={ledgerQ}
            onChange={(e) => setLedgerQ(e.target.value)}
            placeholder={t("issueLedgerSearchPh")}
            className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm sm:w-auto sm:min-w-64 sm:flex-1"
          />
        </div>

        {!issues ? (
          <p className="py-12 text-center text-sm text-muted">{t("loading")}</p>
        ) : filteredIssues.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-card p-8 text-center text-sm text-muted">
            {t("issueLedgerEmpty")}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line bg-card">
            <table className="min-w-full divide-y divide-line text-sm">
              <thead className="bg-paper/80 text-xs font-semibold text-muted">
                <tr>
                  <th className="px-4 py-3 text-start">{t("issueColBook")}</th>
                  <th className="px-4 py-3 text-start">{t("issueColBorrower")}</th>
                  <th className="px-4 py-3 text-start">{t("issueColDates")}</th>
                  <th className="px-4 py-3 text-start">{t("issueColStatus")}</th>
                  <th className="px-4 py-3 text-end">{t("issueColAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredIssues.map((item) => {
                  const overdue = isIssueOverdue(item, today);
                  const cleanPhone = item.borrower_phone
                    ? item.borrower_phone.replace(/[^\d+]/g, "")
                    : "";

                  return (
                    <tr
                      key={item.id}
                      className={overdue ? "bg-no-soft/30" : undefined}
                    >
                      <td className="px-4 py-3 align-top">
                        <p dir="auto" className="naskh font-bold text-green-900">
                          {item.book?.title ?? "—"}
                        </p>
                        {(item.book?.author || item.book?.shelf) && (
                          <p className="mt-0.5 text-xs text-muted">
                            {[
                              item.book?.author,
                              item.book?.shelf
                                ? `${t("shelf")}: ${item.book.shelf}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        )}
                        {item.notes && (
                          <p className="mt-1 text-xs text-ink/75">{item.notes}</p>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-ink">
                            {item.borrower_name}
                          </span>
                          {renderRoleBadge(item.borrower_type)}
                        </div>
                        {item.borrower_class_or_dept && (
                          <p className="mt-0.5 text-xs text-muted">
                            {item.borrower_class_or_dept}
                          </p>
                        )}
                        {item.borrower_phone && (
                          <p className="mt-0.5 text-xs">
                            {cleanPhone ? (
                              <a
                                href={`tel:${cleanPhone}`}
                                dir="ltr"
                                className="latin text-green-800 underline underline-offset-2"
                              >
                                {item.borrower_phone}
                              </a>
                            ) : (
                              <span dir="ltr" className="latin text-muted">
                                {item.borrower_phone}
                              </span>
                            )}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top text-xs">
                        <p>
                          <span className="text-muted">{t("issueDateLabel")}:</span>{" "}
                          <span dir="ltr" className="latin font-medium">
                            {fmtDate(item.issued_date)}
                          </span>
                        </p>
                        <p className="mt-0.5">
                          <span className="text-muted">{t("dueDateLabel")}:</span>{" "}
                          <span
                            dir="ltr"
                            className={`latin font-semibold ${
                              overdue ? "text-no" : "text-ink"
                            }`}
                          >
                            {fmtDate(item.due_date)}
                          </span>
                        </p>
                        {item.returned_date && (
                          <p className="mt-0.5 text-ok">
                            <span>{t("returnedDateLabel")}:</span>{" "}
                            <span dir="ltr" className="latin font-medium">
                              {fmtDate(item.returned_date)}
                            </span>
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        {item.status === "returned" ? (
                          <span className="inline-flex items-center rounded-full border border-ok/30 bg-ok-soft px-2.5 py-0.5 text-xs font-semibold text-ok">
                            {t("issuesStatReturned")}
                          </span>
                        ) : overdue ? (
                          <span className="inline-flex items-center rounded-full border border-no/30 bg-no-soft px-2.5 py-0.5 text-xs font-semibold text-no">
                            {t("issuesStatOverdue")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-emerald-700/25 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                            {t("issuesStatIssued")}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-end align-top">
                        {item.status === "issued" ? (
                          <button
                            type="button"
                            disabled={returningId === item.id}
                            onClick={() => handleMarkReturned(item.id)}
                            className="whitespace-nowrap rounded-lg bg-[#134E3A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-green-900 disabled:opacity-50"
                          >
                            {returningId === item.id
                              ? t("issueReturning")
                              : t("issueReturnBtn")}
                          </button>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AdminIssuesPage() {
  return (
    <AdminGate>
      <IssuesManager />
    </AdminGate>
  );
}
