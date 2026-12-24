"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";

export type ExtractedCoverData = {
  title: string | null;
  title_en?: string | null;
  author: string | null;
  author_en?: string | null;
  publisher: string | null;
  language?: string | null;
  subject?: string | null;
  volumes?: string | null;
  print_type?: string | null;
};

type BookCoverScannerProps = {
  onExtracted: (data: ExtractedCoverData) => void;
  onUseAsCover: (file: File) => Promise<void>;
  uploadingCover: boolean;
  hasCustomCover: boolean;
};

async function compressCoverToJpeg(file: File): Promise<{ base64: string; jpegFile: File; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });

    const maxSide = 1024;
    const longestSide = Math.max(img.naturalWidth, img.naturalHeight);
    const scale = longestSide > maxSide ? maxSide / longestSide : 1;
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not encode JPEG."))),
        "image/jpeg",
        0.75
      );
    });
    const jpegFile = new File([blob], "scanned-cover.jpg", { type: "image/jpeg" });
    const previewUrl = URL.createObjectURL(blob);

    return { base64, jpegFile, previewUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export default function BookCoverScanner({
  onExtracted,
  onUseAsCover,
  uploadingCover,
  hasCustomCover,
}: BookCoverScannerProps) {
  const { t } = useI18n();
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [scanning, setScanning] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [volumeNote, setVolumeNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [appliedCover, setAppliedCover] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const scanSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleFileSelected = async (file?: File) => {
    if (!file) return;

    abortControllerRef.current?.abort();
    const seq = ++scanSeqRef.current;

    setErrorMsg("");
    setStatusMsg("");
    setVolumeNote(null);
    setAppliedCover(false);

    if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) {
      setScanning(false);
      setErrorMsg(t("scanErrImage"));
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      if (uploadInputRef.current) uploadInputRef.current.value = "";
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setScanning(true);

    try {
      const compressed = await compressCoverToJpeg(file);
      if (seq !== scanSeqRef.current || controller.signal.aborted) {
        URL.revokeObjectURL(compressed.previewUrl);
        return;
      }

      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return compressed.previewUrl;
      });
      setCapturedFile(compressed.jpegFile);

      const { data: sessionData } = await supabase.auth.getSession();
      if (seq !== scanSeqRef.current || controller.signal.aborted) return;

      const accessToken = sessionData.session?.access_token;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch("/api/extract-book-cover", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: compressed.base64,
          mimeType: "image/jpeg",
        }),
      });

      if (seq !== scanSeqRef.current || controller.signal.aborted) return;

      const payload = (await res.json().catch(() => ({}))) as {
        data?: ExtractedCoverData;
        code?: string;
        error?: string;
      };

      if (seq !== scanSeqRef.current || controller.signal.aborted) return;

      if (!res.ok || !payload.data) {
        if (payload.code === "UNAUTHORIZED" || res.status === 401 || res.status === 403) {
          setErrorMsg(t("scanErrAuth"));
        } else if (payload.code === "RATE_LIMITED" || res.status === 429) {
          setErrorMsg(t("scanErrRateLimit"));
        } else if (payload.code === "INVALID_IMAGE" || res.status === 400 || res.status === 413) {
          setErrorMsg(t("scanErrImage"));
        } else if (payload.code === "SERVICE_UNAVAILABLE" || res.status === 502 || res.status === 503) {
          setErrorMsg(t("scanErrService"));
        } else {
          setErrorMsg(t("scanError"));
        }
        return;
      }

      const extracted = payload.data;
      const foundAny = Boolean(
        extracted.title ||
          extracted.title_en ||
          extracted.author ||
          extracted.author_en ||
          extracted.publisher ||
          extracted.language ||
          extracted.subject ||
          extracted.volumes ||
          extracted.print_type
      );

      if (!foundAny) {
        setErrorMsg(t("scanNoDetails"));
        return;
      }

      onExtracted(extracted);
      setStatusMsg(t("scanSuccess"));
      if (extracted.volumes) {
        setVolumeNote(extracted.volumes);
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        seq !== scanSeqRef.current ||
        (err as Error)?.name === "AbortError"
      ) {
        return;
      }
      setErrorMsg(t("scanError"));
    } finally {
      if (seq === scanSeqRef.current) {
        setScanning(false);
      }
      if (cameraInputRef.current) cameraInputRef.current.value = "";
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  };

  const handleApplyCover = async () => {
    if (!capturedFile || uploadingCover) return;
    try {
      await onUseAsCover(capturedFile);
      setAppliedCover(true);
    } catch {
      setErrorMsg(t("scanError"));
    }
  };

  return (
    <section className="mb-5 rounded-xl border border-[#D4AF37]/70 bg-gradient-to-br from-[#F6F1E6] to-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#134E3A] text-[#D4AF37]">
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 8a2 2 0 012-2h2l1.5-2h7L17 6h2a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </span>
            <h2 className="text-sm font-bold text-[#134E3A] sm:text-base">{t("scanCoverTitle")}</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t("scanCoverDesc")}</p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#134E3A] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-green-900 sm:text-sm"
          >
            <svg className="h-4 w-4 shrink-0 text-[#D4AF37]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 8a2 2 0 012-2h2l1.5-2h7L17 6h2a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V8z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            <span>{t("scanTakePhoto")}</span>
          </button>

          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#134E3A] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#134E3A] transition hover:bg-gold-soft/50 sm:text-sm"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>{t("scanUploadPhoto")}</span>
          </button>

          <input
            id="admin-cover-scanner-camera"
            name="admin-cover-scanner-camera"
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label={t("scanTakePhoto")}
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
          <input
            id="admin-cover-scanner-upload"
            name="admin-cover-scanner-upload"
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            aria-label={t("scanUploadPhoto")}
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />
        </div>
      </div>

      {(previewUrl || scanning || statusMsg || errorMsg) && (
        <div className="mt-3.5 flex flex-wrap items-center gap-3.5 border-t border-line/80 pt-3.5">
          {previewUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={t("scanCoverTitle")}
              className="h-24 w-18 shrink-0 rounded-lg border border-line bg-white object-cover shadow-xs"
            />
          )}

          <div className="min-w-0 flex-1 space-y-2">
            {scanning && (
              <div className="flex items-center gap-2.5 text-sm font-semibold text-[#134E3A]">
                <svg className="h-4 w-4 shrink-0 animate-spin text-[#D4AF37]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
                  <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v3.5a4.5 4.5 0 00-4.5 4.5H4z" />
                </svg>
                <span>{t("scanReading")}</span>
              </div>
            )}

            {!scanning && statusMsg && (
              <p className="text-xs font-semibold text-ok sm:text-sm">{statusMsg}</p>
            )}

            {!scanning && volumeNote && (
              <p className="text-xs text-muted">
                {t("scanExtractedVolNote")}: <span className="font-semibold text-ink">{volumeNote}</span>
              </p>
            )}

            {!scanning && errorMsg && (
              <p className="text-xs font-medium text-no sm:text-sm">{errorMsg}</p>
            )}

            {!scanning && capturedFile && !errorMsg && (
              <div className="pt-0.5">
                {appliedCover && hasCustomCover ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ok">
                    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{t("scanCoverApplied")}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={uploadingCover}
                    onClick={handleApplyCover}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37] bg-gold-soft/45 px-3 py-1.5 text-xs font-semibold text-[#134E3A] transition hover:bg-gold-soft disabled:opacity-60"
                  >
                    <span>{uploadingCover ? t("loading") : t("scanUseAsCover")}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
