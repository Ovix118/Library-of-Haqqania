-- Book Issues (Borrowing / Circulation) table for Darul Uloom Haqqania Library
-- Run once in the Supabase SQL Editor if not already created.

create table if not exists public.book_issues (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  borrower_type text not null default 'student',
  borrower_name text not null,
  borrower_class_or_dept text,
  borrower_phone text,
  issued_date date not null default current_date,
  due_date date not null,
  returned_date date,
  status text not null default 'issued' check (status in ('issued', 'returned')),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_book_issues_status on public.book_issues (status);
create index if not exists idx_book_issues_book_id on public.book_issues (book_id);
create index if not exists idx_book_issues_due_date on public.book_issues (due_date);

alter table public.book_issues enable row level security;

drop policy if exists "Admins can read book issues" on public.book_issues;
create policy "Admins can read book issues"
  on public.book_issues
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can insert book issues" on public.book_issues;
create policy "Admins can insert book issues"
  on public.book_issues
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update book issues" on public.book_issues;
create policy "Admins can update book issues"
  on public.book_issues
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete book issues" on public.book_issues;
create policy "Admins can delete book issues"
  on public.book_issues
  for delete
  to authenticated
  using (public.is_admin());
