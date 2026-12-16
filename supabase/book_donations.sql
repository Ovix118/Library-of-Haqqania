-- Book Donations / Waqf table for Darul Uloom Haqqania Library
-- Run once in the Supabase SQL Editor.

create table if not exists public.book_donations (
  id uuid primary key default gen_random_uuid(),
  donor_name text not null,
  phone text not null,
  email text,
  city_address text,
  title text not null,
  author text,
  publisher text,
  subject text,
  language text,
  volumes integer check (volumes is null or volumes >= 1),
  edition text,
  publication_year integer check (publication_year is null or (publication_year >= 1 and publication_year <= 2500)),
  print_type text,
  copies integer not null default 1 check (copies >= 1),
  notes text,
  status text not null default 'pending' check (status in ('pending', 'received', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_book_donations_status on public.book_donations (status);
create index if not exists idx_book_donations_created_at on public.book_donations (created_at desc);

alter table public.book_donations enable row level security;

drop policy if exists "Public can submit book donations" on public.book_donations;
create policy "Public can submit book donations"
  on public.book_donations
  for insert
  to anon, authenticated
  with check (status = 'pending');

drop policy if exists "Admins can read book donations" on public.book_donations;
create policy "Admins can read book donations"
  on public.book_donations
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update book donations" on public.book_donations;
create policy "Admins can update book donations"
  on public.book_donations
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete book donations" on public.book_donations;
create policy "Admins can delete book donations"
  on public.book_donations
  for delete
  to authenticated
  using (public.is_admin());
