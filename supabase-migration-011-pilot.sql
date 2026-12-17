-- Optional HerTech pilot metrics. Apply once on a staging Supabase project first,
-- after supabase-schema.sql. No dependency on billing, studio storage or AI.
-- Admins can request aggregate counts. No client has direct table access.
-- Local-only tracking requires no schema changes. Deploying never enrols a user.
-- Test opt-in / confirmation / withdrawal using a non-admin test account.
-- The account can call pilot_leave from any signed-in browser. Deleting a
-- profile also deletes all associated pilot events. This is not a billing ledger.

begin;

create table if not exists public.pilot_participants (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  consent_token uuid not null default gen_random_uuid(),
  consent_day date not null default ((now() at time zone 'Europe/London')::date)
);

create table if not exists public.pilot_events (
  event_order bigint generated always as identity primary key,
  member_id uuid not null references public.pilot_participants(member_id) on delete cascade,
  event_day date not null default ((now() at time zone 'Europe/London')::date),
  kind text not null check (kind in ('role','interest')),
  role_token uuid,
  check ((kind='role') = (role_token is not null))
);

create unique index if not exists pilot_role_uniq on public.pilot_events (member_id,role_token) where kind='role';
create unique index if not exists pilot_interest_uniq on public.pilot_events (member_id,event_day) where kind='interest';
create index if not exists pilot_member_day on public.pilot_events (member_id,event_day);
alter table public.pilot_participants enable row level security;
alter table public.pilot_events enable row level security;
revoke all on public.pilot_participants, public.pilot_events from public, anon, authenticated;
revoke all on sequence public.pilot_events_event_order_seq from public, anon, authenticated;

-- Reject delayed requests if the browser has switched to a different account.
create or replace function public.pilot_join(p_member uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  tok uuid;
begin
  if auth.uid() is null or auth.uid() is distinct from p_member or public.is_admin() then
    raise exception 'Access denied' using errcode='42501';
  end if;
  insert into public.pilot_participants (member_id) values (p_member)
    on conflict (member_id) do nothing;
  select consent_token into tok from public.pilot_participants where member_id=p_member;
  return tok;
end;
$$;

create or replace function public.pilot_leave(p_member uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_member then
    raise exception 'Access denied' using errcode='42501';
  end if;
  delete from public.pilot_participants where member_id=p_member;
  return true;
end;
$$;

create or replace function public.pilot_record(p_member uuid, p_token uuid, p_kind text, p_role uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
begin
  if auth.uid() is null or auth.uid() is distinct from p_member or public.is_admin() then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_kind is null or p_kind not in ('role','interest') or
     (p_kind='role') is distinct from (p_role is not null) or
     (p_role is not null and p_role::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') then
    return false;
  end if;
  -- Lock for the duration of the insert. After a withdrawal a stale browser
  -- token will never match, even if the member later re-enrols.
  perform 1 from public.pilot_participants
    where member_id=p_member and consent_token=p_token for update;
  if not found then return false; end if;
  if (select count(*) from public.pilot_events where member_id=p_member and event_day=today) >= 100 then
    return false;
  end if;
  insert into public.pilot_events (member_id,kind,role_token,event_day)
    values (p_member,p_kind,p_role,today) on conflict do nothing;
  return true;
end;
$$;

-- First and next counts are by account, not number of sessions or edits.
-- The denominator closes after seven *complete* UK days after day zero.
-- Count interest after first role only. A feedback click never counts as a sale.
create or replace function public.pilot_admin_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/London')::date;
  result jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Access denied' using errcode='42501';
  end if;
  with cohort as (
    select pp.member_id, min(e.event_day) as day0, min(e.event_order) as first_id, count(e.event_order) as roles
    from public.pilot_participants pp
    join public.profiles p on p.id=pp.member_id and not p.is_admin
    left join public.pilot_events e on e.member_id=pp.member_id and e.kind='role'
    group by pp.member_id
  ), marks as (
    select c.*,
      exists(select 1 from public.pilot_events e where e.member_id=c.member_id
        and e.kind='role' and e.event_day between c.day0+1 and c.day0+7) as did_repeat,
      exists(select 1 from public.pilot_events e where e.member_id=c.member_id
        and e.kind='interest' and e.event_order>c.first_id) as clicked
    from cohort c
  )
  select jsonb_build_object(
    'enrolled',count(*),
    'first_role',count(*) filter(where roles>0),
    'next_role',count(*) filter(where roles>=2),
    'mature',count(*) filter(where day0+7<today),
    'repeat',count(*) filter(where day0+7<today and did_repeat),
    'interest',count(*) filter(where clicked)
  ) into result from marks;
  return result;
end;
$$;

revoke all on function public.pilot_join(uuid), public.pilot_leave(uuid),
  public.pilot_record(uuid,uuid,text,uuid), public.pilot_admin_counts() from public, anon, authenticated;
grant execute on function public.pilot_join(uuid), public.pilot_leave(uuid),
  public.pilot_record(uuid,uuid,text,uuid), public.pilot_admin_counts() to authenticated;

commit;
