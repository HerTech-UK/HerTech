-- After 014. Webhook signing credentials are only decrypted for server requests.
-- Keep the Stripe API credentials in Edge Function Secrets, never in this table.
create table hertech_checkout.settings (
  live boolean primary key,
  settings jsonb not null,
  hook_secret uuid not null unique,
  created_at timestamptz not null default now()
);
alter table hertech_checkout.settings enable row level security;
revoke all on hertech_checkout.settings from public, anon, authenticated, service_role;

create function public.ht_checkout_config(p_live boolean,p_setup jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare current_settings jsonb; secret_id uuid; secret_value text;
begin
  if p_setup is not null then
    perform pg_advisory_xact_lock(hashtext('ht_checkout_config.'||p_live::text));
  end if;
  select settings, hook_secret into current_settings, secret_id
    from hertech_checkout.settings where live=p_live;
  if p_setup is not null then
    if found then raise exception 'Already configured'; end if;
    if coalesce(p_setup->>'signingSecret','') !~ '^whsec_[a-zA-Z0-9_]+$'
      or coalesce(p_setup->>'accountId','') !~ '^acct_[a-zA-Z0-9_]+$'
      or coalesce(p_setup->>'oncePrice','') !~ '^price_[a-zA-Z0-9_]+$'
      or coalesce(p_setup->>'monthlyPrice','') !~ '^price_[a-zA-Z0-9_]+$'
      or coalesce(p_setup->>'portalId','') !~ '^bpc_[a-zA-Z0-9_]+$'
      or coalesce(p_setup->>'hookId','') !~ '^we_[a-zA-Z0-9_]+$'
      or (p_setup->>'monthlyPrice')=(p_setup->>'oncePrice') then raise exception 'Invalid setup'; end if;
    select vault.create_secret(p_setup->>'signingSecret') into secret_id;
    current_settings := p_setup-'signingSecret';
    insert into hertech_checkout.settings(live,settings,hook_secret) values(p_live,current_settings,secret_id);
    return '{"ok":true}'::jsonb;
  end if;
  if current_settings is null then return '{}'::jsonb; end if;
  select decrypted_secret into secret_value from vault.decrypted_secrets where id=secret_id;
  if secret_value is null then raise exception 'Signing credential unavailable'; end if;
  return current_settings || jsonb_build_object('signingSecret',secret_value);
end $$;
revoke all on function public.ht_checkout_config(boolean,jsonb) from public,anon,authenticated;
grant execute on function public.ht_checkout_config(boolean,jsonb) to service_role;
notify pgrst, 'reload schema';
