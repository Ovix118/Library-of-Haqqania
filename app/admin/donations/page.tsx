"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { BookDonation, DONATION_STATUSES, DonationStatus } from "@/lib/donations";
import { useI18n, Key } from "@/lib/i18n";
import AdminGate from "@/components/AdminGate";

const STATUS_KEYS: Record<DonationStatus, Key> = {
  pending: "statusPending",
  contacted: "statusContacted",
  received: "statusReceived",
  catalogued: "statusCatalogued",
};

const STATUS_STYLES: Record<DonationStatus, string> = {
  pending: "bg-gold-soft text-green-900",
  contacted: "bg-paper text-ink border border-line",
  received: "bg-ok-soft text-ok",
  catalogued: "bg-green-900 text-white",
};

const DELIVERY_KEYS: Record<string, Key> = {
  drop_off: "deliveryDropOff",
  courier: "deliveryCourier",
  pickup: "deliveryPickup",
};

function DonationsManager() {
  const { t, sub, val, dateLocale, numLocale } = useI18n();
  const [rows, setRows] = useState<BookDonation[] | null>(null);
  const [filter, setFilter] = useState<DonationStatus | "all">("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setErr("");
    const { data, error } = await supabase
      .from("book_donations")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      setErr(error.message);
      setRows([]);
      return;
    }
    setRows((data as BookDonation[]) ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = async (item: BookDonation, nextStatus: DonationStatus) => {
    setBusyId(item.id);
    setErr("");
    const { error } = await supabase
      .from("book_donations")
      .update({ status: nextStatus })
      .eq("id", item.id);
    if (error) {
      setErr(error.message);
    } else {
      setRows((prev) =>
        (prev ?? []).map((x) => (x.id === item.id ? { ...x, status: nextStatus } : x))
      );
      window.dispatchEvent(new Event("donations-updated"));
    }
    setBusyId(null);
  };

  const remove = async (item: BookDonation) => {
    setBusyId(item.id);
    setErr("");
    const { error } = await supabase.from("book_donations").delete().eq("id", item.id);
    if (error) {
      setErr(error.message);
    } else {
      setRows((prev) => (prev ?? []).filter((x) => x.id !== item.id));
      setConfirmDelId(null);
      window.dispatchEvent(new Event("donations-updated"));
    }
    setBusyId(null);
  };

  const buildCatalogueHref = (item: BookDonation) => {
    const params = new URLSearchParams();
    if (item.book_title) params.set("title", item.book_title);
    if (item.author) params.set("author", item.author);
    if (item.subject) params.set("subject", item.subject);
    if (item.volumes != null) params.set("volumes", String(item.volumes));
    if (item.book_type) params.set("print_type", item.book_type);
    return `/admin/edit/?${params.toString()}`;
  };

  const when = (s: string) =>
    new Date(s).toLocaleString(dateLocale, {
      dateStyle: "medium",
      timeStyle: "short",
    });

  const n = (x: number) => x.toLocaleString(numLocale);

  if (!rows) return <p className="py-12 text-center text-muted">{t("loading")}</p>;

  const counts = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] ?? 0) + 1;
    return acc;
  }, {});

  const visible = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const chip = (active: boolean) =>
    `shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? "border-green-800 bg-green-800 text-white"
        : "border-line bg-card text-ink hover:border-green-700"
    }`;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="nastaliq text-xl font-bold text-green-900">{t("donationsTitle")}</h1>
        <span className="text-sm text-muted tabular-nums">
          {n(visible.length)} {t("results")}
        </span>
      </div>

      {/* Interactive Status Filter Controls */}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter("all")} className={chip(filter === "all")}>
          {t("allStatuses")} ({n(rows.length)})
        </button>
        {DONATION_STATUSES.map((st) => (
          <button key={st} type="button" onClick={() => setFilter(st)} className={chip(filter === st)}>
            {t(STATUS_KEYS[st])} ({n(counts[st] ?? 0)})
          </button>
        ))}
      </div>

      {err && (
        <p role="alert" className="mt-4 rounded-lg bg-no-soft px-3.5 py-2.5 text-sm text-no">
          {err}
        </p>
      )}

      {visible.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-line bg-card p-10 text-center text-muted">
          {t("noDonations")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((item) => {
            const deliveryLabel = item.delivery_method
              ? DELIVERY_KEYS[item.delivery_method]
                ? t(DELIVERY_KEYS[item.delivery_method])
                : item.delivery_method
              : null;

            const bookMeta = [
              item.author,
              item.subject ? sub(item.subject) : null,
              item.volumes != null ? `${n(item.volumes)} ${t("volumes")}` : null,
              item.book_type ? val(item.book_type) : null,
              deliveryLabel,
            ]
              .filter(Boolean)
              .join(" · ");

            const statusKey = STATUS_KEYS[item.status] ?? "statusPending";
            const statusStyle = STATUS_STYLES[item.status] ?? STATUS_STYLES.pending;
            const validEmail = item.donor_email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item.donor_email);

            return (
              <li
                key={item.id}
                className="rounded-xl border border-line bg-card p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 dir="auto" className="naskh text-lg font-bold text-green-900">
                        {item.book_title}
                      </h2>
                      <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${statusStyle}`}>
                        {t(statusKey)}
                      </span>
                    </div>
                    {bookMeta && <p className="mt-1 text-xs text-muted">{bookMeta}</p>}
                  </div>
                  <span className="latin text-[11px] text-muted tabular-nums" dir="ltr">
                    {when(item.created_at)}
                  </span>
                </div>

                {/* Donor Information */}
                <dl className="mt-3 grid gap-x-6 gap-y-2 border-y border-line py-3 text-xs sm:grid-cols-2 lg:grid-cols-4 sm:text-sm">
                  <div>
                    <dt className="text-[11px] text-muted">{t("donorName")}</dt>
                    <dd dir="auto" className="mt-0.5 font-semibold text-ink">
                      {item.donor_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted">{t("donorPhone")}</dt>
                    <dd className="mt-0.5">
                      <a
                        href={`tel:${item.donor_phone.replace(/[^\d+]/g, "")}`}
                        dir="ltr"
                        className="latin font-semibold text-green-800 hover:underline"
                      >
                        {item.donor_phone}
                      </a>
                    </dd>
                  </div>
                  {item.donor_email && (
                    <div>
                      <dt className="text-[11px] text-muted">{t("email")}</dt>
                      <dd className="mt-0.5">
                        {validEmail ? (
                          <a
                            href={`mailto:${item.donor_email}`}
                            dir="ltr"
                            className="latin break-all font-semibold text-green-800 hover:underline"
                          >
                            {item.donor_email}
                          </a>
                        ) : (
                          <span dir="ltr" className="latin break-all font-medium text-ink">
                            {item.donor_email}
                          </span>
                        )}
                      </dd>
                    </div>
                  )}
                  {item.city_address && (
                    <div>
                      <dt className="text-[11px] text-muted">{t("cityAddress")}</dt>
                      <dd dir="auto" className="mt-0.5 font-medium text-ink">
                        {item.city_address}
                      </dd>
                    </div>
                  )}
                </dl>

                {item.notes && (
                  <p dir="auto" className="mt-2.5 text-xs leading-relaxed text-muted sm:text-sm">
                    <span className="font-semibold text-ink">{t("notes")}: </span>
                    {item.notes}
                  </p>
                )}

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2 text-xs text-muted">
                    <span>{t("statusLabel")}:</span>
                    <select
                      aria-label={t("statusLabel")}
                      disabled={busyId === item.id}
                      value={item.status}
                      onChange={(e) => updateStatus(item, e.target.value as DonationStatus)}
                      className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink disabled:opacity-60"
                    >
                      {DONATION_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {t(STATUS_KEYS[st])}
                        </option>
                      ))}
                    </select>
                  </label>

                  <Link
                    href={buildCatalogueHref(item)}
                    className="rounded-lg bg-green-800 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-green-900"
                  >
                    + {t("addToCatalogue")}
                  </Link>

                  <div className="flex items-center gap-1.5 ltr:ml-auto rtl:mr-auto">
                    {confirmDelId === item.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => remove(item)}
                          className="rounded-lg bg-no px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          {t("del")}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => setConfirmDelId(null)}
                          className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink"
                        >
                          {t("cancel")}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => setConfirmDelId(item.id)}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-no transition-colors hover:bg-no-soft disabled:opacity-50"
                      >
                        {t("del")}
                      </button>
                    )}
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

export default function Page() {
  return (
    <AdminGate>
      <DonationsManager />
    </AdminGate>
  );
}
