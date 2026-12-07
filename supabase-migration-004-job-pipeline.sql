-- HerTech: job pipeline (saved CV, saved jobs, batch tailoring, read a job from its link)
-- Run once in the Supabase SQL editor, after supabase-migration-003-applications.sql. Safe to re-run.

-- ───────────── Career profile: the member's base CV, saved once ─────────────
create table if not exists public.career_profiles (
  member_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  cv_text text not null default '' check (char_length(cv_text) <= 20000),
  updated_at timestamptz not null default now()
);
drop trigger if exists career_profiles_touch on public.career_profiles;
create trigger career_profiles_touch before update on public.career_profiles for each row execute function public.touch_updated_at();
alter table public.career_profiles enable row level security;
drop policy if exists "own career profile" on public.career_profiles;
create policy "own career profile" on public.career_profiles for all to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());
revoke all on public.career_profiles from anon, authenticated;
grant select, delete on public.career_profiles to authenticated;
grant insert (cv_text), update (cv_text) on public.career_profiles to authenticated;

-- ───────────── Applications: a "saved" stage before applying, and the job advert ─────────────
alter table public.applications drop constraint if exists applications_status_check;
alter table public.applications add constraint applications_status_check
  check (status in ('saved','applied','interview','offer','rejected','withdrawn'));
alter table public.applications add column if not exists ad text check (char_length(ad) <= 8000);
grant insert (ad), update (ad, cv_review_id) on public.applications to authenticated;

-- ───────────── Daily limit for "read a job from its link" ─────────────
-- Written only by the job-from-url server function (service role). Members can't see it.
create table if not exists public.url_reads (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists url_reads_member_idx on public.url_reads (member_id, created_at desc);
alter table public.url_reads enable row level security;
revoke all on public.url_reads from anon, authenticated;
