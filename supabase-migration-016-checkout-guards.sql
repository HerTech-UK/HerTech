-- Apply once inside a transaction after 014 and 015. No existing payments
-- or membership dates are rewritten. Keep account *requests* available: the
-- actual deletion must wait for Stripe to confirm expiry or cancellation.
create function hertech_checkout.unsettled(o hertech_checkout.orders)
returns boolean language sql stable set search_path='' as $$
  select o.live and (
    o.state in ('open','pending')
    or (o.state='reserved' and o.created_at>statement_timestamp()-interval '15 minutes')
    or (o.subscription_id is not null and coalesce(o.subscription_status,'') not in ('canceled','incomplete_expired'))
  )
$$;

-- This also covers cascades from auth.users, profiles and checkout customers.
-- A scheduled cancellation is not terminal. Losing the customer link before
-- cancellation prevents the member from managing future debits in the portal.
create function hertech_checkout.protect_delete()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if hertech_checkout.unsettled(old) then
    raise exception 'Resolve the live checkout or cancel the Stripe subscription before deleting this account.'
      using errcode='23503';
  end if;
  return old;
end $$;
create trigger protect_live_order before delete on hertech_checkout.orders
  for each row execute function hertech_checkout.protect_delete();

-- 014 checks the other direction in reserve(). Use the very same transaction
-- lock for a transfer being issued or reconciled, including concurrent requests.
-- Past passes, disjoint prepaid dates and the test ledger do not block transfers.
create function hertech_checkout.protect_transfer()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('hertech.checkout.'||new.member_id::text||'.true',0));
  if exists (
    select 1 from hertech_checkout.orders o where o.member_id=new.member_id and o.live and (
      hertech_checkout.unsettled(o) or exists(
        select 1 from hertech_checkout.receipts r where r.order_id=o.id and r.live and not r.reversed
          and r.starts_on<=new.ends_on and r.ends_on>=new.starts_on
      )
    )
  ) then
    raise exception 'Resolve the live checkout, subscription or overlapping Stripe membership before issuing a transfer.'
      using errcode='23514';
  end if;
  return new;
end $$;
create trigger avoid_double_billing before insert or update of member_id,status,starts_on,ends_on
  on hertech_transfers.requests for each row when (new.status in ('open','paid'))
  execute function hertech_checkout.protect_transfer();
revoke all on function hertech_checkout.unsettled(hertech_checkout.orders),
  hertech_checkout.protect_delete(),hertech_checkout.protect_transfer()
  from public,anon,authenticated,service_role;

-- Same RPC as 014. Only the exclusive-end conversion and reversal handling
-- change. No dynamic source edits or new publicly callable functions.
create or replace function public.ht_checkout(p_action text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  is_live boolean;
  actor uuid;
  admin boolean;
  customer text;
  target text;
  order_row hertech_checkout.orders%rowtype;
  sub_row hertech_checkout.orders%rowtype;
  receipt hertech_checkout.receipts%rowtype;
  paid_until date;
  has_legacy boolean := false;
  has_manual boolean := false;
  blocked boolean;
  event_data jsonb := p_data->'result';
  action_kind text := event_data->>'kind';
  status_name text := event_data->>'status';
  sub text := event_data->>'subscriptionId';
  sess text := event_data->>'sessionId';
  pi text := event_data->>'paymentIntentId';
  inv text := event_data->>'invoiceId';
  cancellation boolean;
  start_sec bigint;
  end_sec bigint;
  first_day date;
  last_day date;
  ledger_id uuid;
  ignored constant jsonb := '{"ok":true,"status":"ignored"}';
  forbidden constant jsonb := '{"error":"forbidden"}';
begin
  if jsonb_typeof(p_data->'live') is distinct from 'boolean' then return forbidden; end if;
  is_live := (p_data->>'live')::boolean;
  if p_action='apply' then
    -- No user-supplied identities or Stripe metadata are used for fulfilment.
    customer := event_data->>'customerId';
    select member_id into actor from hertech_checkout.customers
      where customer_id=customer and live=is_live;
    if actor is null then return ignored; end if;
  else
    actor := (p_data->>'userId')::uuid;
    if actor is null then return forbidden; end if;
  end if;

  -- Covers absent rows too, including concurrent first checkout attempts.
  perform pg_advisory_xact_lock(hashtextextended('hertech.checkout.'||actor::text||'.'||is_live::text,0));
  select p.is_admin into admin from public.profiles p join auth.users u on p.id=u.id
    where p.id=actor and p.is_banned is false and u.email_confirmed_at is not null;
  if (admin is null or (not is_live and not admin)) and
     (is_live and p_action='apply' and action_kind='reversed') is not true then
    return forbidden;
  end if;

  if p_action='customer' then
    target := p_data->>'customerId';
    if target is null or target !~ '^cus_[A-Za-z0-9_]{1,251}$' then return forbidden; end if;
    insert into hertech_checkout.customers(member_id,live,customer_id)
      values(actor,is_live,target) on conflict do nothing;
  end if;
  select customer_id into customer from hertech_checkout.customers where member_id=actor and live=is_live;
  if p_action='customer' then
    if customer is distinct from target then return forbidden; end if;
    return jsonb_build_object('ok',true,'customerId',customer);
  end if;

  if p_action in ('state','reserve','bind') then
    -- An actual Stripe session is released only on verified completion, failure or expiry.
    update hertech_checkout.orders set state='expired'
      where member_id=actor and live=is_live and state='reserved' and session_id is null
        and created_at<=statement_timestamp()-interval '15 minutes';
  end if;
  if p_action in ('state','reserve') then
    select * into order_row from hertech_checkout.orders
      where member_id=actor and live=is_live and state in ('reserved','open','pending');
    select * into sub_row from hertech_checkout.orders
      where member_id=actor and live=is_live and subscription_id is not null
        and subscription_status not in ('canceled','incomplete_expired')
      order by created_at desc limit 1;
    if is_live then
      select max(m.ends_on) filter (where m.starts_on<=current_date),
        coalesce(bool_or(r.intent_id is null or m.starts_on>current_date),false)
        into paid_until,has_legacy
        from public.memberships m left join hertech_checkout.receipts r
          on r.membership_id=m.id and r.live and r.intent_id=m.stripe_ref
        where m.member_id=actor and m.ends_on>=current_date;
      select exists(select 1 from hertech_transfers.requests
        where member_id=actor and status in ('open','sent')) into has_manual;
    else
      select max(r.ends_on) into paid_until from hertech_checkout.receipts r
        join hertech_checkout.orders o on o.id=r.order_id
        where o.member_id=actor and not o.live and not r.live and not r.reversed
          and current_date between r.starts_on and r.ends_on;
    end if;
    blocked := has_manual or has_legacy or sub_row.id is not null;
    if p_action='state' then
      return jsonb_build_object('customerId',customer,'sessionId',order_row.session_id,
        'plan',order_row.plan,'subscriptionId',sub_row.subscription_id,
        'subscriptionStatus',sub_row.subscription_status,'cancelAtPeriodEnd',coalesce(sub_row.cancel_at_end,false),
        'activeUntil',paid_until,'active',paid_until is not null,'admin',admin,'blocked',blocked);
    end if;
    target := p_data->>'plan';
    if target is null or target not in ('pro_30d','pro_monthly') then return forbidden; end if;
    if paid_until is not null then return '{"error":"active"}'; end if;
    if blocked then return '{"error":"blocked"}'; end if;
    if customer is null then return '{"error":"customer"}'; end if;
    if order_row.id is null then
      insert into hertech_checkout.orders(member_id,live,plan)
        values(actor,is_live,target) returning * into order_row;
    elsif order_row.plan<>target then
      return jsonb_build_object('error','busy','sessionId',order_row.session_id);
    end if;
    return jsonb_build_object('orderId',order_row.id,'sessionId',order_row.session_id,'plan',order_row.plan);
  end if;

  if p_action in ('bind','lookup') then
    sess := p_data->>'sessionId';
    if customer is null or sess is null or
        sess !~ (case when is_live then '^cs_live_[A-Za-z0-9_]{1,247}$' else '^cs_test_[A-Za-z0-9_]{1,247}$' end)
      then return forbidden; end if;
    if p_action='lookup' then
      select * into order_row from hertech_checkout.orders where member_id=actor and live=is_live and session_id=sess;
      if not found then return forbidden; end if;
      return jsonb_build_object('plan',order_row.plan,'customerId',customer);
    end if;
    update hertech_checkout.orders set session_id=sess,state='open'
      where id=(p_data->>'orderId')::uuid and member_id=actor and live=is_live and state='reserved' and session_id is null;
    if not found and not exists(select 1 from hertech_checkout.orders
      where id=(p_data->>'orderId')::uuid and member_id=actor and live=is_live and session_id=sess)
      then return forbidden; end if;
    return '{"ok":true}';
  end if;

  if p_action is distinct from 'apply' then return forbidden; end if;
  if customer is null or customer is distinct from (event_data->>'customerId')
    or (event_data->'amount') is distinct from '1999'::jsonb then return ignored; end if;
  if action_kind in ('paid','reversed') and (pi is null or pi !~ '^pi_[A-Za-z0-9_]{1,252}$') then return ignored; end if;

  if action_kind='reversed' then
    if status_name is null or status_name not in ('refunded','disputed') then return ignored; end if;
    -- Neither a checkout-session ID nor an invoice supplied on reversal is proof
    -- of ownership. Select the exact original receipt before touching access.
    insert into hertech_checkout.reversals(member_id,live,intent_id,amount_pence)
      values(actor,is_live,pi,1999) on conflict do nothing;
    update hertech_checkout.receipts r set reversed=true
      from hertech_checkout.orders o
      where o.id=r.order_id and o.member_id=actor and o.live=is_live and r.live=is_live
        and r.intent_id=pi and r.amount_pence=1999 and not r.reversed returning r.* into receipt;
    if found then
      if is_live then
        delete from public.memberships m where m.id=receipt.membership_id and m.member_id=actor
          and m.stripe_ref=pi and m.method='Stripe' and m.amount_pence=receipt.amount_pence;
      end if;
      return '{"ok":true,"status":"failed"}';
    end if;
    -- A bare charge event can precede checkout completion. Never guess which
    -- order to close. Only the server's verified session can bind it below.
    if sess is null or exists(select 1 from hertech_checkout.receipts where live=is_live and intent_id=pi)
      then return ignored; end if;
  end if;

  if sess is not null then
    select * into order_row from hertech_checkout.orders
      where session_id=sess and live=is_live and member_id=actor;
  elsif sub is not null then
    select * into order_row from hertech_checkout.orders
      where subscription_id=sub and live=is_live and member_id=actor;
  end if;
  if order_row.id is null or order_row.plan is distinct from (event_data->>'plan') or
     action_kind is null or action_kind not in ('paid','pending','failed','expired','status','reversed')
     or status_name is null or status_name='' or
     (order_row.subscription_id is not null and order_row.subscription_id is distinct from sub)
     or (sub is not null and (order_row.plan<>'pro_monthly' or sub !~ '^sub_[A-Za-z0-9_]{1,251}$'))
     then return ignored; end if;
  cancellation := (event_data->'cancelAtPeriodEnd') is not distinct from 'true'::jsonb;

  if action_kind='expired' then
    if order_row.state not in ('open','expired') or status_name<>'expired' or sub is not null then return ignored; end if;
    update hertech_checkout.orders set state='expired' where id=order_row.id;
    return '{"ok":true,"status":"expired"}';
  end if;
  if order_row.state='expired' then return ignored; end if;
  if action_kind='paid' then
    if order_row.plan='pro_30d' then
      if status_name<>'complete' or inv is not null or sub is not null then return ignored; end if;
    elsif status_name<>'active' or sub is null or inv is null or inv !~ '^in_[A-Za-z0-9_]{1,252}$' then
      return ignored;
    end if;
    if coalesce(event_data->>'startsAt','') !~ '^[1-9][0-9]{0,10}$' or
       coalesce(event_data->>'endsAt','') !~ '^[1-9][0-9]{0,10}$' then return ignored; end if;
    start_sec := (event_data->>'startsAt')::bigint;
    end_sec := (event_data->>'endsAt')::bigint;
    if (order_row.plan='pro_30d' and end_sec-start_sec<>30*86400)
       or (order_row.plan='pro_monthly' and end_sec-start_sec not between 27*86400 and 32*86400)
       then return ignored; end if;
    -- The existing cv_plan reads inclusive dates. Convert Stripe's exclusive
    -- end exactly once. Do not add time to today's date on a webhook retry.
    first_day := (to_timestamp(start_sec) at time zone 'UTC')::date;
    last_day := (to_timestamp(end_sec-1) at time zone 'UTC')::date;
    if exists(select 1 from hertech_checkout.reversals
      where member_id=actor and live=is_live and intent_id=pi and amount_pence=1999) then
      action_kind := 'reversed';
    end if;
  end if;
  if action_kind='reversed' then
    -- A refund does not cancel a subscription. The verified session resolver
    -- checks an active subscription and invoice before returning this reversal.
    -- Keep the billing link until Stripe confirms cancellation. A dispute win
    -- requires manual review; replaying a prior success never restores access.
    if (order_row.plan='pro_30d' and (inv is not null or sub is not null)) or
       (order_row.plan='pro_monthly' and (sub is null or inv is null or inv !~ '^in_[A-Za-z0-9_]{1,252}$'))
      then return ignored; end if;
    update hertech_checkout.orders set state='failed',
      subscription_id=coalesce(subscription_id,sub),
      subscription_status=case when sub is not null then coalesce(subscription_status,'active') end,
      cancel_at_end=case when sub is not null then cancellation else cancel_at_end end
      where id=order_row.id and state in ('open','pending');
    return ignored;
  end if;
  if action_kind='paid' then
    select * into receipt from hertech_checkout.receipts where live=is_live and intent_id=pi;
    if found then
      if receipt.order_id<>order_row.id or receipt.reversed or receipt.invoice_id is distinct from inv
        or receipt.starts_on<>first_day or receipt.ends_on<>last_day
        or (is_live and not exists(select 1 from public.memberships
          where member_id=actor and id=receipt.membership_id and stripe_ref=pi))
        then return ignored; end if;
      return jsonb_build_object('ok',true,'status',case when current_date between first_day and last_day
        then 'active' else 'ignored' end);
    end if;
    if order_row.plan='pro_30d' and order_row.state='paid' then return ignored; end if;
    if inv is not null and exists(select 1 from hertech_checkout.receipts where live=is_live and invoice_id=inv)
      then return ignored; end if;
    if is_live and exists(select 1 from public.memberships where stripe_ref=pi) then return ignored; end if;
    if is_live then
      insert into public.memberships(member_id,plan,amount_pence,paid_on,starts_on,ends_on,method,note,stripe_ref)
        values(actor,case when order_row.plan='pro_30d' then 'Pro 30 days' else 'Pro monthly' end,
          1999,first_day,first_day,last_day,'Stripe','HerTech Checkout',pi)
        returning id into ledger_id;
    end if;
    insert into hertech_checkout.receipts(live,intent_id,invoice_id,order_id,amount_pence,starts_on,ends_on,membership_id)
      values(is_live,pi,inv,order_row.id,1999,first_day,last_day,ledger_id);
  end if;

  -- Lifecycle/webhook order cannot shorten a paid period. A terminal Stripe
  -- subscription cannot be reactivated by a delayed older event.
  if sub is not null and status_name not in
     ('active','trialing','past_due','unpaid','paused','canceled','incomplete','incomplete_expired') then
    return ignored;
  end if;
  if action_kind='status' and sub is null then return ignored; end if;
  if action_kind='pending' and status_name='open' then
    return jsonb_build_object('ok',true,'status',case when order_row.state='open' then 'open' else 'ignored' end);
  end if;
  update hertech_checkout.orders set
    state=case when action_kind='paid' or state='paid' then 'paid'
      when state='failed' or action_kind='failed' or status_name in ('canceled','incomplete_expired') then 'failed'
      else 'pending' end,
    subscription_id=coalesce(subscription_id,sub),
    subscription_status=case when sub is null or subscription_status in ('canceled','incomplete_expired')
      then subscription_status else status_name end,
    cancel_at_end=case when sub is null or subscription_status in ('canceled','incomplete_expired')
      then cancel_at_end else cancellation end
    where id=order_row.id;
  if action_kind='paid' then
    return jsonb_build_object('ok',true,'status',case when current_date between first_day and last_day
      then 'active' else 'ignored' end);
  end if;
  if action_kind='failed' or status_name in ('canceled','incomplete_expired') then return '{"ok":true,"status":"failed"}'; end if;
  return '{"ok":true,"status":"pending"}';
end $$;

revoke all on function public.ht_checkout(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.ht_checkout(text,jsonb) to service_role;
notify pgrst, 'reload schema';
