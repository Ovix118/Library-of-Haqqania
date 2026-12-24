"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminGate from "@/components/AdminGate";
import { Key, useI18n } from "@/lib/i18n";
import {
  BookDonation,
  deleteBookDonation,
  dispatchDonationsChanged,
  DONATION_STATUSES,
  DonationStatus,
  fetchBookDonations,
  updateBookDonationStatus,
} from "@/lib/donations";

type FilterStatus = "all" | DonationStatus;

const STATUS_META: Record<
  DonationStatus,
  { labelKey: Key; badgeCls: string }
> = {
  pending: {
    labelKey: "donationStatusPending",
    badgeCls: "border-gold/40 bg-gold-soft text-green-900",
  },
  received: {
    labelKey: "donationStatusReceived",
    badgeCls: "border-green-700/30 bg-paper text-green-900",
  },
  added: {
    labelKey: "donationStatusAdded",
    badgeCls: "border-ok/30 bg-ok-soft text-ok",
  },
};

function DonationsManager() {
  const { t, sub, lng, dateLocale, numLocale } = useI18n();
  const [rows, setRows] = useState<BookDonation[] | null>(null);
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState<BookDonation["id"] | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<BookDonation["id"] | null>(null);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setErr("");
    const { rows: data, error } = await fetchBookDonations();
    if (error) {
      setErr(error);
      setRows((prev) => prev ?? []);
      return;
    }
    setRows(data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (rows !== null) {
      dispatchDonationsChanged(rows.filter((r) => r.status === "pending").length);
    }
  }, [rows]);

  const counts = useMemo(() => {
    const c: Record<FilterStatus, number> = {
      all: 0,
      pending: 0,
      received: 0,
      added: 0,
    };
    for (const r of rows ?? []) {
      c.all += 1;
      if (r.status in c) c[r.status] += 1;
    }
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (rows ?? []).filter((r) => {
      if (filter !== "all" && r.status !== filter) return false;
      if (!query) return true;
      return [
        r.title,
        r.author,
        r.publisher,
        r.donor_name,
        r.phone,
        r.email,
        r.city_address,
        r.subject,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(query));
    });
  }, [rows, filter, q]);

  const handleStatusChange = async (
    id: BookDonation["id"],
    nextStatus: DonationStatus
  ) => {
    setBusyId(id);
    setErr("");
    setToast("");
    const { error } = await updateBookDonationStatus(id, nextStatus);
    setBusyId(null);
    if (error) {
      setErr(error);
      return;
    }
    setRows((prev) =>
      (prev ?? []).map((r) => (r.id === id ? { ...r, status: nextStatus } : r))
    );
    setToast(t("donationsUpdated"));
  };

  const handleDelete = async (id: BookDonation["id"]) => {
    setBusyId(id);
    setErr("");
    setToast("");
    const { error } = await deleteBookDonation(id);
    setBusyId(null);
    if (error) {
      setErr(`${t("donationDeleteErr")} (${error})`);
      return;
    }
    setRows((prev) => (prev ?? []).filter((r) => r.id !== id));
    setConfirmDelId((prev) => (prev === id ? null : prev));
    setToast(t("donationDeleted"));
  };

  const fmtDate = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString(dateLocale, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const buildAddUrl = (d: BookDonation) => {
    const params = new URLSearchParams();
    if (d.title) params.set("title", d.title);
    if (d.author) params.set("author", d.author);
    if (d.subject) params.set("subject", d.subject);
    if (d.volumes != null) params.set("volumes", String(d.volumes));
    if (d.print_type) params.set("print_type", d.print_type);
    return `/admin/edit/?${params.toString()}`;
  };

  const fmtNum = (n: number) => n.toLocaleString(numLocale);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="nastaliq text-2xl font-bold text-green-900">
            {t("donationsAdminTitle")}
          </h1>
          <p className="mt-1 text-sm text-muted">{t("donationsAdminDesc")}</p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center rounded-lg border border-line bg-card px-3.5 py-2 text-xs font-semibold text-green-900 transition hover:bg-gold-soft/45"
        >
          {t("analyticsRefresh")}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["all", ...DONATION_STATUSES] as FilterStatus[]).map((statusKey) => {
          const active = filter === statusKey;
          const label =
            statusKey === "all"
              ? t("donationsFilterAll")
              : t(STATUS_META[statusKey].labelKey);
          return (
            <button
              key={statusKey}
              type="button"
              onClick={() => setFilter(statusKey)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                active
                  ? "border-[#134E3A] bg-[#134E3A] text-white"
                  : "border-line bg-card text-ink hover:border-green-700"
              }`}
            >
              <span>{label}</span>
              <span className="latin text-[11px] opacity-80">
                ({fmtNum(counts[statusKey])})
              </span>
            </button>
          );
        })}

        <input
          id="admin-donations-search"
          name="admin-donations-search"
          aria-label={t("donationsSearchPh")}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("donationsSearchPh")}
          className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm sm:w-auto sm:min-w-64 sm:flex-1"
        />
      </div>

      {err && (
        <p role="alert" className="rounded-lg bg-no-soft px-3.5 py-2.5 text-sm text-no">
          {err}
        </p>
      )}
      {toast && (
        <p role="status" className="rounded-lg bg-ok-soft px-3.5 py-2 text-sm font-medium text-ok">
          {toast}
        </p>
      )}

      {!rows ? (
        <p className="py-12 text-center text-sm text-muted">{t("loading")}</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-card p-8 text-center text-sm text-muted">
          {t("donationsEmpty")}
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((d) => {
            const meta = STATUS_META[d.status] ?? STATUS_META.pending;
            const bookTags = [
              d.author,
              d.publisher,
              d.subject ? sub(d.subject) : null,
              d.language ? lng(d.language) : null,
              d.print_type,
              d.edition ? `${t("edition")}: ${d.edition}` : null,
              d.volumes != null ? `${t("volumes")}: ${fmtNum(d.volumes)}` : null,
              d.publication_year != null ? `${t("publicationYear")}: ${d.publication_year}` : null,
              `${t("donateCopies")}: ${fmtNum(d.copies ?? 1)}`,
            ].filter(Boolean);

            const cleanPhone = d.phone.replace(/[^\d+]/g, "");

            return (
              <li
                key={d.id}
                className="rounded-2xl border border-line bg-card p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeCls}`}
                      >
                        {t(meta.labelKey)}
                      </span>
                      <h2
                        dir="auto"
                        className="naskh text-lg font-bold text-green-900"
                      >
                        {d.title}
                      </h2>
                    </div>

                    {bookTags.length > 0 && (
                      <p className="mt-1.5 text-xs leading-relaxed text-muted">
                        {bookTags.join(" · ")}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-line/80 bg-paper/65 px-3 py-2 text-xs">
                      <span>
                        <strong className="text-green-900">{t("donorName")}:</strong>{" "}
                        {d.donor_name}
                      </span>
                      <span>
                        <strong className="text-green-900">{t("donorPhone")}:</strong>{" "}
                        {cleanPhone ? (
                          <a
                            href={`tel:${cleanPhone}`}
                            dir="ltr"
                            className="latin font-semibold text-green-800 underline underline-offset-2"
                          >
                            {d.phone}
                          </a>
                        ) : (
                          <span dir="ltr" className="latin">
                            {d.phone}
                          </span>
                        )}
                      </span>
                      {d.email && (
                        <span>
                          <strong className="text-green-900">{t("email")}:</strong>{" "}
                          {/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim()) ? (
                            <a
                              href={`mailto:${d.email.trim()}`}
                              dir="ltr"
                              className="latin text-green-800 underline underline-offset-2"
                            >
                              {d.email}
                            </a>
                          ) : (
                            <span dir="ltr" className="latin">
                              {d.email}
                            </span>
                          )}
                        </span>
                      )}
                      {d.city_address && (
                        <span>
                          <strong className="text-green-900">{t("donorCityAddress")}:</strong>{" "}
                          {d.city_address}
                        </span>
                      )}
                    </div>

                    {d.notes && (
                      <p className="mt-2 text-xs leading-relaxed text-ink/85">
                        <strong className="text-muted">{t("notes")}:</strong> {d.notes}
                      </p>
                    )}

                    <p className="latin mt-2 text-[11px] text-muted" dir="ltr">
                      {t("donationSubmittedOn")}: {fmtDate(d.created_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
                    <label htmlFor={`donation-status-${d.id}`} className="flex items-center gap-2 text-xs font-medium text-muted">
                      <span>{t("donationStatusLabel")}:</span>
                      <select
                        id={`donation-status-${d.id}`}
                        name={`donation-status-${d.id}`}
                        value={d.status}
                        disabled={busyId === d.id}
                        onChange={(e) =>
                          handleStatusChange(d.id, e.target.value as DonationStatus)
                        }
                        className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink disabled:opacity-60"
                      >
                        {DONATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {t(STATUS_META[st].labelKey)}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {DONATION_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyId === d.id || d.status === st}
                          onClick={() => handleStatusChange(d.id, st)}
                          className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                            d.status === st
                              ? "border-green-800 bg-green-800 text-white"
                              : "border-line bg-paper text-ink hover:bg-gold-soft/50 disabled:opacity-50"
                          }`}
                        >
                          {t(STATUS_META[st].labelKey)}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <Link
                        href={buildAddUrl(d)}
                        className="inline-flex items-center justify-center rounded-lg border border-[#134E3A]/35 bg-gold-soft/40 px-3 py-1.5 text-xs font-semibold text-[#134E3A] transition hover:bg-gold-soft"
                      >
                        + {t("donationsAddToCatalogue")}
                      </Link>

                      {confirmDelId === d.id ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-medium text-no">
                            {t("donationDeleteConfirm")}
                          </span>
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() => handleDelete(d.id)}
                            className="rounded-lg bg-no px-2.5 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                          >
                            {busyId === d.id ? t("donationDeleting") : t("del")}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === d.id}
                            onClick={() => setConfirmDelId(null)}
                            className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs font-medium text-ink transition hover:bg-gold-soft/30 disabled:opacity-50"
                          >
                            {t("cancel")}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === d.id}
                          onClick={() => setConfirmDelId(d.id)}
                          className="inline-flex items-center justify-center rounded-lg border border-no/30 bg-no-soft/50 px-3 py-1.5 text-xs font-semibold text-no transition hover:bg-no-soft disabled:opacity-50"
                        >
                          {t("del")}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function AdminDonationsPage() {
  return (
    <AdminGate>
      <DonationsManager />
    </AdminGate>
  );
}
