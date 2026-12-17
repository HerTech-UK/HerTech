-- Authenticated requests only. The team must verify and process a request
-- separately. This interface does not remove content or an auth.users row.
begin;
create table if not exists public.ht_account_requests(
  member_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  handled_at timestamptz
);
alter table public.ht_account_requests enable row level security;
revoke all on table public.ht_account_requests from public, anon, authenticated;

create or replace function public.ht_deletion_request(operation text, target uuid default null)
returns table(member_id uuid,requested_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare uid uuid:=auth.uid();
begin
  if uid is null then raise exception 'unauthenticated'; end if;
  if operation = 'request' and target is null then
    insert into public.ht_account_requests as entry(member_id) values (uid)
    on conflict on constraint ht_account_requests_pkey do update
      set requested_at = now(), handled_at = null where entry.handled_at is not null;
    return query select q.member_id, q.requested_at from public.ht_account_requests q where q.member_id=uid;
  elsif public.is_admin() and operation in ('list','resolve') then
    if operation='resolve' and target is not null then
      update public.ht_account_requests q set handled_at=now() where q.member_id=target and q.handled_at is null;
    end if;
    return query select q.member_id,q.requested_at from public.ht_account_requests q where q.handled_at is null order by q.requested_at;
  else raise exception 'not allowed';
  end if;
end;
$$;
revoke all on function public.ht_deletion_request(text,uuid) from public,anon;
grant execute on function public.ht_deletion_request(text,uuid) to authenticated;
commit;
