"use client";
import { CSSProperties, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useI18n, Key } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";

type ColCount = 1 | 2 | 3;
type RowCount = 3 | 4 | 5 | 6 | 7 | 8;

type PrintableBook = {
  id: string | number;
  title: string;
  title_roman: string | null;
  author: string | null;
  shelf: string | null;
  serial_no: string | null;
  subject: string | null;
};

type GridPreset = {
  cols: ColCount;
  rows: RowCount;
  labelKey: Key;
};

const COL_OPTIONS: ColCount[] = [1, 2, 3];
const ROW_OPTIONS: RowCount[] = [3, 4, 5, 6, 7, 8];

const PRESETS: GridPreset[] = [
  { cols: 2, rows: 5, labelKey: "qrPreset2x5" },
  { cols: 2, rows: 7, labelKey: "qrPreset2x7" },
  { cols: 3, rows: 6, labelKey: "qrPreset3x6" },
  { cols: 3, rows: 7, labelKey: "qrPreset3x7" },
];

const MIN_CARD_HEIGHT_BY_COLS: Record<ColCount, number> = {
  3: 27,
  2: 31,
  1: 38,
};

function QrLabelPrintStudio() {
  const { t, sub, lang, numLocale } = useI18n();
  const [books, setBooks] = useState<PrintableBook[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [rackFilter, setRackFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [cols, setCols] = useState<ColCount>(2);
  const [rows, setRows] = useState<RowCount>(7);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pickerExpanded, setPickerExpanded] = useState(true);

  const n = (x: number) => x.toLocaleString(numLocale);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setLoadErr("");
      try {
        const pageSize = 1000;
        let offset = 0;
        const all: PrintableBook[] = [];
        while (true) {
          const { data, error } = await supabase
            .from("books")
            .select("id,title,title_roman,author,shelf,serial_no,subject")
            .order("shelf", { ascending: true, nullsFirst: false })
            .order("title", { ascending: true })
            .range(offset, offset + pageSize - 1);
          if (error) {
            if (active) setLoadErr(error.message);
            break;
          }
          if (!data || data.length === 0) break;
          all.push(...(data as PrintableBook[]));
          if (data.length < pageSize) break;
          offset += pageSize;
        }
        if (active) {
          setBooks(all);
          setSelectedIds([]);
        }
      } catch (e) {
        if (active) {
          setLoadErr(String((e as Error)?.message ?? e));
          setBooks([]);
        }
      }
    };
    loadAll();
    return () => {
      active = false;
    };
  }, []);

  // Distinct sorted rack numbers (stored in books.shelf)
  const racks = useMemo(() => {
    if (!books) return [];
    const set = new Set<string>();
    for (const b of books) {
      const rack = b.shelf?.trim();
      if (rack) set.add(rack);
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
    );
  }, [books]);

  // Filtered books based on rack filter + search term
  const filteredBooks = useMemo(() => {
    if (!books) return [];
    const term = searchQuery.trim().toLowerCase();
    return books.filter((b) => {
      if (rackFilter && (b.shelf?.trim() ?? "") !== rackFilter) return false;
      if (term) {
        const hay = [b.title, b.title_roman, b.author, b.shelf, b.serial_no]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [books, rackFilter, searchQuery]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const booksById = useMemo(() => {
    const map = new Map<string, PrintableBook>();
    for (const b of books ?? []) {
      map.set(String(b.id), b);
    }
    return map;
  }, [books]);

  // Selected books mapped directly from selectedIds (active rack matches surfaced first)
  const selectedBooks = useMemo(() => {
    if (!books || selectedIds.length === 0) return [];
    const list: PrintableBook[] = [];
    for (const id of selectedIds) {
      const book = booksById.get(id);
      if (book) list.push(book);
    }
    if (!rackFilter) return list;
    const matching: PrintableBook[] = [];
    const others: PrintableBook[] = [];
    for (const book of list) {
      if ((book.shelf?.trim() ?? "") === rackFilter) matching.push(book);
      else others.push(book);
    }
    return [...matching, ...others];
  }, [books, booksById, selectedIds, rackFilter]);

  const allFilteredSelected = useMemo(() => {
    if (filteredBooks.length === 0) return false;
    return filteredBooks.every((b) => selectedIdSet.has(String(b.id)));
  }, [filteredBooks, selectedIdSet]);

  const toggleBook = (id: string | number) => {
    const key = String(id);
    setSelectedIds((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const seen = new Set(prev);
      const next = [...prev];
      for (const b of filteredBooks) {
        const key = String(b.id);
        if (!seen.has(key)) {
          seen.add(key);
          next.push(key);
        }
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const clearFilters = () => {
    setRackFilter("");
    setSearchQuery("");
  };

  const perPage = cols * rows;
  const selectedCount = selectedBooks.length;
  const pagesEstimate = selectedCount > 0 ? Math.ceil(selectedCount / perPage) : 0;

  const minCardHeightMm = MIN_CARD_HEIGHT_BY_COLS[cols];
  // Compute exact A4 row height (276mm usable height inside 10mm A4 margins with 3mm row gaps)
  const rawRowHeightMm = Math.floor(((276 - (rows - 1) * 3) / rows) * 10) / 10;
  const rowHeightMm = Math.max(minCardHeightMm, rawRowHeightMm);

  const sheetVars = {
    "--qr-cols": String(cols),
    "--qr-row-h": `${rowHeightMm}mm`,
  } as CSSProperties;

  const screenGridColsCls =
    cols === 1
      ? "grid-cols-1 max-w-2xl mx-auto"
      : cols === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  const isCompact = cols === 3;
  const isExtraLarge = cols === 1 || (cols === 2 && rows <= 5);

  const displayTitle = (b: PrintableBook) =>
    lang === "en" && b.title_roman?.trim() ? b.title_roman.trim() : b.title;

  return (
    <div className="space-y-5 pb-10 print:space-y-0 print:pb-0">
      {/* Studio Controls Header — Hidden on Print */}
      <section className="rounded-xl border border-line bg-card p-5 sm:p-6 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="nastaliq text-xl font-bold text-green-900 sm:text-2xl">
              {t("qrStudioTitle")}
            </h1>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
              {t("qrStudioSubtitle")}
            </p>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={selectedCount === 0}
            className="inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6 9V4h12v5M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v6H6v-6z"
              />
            </svg>
            <span>{t("qrPrintSheetBtn")}</span>
            {selectedCount > 0 && (
              <span className="latin rounded bg-white/20 px-1.5 py-0.5 text-xs tabular-nums">
                {n(selectedCount)}
              </span>
            )}
          </button>
        </div>

        {/* Filter Row: Rack Dropdown + Search */}
        <div className="mt-5 grid gap-3 sm:grid-cols-[220px_1fr]">
          <label htmlFor="qr-rack-filter" className="block text-xs font-semibold text-ink">
            {t("qrFilterRackLabel")}
            <select
              id="qr-rack-filter"
              name="qr-rack-filter"
              value={rackFilter}
              onChange={(e) => setRackFilter(e.target.value)}
              aria-label={t("qrFilterRackLabel")}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm font-normal text-ink"
            >
              <option value="">{t("qrAllRacks")}</option>
              {racks.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>

          <label htmlFor="qr-book-search" className="block text-xs font-semibold text-ink">
            {t("qrBookPickerTitle")}
            <input
              id="qr-book-search"
              name="qr-book-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("qrSearchBooksPh")}
              className="mt-1 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-sm font-normal text-ink placeholder:text-muted/80"
            />
          </label>
        </div>

        {/* Camera-Safe A4 Grid Presets + Column (1–3) & Row (3–8) Controls */}
        <div className="mt-4 grid gap-3 border-t border-line pt-4 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <span className="block text-xs font-semibold text-ink">{t("qrLayoutPresets")}</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => {
                const active = cols === preset.cols && rows === preset.rows;
                const count = preset.cols * preset.rows;
                return (
                  <button
                    key={`${preset.cols}x${preset.rows}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setCols(preset.cols);
                      setRows(preset.rows);
                    }}
                    className={`min-h-9 shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-green-800 bg-green-800 text-white"
                        : "border-line bg-white text-ink hover:border-green-700"
                    }`}
                  >
                    <span>{t(preset.labelKey)}</span>
                    <span
                      className={`latin ms-1.5 tabular-nums ${
                        active ? "text-gold-soft" : "text-muted"
                      }`}
                    >
                      ({n(count)})
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <label htmlFor="qr-grid-columns" className="block text-xs font-semibold text-ink">
              {t("qrColumnsLabel")}
              <select
                id="qr-grid-columns"
                name="qr-grid-columns"
                value={cols}
                onChange={(e) => setCols(Number(e.target.value) as ColCount)}
                aria-label={t("qrColumnsLabel")}
                className="latin mt-1 block w-28 rounded-lg border border-line bg-white px-2.5 py-2 text-sm font-semibold text-ink tabular-nums"
              >
                {COL_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {n(c)}
                  </option>
                ))}
              </select>
            </label>

            <label htmlFor="qr-grid-rows" className="block text-xs font-semibold text-ink">
              {t("qrRowsLabel")}
              <select
                id="qr-grid-rows"
                name="qr-grid-rows"
                value={rows}
                onChange={(e) => setRows(Number(e.target.value) as RowCount)}
                aria-label={t("qrRowsLabel")}
                className="latin mt-1 block w-28 rounded-lg border border-line bg-white px-2.5 py-2 text-sm font-semibold text-ink tabular-nums"
              >
                {ROW_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {n(r)}
                  </option>
                ))}
              </select>
            </label>

            <div className="rounded-lg border border-line bg-paper px-3 py-2 text-xs font-semibold text-green-900 tabular-nums">
              <span className="latin" dir="ltr">
                {n(cols)}×{n(rows)}
              </span>{" "}
              · {n(perPage)} {t("qrPerPageUnit")}
            </div>
          </div>
        </div>

        {/* Selection Action Bar + Selected Counter */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={selectAllFiltered}
              disabled={filteredBooks.length === 0 || allFilteredSelected}
              className="rounded-lg border border-green-800 bg-white px-3.5 py-1.5 text-xs font-semibold text-green-900 transition hover:bg-ok-soft/50 disabled:opacity-45"
            >
              {t("qrSelectAllFiltered")} ({n(filteredBooks.length)})
            </button>
            <button
              type="button"
              onClick={clearSelection}
              disabled={selectedCount === 0}
              className="rounded-lg border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:border-no hover:text-no disabled:opacity-45"
            >
              {t("qrDeselectAll")}
            </button>
            {(rackFilter || searchQuery) && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted transition hover:text-ink"
              >
                {t("clearFilters")}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="font-semibold text-green-900 tabular-nums">
              {n(selectedCount)} {t("qrSelectedCount")}
            </span>
            {pagesEstimate > 0 && (
              <>
                <span aria-hidden="true" className="text-line">·</span>
                <span className="text-muted tabular-nums">
                  {n(pagesEstimate)} {t("qrPagesEstimate")}
                </span>
              </>
            )}
            <button
              type="button"
              onClick={() => setPickerExpanded((v) => !v)}
              className="rounded-md border border-line bg-paper px-2.5 py-1 text-xs font-semibold text-green-800 hover:bg-gold-soft/40"
            >
              {pickerExpanded ? t("qrHideBooksList") : t("qrShowBooksList")}
            </button>
          </div>
        </div>

        {loadErr && (
          <p role="alert" className="mt-3 rounded-lg bg-no-soft px-3.5 py-2 text-sm text-no">
            {loadErr}
          </p>
        )}

        {/* Multi-Select Book Checklist */}
        {pickerExpanded && (
          <div className="mt-4 overflow-hidden rounded-lg border border-line bg-white">
            {books === null ? (
              <p className="px-4 py-8 text-center text-sm text-muted">{t("loading")}</p>
            ) : filteredBooks.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted">{t("noResults")}</p>
            ) : (
              <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                {filteredBooks.map((b) => {
                  const bookKey = String(b.id);
                  const checked = selectedIdSet.has(bookKey);
                  const meta = [
                    b.author,
                    b.shelf ? `${t("qrStickerRackPrefix")} ${b.shelf}` : null,
                    b.serial_no ? `#${b.serial_no}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <li key={bookKey}>
                      <label
                        htmlFor={`qr-book-select-${bookKey}`}
                        className={`flex cursor-pointer items-center gap-3 px-3.5 py-2.5 transition ${
                          checked ? "bg-ok-soft/35" : "hover:bg-paper/60"
                        }`}
                      >
                        <input
                          id={`qr-book-select-${bookKey}`}
                          name={`qr-book-select-${bookKey}`}
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBook(bookKey)}
                          className="h-4 w-4 shrink-0 rounded border-line accent-green-800"
                        />
                        <div className="min-w-0 flex-1">
                          <p dir="auto" className="naskh line-clamp-1 text-sm font-bold text-green-900">
                            {displayTitle(b)}
                          </p>
                          {meta && (
                            <p className="line-clamp-1 text-xs text-muted">{meta}</p>
                          )}
                        </div>
                        {b.shelf && (
                          <span className="shrink-0 rounded border border-line bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink">
                            {b.shelf}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Preview Header — Hidden on Print */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h2 className="nastaliq text-base font-bold text-green-900 sm:text-lg">
          {t("qrPreviewTitle")}
        </h2>
        <span className="text-xs text-muted tabular-nums">
          {n(selectedCount)} {t("qrSelectedCount")}
          {pagesEstimate > 0 ? ` · ${n(pagesEstimate)} ${t("qrPagesEstimate")}` : ""}
        </span>
      </div>

      {/* Printable A4 Sticker Sheet Grid */}
      {books === null ? (
        <div className="rounded-xl border border-line bg-card p-12 text-center text-sm text-muted print:hidden">
          {t("loading")}
        </div>
      ) : selectedBooks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-card p-12 text-center text-sm text-muted print:hidden">
          {t("qrNoneSelected")}
        </div>
      ) : (
        <div
          style={sheetVars}
          className={`qr-sheet-dynamic grid gap-3 rounded-xl border border-line bg-white p-4 shadow-xs print:rounded-none print:border-0 print:p-0 print:shadow-none ${screenGridColsCls}`}
        >
          {selectedBooks.map((b) => {
            const titleText = displayTitle(b);

            return (
              <article
                key={String(b.id)}
                className={`qr-sticker-card break-inside-avoid flex flex-col justify-between rounded-md border border-dashed border-gray-400 bg-white text-black ${
                  isCompact
                    ? "min-h-[108px] gap-1.5 p-2.5"
                    : isExtraLarge
                      ? "min-h-[144px] gap-2.5 p-4"
                      : "min-h-[124px] gap-2 p-3.5"
                }`}
              >
                <div className="min-w-0">
                  <p
                    className={`truncate border-b border-gray-200 pb-1 font-semibold text-gray-600 ${
                      isCompact ? "text-[9px] leading-tight" : "text-[10.5px] leading-tight"
                    }`}
                  >
                    {t("qrStickerHeader")}
                  </p>
                  <h3
                    dir="auto"
                    className={`naskh mt-1.5 line-clamp-2 font-bold text-black ${
                      isCompact
                        ? "text-[13px] leading-[1.35]"
                        : isExtraLarge
                          ? "text-[17px] leading-[1.45]"
                          : "text-[15px] leading-[1.4]"
                    }`}
                  >
                    {titleText}
                  </h3>
                  {b.author && (
                    <p
                      dir="auto"
                      className={`mt-0.5 line-clamp-1 text-gray-700 ${
                        isCompact ? "text-[10.5px] leading-tight" : "text-[12px] leading-snug"
                      }`}
                    >
                      {b.author}
                    </p>
                  )}
                </div>

                {(b.shelf || b.subject || b.serial_no) && (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {b.shelf && (
                        <span
                          className={`inline-flex max-w-full items-center truncate rounded-full border border-black bg-black font-bold text-white ${
                            isCompact
                              ? "px-2 py-0.5 text-[10px] leading-tight"
                              : "px-2.5 py-0.5 text-[11px] leading-snug"
                          }`}
                        >
                          {t("qrStickerRackPrefix")} {b.shelf}
                        </span>
                      )}
                      {b.subject && (
                        <span
                          className={`inline-flex max-w-full items-center truncate rounded-full border border-gray-300 bg-gray-100 font-semibold text-gray-800 ${
                            isCompact
                              ? "px-2 py-0.5 text-[9.5px] leading-tight"
                              : "px-2.5 py-0.5 text-[10.5px] leading-snug"
                          }`}
                        >
                          {sub(b.subject)}
                        </span>
                      )}
                    </div>
                    {b.serial_no && (
                      <span
                        dir="ltr"
                        className={`latin shrink-0 font-semibold text-gray-800 tabular-nums ${
                          isCompact ? "text-[9.5px]" : "text-[11px]"
                        }`}
                      >
                        #{b.serial_no}
                      </span>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <AdminGate>
      <QrLabelPrintStudio />
    </AdminGate>
  );
}
