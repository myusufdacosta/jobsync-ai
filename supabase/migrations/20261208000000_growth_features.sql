-- Tailored CV, re-scores, no-signup previews and the 30-day job hunt pass.

-- ---------------------------------------------------------------------------
-- Tailored CV (Pro): generated once per analysis, written by the server.
-- ---------------------------------------------------------------------------
alter table public.analyses
  add column if not exists tailored_cv jsonb,
  -- Re-scores used for this analysis. The server reserves one with a
  -- compare-and-swap on this count before calling the AI.
  add column if not exists rescore_count int not null default 0;

-- ---------------------------------------------------------------------------
-- Re-scores: the same job scored again against an edited CV.
-- Users read their own; only the server (service role) writes.
-- ---------------------------------------------------------------------------
create table if not exists public.rescores (
  id uuid primary key default gen_random_uuid(),
  analysis_id uuid not null references public.analyses (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  cv_text text not null,
  ats_score int not null,
  score_breakdown jsonb not null,
  missing_keywords jsonb not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists rescores_analysis_created_idx on public.rescores (analysis_id, created_at);

alter table public.rescores enable row level security;
drop policy if exists rescores_select_own on public.rescores;
create policy rescores_select_own on public.rescores for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- No-signup previews: rate limited per hashed IP and per day overall.
-- No policies, so only the service role can touch this table.
-- ---------------------------------------------------------------------------
create table if not exists public.preview_events (
  id uuid primary key default gen_random_uuid(),
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists preview_events_ip_created_idx on public.preview_events (ip_hash, created_at);
create index if not exists preview_events_created_idx on public.preview_events (created_at);

alter table public.preview_events enable row level security;

-- Atomically checks both limits and records one preview. Returns the new
-- event id, or null when a limit is reached.
create or replace function public.claim_preview_slot(p_ip_hash text, p_per_ip int, p_per_day int)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  -- One global lock: previews are low volume and the daily cap is shared.
  perform pg_advisory_xact_lock(hashtext('claim_preview_slot'));

  if (select count(*) from public.preview_events
      where ip_hash = p_ip_hash and created_at > now() - interval '24 hours') >= p_per_ip then
    return null;
  end if;

  if (select count(*) from public.preview_events
      where created_at > now() - interval '24 hours') >= p_per_day then
    return null;
  end if;

  insert into public.preview_events (ip_hash) values (p_ip_hash) returning id into new_id;

  -- Keep the table small.
  delete from public.preview_events where created_at < now() - interval '7 days';

  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Job hunt pass: a once-off payment for 30 days of Pro. Separate from the
-- subscription row so the two never overwrite each other.
-- ---------------------------------------------------------------------------
create table if not exists public.job_passes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  paystack_reference text not null unique,
  amount int not null,
  starts_at timestamptz not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists job_passes_user_expires_idx on public.job_passes (user_id, expires_at desc);

alter table public.job_passes enable row level security;
drop policy if exists job_passes_select_own on public.job_passes;
create policy job_passes_select_own on public.job_passes for select to authenticated using (user_id = auth.uid());

-- Records a paid pass. Safe to call again for the same Paystack reference
-- (webhooks are retried). A new pass starts when the current one ends, so
-- buying early never loses days. Returns the pass's end date.
create or replace function public.record_job_pass(p_user_id uuid, p_reference text, p_amount int, p_days int)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  existing timestamptz;
  start_at timestamptz;
  end_at timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('record_job_pass:' || p_user_id::text));

  select expires_at into existing from public.job_passes where paystack_reference = p_reference;
  if found then
    return existing;
  end if;

  select greatest(now(), coalesce(max(expires_at), now())) into start_at
  from public.job_passes where user_id = p_user_id;

  end_at := start_at + make_interval(days => p_days);

  insert into public.job_passes (user_id, paystack_reference, amount, starts_at, expires_at)
  values (p_user_id, p_reference, p_amount, start_at, end_at);

  return end_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pro = an active subscription OR an unexpired pass.
-- ---------------------------------------------------------------------------
create or replace function public.has_subscription(uid uuid)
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

create or replace function public.pass_until(uid uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select max(expires_at) from public.job_passes where user_id = uid and expires_at > now();
$$;

create or replace function public.is_pro(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_subscription(uid) or public.pass_until(uid) is not null;
$$;

-- Same as before, plus how the user has Pro.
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

  return json_build_object(
    'is_pro', public.is_pro(uid),
    'subscribed', public.has_subscription(uid),
    'pass_until', public.pass_until(uid),
    'used', used,
    'limit', free_limit
  );
end;
$$;

revoke all on function public.has_subscription(uuid) from public, anon, authenticated;
revoke all on function public.pass_until(uuid) from public, anon, authenticated;
revoke all on function public.is_pro(uuid) from public, anon, authenticated;
revoke all on function public.claim_preview_slot(text, int, int) from public, anon, authenticated;
revoke all on function public.record_job_pass(uuid, text, int, int) from public, anon, authenticated;
grant execute on function public.claim_preview_slot(text, int, int) to service_role;
grant execute on function public.record_job_pass(uuid, text, int, int) to service_role;
revoke all on function public.get_usage() from public, anon;
grant execute on function public.get_usage() to authenticated;
