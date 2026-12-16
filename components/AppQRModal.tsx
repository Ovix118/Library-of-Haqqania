"use client";
import { useEffect } from "react";
import { useI18n } from "@/lib/i18n";
import AppQRCodeCard from "./AppQRCodeCard";

export default function AppQRModal({
  open,
  onClose,
  allowUrlEdit = false,
}: {
  open: boolean;
  onClose: () => void;
  allowUrlEdit?: boolean;
}) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("appQrTitle")}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[1px] print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-md rounded-2xl border border-line bg-card p-4 shadow-xl sm:p-5"
      >
        <div className="mb-3.5 flex items-center justify-between border-b border-line pb-3">
          <h2 className="text-base font-bold text-green-900">{t("appQrTitle")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-paper text-base text-muted transition hover:text-ink"
          >
            ×
          </button>
        </div>

        <AppQRCodeCard allowUrlEdit={allowUrlEdit} compact />

        <p className="mt-3 text-center text-xs text-muted">{t("appQrPosterHint")}</p>
      </div>
    </div>
  );
}
