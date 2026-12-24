"use client";
import { useState } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { supabase } from "@/lib/supabase";
import { useI18n, Key } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";

const COLS = ["serial_no", "series_no", "subject_no", "title", "title_roman", "author", "author_roman", "publisher", "subject", "language", "volumes", "print_type", "shelf", "acquisition", "date_added", "copies_total", "copies_available", "year", "edition", "notes"] as const;
// The madrasa's own register headings are accepted as column names too
const URDU_HEADERS: Record<string, string> = {
  "نمبر شمار": "serial_no", "سلسلہ وار": "series_no", "علم وار": "subject_no", "فن": "subject", "زبان": "language",
  "جلدیں": "volumes", "مطبوعہ/ قلمی": "print_type", "مطبوعہ/قلمی": "print_type", "مطبوعہ / قلمی": "print_type",
  "الماری/خانہ": "shelf", "الماری / خانہ": "shelf", "قیمتاً/وقفا": "acquisition", "قیمتاً/وقفاً": "acquisition", "قیمتاً / وقفاً": "acquisition",
  "تاریخ داخلہ": "date_added", "کتاب کا نام": "title", "نام کتاب": "title", "مصنف": "author", "ناشر": "publisher",
  "کل نسخے": "copies_total", "دستیاب نسخے": "copies_available", "ابھی دستیاب": "copies_available",
  "نام (انگریزی حروف میں)": "title_roman", "مصنف (انگریزی حروف میں)": "author_roman",
  "سن اشاعت": "year", "طبع": "edition", "نوٹ": "notes",
};
const NUMS = new Set(["volumes", "copies_total", "copies_available", "year"]);
const toLatinDigits = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
// dd/mm/yyyy or yyyy-mm-dd -> yyyy-mm-dd
const toDate = (v: string) => {
  const s = toLatinDigits(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
};
const norm = (v: string, allowed: string[]) => {
  const x = v.replace(/ا$/, "اً").trim();
  return allowed.find((a) => a === v.trim() || a === x || a.replace("ً", "") === v.trim().replace("ً", "")) ?? null;
};
const EXAMPLE = ["1201", "15", "8", "صحیح البخاری", "Sahih al-Bukhari", "امام محمد بن اسماعیل بخاری", "Imam al-Bukhari", "قدیمی کتب خانہ، کراچی", "حدیث", "عربی", "2", "مطبوعہ", "ب-۱", "وقفاً", "2026-11-28", "10", "8", "2010", "", ""];

type Row = Record<string, string | number | null>;
const PREVIEW: [string, Key][] = [
  ["serial_no", "serialNo"], ["title", "title"], ["author", "author"], ["subject", "subject"], ["language", "language"],
  ["volumes", "volumes"], ["print_type", "printType"], ["shelf", "shelf"], ["acquisition", "acquisition"], ["date_added", "dateAdded"],
];

function Importer() {
  const { t, numLocale } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  const [bad, setBad] = useState(0);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const n = (x: number) => x.toLocaleString(numLocale);

  const template = () => {
    const csv = "﻿" + Papa.unparse({ fields: [...COLS], data: [EXAMPLE] });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "library-template.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const parse = (file?: File) => {
    if (!file) return;
    setMsg(""); setErr("");
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => {
        const k = h.replace(/^\uFEFF/, "").replace(/^\d+\s*-\s*/, "").trim();
        return URDU_HEADERS[k] ?? k.toLowerCase();
      },
      error: (parseErr) => {
        setErr(parseErr.message || "Could not read CSV file.");
      },
      complete: (res) => {
        let skipped = 0;
        const out: Row[] = [];
        for (const r of res.data) {
          if (!r.title?.trim()) { skipped++; continue; }
          const row: Row = {};
          for (const c of COLS) {
            const v = (r[c] ?? "").trim();
            if (NUMS.has(c)) {
              const parsed = v === "" ? null : Number(toLatinDigits(v));
              row[c] = parsed !== null && Number.isFinite(parsed) ? parsed : null;
            } else {
              row[c] = c === "date_added" ? (v ? toDate(v) : null) : v || null;
            }
          }
          const rawTotal = row.copies_total;
          const copiesTotal =
            typeof rawTotal === "number" && Number.isFinite(rawTotal)
              ? Math.max(1, Math.trunc(rawTotal))
              : 1;
          row.copies_total = copiesTotal;

          const rawAvail = row.copies_available;
          row.copies_available =
            typeof rawAvail === "number" && Number.isFinite(rawAvail)
              ? Math.min(copiesTotal, Math.max(0, Math.trunc(rawAvail)))
              : copiesTotal;

          const rawVol = row.volumes;
          row.volumes =
            typeof rawVol === "number" && Number.isFinite(rawVol) && rawVol >= 1
              ? Math.trunc(rawVol)
              : null;

          const rawYear = row.year;
          row.year =
            typeof rawYear === "number" && Number.isFinite(rawYear) && rawYear >= 1 && rawYear <= 2500
              ? Math.trunc(rawYear)
              : null;

          if (row.acquisition) {
            row.acquisition = norm(String(row.acquisition), ["قیمتاً", "وقفاً"]) ?? row.acquisition;
          }
          if (!row.date_added) delete row.date_added;
          out.push(row);
        }
        setRows(out); setBad(skipped);
      },
    });
  };

  const run = async () => {
    if (busy || rows.length === 0) return;
    setBusy(true); setErr("");
    try {
      for (let i = 0; i < rows.length; i += 200) {
        const { error } = await supabase.from("books").insert(rows.slice(i, i + 200));
        if (error) {
          setErr(error.message.includes("books_serial_unique") ? `${t("serialTaken")} (${error.details ?? ""})` : error.message);
          return;
        }
      }
      setMsg(`${n(rows.length)} ${t("imported")}`);
      setRows([]);
    } catch (importErr) {
      setErr(String((importErr as Error)?.message ?? importErr));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-card p-4 sm:p-6">
      <h1 className="nastaliq text-xl font-bold text-green-900">{t("importTitle")}</h1>
      <p className="mt-2 text-sm text-muted">{t("importHelp")}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={template} className="rounded-lg border border-green-800 px-4 py-2.5 text-sm font-semibold text-green-800">{t("template")}</button>
        <label htmlFor="admin-import-csv-file" className="cursor-pointer rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white">
          {t("chooseFile")}
          <input id="admin-import-csv-file" name="admin-import-csv-file" type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => parse(e.target.files?.[0])} />
        </label>
      </div>
      {rows.length > 0 && (
        <div className="mt-5">
          <p className="text-sm"><b className="text-ok">{n(rows.length)}</b> {t("rowsReady")}{bad > 0 && <span className="text-no"> · {n(bad)} {t("rowsBad")}</span>}</p>
          <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-line">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-gold-soft"><tr>{PREVIEW.map(([c, k]) => <th key={c} className="whitespace-nowrap px-2 py-1.5 text-start">{t(k)}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 50).map((r, i) => <tr key={i} className="border-t border-line">{PREVIEW.map(([c]) => <td key={c} className="naskh px-2 py-1.5">{String(r[c] ?? "")}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <button disabled={busy} onClick={run} className="mt-4 rounded-lg bg-green-800 px-6 py-2.5 font-semibold text-white disabled:opacity-60">{busy ? t("saving") : `${t("importNow")} (${n(rows.length)})`}</button>
        </div>
      )}
      {msg && <p className="mt-4 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">{msg} · <Link href="/admin/" className="underline">{t("manage")}</Link></p>}
      {err && <p className="mt-4 text-sm text-no">{err}</p>}
    </div>
  );
}

export default function Page() {
  return <AdminGate><Importer /></AdminGate>;
}
