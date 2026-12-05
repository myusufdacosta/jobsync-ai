-- Richer analyses, application tracking, cover letter tools and interview prep.
-- Additive only: existing rows keep working (the app falls back to the old
-- optimized_cv text when result is null).

alter table public.analyses
  add column if not exists job_title text,
  add column if not exists company text,
  -- Structured analysis: score breakdown, strengths, bullet rewrites,
  -- keyword placements. Shape is defined in src/lib/analysis.ts.
  add column if not exists result jsonb,
  add column if not exists status text not null default 'saved',
  add column if not exists interview_prep jsonb,
  add column if not exists cover_letter_regenerations int not null default 0,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'analyses_status_check'
  ) then
    alter table public.analyses
      add constraint analyses_status_check
      check (status in ('saved', 'applied', 'interviewing', 'offer', 'rejected'));
  end if;
end $$;

create index if not exists analyses_user_created_idx
  on public.analyses (user_id, created_at desc);

-- Users may change only the application status and their own edits to the
-- cover letter. Everything else (score, AI output, counters) is written by
-- the server. Column-level grants enforce that; the policy limits rows.
revoke update on public.analyses from authenticated;
grant update (status, cover_letter, updated_at) on public.analyses to authenticated;

drop policy if exists analyses_update_own on public.analyses;
create policy analyses_update_own on public.analyses
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
