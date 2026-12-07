-- HerTech: AI job applications (#jobs page)
-- Run once in the Supabase SQL editor, after supabase-schema.sql and supabase-migration-002.sql. Safe to re-run.
-- Each member's application list is private: only she can see or change her own rows.

-- ───────────── Applications ─────────────
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid() references public.profiles on delete cascade,
  company text not null check (char_length(company) between 1 and 120),
  role text not null default '' check (char_length(role) <= 160),
  url text check (url is null or (url ~* '^https?://[^\s]+$' and char_length(url) <= 500)),
  status text not null default 'applied' check (status in ('applied','interview','offer','rejected','withdrawn')),
  applied_on date not null default current_date,
  notes text check (char_length(notes) <= 2000),
  source text not null default 'manual' check (source in ('hertech','manual','email')),
  -- id of the cv_reviews row holding the tailored CV, if there is one (kept as text so it matches whatever type cv_reviews.id uses)
  cv_review_id text check (char_length(cv_review_id) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists applications_member_idx on public.applications (member_id, applied_on desc);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists applications_touch on public.applications;
create trigger applications_touch before update on public.applications for each row execute function public.touch_updated_at();

alter table public.applications enable row level security;
drop policy if exists "read own applications" on public.applications;
create policy "read own applications" on public.applications for select to authenticated using (member_id = auth.uid());
drop policy if exists "add own applications" on public.applications;
create policy "add own applications" on public.applications for insert to authenticated with check (member_id = auth.uid());
drop policy if exists "edit own applications" on public.applications;
create policy "edit own applications" on public.applications for update to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());
drop policy if exists "delete own applications" on public.applications;
create policy "delete own applications" on public.applications for delete to authenticated using (member_id = auth.uid());

revoke all on public.applications from anon, authenticated;
grant select, delete on public.applications to authenticated;
grant insert (company, role, url, status, applied_on, notes, source, cv_review_id) on public.applications to authenticated;
grant update (company, role, url, status, applied_on, notes) on public.applications to authenticated;

-- ───────────── Daily limit for "read a confirmation email with AI" ─────────────
-- Written only by the application-from-email server function (service role). Members can't see it.
create table if not exists public.email_reads (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists email_reads_member_idx on public.email_reads (member_id, created_at desc);
alter table public.email_reads enable row level security;
revoke all on public.email_reads from anon, authenticated;
