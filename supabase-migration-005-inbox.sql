-- HerTech: personal forwarding address for automatic application tracking
-- Each member gets jobs-<12 hex>@hertech.uk. Mail sent there is read by the inbound-email server function.
-- Run once in the Supabase SQL editor, after supabase-migration-004-job-pipeline.sql. Safe to re-run.

alter table public.career_profiles add column if not exists inbox_token text unique check (inbox_token ~ '^jobs-[a-f0-9]{12}$');
alter table public.career_profiles add column if not exists inbox_code text check (char_length(inbox_code) <= 500);
alter table public.career_profiles add column if not exists inbox_code_at timestamptz;
alter table public.career_profiles add column if not exists inbox_last_at timestamptz;

-- Returns the caller's forwarding address token, creating it on first use.
create or replace function public.inbox_address() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  if auth.uid() is null then raise exception 'login'; end if;
  insert into public.career_profiles (member_id) values (auth.uid()) on conflict (member_id) do nothing;
  select inbox_token into t from public.career_profiles where member_id = auth.uid();
  if t is null then
    loop
      t := 'jobs-' || encode(gen_random_bytes(6), 'hex');
      begin
        update public.career_profiles set inbox_token = t where member_id = auth.uid();
        exit;
      exception when unique_violation then null; -- try another token
      end;
    end loop;
  end if;
  return t;
end $$;
revoke execute on function public.inbox_address() from public, anon;
grant execute on function public.inbox_address() to authenticated;
