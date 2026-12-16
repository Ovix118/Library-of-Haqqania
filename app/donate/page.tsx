"use client";
import { useState } from "react";
import Link from "next/link";
import { DeliveryMethod } from "@/lib/donations";
import { useI18n } from "@/lib/i18n";
import SubjectField from "@/components/SubjectField";

type DonateForm = {
  donor_name: string;
  donor_phone: string;
  donor_email: string;
  city_address: string;
  book_title: string;
  author: string;
  subject: string;
  volumes: string;
  book_type: string;
  delivery_method: DeliveryMethod;
  notes: string;
  website: string; // honeypot
};

const EMPTY_FORM: DonateForm = {
  donor_name: "",
  donor_phone: "",
  donor_email: "",
  city_address: "",
  book_title: "",
  author: "",
  subject: "",
  volumes: "",
  book_type: "",
  delivery_method: "drop_off",
  notes: "",
  website: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function DonatePage() {
  const { t, lang, isRtl } = useI18n();
  const [f, setF] = useState<DonateForm>(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [submittedTitle, setSubmittedTitle] = useState<string | null>(null);

  const arrow = isRtl ? "→" : "←";
  const set = <K extends keyof DonateForm>(k: K, v: DonateForm[K]) =>
    setF((prev) => ({ ...prev, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");

    if (!f.donor_name.trim() || !f.donor_phone.trim() || !f.book_title.trim()) {
      setErr(t("donateRequiredErr"));
      return;
    }
    if (f.donor_email.trim() && !EMAIL_RE.test(f.donor_email.trim())) {
      setErr(t("donateEmailErr"));
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/donate-book/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_name: f.donor_name.trim(),
          donor_phone: f.donor_phone.trim(),
          donor_email: f.donor_email.trim() || null,
          city_address: f.city_address.trim() || null,
          book_title: f.book_title.trim(),
          author: f.author.trim() || null,
          subject: f.subject.trim() || null,
          volumes: f.volumes.trim() ? Number(f.volumes.trim()) : null,
          book_type: f.book_type.trim() || null,
          delivery_method: f.delivery_method,
          notes: f.notes.trim() || null,
          website: f.website,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (res.status === 429 || data.code === "RATE_LIMITED") {
          setErr(t("donateRateLimitErr"));
        } else {
          setErr(typeof data.error === "string" ? data.error : t("donateSubmitErr"));
        }
        setBusy(false);
        return;
      }

      setSubmittedTitle(f.book_title.trim());
      setF(EMPTY_FORM);
    } catch {
      setErr(t("donateSubmitErr"));
    } finally {
      setBusy(false);
    }
  };

  const input =
    "mt-1.5 w-full rounded-lg border border-line bg-white px-3.5 py-2.5 text-ink placeholder:text-muted/65 transition focus:border-green-700";

  return (
    <div className="space-y-8">
      {/* Institutional Hero */}
      <section className="-mx-4 border-b border-line bg-gradient-to-b from-green-900 to-green-800 px-4 pb-9 pt-5 text-white sm:rounded-b-2xl sm:px-8 sm:pb-11 sm:pt-7">
        <div className="mx-auto max-w-3xl">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-gold-soft/90 transition-colors hover:text-white hover:underline underline-offset-4 sm:text-sm"
            >
              <span aria-hidden>{arrow}</span>
              <span>{t("back")}</span>
            </Link>
            <p className="text-xs text-gold-soft/85">{t("donateKicker")}</p>
          </div>

          <h1
            className="nastaliq text-balance text-2xl font-bold text-white sm:text-4xl"
            style={{ lineHeight: lang === "ur" ? 1.9 : lang === "ar" ? 1.45 : 1.2 }}
          >
            {t("donateTitle")}
          </h1>

          <div aria-hidden className="my-4 h-px w-16 bg-gold/75" />

          <p className="max-w-2xl text-sm leading-relaxed text-white/90 sm:text-base sm:leading-loose">
            {t("donateLead")}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-3xl">
        {submittedTitle ? (
          <div className="rounded-2xl border border-line bg-card p-6 text-center sm:p-10">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ok-soft text-ok">
              <svg
                viewBox="0 0 24 24"
                className="h-7 w-7"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden
              >
                <path d="m5 12 5 5 9-10" />
              </svg>
            </div>
            <h2
              className="nastaliq mt-5 text-xl font-bold text-green-900 sm:text-2xl"
              style={{ lineHeight: lang === "ur" ? 1.9 : lang === "ar" ? 1.45 : 1.3 }}
            >
              {t("donateSuccessTitle")}
            </h2>
            <p className="naskh mt-2 text-base font-semibold text-gold">{submittedTitle}</p>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
              {t("donateSuccessBody")}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 rounded-lg bg-green-800 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-green-900"
              >
                <span aria-hidden>{arrow}</span>
                <span>{t("back")}</span>
              </Link>
              <button
                type="button"
                onClick={() => setSubmittedTitle(null)}
                className="rounded-lg border border-green-800 px-5 py-2.5 text-sm font-semibold text-green-800 transition-colors hover:bg-gold-soft/40"
              >
                {t("donateAnother")}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-8 rounded-2xl border border-line bg-card p-5 sm:p-8"
            noValidate
          >
            {/* Hidden honeypot for spam protection */}
            <div aria-hidden="true" className="hidden">
              <label>
                Website
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={f.website}
                  onChange={(e) => set("website", e.target.value)}
                />
              </label>
            </div>

            {/* Section 1: Donor Details */}
            <div>
              <h2 className="border-b border-line pb-2.5 text-sm font-semibold text-gold">
                {t("donateDonorSection")}
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-ink">
                  {t("donorName")} <span className="text-no">*</span>
                  <input
                    type="text"
                    required
                    dir="auto"
                    value={f.donor_name}
                    placeholder={t("donorNamePh")}
                    onChange={(e) => set("donor_name", e.target.value)}
                    className={input}
                  />
                </label>

                <label className="block text-sm font-medium text-ink">
                  {t("donorPhone")} <span className="text-no">*</span>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={f.donor_phone}
                    placeholder={t("donorPhonePh")}
                    onChange={(e) => set("donor_phone", e.target.value)}
                    className={`${input} latin`}
                  />
                </label>

                <label className="block text-sm font-medium text-ink">
                  {t("donorEmail")}
                  <input
                    type="email"
                    dir="ltr"
                    value={f.donor_email}
                    placeholder={t("donorEmailPh")}
                    onChange={(e) => set("donor_email", e.target.value)}
                    className={`${input} latin`}
                  />
                </label>

                <label className="block text-sm font-medium text-ink">
                  {t("cityAddress")}
                  <input
                    type="text"
                    dir="auto"
                    value={f.city_address}
                    placeholder={t("cityAddressPh")}
                    onChange={(e) => set("city_address", e.target.value)}
                    className={input}
                  />
                </label>
              </div>
            </div>

            {/* Section 2: Book Details */}
            <div>
              <h2 className="border-b border-line pb-2.5 text-sm font-semibold text-gold">
                {t("donateBookSection")}
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-ink sm:col-span-2">
                  {t("donateBookTitle")} <span className="text-no">*</span>
                  <input
                    type="text"
                    required
                    dir="auto"
                    value={f.book_title}
                    placeholder={t("donateBookTitlePh")}
                    onChange={(e) => set("book_title", e.target.value)}
                    className={`${input} naskh text-base`}
                  />
                </label>

                <label className="block text-sm font-medium text-ink">
                  {t("author")}
                  <input
                    type="text"
                    dir="auto"
                    value={f.author}
                    onChange={(e) => set("author", e.target.value)}
                    className={input}
                  />
                </label>

                <SubjectField
                  labelKey="donateSubject"
                  value={f.subject}
                  onChange={(v) => set("subject", v ?? "")}
                  inputClassName={input}
                  labelClassName="block text-sm font-medium text-ink"
                />

                <label className="block text-sm font-medium text-ink">
                  {t("donateVolumes")}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    dir="ltr"
                    value={f.volumes}
                    onChange={(e) => set("volumes", e.target.value)}
                    className={`${input} latin`}
                  />
                </label>

                <label className="block text-sm font-medium text-ink">
                  {t("donateBookType")}
                  <input
                    type="text"
                    dir="auto"
                    value={f.book_type}
                    placeholder={t("printTypePh")}
                    onChange={(e) => set("book_type", e.target.value)}
                    className={input}
                  />
                </label>

                <label className="block text-sm font-medium text-ink sm:col-span-2">
                  {t("deliveryMethod")}
                  <select
                    value={f.delivery_method}
                    onChange={(e) => set("delivery_method", e.target.value as DeliveryMethod)}
                    className={input}
                  >
                    <option value="drop_off">{t("deliveryDropOff")}</option>
                    <option value="courier">{t("deliveryCourier")}</option>
                    <option value="pickup">{t("deliveryPickup")}</option>
                  </select>
                </label>

                <label className="block text-sm font-medium text-ink sm:col-span-2">
                  {t("donateNotes")}
                  <textarea
                    rows={3}
                    dir="auto"
                    value={f.notes}
                    placeholder={t("donateNotesPh")}
                    onChange={(e) => set("notes", e.target.value)}
                    className={input}
                  />
                </label>
              </div>
            </div>

            {err && (
              <p
                role="alert"
                className="rounded-lg bg-no-soft px-4 py-3 text-sm font-medium text-no"
              >
                {err}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-green-800 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-900 disabled:opacity-60"
              >
                {busy ? t("donateSubmitting") : t("donateSubmit")}
              </button>
              <Link
                href="/"
                className="rounded-lg border border-line px-5 py-3 text-sm font-medium text-ink transition-colors hover:bg-gold-soft/40"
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
