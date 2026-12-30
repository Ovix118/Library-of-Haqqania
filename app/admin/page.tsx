"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, Book, BOOK_COLUMNS } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";
import Cover from "@/components/Cover";

type Page = { total: number; rows: Book[] };
const PAGE = 50;

function toLatinDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function compareNaturalRack(a: string, b: string): number {
  return toLatinDigits(a).localeCompare(toLatinDigits(b), undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function normalizeRack(val: string | null | undefined): string {
  return (val ?? "").trim();
}

function Manage() {
  const { t, sub, numLocale } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromCoverOcr = searchParams.get("from") === "cover-ocr";
  const [q, setQ] = useState("");
  const [shelfFilter, setShelfFilter] = useState("");
  const [catalogRawShelves, setCatalogRawShelves] = useState<string[]>([]);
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

  useEffect(() => {
    if (fromCoverOcr) return;
    let active = true;

    const loadCatalogRacks = async () => {
      const BATCH_SIZE = 1000;
      const rawValues: string[] = [];
      let offset = 0;

      try {
        while (active) {
          const { data, error } = await supabase
            .from("books")
            .select("shelf")
            .not("shelf", "is", null)
            .range(offset, offset + BATCH_SIZE - 1);

          if (!active || error || !data) break;
          for (const row of data as Array<{ shelf: string | null }>) {
            if (row.shelf && row.shelf.trim()) {
              rawValues.push(row.shelf);
            }
          }
          if (data.length < BATCH_SIZE) break;
          offset += BATCH_SIZE;
        }
        if (active) {
          setCatalogRawShelves(rawValues);
        }
      } catch {
        // Fallback to currently loaded rows if rack metadata lookup fails
      }
    };

    void loadCatalogRacks();
    return () => {
      active = false;
    };
  }, [fromCoverOcr]);

  const rackLookup = useMemo(() => {
    const rawByNormalized = new Map<string, Set<string>>();
    const addRaw = (raw: string | null | undefined) => {
      if (!raw) return;
      const trimmed = raw.trim();
      if (!trimmed) return;
      let bucket = rawByNormalized.get(trimmed);
      if (!bucket) {
        bucket = new Set<string>();
        rawByNormalized.set(trimmed, bucket);
      }
      bucket.add(raw);
    };

    for (const raw of catalogRawShelves) addRaw(raw);
    for (const b of books ?? []) addRaw(b.shelf);

    const options = Array.from(rawByNormalized.keys()).sort(compareNaturalRack);
    return { options, rawByNormalized };
  }, [catalogRawShelves, books]);

  const fetchPage = async (offset: number): Promise<{ page: Page; error: string | null }> => {
    const trimmed = q.trim();
    const activeRack = shelfFilter.trim();
    const rawRackMatches = activeRack
      ? Array.from(rackLookup.rawByNormalized.get(activeRack) ?? [activeRack])
      : null;

    let query = supabase
      .from("books")
      .select(BOOK_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE - 1);

    if (rawRackMatches && rawRackMatches.length > 0) {
      query =
        rawRackMatches.length === 1
          ? query.eq("shelf", rawRackMatches[0])
          : query.in("shelf", rawRackMatches);
    }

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
      const rawRows = Array.isArray(rpc.data)
        ? (rpc.data as Book[])
        : ((rpc.data as { rows?: Book[] } | null)?.rows ?? []);
      const filteredRows = activeRack
        ? rawRows.filter(
            (row) => normalizeRack(row.shelf).toLowerCase() === activeRack.toLowerCase()
          )
        : rawRows;
      const totalCount = activeRack
        ? filteredRows.length
        : Array.isArray(rpc.data)
          ? filteredRows.length
          : ((rpc.data as { total?: number } | null)?.total ?? filteredRows.length);
      return {
        page: {
          total: totalCount,
          rows: Array.isArray(rpc.data) || activeRack ? filteredRows.slice(offset, offset + PAGE) : filteredRows,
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
  }, [q, shelfFilter, fromCoverOcr]);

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
      <div className="flex flex-wrap items-center gap-2.5 lg:flex-nowrap">
        <Link
          href="/admin/edit/"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#134E3A] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-green-900"
        >
          <span>+ {t("addNewBook")}</span>
        </Link>
        <Link
          href="/admin/import/"
          className="inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-lg border border-[#134E3A] bg-card px-4 text-sm font-semibold text-[#134E3A] transition hover:bg-green-900/5"
        >
          {t("importExcelCsv")}
        </Link>
        <button
          type="button"
          onClick={downloadBackup}
          disabled={saving}
          title={t("backupHelp")}
          className="inline-flex h-11 shrink-0 items-center whitespace-nowrap rounded-lg border border-line bg-paper/70 px-4 text-sm font-medium text-ink transition hover:bg-gold-soft/40 disabled:opacity-60"
        >
          {saving ? t("loading") : t("downloadBackupBtn")}
        </button>
        <div className="flex w-full min-w-0 items-center gap-2.5 lg:w-auto lg:flex-1">
          <input
            id="admin-books-search"
            name="admin-books-search"
            aria-label={t("adminSearchPh")}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("adminSearchPh")}
            className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm text-[#143326] placeholder:text-muted/75 focus:border-[#134E3A] focus:outline-none"
          />
          <div className="relative w-36 shrink-0 sm:w-44">
            <select
              id="admin-books-rack-filter"
              name="admin-books-rack-filter"
              aria-label={t("rackFilterLabel")}
              value={shelfFilter}
              onChange={(e) => setShelfFilter(e.target.value)}
              className="h-11 w-full appearance-none truncate rounded-lg border border-[#b8923a]/70 bg-white px-3 pe-8 text-sm whitespace-nowrap text-[#143326] transition hover:border-[#134E3A]/60 focus:border-[#134E3A] focus:outline-none"
            >
              <option value="">{t("allShelves")}</option>
              {rackLookup.options.map((rack) => (
                <option key={rack} value={rack}>
                  {rack}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-[#143326]/70 ltr:right-2.5 rtl:left-2.5"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m6 8 4 4 4-4" />
            </svg>
          </div>
        </div>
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
