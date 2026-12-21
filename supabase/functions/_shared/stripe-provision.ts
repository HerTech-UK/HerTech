// One-time merchant setup. Use a per-account REST client pinned to
// 2026-12-16.endive. Keep its API key and the returned endpoint secret server-side.
// This module never changes account settings, existing products, or endpoints.
type Fields = Record<string,string>;
type Item = Record<string,any>;
type Options = {
  live:boolean;
  embedded:boolean;
  url:string;
  get:(path:string)=>Promise<any>;
  post:(path:string,fields:Fields,idempotencyKey:string)=>Promise<any>;
};

const RECEIVER = 'https://lpnfipdrxmdolqlsvkos.supabase.co/functions/v1/checkout-events';
const VERSION = '2026-12-16.endive';
const OWNER = 'hertech_uk_pro_checkout_v1';
const DOMAIN = 'hertech.uk';
const RETURN = 'https://hertech.uk/#membership';
const PRICES = '/v1/prices';
const PORTAL = '/v1/billing_portal/configurations';
const DOMAINS = '/v1/payment_method_domains';
const HOOKS = '/v1/webhook_endpoints';
const TAG = {'metadata[hertech_owner]':OWNER};
const ONCE = 'hertech_uk_pro_gbp_1999_30days_v1';
const MONTHLY = 'hertech_uk_pro_gbp_1999_monthly_v1';
const EVENTS = [
  'checkout.session.completed','checkout.session.expired',
  'checkout.session.async_payment_succeeded','checkout.session.async_payment_failed',
  'invoice.paid','invoice.payment_succeeded','invoice.payment_failed',
  'customer.subscription.created','customer.subscription.updated','customer.subscription.deleted',
  'customer.subscription.paused','customer.subscription.resumed',
  'charge.refunded','charge.dispute.created','charge.dispute.closed',
  'charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated'
];

function requireValue(ok: unknown, code:string): asserts ok {
  if (!ok) throw new Error(code);
}
function owned(row: Item): boolean {
  return row.metadata?.hertech_owner === OWNER;
}
function id(item: Item, prefix: string): string {
  const key = item?.id;
  requireValue(typeof key === 'string' && key.startsWith(prefix + '_') && key.length > prefix.length + 1 &&
    /^[A-Za-z0-9_]+$/.test(key),
    'invalid_stripe_resource');
  return key;
}

// Inspect every page before deciding a resource is absent. Invalid lists must
// never prompt creation of a duplicate.
async function list(opts: Options, path: string, query = ''): Promise<Item[]> {
  const rows: Item[] = [];
  let cursor = '';
  for (let i=0;i<50;i++) {
    const page = await opts.get(path+'?limit=100'+query+cursor);
    requireValue(page?.object === 'list' && Array.isArray(page.data) &&
      typeof page.has_more === 'boolean', 'invalid_stripe_list');
    for (const row of page.data) {
      requireValue(row?.livemode === opts.live, 'stripe_mode_mismatch');
      rows.push(row);
    }
    if (!page.has_more) return rows;
    const last = page.data.at(-1)?.id;
    requireValue(typeof last === 'string' && /^[A-Za-z0-9_]+$/.test(last),'invalid_stripe_cursor');
    cursor = '&starting_after='+last;
  }
  throw new Error('stripe_list_limit');
}

function one(rows: Item[], match: (row:Item)=>boolean): Item | undefined {
  const found = rows.filter(match);
  requireValue(found.length <= 1,'ambiguous_stripe_resource');
  return found[0];
}
function priceId(row: Item, lookup:string, live:boolean): string {
  const monthly = lookup === MONTHLY;
  const recurring = row.recurring;
  requireValue(row.object === 'price' && owned(row) && row.livemode === live &&
    row.active === true && row.lookup_key === lookup && row.currency === 'gbp' &&
    row.unit_amount === 1999 && (row.unit_amount_decimal == null || /^1999(?:\.0+)?$/.test(row.unit_amount_decimal)) &&
    row.billing_scheme === 'per_unit' && !row.transform_quantity &&
    row.product?.object === 'product' && owned(row.product) && row.product.livemode === live &&
    row.product.active === true && (monthly ?
      row.type === 'recurring' && recurring?.interval === 'month' &&
        recurring.interval_count === 1 && recurring.usage_type === 'licensed' :
      row.type === 'one_time' && recurring == null), 'price_conflict');
  return id(row,'price');
}
function priceFields(lookup:string): Fields {
  const monthly = lookup === MONTHLY;
  const fields: Fields = {
    ...TAG, currency:'gbp', unit_amount:'1999', lookup_key:lookup, 'expand[0]':'product',
    'product_data[name]': monthly ? 'HerTech Pro - monthly membership' : 'HerTech Pro - 30 days',
    'product_data[metadata][hertech_owner]':OWNER,
  };
  if (monthly) {
    fields['recurring[interval]']='month';
    fields['recurring[interval_count]']='1';
    fields['recurring[usage_type]']='licensed';
  }
  return fields;
}
function portalId(row:Item,live:boolean):string {
  const f = row.features;
  requireValue(row.object === 'billing_portal.configuration' && owned(row) && row.active === true &&
    row.livemode === live && row.default_return_url === RETURN &&
    f?.invoice_history?.enabled === true && f.payment_method_update?.enabled === true &&
    f.subscription_cancel?.enabled === true && f.subscription_cancel.mode === 'at_period_end' &&
    f.subscription_update?.enabled === false && f.customer_update?.enabled === false, 'portal_conflict');
  return id(row,'bpc');
}
const portalFields: Fields = {
  ...TAG, default_return_url:RETURN, 'business_profile[headline]':'Manage your HerTech Pro membership',
  'features[invoice_history][enabled]':'true','features[payment_method_update][enabled]':'true',
  'features[subscription_cancel][enabled]':'true','features[subscription_cancel][mode]':'at_period_end',
  'features[subscription_update][enabled]':'false','features[customer_update][enabled]':'false',
};

export function endpoint(row:Item, live:boolean):string {
  requireValue(row.object === 'webhook_endpoint' && owned(row) && row.url === RECEIVER &&
    row.status === 'enabled' && row.api_version === VERSION && row.livemode === live &&
    Array.isArray(row.enabled_events) && row.enabled_events.length === EVENTS.length &&
    EVENTS.every(event => row.enabled_events.includes(event)), 'webhook_conflict');
  return id(row,'we');
}
async function bankAvailable(opts:Options,account:Item):Promise<boolean> {
  if (account.country !== 'GB' || account.capabilities?.pay_by_bank_payments !== 'active') return false;
  // An optional capability can be activated at the account level but disabled
  // in payment settings. Never change the merchant's existing preferences.
  try {
    const rows = await list(opts,'/v1/payment_method_configurations');
    const config = one(rows,row=>row.active === true && row.is_default === true && !row.parent && !row.application);
    const bank = config?.pay_by_bank;
    return bank?.available === true && bank.display_preference?.value === 'on';
  } catch {
    return false;
  }
}

export async function provision(opts:Options) {
  requireValue(opts.url === RECEIVER && typeof opts.live === 'boolean' &&
    typeof opts.embedded === 'boolean', 'invalid_setup_target');
  const account = await opts.get('/v1/account');
  requireValue(account?.object === 'account','invalid_stripe_account');
  const accountId = id(account,'acct');
  requireValue(account.country === 'GB','uk_account_required');
  if (opts.live) {
    requireValue(account.charges_enabled === true && account.payouts_enabled === true &&
      account.capabilities?.card_payments === 'active','account_not_ready');
  }
  const prefix = [OWNER,accountId,opts.live?'live':'test'].join(':') + ':';
  const post = (path:string,fields:Fields,name:string) => opts.post(path,{...fields},prefix+name);
  const filter = '&lookup_keys[0]='+ONCE+'&lookup_keys[1]='+MONTHLY+'&expand[0]=data.product';
  const [hooks,prices,portals,domains,bank] = await Promise.all([
    list(opts,HOOKS), list(opts,PRICES,filter), list(opts,PORTAL),
    opts.embedded ? list(opts,DOMAINS,'&domain_name='+DOMAIN) : Promise.resolve([]),
    bankAvailable(opts,account),
  ]);
  const hook = one(hooks,row=>row.url === RECEIVER);
  if (hook) {
    endpoint(hook,opts.live);
    // Stripe retains v1 idempotency results for at least 24 h. Beyond that
    // window use the stored signing secret, never register a second endpoint.
    const age = Math.floor(Date.now()/1000) - hook.created;
    requireValue(Number.isSafeInteger(hook.created) && age >= -300 && age < 23*3600,'webhook_secret_required');
  }
  const once = one(prices,row=>row.lookup_key === ONCE);
  const monthly = one(prices,row=>row.lookup_key === MONTHLY);
  const portal = one(portals,owned);
  const domainRow = one(domains,row=>row.domain_name === DOMAIN);
  // Validate all existing records before creating any catalog entries.
  const existingOnce = once && priceId(once,ONCE,opts.live);
  const existingMonthly = monthly && priceId(monthly,MONTHLY,opts.live);
  const existingPortal = portal && portalId(portal,opts.live);
  const oncePrice = existingOnce ?? priceId(await post(PRICES,priceFields(ONCE),'once'),ONCE,opts.live);
  const monthlyPrice = existingMonthly ?? priceId(await post(PRICES,priceFields(MONTHLY),'monthly'),MONTHLY,opts.live);
  const portalKey = existingPortal ?? portalId(await post(PORTAL,portalFields,'portal'),opts.live);

  let domain = false;
  if (opts.embedded) {
    const registered = domainRow ?? await post(DOMAINS,{domain_name:DOMAIN},'domain');
    requireValue(registered?.object === 'payment_method_domain' && registered.livemode === opts.live &&
      registered.domain_name === DOMAIN,'domain_mismatch');
    domain = registered.enabled === true;
  }
  // Keep key, event ordering and fields identical across retry attempts. Only
  // the create response includes the signing secret.
  const fields:Fields = {...TAG,url:RECEIVER,connect:'false',api_version:VERSION,
    description:'HerTech Pro membership checkout'};
  EVENTS.forEach((name,i)=>{ fields['enabled_events['+i+']']=name; });
  const created = await post(HOOKS,fields,'endpoint');
  const hookId = endpoint(created,opts.live);
  requireValue(!hook || hook.id === hookId,'webhook_conflict');
  requireValue(typeof created.secret === 'string' && /^whsec_\S+$/.test(created.secret),'webhook_secret_required');
  const signingSecret:string = created.secret;
  return {accountId,oncePrice,monthlyPrice,portalId:portalKey,hookId,signingSecret,domain,bank};
}
