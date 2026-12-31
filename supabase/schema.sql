-- ============================================================================
-- AlertMinder — Production PostgreSQL Schema & Row Level Security (RLS)
-- Developed by E-Creation IT Solution
-- ============================================================================

create extension if not exists pgcrypto;

-- Non-exposed private schema for RLS admin helper (prevents recursion & public exposure)
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- ----------------------------------------------------------------------------
-- 1. PROFILES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  is_active boolean not null default true,
  email_verified boolean not null default false,
  allow_desktop boolean not null default true,
  allow_mobile boolean not null default true,
  plan_status text not null default 'free' check (plan_status in ('free', 'pro')),
  plan_id text,
  package_type text not null default 'trial' check (package_type in ('trial', 'monthly', 'yearly')),
  package_price numeric(10, 2) not null default 0,
  custom_max_reminders integer,
  custom_max_alerts integer,
  custom_max_uploads integer,
  custom_max_tools integer,
  subscription_start_date date default current_date,
  subscription_end_date date,
  auto_lock_on_expiry boolean not null default true,
  last_payment_reminder_at timestamptz,
  push_subscription jsonb,
  last_login_at timestamptz,
  last_platform text,
  active_devices jsonb not null default '[]'::jsonb,
  request_load_count integer not null default 0,
  google_calendar_connected boolean not null default false,
  google_calendar_email text,
  created_at timestamptz not null default now()
);

-- Secure helper in private schema to verify active admin status
create or replace function private.is_admin()
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.is_active = true
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

-- ----------------------------------------------------------------------------
-- 2. REMINDERS TABLE (Bills & Recurring Due Dates)
-- ----------------------------------------------------------------------------
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text not null check (
    category in (
      'Insurance Policy',
      'LIC/Insurance',
      'Credit Card',
      'Electricity/Utility',
      'EMI',
      'Vehicle/PUC',
      'Renewal',
      'Other'
    )
  ),
  policy_type text default '',
  policy_number text default '',
  start_date date,
  maturity_date date,
  sum_assured numeric(14, 2),
  amount numeric(12, 2),
  due_date date not null,
  frequency text not null check (
    frequency in (
      'one_time',
      'weekly',
      'monthly',
      'quarterly',
      'half_yearly',
      'yearly'
    )
  ),
  reminder_enabled boolean not null default true,
  reminder_days_before integer not null default 7,
  notify_email boolean not null default true,
  notify_push boolean not null default true,
  sync_google_calendar boolean not null default true,
  google_calendar_event_id text,
  google_calendar_event_url text,
  notes text default '',
  attachment_name text,
  attachment_type text,
  attachment_size_kb numeric(8, 1),
  attachment_data_url text,
  status text not null default 'active' check (status in ('active', 'completed')),
  last_notified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_reminders_user_id on public.reminders(user_id);
create index if not exists idx_reminders_active_due on public.reminders(due_date)
  where status = 'active';

-- ----------------------------------------------------------------------------
-- 3. CUSTOM_ALERTS TABLE (Exact Date & Time Quick Alerts)
-- ----------------------------------------------------------------------------
create table if not exists public.custom_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  alert_type text not null check (
    alert_type in ('Meeting', 'Call', 'Email', 'Personal Task')
  ),
  alert_at timestamptz not null,
  notify_email boolean not null default true,
  notify_push boolean not null default true,
  sync_google_calendar boolean not null default true,
  google_calendar_event_id text,
  google_calendar_event_url text,
  is_sent boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'completed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_custom_alerts_user_id on public.custom_alerts(user_id);
create index if not exists idx_custom_alerts_pending_due on public.custom_alerts(alert_at)
  where is_sent = false and status = 'pending';

-- ----------------------------------------------------------------------------
-- 4. USAGE_LOGS TABLE (7 Daily Utility Tools Analytics)
-- ----------------------------------------------------------------------------
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  tool_name text not null,
  platform text not null default 'desktop',
  created_at timestamptz not null default now()
);

create index if not exists idx_usage_logs_user_created on public.usage_logs(user_id, created_at desc);
create index if not exists idx_usage_logs_tool_name on public.usage_logs(tool_name);

-- ----------------------------------------------------------------------------
-- 5. APP_SETTINGS TABLE (Admin SMTP/Email, APK/PWA Links & Security Config)
-- ----------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 6. VERIFICATION_TOKENS TABLE (Manual Admin Registration -> Email Verify -> Credentials)
-- ----------------------------------------------------------------------------
create table if not exists public.verification_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique,
  encrypted_temp_password text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_verification_tokens_user on public.verification_tokens(user_id);

-- ----------------------------------------------------------------------------
-- 7. SYSTEM_LOGS TABLE (Admin Error, SMTP, Cron & Security Audit Logs)
-- ----------------------------------------------------------------------------
create table if not exists public.system_logs (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('info', 'warn', 'error')),
  source text not null,
  message text not null,
  details jsonb default '{}'::jsonb,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_system_logs_created on public.system_logs(created_at desc);
create index if not exists idx_system_logs_unresolved on public.system_logs(level, created_at desc)
  where resolved = false;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.reminders enable row level security;
alter table public.custom_alerts enable row level security;
alter table public.usage_logs enable row level security;
alter table public.app_settings enable row level security;
alter table public.verification_tokens enable row level security;
alter table public.system_logs enable row level security;

-- Grant explicit table access to authenticated role (governed strictly by RLS)
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
grant select, insert, update, delete on public.custom_alerts to authenticated;
grant select, insert, update, delete on public.usage_logs to authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;
grant select, insert, update, delete on public.system_logs to authenticated;

-- PROFILES POLICIES
create policy "profiles_select_own_or_admin"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id or private.is_admin());

create policy "profiles_update_own_safe"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
    and is_active = (select p.is_active from public.profiles p where p.id = (select auth.uid()))
  );

create policy "profiles_admin_all"
  on public.profiles for all
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- REMINDERS POLICIES
create policy "reminders_user_select"
  on public.reminders for select
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin());

create policy "reminders_user_insert"
  on public.reminders for insert
  to authenticated
  with check ((select auth.uid()) = user_id or private.is_admin());

create policy "reminders_user_update"
  on public.reminders for update
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin())
  with check ((select auth.uid()) = user_id or private.is_admin());

create policy "reminders_user_delete"
  on public.reminders for delete
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin());

-- CUSTOM ALERTS POLICIES
create policy "custom_alerts_user_select"
  on public.custom_alerts for select
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin());

create policy "custom_alerts_user_insert"
  on public.custom_alerts for insert
  to authenticated
  with check ((select auth.uid()) = user_id or private.is_admin());

create policy "custom_alerts_user_update"
  on public.custom_alerts for update
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin())
  with check ((select auth.uid()) = user_id or private.is_admin());

create policy "custom_alerts_user_delete"
  on public.custom_alerts for delete
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin());

-- USAGE LOGS POLICIES
create policy "usage_logs_select"
  on public.usage_logs for select
  to authenticated
  using ((select auth.uid()) = user_id or private.is_admin());

create policy "usage_logs_insert"
  on public.usage_logs for insert
  to authenticated
  with check ((select auth.uid()) = user_id or private.is_admin());

create policy "usage_logs_admin_delete"
  on public.usage_logs for delete
  to authenticated
  using (private.is_admin());

-- APP SETTINGS POLICIES (Admin Only — protects SMTP secrets)
create policy "app_settings_admin_all"
  on public.app_settings for all
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- SYSTEM LOGS POLICIES (Admin Only)
create policy "system_logs_admin_all"
  on public.system_logs for all
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());
