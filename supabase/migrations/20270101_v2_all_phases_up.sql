-- AlertMinder V2 Combined Additive Migration (Phase 3 + Phase 4 UP)
-- Safe, idempotent (uses IF NOT EXISTS), zero changes to Classic tables.
-- All tables prefixed with v2_, RLS enabled (owner-only), ON DELETE CASCADE.

-- ============================================================================
-- PHASE 3 TABLES
-- ============================================================================

create table if not exists public.v2_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete cascade,
  title text not null,
  category text not null,
  amount numeric not null default 0,
  due_date date not null,
  paid_at timestamptz not null default now(),
  billing_month text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_v2_payments_user_month
  on public.v2_payments (user_id, billing_month);

alter table public.v2_payments enable row level security;

drop policy if exists "v2_payments_own_all" on public.v2_payments;
create policy "v2_payments_own_all"
  on public.v2_payments
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.v2_snoozes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_kind text not null check (item_kind in ('bill', 'alert')),
  item_id uuid not null,
  reminder_id uuid references public.reminders(id) on delete cascade,
  snooze_until timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, item_kind, item_id)
);

create index if not exists idx_v2_snoozes_user_until
  on public.v2_snoozes (user_id, snooze_until);

alter table public.v2_snoozes enable row level security;

drop policy if exists "v2_snoozes_own_all" on public.v2_snoozes;
create policy "v2_snoozes_own_all"
  on public.v2_snoozes
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.v2_reminder_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  remind_7d boolean not null default true,
  remind_3d boolean not null default true,
  remind_1d boolean not null default true,
  remind_due boolean not null default true,
  remind_daily_late boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (user_id, reminder_id)
);

create index if not exists idx_v2_reminder_rules_user
  on public.v2_reminder_rules (user_id);

alter table public.v2_reminder_rules enable row level security;

drop policy if exists "v2_reminder_rules_own_all" on public.v2_reminder_rules;
create policy "v2_reminder_rules_own_all"
  on public.v2_reminder_rules
  for all
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table if not exists public.v2_repeat_dispatch_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid not null references public.reminders(id) on delete cascade,
  dispatch_key text not null unique,
  sent_at timestamptz not null default now()
);

alter table public.v2_repeat_dispatch_log enable row level security;

drop policy if exists "v2_repeat_dispatch_own_select" on public.v2_repeat_dispatch_log;
create policy "v2_repeat_dispatch_own_select"
  on public.v2_repeat_dispatch_log
  for select
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- PHASE 4 TABLES
-- ============================================================================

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

-- Private Supabase Storage bucket for Item 25 record attachments (owner-only via signed URLs)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'v2-record-files',
  'v2-record-files',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do nothing;
