-- Optional private Studio snapshot. Run after the profiles table is created.
-- This is independent of the talent pool and has no client-side admin read policy.
begin;
create table if not exists public.studio_backups (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object'
    and snapshot ? 'format' and snapshot->>'format' = 'hertech-studio-2'
    and snapshot ? 'current' and jsonb_typeof(snapshot->'current') = 'object'
    and snapshot ? 'others' and jsonb_typeof(snapshot->'others') = 'array'
    and jsonb_array_length(snapshot->'others') <= 9
    and octet_length(snapshot::text) <= 12582912
  ),
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.studio_backups enable row level security;
alter table public.studio_backups force row level security;
revoke all on public.studio_backups from public,anon,authenticated;
grant select,delete on public.studio_backups to authenticated;
grant insert(member_id,snapshot),update(snapshot) on public.studio_backups to authenticated;
drop policy if exists studio_backups_self on public.studio_backups;
create policy studio_backups_self on public.studio_backups for all to authenticated
  using (member_id = (select auth.uid()))
  with check (member_id = (select auth.uid()));
create or replace function public.studio_backup_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
revoke execute on function public.studio_backup_stamp() from public, anon, authenticated;
drop trigger if exists studio_backup_stamp on public.studio_backups;
create trigger studio_backup_stamp before update on public.studio_backups
  for each row execute function public.studio_backup_stamp();
commit;
