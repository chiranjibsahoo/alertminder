-- AlertMinder V2 Phase 3 Additive Migration (DOWN / Rollback)
-- Run ONLY after taking a database backup and confirming V2_REPEAT_REMINDERS is off.

drop table if exists public.v2_repeat_dispatch_log cascade;
drop table if exists public.v2_reminder_rules cascade;
drop table if exists public.v2_snoozes cascade;
drop table if exists public.v2_payments cascade;
