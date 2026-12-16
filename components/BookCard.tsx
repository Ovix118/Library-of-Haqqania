"use client";
import Link from "next/link";
import type { Book } from "@/lib/supabase";
import Cover from "./Cover";
import { useI18n } from "@/lib/i18n";

export default function BookCard({ book }: { book: Book }) {
  const { lang, sub } = useI18n();
  const authorLine = lang === "en" ? book.author_roman || book.author : book.author;
  return (
    <Link href={`/book/${encodeURIComponent(book.id)}/`} className="group flex flex-col rounded-lg border border-line bg-card p-2.5 transition hover:-translate-y-0.5 hover:shadow-md">
      <Cover book={book} />
      <div className="mt-2.5 flex flex-1 flex-col gap-1 px-0.5">
        <h3 dir="rtl" className="naskh line-clamp-2 text-[15px] font-bold leading-snug text-green-900">{book.title}</h3>
        {lang === "en" && book.title_roman && <p className="latin line-clamp-1 text-xs text-muted">{book.title_roman}</p>}
        {authorLine && <p className="line-clamp-1 text-xs font-semibold text-ink/80">{authorLine}</p>}
        {book.publisher && <p className="line-clamp-1 text-[11px] text-muted/80">{book.publisher}</p>}
        {book.subject && (
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
            <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[11px] text-green-900">{sub(book.subject)}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
