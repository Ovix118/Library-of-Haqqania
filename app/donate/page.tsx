"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { LANGUAGES, PRINT_TYPES } from "@/lib/supabase";
import {
  isValidEmail,
  notifyDonationSubmission,
  submitBookDonation,
} from "@/lib/donations";
import { useI18n } from "@/lib/i18n";
import SubjectField from "@/components/SubjectField";

type DonationFormState = {
  donor_name: string;
  phone: string;
  email: string;
  city_address: string;
  title: string;
  author: string;
  publisher: string;
  subject: string | null;
  language: string | null;
  volumes: string;
  edition: string;
  publication_year: string;
  print_type: string;
  copies: string;
  notes: string;
};

const createEmptyState = (): DonationFormState => ({
  donor_name: "",
  phone: "",
  email: "",
  city_address: "",
  title: "",
  author: "",
  publisher: "",
  subject: null,
  language: null,
  volumes: "",
  edition: "",
  publication_year: "",
  print_type: "",
  copies: "1",
  notes: "",
});

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isInteger(n) ? n : NaN;
}

export default function DonateBookPage() {
  const { t, lng, lang, isRtl } = useI18n();
  const arrow = isRtl ? "→" : "←";
  const [form, setForm] = useState<DonationFormState>(createEmptyState);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const setField = <K extends keyof DonationFormState>(key: K, value: DonationFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (err) setErr("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErr("");

    if (!form.donor_name.trim() || !form.phone.trim() || !form.title.trim()) {
      setErr(t("donateErrRequired"));
      return;
    }

    const email = form.email.trim();
    if (email && !isValidEmail(email)) {
      setErr(t("donateErrEmail"));
      return;
    }

    const copies = Number(form.copies.trim() || "1");
    if (!Number.isInteger(copies) || copies < 1 || copies > 1000) {
      setErr(t("donateErrCopies"));
      return;
    }

    const volumes = parseOptionalInt(form.volumes);
    if (volumes !== null && (Number.isNaN(volumes) || volumes < 1 || volumes > 999)) {
      setErr(t("volumesMinErr"));
      return;
    }

    const publicationYear = parseOptionalInt(form.publication_year);
    const validYear =
      publicationYear !== null &&
      !Number.isNaN(publicationYear) &&
      publicationYear >= 1 &&
      publicationYear <= 2500
        ? publicationYear
        : null;

    const donationPayload = {
      donor_name: form.donor_name,
      phone: form.phone,
      email: email || null,
      city_address: form.city_address || null,
      title: form.title,
      author: form.author || null,
      publisher: form.publisher || null,
      subject: form.subject,
      language: form.language,
      volumes,
      edition: form.edition || null,
      publication_year: validYear,
      print_type: form.print_type || null,
      copies,
      notes: form.notes || null,
    };

    setBusy(true);
    const { error } = await submitBookDonation(donationPayload);
    setBusy(false);

    if (error) {
      if (error === "REQUIRED") setErr(t("donateErrRequired"));
      else if (error === "INVALID_EMAIL") setErr(t("donateErrEmail"));
      else if (error === "INVALID_COPIES") setErr(t("donateErrCopies"));
      else if (error === "INVALID_VOLUMES") setErr(t("volumesMinErr"));
      else setErr(t("donateErrFailed"));
      return;
    }

    void notifyDonationSubmission(donationPayload);
    setSubmitted(true);
    setForm(createEmptyState());
  };

  const inputCls =
    "mt-1 w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-green-800 focus:outline-none";

  return (
    <div className="space-y-6">
      <section className="-mx-4 border-b border-line bg-gradient-to-b from-green-900 to-green-800 px-4 pb-8 pt-5 text-white sm:rounded-b-2xl sm:px-8 sm:pb-10 sm:pt-7">
        <div className="mx-auto max-w-3xl">
          <div className="mb-4 flex items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-gold-soft/90 transition-colors hover:text-white hover:underline underline-offset-4 sm:text-sm"
            >
              <span aria-hidden>{arrow}</span>
              <span>{t("back")}</span>
            </Link>
          </div>
          <h1
            className="nastaliq text-2xl font-bold text-white sm:text-4xl"
            style={{ lineHeight: lang === "ur" ? 1.9 : lang === "ar" ? 1.45 : 1.2 }}
          >
            {t("donateTitle")}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base">
            {t("donateSubtitle")}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl">
        {submitted ? (
          <div className="rounded-2xl border border-ok/30 bg-card p-6 text-center shadow-xs sm:p-8">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-ok-soft text-ok">
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="nastaliq text-xl font-bold text-green-900 sm:text-2xl">
              {t("donateSuccessTitle")}
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted">
              {t("donateSuccessDesc")}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900"
              >
                {t("donateAnother")}
              </button>
              <Link
                href="/"
                className="rounded-lg border border-line bg-paper px-5 py-2.5 text-sm font-semibold text-green-900 transition hover:bg-gold-soft/50"
              >
                {t("back")}
              </Link>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-6 rounded-2xl border border-line bg-card p-5 sm:p-7"
          >
            <fieldset className="grid gap-4 rounded-xl border border-gold/45 bg-gold-soft/25 p-4 sm:grid-cols-2">
              <legend className="px-1.5 text-xs font-bold text-gold sm:text-sm">
                {t("donorDetailsHeading")}
              </legend>

              <label htmlFor="donate-donor-name" className="block text-sm">
                <span>{t("donorName")} *</span>
                <input
                  id="donate-donor-name"
                  name="donate-donor-name"
                  type="text"
                  required
                  dir="auto"
                  maxLength={160}
                  value={form.donor_name}
                  placeholder={t("donorNamePh")}
                  onChange={(e) => setField("donor_name", e.target.value)}
                  className={`${inputCls} placeholder:text-muted/70`}
                />
              </label>

              <label htmlFor="donate-donor-phone" className="block text-sm">
                <span>{t("donorPhone")} *</span>
                <input
                  id="donate-donor-phone"
                  name="donate-donor-phone"
                  type="tel"
                  required
                  dir="ltr"
                  maxLength={60}
                  value={form.phone}
                  placeholder={t("donorPhonePh")}
                  onChange={(e) => setField("phone", e.target.value)}
                  className={`${inputCls} latin placeholder:text-muted/70`}
                />
              </label>

              <label htmlFor="donate-donor-email" className="block text-sm">
                <span>{t("donorEmail")}</span>
                <input
                  id="donate-donor-email"
                  name="donate-donor-email"
                  type="email"
                  dir="ltr"
                  maxLength={160}
                  value={form.email}
                  placeholder="name@example.com"
                  onChange={(e) => setField("email", e.target.value)}
                  className={`${inputCls} latin placeholder:text-muted/70`}
                />
              </label>

              <label htmlFor="donate-donor-city" className="block text-sm">
                <span>{t("donorCityAddress")}</span>
                <input
                  id="donate-donor-city"
                  name="donate-donor-city"
                  type="text"
                  dir="auto"
                  maxLength={300}
                  value={form.city_address}
                  placeholder={t("donorCityAddressPh")}
                  onChange={(e) => setField("city_address", e.target.value)}
                  className={`${inputCls} placeholder:text-muted/70`}
                />
              </label>
            </fieldset>

            <fieldset className="grid gap-4 rounded-xl border border-line bg-paper/45 p-4 sm:grid-cols-2">
              <legend className="px-1.5 text-xs font-bold text-green-900 sm:text-sm">
                {t("donateBookDetailsHeading")}
              </legend>

              <label htmlFor="donate-book-title" className="block text-sm sm:col-span-2">
                <span>{t("title")} *</span>
                <input
                  id="donate-book-title"
                  name="donate-book-title"
                  type="text"
                  required
                  dir="auto"
                  maxLength={300}
                  value={form.title}
                  onChange={(e) => setField("title", e.target.value)}
                  className={`${inputCls} naskh text-base`}
                />
              </label>

              <label htmlFor="donate-book-author" className="block text-sm">
                <span>{t("author")}</span>
                <input
                  id="donate-book-author"
                  name="donate-book-author"
                  type="text"
                  dir="auto"
                  maxLength={200}
                  value={form.author}
                  onChange={(e) => setField("author", e.target.value)}
                  className={inputCls}
                />
              </label>

              <label htmlFor="donate-book-publisher" className="block text-sm">
                <span>{t("publisher")}</span>
                <input
                  id="donate-book-publisher"
                  name="donate-book-publisher"
                  type="text"
                  dir="auto"
                  maxLength={200}
                  value={form.publisher}
                  onChange={(e) => setField("publisher", e.target.value)}
                  className={inputCls}
                />
              </label>

              <SubjectField
                idPrefix="donate-book-subject"
                labelKey="subject"
                value={form.subject}
                onChange={(v) => setField("subject", v)}
                inputClassName={inputCls}
              />

              <label htmlFor="donate-book-language" className="block text-sm">
                <span>{t("language")}</span>
                <select
                  id="donate-book-language"
                  name="donate-book-language"
                  value={form.language ?? ""}
                  onChange={(e) => setField("language", e.target.value || null)}
                  className={inputCls}
                >
                  <option value="">{t("notSet")}</option>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {lng(l)}
                    </option>
                  ))}
                </select>
              </label>

              <label htmlFor="donate-book-volumes" className="block text-sm">
                <span>{t("volumes")}</span>
                <input
                  id="donate-book-volumes"
                  name="donate-book-volumes"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={999}
                  step={1}
                  dir="ltr"
                  value={form.volumes}
                  onChange={(e) => setField("volumes", e.target.value)}
                  className={`${inputCls} latin`}
                />
              </label>

              <label htmlFor="donate-book-edition" className="block text-sm">
                <span>{t("edition")}</span>
                <input
                  id="donate-book-edition"
                  name="donate-book-edition"
                  type="text"
                  dir="auto"
                  maxLength={120}
                  value={form.edition}
                  onChange={(e) => setField("edition", e.target.value)}
                  className={inputCls}
                />
              </label>

              <label htmlFor="donate-book-year" className="block text-sm">
                <span>{t("publicationYear")}</span>
                <input
                  id="donate-book-year"
                  name="donate-book-year"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={2500}
                  step={1}
                  dir="ltr"
                  value={form.publication_year}
                  onChange={(e) => setField("publication_year", e.target.value)}
                  className={`${inputCls} latin`}
                />
              </label>

              <label htmlFor="donate-book-print-type" className="block text-sm">
                <span>{t("printType")}</span>
                <input
                  id="donate-book-print-type"
                  name="donate-book-print-type"
                  type="text"
                  list="donate-print-types"
                  dir="auto"
                  maxLength={100}
                  value={form.print_type}
                  placeholder={t("printTypePh")}
                  onChange={(e) => setField("print_type", e.target.value)}
                  className={`${inputCls} placeholder:text-muted/70`}
                />
                <datalist id="donate-print-types">
                  {PRINT_TYPES.map((pt) => (
                    <option key={pt} value={pt} />
                  ))}
                </datalist>
              </label>

              <label htmlFor="donate-book-copies" className="block text-sm sm:col-span-2">
                <span>{t("donateCopies")} *</span>
                <input
                  id="donate-book-copies"
                  name="donate-book-copies"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={1000}
                  step={1}
                  required
                  dir="ltr"
                  value={form.copies}
                  onChange={(e) => setField("copies", e.target.value)}
                  className={`${inputCls} latin sm:max-w-44`}
                />
              </label>

              <label htmlFor="donate-book-notes" className="block text-sm sm:col-span-2">
                <span>{t("notes")}</span>
                <textarea
                  id="donate-book-notes"
                  name="donate-book-notes"
                  rows={3}
                  dir="auto"
                  maxLength={1000}
                  value={form.notes}
                  placeholder={t("donateNotesPh")}
                  onChange={(e) => setField("notes", e.target.value)}
                  className={`${inputCls} placeholder:text-muted/70`}
                />
              </label>
            </fieldset>

            {err && (
              <p role="alert" className="rounded-lg bg-no-soft px-3.5 py-2.5 text-sm text-no">
                {err}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-green-800 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900 disabled:opacity-60"
              >
                {busy ? t("donateSubmitting") : t("donateSubmit")}
              </button>
              <Link
                href="/"
                className="rounded-lg border border-line bg-white px-5 py-2.5 text-sm font-medium text-ink transition hover:bg-paper"
              >
                {t("cancel")}
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
