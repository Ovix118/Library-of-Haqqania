"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import BookQRCode, { QRBookInfo } from "./BookQRCode";

export default function BookQRModal({
  book,
  onClose,
}: {
  book: QRBookInfo | null;
  onClose: () => void;
}) {
  const { t } = useI18n();

  useEffect(() => {
    if (!book) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [book, onClose]);

  if (!book) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("qrCode")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-md rounded-2xl border border-line bg-card p-5 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between border-b border-line pb-3">
          <h2 className="text-base font-bold text-green-900">{t("qrCode")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-paper text-base text-muted transition hover:text-ink"
          >
            ×
          </button>
        </div>
        <BookQRCode book={book} size={240} />
        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs">
          <Link
            href={`/book/${encodeURIComponent(book.id)}/`}
            onClick={onClose}
            className="font-semibold text-green-800 hover:underline"
          >
            {t("bookDetails")}
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-line px-3 py-1.5 text-ink hover:bg-paper"
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}
