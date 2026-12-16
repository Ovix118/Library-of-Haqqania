-- Library Settings table for dynamic Library Opening Hours (Urdu, Arabic, English)
-- Run once in the Supabase SQL Editor.

create table if not exists public.library_settings (
  id text primary key,
  open_days_ur text,
  open_days_ar text,
  open_days_en text,
  morning_ur text,
  morning_ar text,
  morning_en text,
  afternoon_ur text,
  afternoon_ar text,
  afternoon_en text,
  evening_ur text,
  evening_ar text,
  evening_en text,
  holiday_ur text,
  holiday_ar text,
  holiday_en text,
  updated_at timestamptz not null default now()
);

alter table public.library_settings enable row level security;

drop policy if exists "Public can read library settings" on public.library_settings;
create policy "Public can read library settings"
  on public.library_settings
  for select
  using (true);

drop policy if exists "Admins can insert library settings" on public.library_settings;
create policy "Admins can insert library settings"
  on public.library_settings
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update library settings" on public.library_settings;
create policy "Admins can update library settings"
  on public.library_settings
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

insert into public.library_settings (
  id,
  open_days_ur, open_days_ar, open_days_en,
  morning_ur, morning_ar, morning_en,
  afternoon_ur, afternoon_ar, afternoon_en,
  evening_ur, evening_ar, evening_en,
  holiday_ur, holiday_ar, holiday_en
) values (
  'timings',
  'ہفتہ تا جمعرات (ہفتے میں 6 دن)',
  'من السبت إلى الخميس (6 أيام في الأسبوع)',
  'Saturday to Thursday (6 days a week)',
  'صبح 9:30 تا دوپہر 12:00 بجے',
  '9:30 صباحاً – 12:00 ظهراً',
  '9:30 AM – 12:00 PM',
  'دوپہر 2:00 تا شام 5:00 بجے',
  '2:00 ظهراً – 5:00 عصراً',
  '2:00 PM – 5:00 PM',
  'شام 5:00 تا رات 8:00 بجے',
  '5:00 عصراً – 8:00 مساءً',
  '5:00 PM – 8:00 PM',
  'جمعہ کو کتب خانہ بند رہتا ہے',
  'المكتبة مغلقة يوم الجمعة',
  'Closed on Fridays'
) on conflict (id) do nothing;
