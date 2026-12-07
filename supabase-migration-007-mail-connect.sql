-- HerTech: "Connect Gmail / Outlook" for automatic application tracking
-- A member signs in with Google or Microsoft once; the mail-sync server function then checks her inbox
-- every 15 minutes for job emails and updates her application list. Emails are never stored.
-- Run once in the Supabase SQL editor, after supabase-migration-006-service-role-grants.sql. Safe to re-run.

create table if not exists public.mail_connections (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles on delete cascade,
  provider text not null check (provider in ('gmail','outlook')),
  email text check (char_length(email) <= 320),
  refresh_token text not null,            -- encrypted with MAIL_TOKEN_KEY; never readable by members
  synced_until timestamptz,               -- newest email already looked at
  last_sync_at timestamptz,
  last_error text check (char_length(last_error) <= 300),
  found_count int not null default 0,     -- job emails found so far
  created_at timestamptz not null default now(),
  unique (member_id, provider)
);

alter table public.mail_connections enable row level security;
drop policy if exists "read own mail connections" on public.mail_connections;
create policy "read own mail connections" on public.mail_connections for select to authenticated using (member_id = auth.uid());
drop policy if exists "remove own mail connections" on public.mail_connections;
create policy "remove own mail connections" on public.mail_connections for delete to authenticated using (member_id = auth.uid());
revoke all on public.mail_connections from anon, authenticated;
grant select (id, provider, email, synced_until, last_sync_at, last_error, found_count, created_at) on public.mail_connections to authenticated;
grant delete on public.mail_connections to authenticated;

-- One-time values that tie a sign-in with Google or Microsoft back to the member who started it.
create table if not exists public.mail_oauth_states (
  state text primary key,
  member_id uuid not null references public.profiles on delete cascade,
  provider text not null check (provider in ('gmail','outlook')),
  created_at timestamptz not null default now()
);
alter table public.mail_oauth_states enable row level security;
revoke all on public.mail_oauth_states from anon, authenticated;

grant select, insert, update, delete on public.mail_connections, public.mail_oauth_states to service_role;

-- Check every connected inbox every 15 minutes.
-- Before running this part, store the same random secret in the mail-sync function's MAIL_SYNC_SECRET,
-- and the project's legacy anon key (Settings → API keys → Legacy) so the call passes JWT verification:
--   select vault.create_secret('<the secret>', 'mail_sync_secret');
--   select vault.create_secret('<anon key>', 'anon_jwt');
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('mail-sync') where exists (select 1 from cron.job where jobname = 'mail-sync');
select cron.schedule('mail-sync', '*/15 * * * *', $$
  select net.http_post(
    url := 'https://lpnfipdrxmdolqlsvkos.supabase.co/functions/v1/mail-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'anon_jwt'),
      'x-sync-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'mail_sync_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 140000)
$$);
