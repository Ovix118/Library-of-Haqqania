"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase, Book, isSupabaseConfigured } from "@/lib/supabase";
import {
  CATALOG_BOOK_UPDATED_EVENT,
  findMemoryCatalogBook,
  upsertMemoryBook,
  type MemoryBook,
} from "@/lib/catalog-memory";
import { useI18n, Key } from "@/lib/i18n";
import { trackEvent } from "@/lib/analytics";
import Cover from "@/components/Cover";
import BookEditForm from "@/components/BookEditForm";

export default function BookDetailView({ id }: { id: string | null }) {
  const { t, sub, lng, val, lang, isRtl, dateLocale, numLocale } = useI18n();
  const [book, setBook] = useState<Book | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const trackedBookIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let resolvedUserId: string | null | undefined = undefined;

    const resolveAdmin = async (
      user: { id?: string; app_metadata?: Record<string, unknown> } | null | undefined
    ) => {
      const nextUserId = user?.id ?? null;
      if (resolvedUserId !== undefined && nextUserId === resolvedUserId) {
        return;
      }
      resolvedUserId = nextUserId;

      if (!user) {
        if (active) setIsAdmin(false);
        return;
      }
      if (user.app_metadata?.role === "admin") {
        if (active) setIsAdmin(true);
        return;
      }
      try {
        const { data } = await supabase.rpc("is_admin");
        if (active) setIsAdmin(Boolean(data));
      } catch {
        if (active) setIsAdmin(false);
      }
    };

    supabase.auth
      .getUser()
      .then(({ data }) => {
        void resolveAdmin(data?.user ?? null);
      })
      .catch(() => {
        resolvedUserId = null;
        if (active) setIsAdmin(false);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) {
        if (resolvedUserId !== null) {
          resolvedUserId = null;
          if (active) setIsAdmin(false);
        }
        return;
      }
      if (event === "TOKEN_REFRESHED" || session.user.id === resolvedUserId) {
        return;
      }
      void resolveAdmin(session.user);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isAdmin) {
      setEditingBook(null);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!editingBook) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditingBook(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingBook]);

  useEffect(() => {
    const onBookUpdated = (event: Event) => {
      const custom = event as CustomEvent<MemoryBook>;
      const updated = custom.detail;
      if (!updated?.id) return;
      setBook((prev) =>
        prev && String(prev.id) === String(updated.id) ? { ...prev, ...updated } : prev
      );
    };
    window.addEventListener(CATALOG_BOOK_UPDATED_EVENT, onBookUpdated);
    return () => window.removeEventListener(CATALOG_BOOK_UPDATED_EVENT, onBookUpdated);
  }, []);

  useEffect(() => {
    let active = true;
    const param = id ? String(id).trim() : "";
    if (!param) {
      setBook(null);
      return;
    }

    // 1. Check live in-memory session state first
    const memoryHit = findMemoryCatalogBook(param);
    if (memoryHit) {
      setBook(memoryHit);
    } else {
      setBook(undefined);
    }

    const isValidLookupId =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(param) ||
      /^\d+$/.test(param);

    // 2. Fall back to direct Supabase lookup (or silently enrich memory hit when online)
    if (
      !isValidLookupId ||
      !isSupabaseConfigured ||
      (typeof navigator !== "undefined" && navigator.onLine === false)
    ) {
      if (!memoryHit && active) {
        setBook(null);
      }
      return;
    }

    (async () => {
      try {
        const { data, error } = await supabase
          .from("books")
          .select("*")
          .eq("id", param)
          .maybeSingle();

        if (!active) return;

        if (!error && data) {
          const remoteBook = data as MemoryBook;
          upsertMemoryBook(remoteBook);
          setBook(remoteBook);
          return;
        }

        // Only show "noResults" if BOTH in-memory lookup and Supabase fallback return nothing
        if (!memoryHit) {
          setBook(null);
        }
      } catch {
        if (active && !memoryHit) {
          setBook(null);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!book || !book.id) return;
    if (trackedBookIdRef.current === book.id) return;
    trackedBookIdRef.current = book.id;
    void trackEvent("book_view", undefined, {
      book_id: book.id,
      title: book.title,
    });
  }, [book]);

  useEffect(() => {
    if (!book || typeof window === "undefined") return;
    const siteUrl = window.location.origin;
    const bookSchema = {
      "@context": "https://schema.org",
      "@type": "Book",
      name: book.title,
      author: book.author ? { "@type": "Person", name: book.author } : undefined,
      publisher: book.publisher ? { "@type": "Organization", name: book.publisher } : undefined,
      inLanguage: book.language ?? undefined,
      numberOfVolumes: book.volumes ?? undefined,
      bookEdition: book.edition ?? undefined,
      datePublished: book.year ? String(book.year) : undefined,
      url: window.location.href,
      isPartOf: {
        "@type": "Library",
        name: "کتب خانہ دار العلوم حقانیہ",
        url: siteUrl,
      },
    };

    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = `book-jsonld-${book.id}`;
    script.text = JSON.stringify(bookSchema);
    document.head.appendChild(script);

    return () => {
      const existing = document.getElementById(`book-jsonld-${book.id}`);
      if (existing) existing.remove();
    };
  }, [book]);

  if (book === undefined) return <p className="py-20 text-center text-muted">{t("loading")}</p>;
  if (book === null) {
    return (
      <div className="py-20 text-center">
        <p className="text-muted">{t("noResults")}</p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg border border-green-800 px-4 py-2 text-sm font-semibold text-green-800 hover:bg-gold-soft/40"
        >
          {isRtl ? "→" : "←"} {t("back")}
        </Link>
      </div>
    );
  }

  const date = (d: string | null) => {
    if (!d) return null;
    const parsed = new Date(d + "T00:00:00");
    if (Number.isNaN(parsed.getTime())) return d;
    return parsed.toLocaleDateString(dateLocale, { day: "numeric", month: "long", year: "numeric" });
  };
  const authorLine = lang === "en" ? book.author_roman || book.author : book.author;

  const hasCopies = book.copies_available != null || book.copies_total != null;
  const avail = book.copies_available ?? 0;
  const totalCopies = book.copies_total ?? avail;
  const isAvailable = avail > 0;
  const fmtNum = (n: number) => n.toLocaleString(numLocale, { useGrouping: false });

  // Order follows the madrasa's own register
  const register: [Key, string | number | null][] = [
    ["serialNo", book.serial_no],
    ["seriesNo", book.series_no],
    ["subjectNo", book.subject_no],
    ["subject", book.subject ? sub(book.subject) : null],
    ["language", book.language ? lng(book.language) : null],
    ["volumes", book.volumes],
    ["printType", book.print_type ? val(book.print_type) : null],
    ["shelf", book.shelf],
    ["acquisition", book.acquisition ? val(book.acquisition) : null],
    ["dateAdded", date(book.date_added)],
  ];
  const details: [Key, string | number | null][] = [
    ["publisher", book.publisher],
    ["year", book.year],
    ["edition", book.edition],
    ["notes", book.notes],
  ];
  const shown = (rows: [Key, string | number | null][]) => rows.filter(([, v]) => v !== null && v !== "" && v !== undefined);
  const fmt = (v: string | number | null) => (typeof v === "number" ? fmtNum(v) : v);
  const table = (title: Key, rows: [Key, string | number | null][]) =>
    shown(rows).length === 0 ? null : (
      <section className="mt-5">
        <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gold">{t(title)}</h2>
        <dl className="divide-y divide-line border-y border-line">
          {shown(rows).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[120px_1fr] gap-3 py-2.5 text-sm">
              <dt className="text-muted">{t(k)}</dt>
              <dd className="font-semibold">{fmt(v)}</dd>
            </div>
          ))}
        </dl>
      </section>
    );

  return (
    <div className="pt-6">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-green-800 hover:underline">
        <span>{isRtl ? "→" : "←"}</span>
        <span>{t("back")}</span>
      </Link>
      <div className="mt-4 grid gap-6 rounded-2xl border border-line bg-card p-4 sm:grid-cols-[240px_1fr] sm:p-6">
        <div className="mx-auto w-48 sm:w-full">
          <Cover book={book} />
        </div>
        <div className="min-w-0">
          <h1 dir="rtl" className="naskh text-3xl font-bold leading-snug text-green-900">
            {book.title}
          </h1>
          {book.title_roman && <p className="latin mt-1 text-sm text-muted">{book.title_roman}</p>}

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            {authorLine && (
              <p className="inline-flex items-center gap-2 rounded-lg bg-gold-soft px-3.5 py-1.5 text-sm text-green-900">
                <span className="text-muted">{t("author")}:</span>
                <span
                  dir={lang === "en" && book.author_roman ? "ltr" : "rtl"}
                  className={`font-bold ${lang === "en" && book.author_roman ? "latin" : "naskh"}`}
                >
                  {authorLine}
                </span>
              </p>
            )}
            {hasCopies && (
              <span
                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-1.5 text-sm font-semibold ${
                  isAvailable
                    ? "border-ok/25 bg-ok-soft text-ok"
                    : "border-no/25 bg-no-soft text-no"
                }`}
              >
                <span>{isAvailable ? t("available") : t("unavailable")}</span>
                <span className="latin text-xs font-bold tabular-nums opacity-85" dir="ltr">
                  {fmtNum(avail)} / {fmtNum(totalCopies)}
                </span>
              </span>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingBook(book);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gold/60 bg-gold-soft/60 px-3.5 py-1.5 text-sm font-semibold text-green-900 transition hover:border-green-800 hover:bg-green-800 hover:text-white"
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
                    d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M18.5 2.5a2.121 2.121 0 113 3L12 15l-4 1 1-4 9.5-9.5z"
                  />
                </svg>
                <span>{t("edit")}</span>
              </button>
            )}
          </div>

          {book.shelf && (
            <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-gold/45 bg-gold-soft/75 px-4 py-3 text-sm font-semibold text-green-900">
              <svg className="h-5 w-5 shrink-0 text-[#134E3A]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16M6 6v12m12-12v12" />
              </svg>
              <span>{t("shelfNotice").replace("{shelf}", book.shelf)}</span>
            </div>
          )}

          {table("register", register)}
          {table("bookDetails", details)}

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {book.pdf_url && /^https:\/\//i.test(book.pdf_url) ? (
              <a
                href={book.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block rounded-lg bg-green-800 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-900"
              >
                {t("readPdf")}
              </a>
            ) : (
              <span className="inline-block rounded-lg border border-dashed border-line px-4 py-2.5 text-sm text-muted">
                {t("pdfSoon")}
              </span>
            )}
          </div>
        </div>
      </div>

      {isAdmin && editingBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-detail-edit-title"
          onClick={() => setEditingBook(null)}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-3 backdrop-blur-xs sm:p-6"
        >
          <div onClick={(e) => e.stopPropagation()} className="my-auto w-full max-w-3xl">
            <BookEditForm
              initialBook={editingBook}
              headingId="book-detail-edit-title"
              showCloseButton
              onSaved={(savedBook) => {
                setBook(savedBook);
                setEditingBook(null);
              }}
              onCancel={() => setEditingBook(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
