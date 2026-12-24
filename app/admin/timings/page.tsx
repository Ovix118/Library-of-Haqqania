"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import { Key, useI18n } from "@/lib/i18n";
import {
  DEFAULT_TIMINGS,
  fetchLibraryTimings,
  LibraryTimings,
  saveLibraryTimings,
} from "@/lib/timings";

type TimingFieldPrefix = "open_days" | "morning" | "afternoon" | "evening" | "holiday";

const ROWS: { label: Key; field: TimingFieldPrefix; closed?: boolean }[] = [
  { label: "aboutOpenDaysLabel", field: "open_days" },
  { label: "aboutMorningLabel", field: "morning" },
  { label: "aboutAfternoonLabel", field: "afternoon" },
  { label: "aboutEveningLabel", field: "evening" },
  { label: "aboutHolidayLabel", field: "holiday", closed: true },
];

export default function AdminTimingsPage() {
  return (
    <AdminGate>
      <TimingsEditor />
    </AdminGate>
  );
}

function TimingsEditor() {
  const { t } = useI18n();
  const [form, setForm] = useState<LibraryTimings>(DEFAULT_TIMINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let active = true;
    fetchLibraryTimings().then((data) => {
      if (!active) return;
      setForm(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateField = (key: keyof LibraryTimings, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (savedMsg) setSavedMsg(false);
    if (err) setErr("");
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr("");
    setSavedMsg(false);

    const { error } = await saveLibraryTimings(form);
    if (error) {
      setErr(`${t("timingsSaveErr")} (${error})`);
    } else {
      setSavedMsg(true);
    }
    setSaving(false);
  };

  const handleResetDefaults = () => {
    setForm({ ...DEFAULT_TIMINGS });
    setSavedMsg(false);
    setErr("");
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="nastaliq text-2xl font-bold text-green-900">
            {t("timingsEditorTitle")}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {t("timingsEditorDesc")}
          </p>
        </div>
        <Link
          href="/about/"
          className="inline-flex items-center rounded-lg border border-line bg-white px-3.5 py-2 text-xs font-semibold text-green-800 transition-colors hover:bg-gold-soft/45"
        >
          {t("timingsViewAbout")}
        </Link>
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-muted">{t("loading")}</p>
      ) : (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-line bg-card p-5 sm:p-6"
        >
          {ROWS.map((row) => {
            const urKey = `${row.field}_ur` as keyof LibraryTimings;
            const arKey = `${row.field}_ar` as keyof LibraryTimings;
            const enKey = `${row.field}_en` as keyof LibraryTimings;

            return (
              <fieldset
                key={row.field}
                className="rounded-xl border border-line bg-paper/60 p-4"
              >
                <legend
                  className={`px-1 text-sm font-bold ${
                    row.closed ? "text-no" : "text-green-900"
                  }`}
                >
                  {t(row.label)}
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label htmlFor={`timing-${row.field}-ur`} className="block">
                    <span className="mb-1 block text-xs font-semibold text-muted">
                      {t("langUrdu")}
                    </span>
                    <input
                      id={`timing-${row.field}-ur`}
                      name={`timing-${row.field}-ur`}
                      type="text"
                      dir="rtl"
                      required
                      value={form[urKey]}
                      onChange={(e) => updateField(urKey, e.target.value)}
                      className="w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-green-800 focus:outline-none"
                    />
                  </label>
                  <label htmlFor={`timing-${row.field}-ar`} className="block">
                    <span className="mb-1 block text-xs font-semibold text-muted">
                      {t("langArabic")}
                    </span>
                    <input
                      id={`timing-${row.field}-ar`}
                      name={`timing-${row.field}-ar`}
                      type="text"
                      dir="rtl"
                      required
                      value={form[arKey]}
                      onChange={(e) => updateField(arKey, e.target.value)}
                      className="arabic w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-green-800 focus:outline-none"
                    />
                  </label>
                  <label htmlFor={`timing-${row.field}-en`} className="block">
                    <span className="mb-1 block text-xs font-semibold text-muted">
                      {t("langEnglish")}
                    </span>
                    <input
                      id={`timing-${row.field}-en`}
                      name={`timing-${row.field}-en`}
                      type="text"
                      dir="ltr"
                      required
                      value={form[enKey]}
                      onChange={(e) => updateField(enKey, e.target.value)}
                      className="latin w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-green-800 focus:outline-none"
                    />
                  </label>
                </div>
              </fieldset>
            );
          })}

          {err && (
            <div
              role="alert"
              className="rounded-lg border border-no/30 bg-no/5 px-3.5 py-2.5 text-sm text-no"
            >
              {err}
            </div>
          )}

          {savedMsg && (
            <div
              role="status"
              className="rounded-lg border border-ok/30 bg-ok/10 px-3.5 py-2.5 text-sm font-semibold text-ok"
            >
              {t("timingsSaved")}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-green-900 disabled:opacity-60"
            >
              {saving ? t("saving") : t("saveTimings")}
            </button>
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={saving}
              className="rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:bg-paper disabled:opacity-60"
            >
              {t("timingsResetDefaults")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
