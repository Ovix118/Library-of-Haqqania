-- Lightweight privacy-friendly App Installation & Active User Analytics
-- Run once in the Supabase SQL Editor if not already created.

create table if not exists public.app_analytics (
  device_id text primary key,
  platform text not null default 'web' check (platform in ('android_app', 'ios_app', 'web')),
  is_installed boolean not null default false,
  visit_count integer not null default 1 check (visit_count >= 1),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists idx_app_analytics_is_installed on public.app_analytics (is_installed);
create index if not exists idx_app_analytics_platform on public.app_analytics (platform);
create index if not exists idx_app_analytics_last_seen on public.app_analytics (last_seen desc);

alter table public.app_analytics enable row level security;

drop policy if exists "Admins can read app analytics" on public.app_analytics;
create policy "Admins can read app analytics"
  on public.app_analytics
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Public can insert app analytics ping" on public.app_analytics;
create policy "Public can insert app analytics ping"
  on public.app_analytics
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Public can update app analytics ping" on public.app_analytics;
create policy "Public can update app analytics ping"
  on public.app_analytics
  for update
  to anon, authenticated
  using (true)
  with check (true);
