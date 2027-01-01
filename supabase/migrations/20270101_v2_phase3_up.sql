-- AlertMinder V2 Phase 3 Additive Migration (UP)
-- Rules:
-- 1. All tables prefixed with v2_
-- 2. Never modifies existing Classic tables
-- 3. Row Level Security enabled so each user accesses only their own rows
-- 4. ON DELETE CASCADE removes V2 rows whenever a reminder is deleted

create table if not exists public.v2_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reminder_id uuid references public.reminders(id) on delete cascade,
  title text not null,
  category text not null,
  amount numeric not null default 0,
  due_date date not null,
  paid_at timestamptz not null default now(),
  billing_month text not null, -- YYYY-MM
  created_at timestamptz not null default now()
);

create index if not exists idx_v2_payments_user_month
  on public.v2_payments (user_id, billing_month);

alter table public.v2_payments enable row level security;

drop policy if exists "v2_payments_own_all" on public.v2_payments;
create policy "v2_payments_own_all"
  on public.v2_payments
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Snoozes (hides alerts/bills in V2 without ever altering due_date)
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
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Repeat reminder rules (7d, 3d, 1d before, due date, daily when late up to 7d)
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
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Deduplication log so repeat reminders send at most once per (record, due_date, rule_key)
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
  using (auth.uid() = user_id);
