-- Daily Hadith & Scholarly Wisdom Queue (`public.daily_hadiths`)
-- Run once in the Supabase SQL Editor.

create table if not exists public.daily_hadiths (
  id uuid primary key default gen_random_uuid(),
  day_slot integer not null unique,
  tag text not null default 'آج کی حدیث',
  arabic_text text not null default '',
  text text not null,
  source text not null,
  grade text not null default '',
  arabic_audio_url text not null default '',
  urdu_audio_url text not null default '',
  is_active boolean not null default true,
  is_approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.daily_hadiths
  add column if not exists arabic_text text not null default '',
  add column if not exists arabic_audio_url text not null default '',
  add column if not exists urdu_audio_url text not null default '';

create index if not exists idx_daily_hadiths_day_slot
  on public.daily_hadiths (day_slot asc);

create index if not exists idx_daily_hadiths_public_window
  on public.daily_hadiths (is_approved, is_active, day_slot asc);

alter table public.daily_hadiths enable row level security;

-- Public readers (`anon` and `authenticated`) may ONLY select approved and active rows
drop policy if exists "Public can read daily hadiths" on public.daily_hadiths;
drop policy if exists "Public can read approved daily hadiths" on public.daily_hadiths;
create policy "Public can read approved daily hadiths"
  on public.daily_hadiths
  for select
  to anon, authenticated
  using (is_approved = true and is_active = true);

-- Librarians (`public.is_admin()`) can view, insert, approve, edit, and delete all queue entries
drop policy if exists "Admins can read all daily hadiths" on public.daily_hadiths;
create policy "Admins can read all daily hadiths"
  on public.daily_hadiths
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can insert daily hadiths" on public.daily_hadiths;
create policy "Admins can insert daily hadiths"
  on public.daily_hadiths
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update daily hadiths" on public.daily_hadiths;
create policy "Admins can update daily hadiths"
  on public.daily_hadiths
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete daily hadiths" on public.daily_hadiths;
create policy "Admins can delete daily hadiths"
  on public.daily_hadiths
  for delete
  to authenticated
  using (public.is_admin());

-- Public storage bucket for server-cached Daily Hadith TTS audio (.wav)
insert into storage.buckets (id, name, public)
values ('hadith-audio', 'hadith-audio', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can read hadith audio" on storage.objects;
create policy "Public can read hadith audio"
  on storage.objects
  for select
  to public
  using (bucket_id = 'hadith-audio');
