"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useI18n, Key } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";

type Change = {
  id: number; book_id: string; action: "insert" | "update" | "delete" | "restore";
  changed_by_email: string | null; changed_at: string;
  old_row: Record<string, unknown> | null; new_row: Record<string, unknown> | null;
};
const ACT: Record<Change["action"], Key> = { insert: "actInsert", update: "actUpdate", delete: "actDelete", restore: "actRestore" };
const FIELDS: [string, Key][] = [
  ["title", "title"], ["author", "author"], ["publisher", "publisher"], ["subject", "subject"], ["language", "language"],
  ["copies_total", "copiesTotal"], ["copies_available", "copiesAvail"], ["volumes", "volumes"], ["shelf", "shelf"],
  ["year", "year"], ["edition", "edition"], ["pdf_url", "pdfUrl"], ["cover_url", "cover"], ["notes", "notes"],
];

function History() {
  const { t, isRtl, dateLocale } = useI18n();
  const [rows, setRows] = useState<Change[] | null>(null);
  const [restoredIds, setRestoredIds] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      const { data } = await supabase.from("book_changes").select("*").order("changed_at", { ascending: false }).limit(200);
      setRows((data as Change[]) ?? []);
      const { data: live } = await supabase.from("books").select("id");
      setRestoredIds(new Set((live ?? []).map((x: { id: string }) => x.id)));
    } catch {
      setRows((prev) => prev ?? []);
    }
  };
  useEffect(() => { load(); }, []);

  const restore = async (c: Change) => {
    try {
      const { error } = await supabase.rpc("restore_book", { change_id: c.id });
      setMsg(error ? error.message : t("restored"));
      if (!error) load();
    } catch (e) {
      setMsg(String((e as Error)?.message ?? e));
    }
  };

  const when = (s: string) => new Date(s).toLocaleString(dateLocale, { dateStyle: "medium", timeStyle: "short" });
  const diff = (c: Change) =>
    c.action !== "update" || !c.old_row || !c.new_row ? [] :
      FIELDS.filter(([k]) => JSON.stringify(c.old_row![k]) !== JSON.stringify(c.new_row![k]))
        .map(([k, label]) => ({ label, from: c.old_row![k], to: c.new_row![k] }));

  if (!rows) return <p className="py-10 text-center text-muted">{t("loading")}</p>;
  return (
    <div>
      <h1 className="nastaliq mb-3 text-xl font-bold text-green-900">{t("history")}</h1>
      {msg && <p className="mb-3 rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">{msg}</p>}
      {rows.length === 0 && <p className="rounded-xl border border-dashed border-line bg-card p-8 text-center text-muted">{t("noHistory")}</p>}
      <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-card">
        {rows.map((c) => {
          const title = String((c.new_row ?? c.old_row)?.title ?? "");
          const canRestore = c.action === "delete" && !restoredIds.has(c.book_id);
          return (
            <li key={c.id} className="p-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.action === "delete" ? "bg-no-soft text-no" : c.action === "update" ? "bg-gold-soft text-green-900" : "bg-ok-soft text-ok"}`}>{t(ACT[c.action])}</span>
                <span dir="rtl" className="naskh font-bold text-green-900">{title}</span>
                {canRestore && <button onClick={() => restore(c)} className="rounded-md border border-green-800 px-2.5 py-1 text-xs font-semibold text-green-800 ltr:ml-auto rtl:mr-auto">{t("restore")}</button>}
              </div>
              {diff(c).map((d) => (
                <p key={d.label} className="mt-1 text-xs text-muted">
                  {t(d.label)}: <span className="text-no line-through">{String(d.from ?? "—")}</span> <span aria-hidden>{isRtl ? "←" : "→"}</span> <span className="text-ok">{String(d.to ?? "—")}</span>
                </p>
              ))}
              <p className="latin mt-1 text-[11px] text-muted" dir="ltr">{when(c.changed_at)}{c.changed_by_email ? ` · ${c.changed_by_email}` : ""}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Page() {
  return <AdminGate><History /></AdminGate>;
}
