-- HerTech: job recommendations from the member's CV, limited to licensed visa sponsors
-- Used by the job-recommend server function. Run once in the Supabase SQL editor,
-- after supabase-migration-007-mail-connect.sql. Safe to re-run.

-- Company names as they appear on job sites and on the Home Office register differ in suffixes and punctuation.
create or replace function public.norm_org(n text) returns text language sql immutable parallel safe as $$
  select regexp_replace(
           regexp_replace(lower(coalesce(n, '')), '\m(the|ltd|limited|plc|llp|lp|inc|uk|u\.k\.|group|holdings|co|company|services)\M', ' ', 'g'),
           '[^a-z0-9]+', '', 'g')
$$;
create index if not exists sponsors_norm_idx on public.sponsors (public.norm_org(name));

-- For each employer name, the matching licensed sponsor (if any).
create or replace function public.sponsor_match(names text[])
returns table (input text, sponsor text, city text, rating text)
language sql stable security definer set search_path = public as $$
  select distinct on (x.input) x.input, s.name, s.city, s.rating
  from (select unnest(names) as input) x
  join public.sponsors s on public.norm_org(s.name) = public.norm_org(x.input)
  where length(public.norm_org(x.input)) >= 3
  order by x.input, s.rating
$$;
revoke execute on function public.sponsor_match(text[]) from public, anon, authenticated;
grant execute on function public.sponsor_match(text[]) to service_role;

-- One row per recommendation run, for the daily limit.
create table if not exists public.job_rec_runs (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists job_rec_runs_member_idx on public.job_rec_runs (member_id, created_at desc);
alter table public.job_rec_runs enable row level security;
revoke all on public.job_rec_runs from anon, authenticated;
grant select, insert, delete on public.job_rec_runs to service_role;
grant usage, select on all sequences in schema public to service_role;
