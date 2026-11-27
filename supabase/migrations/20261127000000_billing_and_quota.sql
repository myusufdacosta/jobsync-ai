-- Billing + quota hardening.
--
-- 1. Row Level Security: users can read their own billing state but never
--    write it. Only the Paystack webhook (service role, bypasses RLS) does.
-- 2. Usage is tracked in its own append-only table, so deleting analyses
--    no longer resets the monthly quota.
-- 3. claim_analysis_slot() checks and records usage atomically under a
--    per-user lock, so parallel requests can't all pass the free-tier check.
-- 4. is_pro() honours the paid-through date, so a cancelled subscription
--    keeps Pro until current_period_end.
--
-- WARNING: this drops every existing policy on cvs, analyses and
-- subscriptions and recreates them. Review before running.

-- ---------------------------------------------------------------------------
-- Usage ledger
-- ---------------------------------------------------------------------------
create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists usage_events_user_created_idx
  on public.usage_events (user_id, created_at);

-- Backfill this month's usage from existing analyses so nobody gets a fresh quota.
insert into public.usage_events (user_id, created_at)
select a.user_id, a.created_at
from public.analyses a
where a.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
  and not exists (select 1 from public.usage_events u where u.user_id = a.user_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.cvs enable row level security;
alter table public.analyses enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_events enable row level security;

do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public'
      and tablename in ('cvs', 'analyses', 'subscriptions', 'usage_events')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- CVs: full control over your own rows.
create policy cvs_select_own on public.cvs for select to authenticated using (user_id = auth.uid());
create policy cvs_insert_own on public.cvs for insert to authenticated with check (user_id = auth.uid());
create policy cvs_update_own on public.cvs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy cvs_delete_own on public.cvs for delete to authenticated using (user_id = auth.uid());

-- Analyses: read/insert/delete your own. Quota no longer depends on this table.
create policy analyses_select_own on public.analyses for select to authenticated using (user_id = auth.uid());
create policy analyses_insert_own on public.analyses for insert to authenticated with check (user_id = auth.uid());
create policy analyses_delete_own on public.analyses for delete to authenticated using (user_id = auth.uid());

-- Subscriptions: read-only for the owner. No insert/update/delete policies.
create policy subscriptions_select_own on public.subscriptions for select to authenticated using (user_id = auth.uid());

-- Usage: read-only for the owner. Writes go through claim_analysis_slot()
-- (security definer) and refunds through the service role.
create policy usage_events_select_own on public.usage_events for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------
create or replace function public.is_pro(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = uid
      and s.plan = 'pro'
      and (
        s.status = 'active'
        or (s.status in ('non_renewing', 'cancelled') and s.current_period_end > now())
      )
  );
$$;

-- Read-only usage summary for the dashboard.
create or replace function public.get_usage()
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  free_limit constant int := 3;
  used int;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  select count(*) into used from public.usage_events
  where user_id = uid
    and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';

  return json_build_object('is_pro', public.is_pro(uid), 'used', used, 'limit', free_limit);
end;
$$;

-- Atomically check the quota and record one use. Returns usage_id when
-- allowed so the caller can refund it if the analysis fails.
create or replace function public.claim_analysis_slot()
returns json
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  free_limit constant int := 3;
  pro boolean;
  used int;
  new_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  -- Serialise claims per user for the rest of this transaction.
  perform pg_advisory_xact_lock(hashtext('claim_analysis_slot:' || uid::text));

  pro := public.is_pro(uid);

  select count(*) into used from public.usage_events
  where user_id = uid
    and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';

  if not pro and used >= free_limit then
    return json_build_object('allowed', false, 'is_pro', false, 'used', used, 'limit', free_limit, 'usage_id', null);
  end if;

  insert into public.usage_events (user_id) values (uid) returning id into new_id;

  return json_build_object('allowed', true, 'is_pro', pro, 'used', used + 1, 'limit', free_limit, 'usage_id', new_id);
end;
$$;

revoke all on function public.is_pro(uuid) from public, anon, authenticated;
revoke all on function public.get_usage() from public, anon;
revoke all on function public.claim_analysis_slot() from public, anon;
grant execute on function public.get_usage() to authenticated;
grant execute on function public.claim_analysis_slot() to authenticated;
