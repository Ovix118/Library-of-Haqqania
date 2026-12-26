"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, Book, BOOK_COLUMNS } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";
import Cover from "@/components/Cover";

type Page = { total: number; rows: Book[] };
const PAGE = 50;

function Manage() {
  const { t, sub, numLocale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromCoverOcr = searchParams.get("from") === "cover-ocr";
  const [q, setQ] = useState("");
  const [books, setBooks] = useState<Book[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState("");
  const reqId = useRef(0);

  useEffect(() => {
    if (fromCoverOcr) {
      router.replace("/admin/edit/?from=cover-ocr");
    }
  }, [fromCoverOcr, router]);

  const fetchPage = async (offset: number): Promise<{ page: Page; error: string | null }> => {
    const trimmed = q.trim();

    let query = supabase
      .from("books")
      .select(BOOK_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE - 1);

    if (trimmed) {
      const safe = trimmed.replace(/[,()]/g, " ").trim();
      if (safe) {
        query = query.or(
          `title.ilike.%${safe}%,title_roman.ilike.%${safe}%,author.ilike.%${safe}%,author_roman.ilike.%${safe}%,publisher.ilike.%${safe}%,serial_no.ilike.%${safe}%,shelf.ilike.%${safe}%`
        );
      }
    }

    const direct = await query;
    if (!direct.error && direct.data) {
      const rows = direct.data as Book[];
      const count = direct.count ?? rows.length;
      if (rows.length > 0 || !trimmed) {
        return { page: { total: count, rows }, error: null };
      }
    }

    // Fallback to search_books RPC (e.g. for normalized Arabic/Urdu search or if direct query failed)
    const rpc = await supabase.rpc("search_books", {
      search_query: trimmed,
      subject_filter: null,
      language_filter: null,
      only_available: false,
    });
    if (!rpc.error && rpc.data) {
      const allRows = Array.isArray(rpc.data)
        ? (rpc.data as Book[])
        : ((rpc.data as { rows?: Book[] } | null)?.rows ?? []);
      const totalCount = Array.isArray(rpc.data)
        ? allRows.length
        : ((rpc.data as { total?: number } | null)?.total ?? allRows.length);
      return {
        page: {
          total: totalCount,
          rows: Array.isArray(rpc.data) ? allRows.slice(offset, offset + PAGE) : allRows,
        },
        error: null,
      };
    }

    const errMsg = direct.error?.message || rpc.error?.message || null;
    return { page: { total: 0, rows: [] }, error: errMsg };
  };

  useEffect(() => {
    if (fromCoverOcr) return;
    const id = ++reqId.current;
    const tm = setTimeout(async () => {
      try {
        const { page, error } = await fetchPage(0);
        if (id !== reqId.current) return;
        if (error) setActionErr(error);
        else setActionErr("");
        setBooks(page.rows);
        setTotal(page.total);
      } catch (e) {
        if (id === reqId.current) {
          setActionErr(String((e as Error)?.message ?? e));
          setBooks((prev) => prev ?? []);
        }
      }
    }, q ? 250 : 0);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, fromCoverOcr]);

  const loadMore = async () => {
    if (!books) return;
    const id = reqId.current; setMore(true);
    try {
      const { page, error } = await fetchPage(books.length);
      if (id !== reqId.current) return;
      if (error) setActionErr(error);
      else if (page.rows.length > 0) setBooks((b) => [...(b ?? []), ...page.rows]);
    } catch (e) {
      setActionErr(String((e as Error)?.message ?? e));
    } finally {
      setMore(false);
    }
  };

  const adjust = async (b: Book, delta: number) => {
    const avail = b.copies_available ?? 0;
    const totalCopies = b.copies_total ?? 0;
    const next = avail + delta;
    if (totalCopies < 1 || next < 0 || next > totalCopies) return;
    setBusyId(b.id);
    setActionErr("");
    try {
      const { error } = await supabase.from("books").update({ copies_available: next }).eq("id", b.id);
      if (error) {
        setActionErr(error.message);
      } else {
        setBooks((bs) => (bs ?? []).map((x) => (x.id === b.id ? { ...x, copies_available: next } : x)));
      }
    } catch (e) {
      setActionErr(String((e as Error)?.message ?? e));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (b: Book) => {
    setBusyId(b.id);
    setActionErr("");
    try {
      const { error } = await supabase.from("books").delete().eq("id", b.id);
      if (error) {
        setActionErr(error.message);
      } else {
        setBooks((bs) => (bs ?? []).filter((x) => x.id !== b.id));
        setTotal((cnt) => Math.max(0, cnt - 1));
        setConfirmDelId(null);
      }
    } catch (e) {
      setActionErr(String((e as Error)?.message ?? e));
    } finally {
      setBusyId(null);
    }
  };
  const n = (x: number) => x.toLocaleString(numLocale);

  const [saving, setSaving] = useState(false);
  const downloadBackup = async () => {
    setSaving(true);
    setActionErr("");
    try {
      const { data, error } = await supabase.rpc("backup_export");
      if (error || !data) {
        setActionErr(error?.message ?? "Backup failed");
        return;
      }
      const day = new Date().toISOString().slice(0, 10);
      const save = (content: string, name: string, type: string) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([content], { type }));
        a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      };
      // Same headings and order as the import page, so this file can be imported back as-is
      const COLS: [string, string][] = [
        ["serial_no", "نمبر شمار"], ["series_no", "سلسلہ وار"], ["subject_no", "علم وار"], ["subject", "فن"], ["language", "زبان"],
        ["volumes", "جلدیں"], ["print_type", "مطبوعہ / قلمی"], ["shelf", "الماری / خانہ"], ["acquisition", "قیمتاً / وقفاً"], ["date_added", "تاریخ داخلہ"],
        ["title", "کتاب کا نام"], ["author", "مصنف"], ["publisher", "ناشر"], ["title_roman", "نام (انگریزی حروف میں)"], ["author_roman", "مصنف (انگریزی حروف میں)"],
        ["year", "سن اشاعت"], ["edition", "طبع"], ["copies_total", "کل نسخے"], ["copies_available", "دستیاب نسخے"], ["notes", "نوٹ"],
      ];
      const esc = (v: unknown) => { const x = v == null ? "" : String(v); return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
      const books = (data.books as Record<string, unknown>[]).slice().sort((a, b) => (Number(a.serial_no) || 1e9) - (Number(b.serial_no) || 1e9));
      save("\uFEFF" + [COLS.map((c) => c[1]).join(","), ...books.map((b) => COLS.map(([k]) => esc(b[k])).join(","))].join("\r\n"), `library-books-${day}.csv`, "text/csv;charset=utf-8");
      save(JSON.stringify(data, null, 1), `library-full-backup-${day}.json`, "application/json");
    } catch (e) {
      setActionErr(String((e as Error)?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  if (fromCoverOcr) {
    return <p className="py-20 text-center text-muted">{t("loading")}</p>;
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href="/admin/edit/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#134E3A] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-green-900"
        >
          <span>+ {t("addNewBook")}</span>
        </Link>
        <Link
          href="/admin/import/"
          className="inline-flex items-center rounded-lg border border-[#134E3A] bg-card px-4 py-2.5 text-sm font-semibold text-[#134E3A] transition hover:bg-green-900/5"
        >
          {t("importExcelCsv")}
        </Link>
        <button
          type="button"
          onClick={downloadBackup}
          disabled={saving}
          title={t("backupHelp")}
          className="inline-flex items-center rounded-lg border border-line bg-paper/70 px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-gold-soft/40 disabled:opacity-60"
        >
          {saving ? t("loading") : t("downloadBackupBtn")}
        </button>
        <input
          id="admin-books-search"
          name="admin-books-search"
          aria-label={t("searchPh")}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("searchPh")}
          className="w-full rounded-lg border border-line bg-card px-3 py-2.5 text-sm sm:w-auto sm:min-w-56 sm:flex-1"
        />
      </div>
      {actionErr && (
        <p role="alert" className="mt-3 rounded-lg bg-no-soft px-3.5 py-2 text-sm text-no">
          {actionErr}
        </p>
      )}
      <p className="mt-3 text-sm text-muted">{books ? `${n(total)} ${t("results")}` : t("loading")}</p>
      <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
        {(books ?? []).map((b) => {
          const meta = [b.author, b.subject ? sub(b.subject) : null, b.shelf].filter(Boolean).join(" · ");
          const hasCopies = b.copies_available != null || b.copies_total != null;
          const avail = b.copies_available ?? 0;
          const totalCopies = b.copies_total ?? 0;
          return (
            <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
              <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-0">
                <div className="w-9 shrink-0"><Cover book={b} compact /></div>
                <div className="min-w-0 flex-1">
                  <p dir="rtl" className="naskh line-clamp-2 font-bold leading-snug text-green-900">{b.title}</p>
                  {(b.serial_no || meta) && (
                    <p className="line-clamp-1 text-xs text-muted">
                      {b.serial_no ? <span className="latin font-semibold text-gold">#{b.serial_no}{meta ? " · " : ""}</span> : null}
                      {meta}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 ltr:ml-12 rtl:mr-12 sm:ltr:ml-0 sm:rtl:mr-0" title={`${t("copiesAvail")} / ${t("copiesTotal")}`}>
                <button aria-label={t("issue")} title={t("issue")} disabled={busyId === b.id || !hasCopies || avail <= 0} onClick={() => adjust(b, -1)} className="h-9 w-9 rounded-full border border-line text-lg leading-none disabled:opacity-30">−</button>
                <span className={`latin w-14 text-center text-sm font-semibold ${!hasCopies ? "text-muted" : avail > 0 ? "text-ok" : "text-no"}`} dir="ltr">{hasCopies ? `${avail}/${totalCopies}` : "—"}</span>
                <button aria-label={t("ret")} title={t("ret")} disabled={busyId === b.id || !hasCopies || avail >= totalCopies} onClick={() => adjust(b, 1)} className="h-9 w-9 rounded-full border border-line text-lg leading-none disabled:opacity-30">+</button>
              </div>
              <div className="flex shrink-0 items-center gap-1 ltr:ml-auto rtl:mr-auto sm:ltr:ml-0 sm:rtl:mr-0">
                <Link href={`/admin/edit/?id=${b.id}`} className="rounded-md px-2.5 py-1.5 text-xs text-green-800 hover:bg-gold-soft">{t("edit")}</Link>
                {confirmDelId === b.id ? (
                  <>
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => remove(b)}
                      title={t("delUndo")}
                      className="rounded-md bg-no px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {t("del")}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === b.id}
                      onClick={() => setConfirmDelId(null)}
                      className="rounded-md border border-line px-2 py-1.5 text-xs text-ink"
                    >
                      {t("cancel")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === b.id}
                    onClick={() => setConfirmDelId(b.id)}
                    className="rounded-md px-2.5 py-1.5 text-xs text-no hover:bg-no-soft disabled:opacity-50"
                  >
                    {t("del")}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {books && books.length < total && (
        <div className="mt-4 text-center">
          <button onClick={loadMore} disabled={more} className="rounded-full border border-green-800 px-6 py-2.5 text-sm font-semibold text-green-800 disabled:opacity-60">
            {more ? t("loading") : `${t("loadMore")} (${n(total - books.length)})`}
          </button>
        </div>
      )}
    </>
  );
}

export default function Page() {
  return (
    <AdminGate>
      <Suspense>
        <Manage />
      </Suspense>
    </AdminGate>
  );
}
