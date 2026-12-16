"use client";
import { useEffect, useState } from "react";
import type { Book } from "@/lib/supabase";

const PALETTE: Record<string, [string, string]> = {
  "تفسیر": ["#0d3b2c", "#c9a24f"], "اصول تفسیر": ["#164c3a", "#d8b46a"],
  "حدیث": ["#5a1f1b", "#d6ad5c"], "شروحات حدیث": ["#6b2a22", "#e0bc72"], "اصول حدیث": ["#7a3a2a", "#e6c88a"],
  "فقہ": ["#1f3557", "#c9a24f"], "فتاویٰ": ["#253f66", "#d8b46a"], "اصول فقہ": ["#2c4a73", "#e0c07e"],
  "عقائد": ["#3b2a52", "#d1ad62"], "سیرت": ["#0f4a4f", "#d9b665"], "تاریخ": ["#4a3a22", "#e2c27c"],
  "نحو": ["#2d4a2a", "#d7b66a"], "صرف": ["#3a5a2a", "#e0c27a"], "بلاغت": ["#46302a", "#d9b06a"],
  "منطق": ["#2b3a40", "#cfae6a"], "ادب": ["#5a2440", "#e0b86e"], "تصوف و اخلاق": ["#24443f", "#d6b46a"],
};

export default function Cover({
  book,
  className = "",
  compact = false,
}: {
  book: Partial<Pick<Book, "title" | "author" | "subject" | "cover_url" | "volumes">>;
  className?: string;
  compact?: boolean;
}) {
  const safeTitle = book.title?.trim() || "—";
  const safeUrl =
    book.cover_url && /^https?:\/\//i.test(book.cover_url.trim())
      ? book.cover_url.trim()
      : null;

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  if (safeUrl && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={safeUrl}
        alt={safeTitle}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`aspect-[3/4] w-full rounded-md object-cover shadow-sm ${className}`}
      />
    );
  }

  const [bg, gold] = (book.subject ? PALETTE[book.subject] : undefined) ?? ["#33413b", "#cfae6a"];
  if (compact) {
    return (
      <div
        role="img"
        aria-label={safeTitle}
        className={`relative grid aspect-[3/4] w-full place-items-center overflow-hidden rounded ${className}`}
        style={{ background: bg }}
      >
        <div className="absolute inset-[10%] rounded-sm border" style={{ borderColor: gold + "88" }} />
        <svg viewBox="0 0 40 40" className="h-1/3 w-1/3" fill="none" stroke={gold} strokeWidth="2">
          <path d="M20 3 24 16 37 20 24 24 20 37 16 24 3 20 16 16Z" />
        </svg>
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={safeTitle}
      className={`relative aspect-[3/4] w-full overflow-hidden rounded-md shadow-sm ${className}`}
      style={{ background: `linear-gradient(160deg, ${bg} 0%, ${bg} 60%, #00000055 100%), ${bg}` }}
    >
      <div className="absolute inset-[6%] rounded-sm border" style={{ borderColor: gold + "aa" }} />
      <div className="absolute inset-[9%] rounded-sm border border-dashed" style={{ borderColor: gold + "55" }} />
      <div className="absolute inset-x-0 top-[13%] flex justify-center">
        <svg viewBox="0 0 40 40" className="h-[14%] w-[14%] min-w-5" fill="none" stroke={gold} strokeWidth="1.4">
          <path d="M20 3 24 16 37 20 24 24 20 37 16 24 3 20 16 16Z" />
          <circle cx="20" cy="20" r="4.5" />
        </svg>
      </div>
      <div className="absolute inset-x-[12%] top-[34%] bottom-[22%] flex flex-col items-center justify-center text-center" dir="rtl">
        <div className="naskh font-bold leading-snug" style={{ color: gold }}>
          <span className="line-clamp-3 text-[15px] sm:text-[17px]">{safeTitle}</span>
        </div>
        {book.author && (
          <div className="naskh mt-2 line-clamp-2 text-[10px] text-white/75 sm:text-[11px]">
            {book.author}
          </div>
        )}
      </div>
      {(book.volumes ?? 0) > 1 && (
        <div className="naskh absolute inset-x-0 bottom-[11%] text-center text-[10px] text-white/70">
          {book.volumes} جلد
        </div>
      )}
    </div>
  );
}
