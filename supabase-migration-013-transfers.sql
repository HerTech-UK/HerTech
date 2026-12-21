-- Invite-only GBP bank transfers. Provision the single destination privately, outside migrations.
-- Apply once in a transaction. No account numbers or example orders belong in this file.
create schema hertech_transfers;
revoke all on schema hertech_transfers from public, anon, authenticated, service_role;
create table hertech_transfers.destination (
  singleton boolean primary key default true check(singleton),
  holder text not null check(length(btrim(holder)) between 1 and 140),
  sort_code text not null check(sort_code ~ '^[0-9]{6}$'),
  account_number text not null check(account_number ~ '^[0-9]{8}$'),
  account_type text not null check(account_type in ('personal','business')),
  version_id uuid not null default gen_random_uuid() unique
);
create table hertech_transfers.requests (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null default ('HT'||upper(left(replace(gen_random_uuid()::text,'-',''),12))),
  member_id uuid not null references public.profiles(id) on delete cascade,
  destination_id uuid not null references hertech_transfers.destination(version_id),
  plan text not null check(plan in ('Monthly','Yearly','Max monthly','Other')),
  amount_pence integer not null check(amount_pence>0),
  starts_on date not null check(isfinite(starts_on)),
  ends_on date not null check(isfinite(ends_on) and ends_on>=starts_on),
  status text not null default 'open' check(status in ('open','sent','paid','cancelled')),
  created_at timestamptz not null default now(),
  issued_by uuid not null,
  sent_at timestamptz,
  closed_by uuid,
  closed_at timestamptz,
  paid_on date,
  check(member_id<>issued_by),
  check((status='paid')=(paid_on is not null)),
  check((status in ('paid','cancelled'))=(closed_at is not null and closed_by is not null))
);
create unique index one_unsettled_request_per_member on hertech_transfers.requests(member_id) where status in ('open','sent');
create index requests_by_member on hertech_transfers.requests(member_id,created_at desc);
alter table hertech_transfers.destination enable row level security;
alter table hertech_transfers.requests enable row level security;
revoke all on all tables in schema hertech_transfers from public, anon, authenticated, service_role;

create function hertech_transfers.active(p_user uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=p_user and p.is_banned is false and u.email_confirmed_at is not null)
$$;

create function hertech_transfers.require_user(p_admin boolean) returns uuid
language plpgsql stable set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if not hertech_transfers.active(actor) or (p_admin and public.is_admin() is not true) then
    raise exception 'Transfer access denied' using errcode='42501';
  end if;
  return actor;
end $$;
revoke all on all functions in schema hertech_transfers from public, anon, authenticated, service_role;

-- Whitelist returned fields. A list response never contains payment credentials.
create view hertech_transfers.summary as
  select id,member_id,reference,plan,amount_pence,starts_on,ends_on,status,created_at,paid_on
  from hertech_transfers.requests;
revoke all on hertech_transfers.summary from public, anon, authenticated, service_role;

create function public.ht_my_transfers() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=hertech_transfers.require_user(false);
begin
  return (select coalesce(jsonb_agg(to_jsonb(r)-'member_id' order by r.created_at desc),'[]'::jsonb)
    from hertech_transfers.summary r where r.member_id=actor
      and (r.status<>'open' or r.ends_on >= (now() at time zone 'Europe/London')::date));
end $$;

create function public.ht_admin_transfers() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform hertech_transfers.require_user(true);
  return (select coalesce(jsonb_agg(to_jsonb(r) order by (r.status='sent') desc,(r.status='open') desc,r.created_at desc),'[]'::jsonb)
    from hertech_transfers.summary r where r.status in ('open','sent') or r.created_at > now()-interval '60 days');
end $$;

create function public.ht_issue_transfer(p_member_id uuid,p_plan text,p_amount_pence integer,p_starts_on date,p_ends_on date)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=hertech_transfers.require_user(true); receipt uuid; payee uuid;
begin
  if actor=p_member_id or not hertech_transfers.active(p_member_id) or
     p_ends_on<(now() at time zone 'Europe/London')::date then
    raise exception 'Check the member and service dates';
  end if;
  select version_id into payee from hertech_transfers.destination where singleton;
  if payee is null then raise exception 'Bank transfer setup is not complete'; end if;
  insert into hertech_transfers.requests(member_id,plan,amount_pence,starts_on,ends_on,issued_by,destination_id)
    values(p_member_id,p_plan,p_amount_pence,p_starts_on,p_ends_on,actor,payee) returning id into receipt;
  return receipt;
end $$;

create function public.ht_transfer_details(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=hertech_transfers.require_user(false); details jsonb;
begin
  select jsonb_build_object('holder',d.holder,'sort_code',d.sort_code,'account_number',d.account_number,
    'account_type',d.account_type,'reference',r.reference,'amount_pence',r.amount_pence)
  into details from hertech_transfers.requests r join hertech_transfers.destination d on d.version_id=r.destination_id
  where r.id=p_id and r.member_id=actor and r.status='open' and r.ends_on >= (now() at time zone 'Europe/London')::date;
  if details is null then raise exception 'Transfer unavailable' using errcode='42501'; end if;
  perform set_config('response.headers','[{"Cache-Control":"private, no-store"}]',true);
  return details;
end $$;

create function public.ht_mark_transfer_sent(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=hertech_transfers.require_user(false);
begin
  update hertech_transfers.requests set status='sent',sent_at=now()
    where id=p_id and member_id=actor and status='open'
      and ends_on >= (now() at time zone 'Europe/London')::date;
  if not found then raise exception 'Transfer unavailable' using errcode='42501'; end if;
end $$;

create function public.ht_cancel_transfer(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=hertech_transfers.require_user(true);
begin
  update hertech_transfers.requests set status='cancelled',closed_by=actor,closed_at=now()
    where id=p_id and status='open' and member_id<>actor;
  if not found then raise exception 'Transfer unavailable'; end if;
end $$;

-- Only a human checking the bank statement can issue this call. Lock before recording.
create function public.ht_reconcile_transfer(p_id uuid,p_reference text,p_amount_pence integer,p_paid_on date)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=hertech_transfers.require_user(true); r hertech_transfers.requests%rowtype;
begin
  select * into r from hertech_transfers.requests where id=p_id and status in ('open','sent') for update;
  if not found or actor=r.member_id or not hertech_transfers.active(r.member_id)
     or upper(btrim(p_reference)) is distinct from r.reference
     or p_amount_pence is distinct from r.amount_pence
     or p_paid_on is null or p_paid_on not between (r.created_at at time zone 'Europe/London')::date and (now() at time zone 'Europe/London')::date
     then raise exception 'Check the statement and payment request'; end if;
  if exists(select 1 from public.memberships where member_id=r.member_id and note=r.reference)
     then raise exception 'Transfer already recorded'; end if;
  insert into public.memberships(member_id,plan,amount_pence,paid_on,starts_on,ends_on,method,note)
    values(r.member_id,r.plan,r.amount_pence,p_paid_on,r.starts_on,r.ends_on,'Bank transfer',r.reference);
  update hertech_transfers.requests set status='paid',paid_on=p_paid_on,closed_by=actor,closed_at=now() where id=r.id;
end $$;

revoke all on function public.ht_my_transfers(),public.ht_admin_transfers(),
  public.ht_issue_transfer(uuid,text,integer,date,date),public.ht_transfer_details(uuid),
  public.ht_mark_transfer_sent(uuid),public.ht_cancel_transfer(uuid),public.ht_reconcile_transfer(uuid,text,integer,date)
  from public, anon, authenticated, service_role;
grant execute on function public.ht_my_transfers(),public.ht_admin_transfers(),
  public.ht_issue_transfer(uuid,text,integer,date,date),public.ht_transfer_details(uuid),
  public.ht_mark_transfer_sent(uuid),public.ht_cancel_transfer(uuid),public.ht_reconcile_transfer(uuid,text,integer,date)
  to authenticated;
notify pgrst, 'reload schema';
