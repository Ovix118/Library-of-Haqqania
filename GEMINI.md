# Project guide for Gemini (read this before changing anything)

This is the online catalogue of the Darul Uloom Haqqania library (Akora Khattak).
Students search books; librarians add, edit, issue and return books.

## How it is built
- **Website:** Next.js 15 (App Router) as a *static export* (`next.config.ts` has `output: "export"`).
  Every page is a client component. There is NO server code and NO API routes. `npm run build` writes the site to `out/`.
- **Styling:** Tailwind CSS v4. Colours and fonts are defined in `app/globals.css` (`@theme`).
- **Database + logins:** Supabase (PostgreSQL). The browser talks to Supabase directly with the public key.
  All security is enforced by Row Level Security rules inside the database, not by the website.
- **Hosting:** Netlify, connected to the GitHub repository. Every change pushed to GitHub goes live automatically.
  `netlify/functions/keepalive.mjs` runs once a day so the free Supabase project never pauses.
- **Languages:** Urdu first (right-to-left) with English. ALL visible text lives in `lib/i18n.tsx` (`dict`, with `ur` and `en`).
  Never hard-code visible text in a page; add a key to `dict` and use `t("key")`.

## Files
| Path | What it is |
|---|---|
| `app/page.tsx` | Public catalogue: search, subject chips, filters, book grid, "show more" paging |
| `app/book/page.tsx` | One book (`/book/?id=...`): title, author, register details |
| `app/admin/page.tsx` | Librarian list: issue/return buttons, edit, delete, backup download |
| `app/admin/edit/page.tsx` | Add/edit form (register fields first), cover photo upload |
| `app/admin/import/page.tsx` | Excel/CSV import. Accepts the Urdu register headings (see `URDU_HEADERS`) |
| `app/admin/history/page.tsx` | Change history and "restore deleted book" |
| `components/` | Header, language menu, book card, generated covers, admin login gate |
| `lib/supabase.ts` | Supabase client, `Book` type, subject and language lists |
| `lib/i18n.tsx` | All Urdu/English text |
| `public/_headers` | Security headers (Content-Security-Policy allows only `*.supabase.co`) |
| `../1-database-setup.sql` (handover pack) | The complete database: tables, rules, functions |

## The register (order matters, it matches the madrasa's paper register)
نمبر شمار `serial_no` · سلسلہ وار `series_no` · علم وار `subject_no` · فن `subject` · زبان `language` ·
جلدیں `volumes` · مطبوعہ/قلمی `print_type` · الماری/خانہ `shelf` · قیمتاً/وقفاً `acquisition` · تاریخ داخلہ `date_added`.
Plus book details: `title`, `author`, `publisher`, `title_roman`, `author_roman`, `year`, `edition`, `notes`,
`copies_total`, `copies_available`, `cover_url`, `pdf_url`.
`serial_no` is unique. Register numbers are stored with plain digits (a database trigger converts ۱۲۳ to 123).

## Database functions the website calls
- `search_books(q, f_subject, f_language, only_available, sort, p_limit, p_offset)` returns `{ total, rows }`.
- `library_stats()` returns counts for the header.
- `is_admin()`, `restore_book(change_id)`, `backup_export()` are librarian-only.
Adding a new column means: change the database (Supabase SQL editor), then `lib/supabase.ts` (`Book` type and `BOOK_COLUMNS`),
the edit form, the book page, the import page, and the backup columns in `app/admin/page.tsx`.

## Rules — do not break these
1. Never put the Supabase **secret / service_role key** anywhere in this code. Only the public "publishable/anon" key is used,
   and it comes from the environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
2. Do not add server code, API routes, or `next/image` optimisation: the site must stay a static export.
3. Do not weaken Row Level Security or the invite-only sign-up rules in the database.
4. Keep every page right-to-left friendly: use `ltr:`/`rtl:` Tailwind variants, not left/right.
5. Keep text inputs at 16px on phones (already in `globals.css`), or iPhones zoom in.
6. After any change, run `npm run build`. If it fails, fix it before saving.
