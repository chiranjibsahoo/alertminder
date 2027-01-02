-- AlertMinder V2 Phase 4 Additive Migration (DOWN)
-- Removes only Phase 4 v2_ tables. Leaves Classic tables and Phase 3 tables completely untouched.

drop table if exists public.v2_record_files;
drop table if exists public.v2_upi_links;
drop table if exists public.v2_budgets;
drop table if exists public.v2_notes;
drop table if exists public.v2_preferences;
