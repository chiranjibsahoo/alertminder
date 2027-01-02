-- AlertMinder V2 Phase 4 Additive Migration (UP)
-- Rules:
-- 1. All tables prefixed with v2_
-- 2. Never modifies existing Classic tables
-- 3. Row Level Security enabled on every table so each user accesses only their own rows
-- 4. ON DELETE CASCADE removes V2 rows whenever a user or reminder is deleted
-- 5. Do NOT run on live database without explicit user approval & backup.

-- 1. User V2 Preferences (Theme, Language, Dashboard Widget Layout, Dismissed Monthly Review)
create table if not exists public.v2_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme_mode text not null default 'light' check (theme_mode in ('light', 'dark', 'clock')),
  language text not null default 'en' check (language in ('en', 'hi')),
  widget_order jsonb not null default '["today_queue","week_strip","summary_cards","monthly_review","pinned_notes","focus_timer","quick_alert"]'::jsonb,
  hidden_widgets jsonb not null default '[]'::jsonb,
  dismissed_review_month text,
  updated_at timestamptz not null default now()
);

alter table public.v2_preferences enable row level security;

drop policy if exists "v2_preferences_own_all" on public.v2_preferences;
create policy "v2_preferences_own_all"
  on public.v2_preferences
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. Pinned Notes (Item 18 — short undated notes, optional convert to alert)
create table if not exists public.v2_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  pinned boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_v2_notes_user_created
  on public.v2_notes (user_id, created_at desc);

alter table public.v2_notes enable row level security;

drop policy if exists "v2_notes_own_all" on public.v2_notes;
create policy "v2_notes_own_all"
  on public.v2_notes
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 3. Monthly Category Budgets (Item 17 — optional monthly limit per category with 80% warning)
create table if not exists public.v2_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  monthly_limit numeric not null check (monthly_limit >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, category)
);

create index if not exists idx_v2_budgets_user
  on public.v2_budgets (user_id);

alter table public.v2_budgets enable row level security;

drop policy if exists "v2_budgets_own_all" on public.v2_budgets;
create policy "v2_budgets_own_all"
  on public.v2_budgets
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 4. UPI Links per Bill (Item 22 — stores optional VPA & payee name, NEVER PIN/card/password)
create table if not exists public.v2_upi_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  upi_id text not null,
  payee_name text not null,
  updated_at timestamptz not null default now(),
  unique (user_id, reminder_id)
);

create index if not exists idx_v2_upi_links_user
  on public.v2_upi_links (user_id);

alter table public.v2_upi_links enable row level security;

drop policy if exists "v2_upi_links_own_all" on public.v2_upi_links;
create policy "v2_upi_links_own_all"
  on public.v2_upi_links
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 5. Files Attached to Records (Item 25 — PDF, JPG, PNG up to 10 MB, private owner-only storage)
create table if not exists public.v2_record_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_v2_record_files_user_reminder
  on public.v2_record_files (user_id, reminder_id);

alter table public.v2_record_files enable row level security;

drop policy if exists "v2_record_files_own_all" on public.v2_record_files;
create policy "v2_record_files_own_all"
  on public.v2_record_files
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Note for Item 25 Supabase Storage (run manually after approval):
-- Create a PRIVATE bucket named `v2-record-files` (public = false) in Supabase Storage.
-- Storage path convention: `{user_id}/{reminder_id}/{file_id}.{ext}`
-- Server issues 5-minute short-lived signed URLs only after verifying session user_id === row.user_id.
