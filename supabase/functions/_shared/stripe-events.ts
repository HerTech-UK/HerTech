// Stripe v1 snapshot webhooks. The caller owns the API key and the mapping from
// Stripe customer/session/subscription IDs to authenticated HerTech accounts.
// Only "paid" grants access. Uniquely record the invoice or PaymentIntent as
// well as event.id: Checkout and Invoice can report the same purchase.
export type StripeEvent = {
  id: string; type: string; created: number; objectId: string;
};
export type StripePrice = {
  priceId: string; amount: number; mode: 'payment' | 'subscription';
  interval?: 'month' | 'week' | 'year' | 'day'; intervalCount?: number; days?: number;
};
export type StripeOptions = {
  live: boolean; get: (path: string) => Promise<unknown>; prices: Record<string, StripePrice>;
  legacyInvoices?: boolean; // API requests pinned before 2025-03-31.basil
};
export type StripeResult = {
  kind: 'paid' | 'pending' | 'failed' | 'expired' | 'status' | 'reversed';
  customerId: string; sessionId: string | null; subscriptionId: string | null;
  invoiceId: string | null; paymentIntentId: string | null;
  plan: string; amount: number; startsAt: number | null; endsAt: number | null;
  status: string; cancelAtPeriodEnd: boolean;
};

type Obj = Record<string, unknown>;
type Offer = {plan: string; price: StripePrice};
const utf8 = new TextEncoder();
function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('stripe_data_invalid');
}
function object(v: unknown): Obj {
  check(v && typeof v === 'object' && !Array.isArray(v));
  return v as Obj;
}
function id(v: unknown, prefix: string): string {
  const s = typeof v === 'string' ? v : object(v).id;
  check(typeof s === 'string' && s.startsWith(prefix + '_') &&
    /^[A-Za-z0-9_]{3,255}$/.test(s) && s.length > prefix.length + 1);
  return s;
}
function time(n: unknown): number {
  check(typeof n === 'number' && Number.isSafeInteger(n) && n > 0);
  return n;
}
function single(v: unknown): Obj {
  const list = object(v);
  check(list.has_more === false && Array.isArray(list.data) && list.data.length === 1);
  return object(list.data[0]);
}
// Snapshot endpoints can receive events for every product in this account.
// A multi-item order may only be ignored if *all* prices belong elsewhere.
// A mixed cart, missing price, or truncated response is never grantable.
async function checkoutItem(v: unknown, key: string, opts: StripeOptions): Promise<Obj | null> {
  let page = object(v);
  const known = new Set(Object.values(opts.prices).map(p => p.priceId));
  const isSub = key.startsWith('sub_');
  for (let index = 0; index < 10; index++) {
    check(typeof page.has_more === 'boolean' && Array.isArray(page.data) && page.data.length > 0);
    if (index === 0 && !page.has_more && page.data.length === 1) return object(page.data[0]);
    for (const item of page.data) check(!known.has(id(object(item).price,'price')));
    if (!page.has_more) return null;
    const cursor = id(page.data.at(-1),isSub ? 'si' : 'li');
    const path = isSub ? '/v1/subscription_items?subscription=' + key + '&' :
      '/v1/checkout/sessions/' + key + '/line_items?';
    page = object(await opts.get(path + 'limit=100&starting_after=' + cursor));
  }
  throw new Error('stripe_data_invalid');
}
function own(v: unknown, name: string, key: string, opts: StripeOptions): Obj {
  const data = object(v);
  check(data.id === key && data.object === name && data.livemode === opts.live);
  return data;
}

// Verify the byte-exact request before decoding JSON. A rotated signing secret
// can result in multiple v1 entries. Other fields in the header are not trusted.
export async function verifyStripeEvent(
  raw: Uint8Array | ArrayBuffer | string, signature: string | null, secret: string, live: boolean,
): Promise<StripeEvent> {
  try {
    check(signature && signature.length <= 8192 && /^whsec_\S+$/.test(secret));
    const pieces = signature.split(',').map(s => s.trim());
    const timestamps = pieces.filter(s => s.startsWith('t='));
    check(timestamps.length === 1 && timestamps[0] && /^t=\d{1,12}$/.test(timestamps[0]));
    const timestamp = timestamps[0].slice(2);
    check(Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) <= 300);
    const macs = pieces.filter(s => /^v1=[0-9a-fA-F]{64}$/.test(s));
    check(macs.length && macs.length <= 8);
    const body = typeof raw === 'string' ? utf8.encode(raw) :
      raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    check(body.byteLength > 0 && body.byteLength <= 2 * 1024 * 1024);
    const prefix = utf8.encode(timestamp + '.');
    const msg = new Uint8Array(prefix.byteLength + body.byteLength);
    msg.set(prefix); msg.set(body, prefix.byteLength);
    const key = await crypto.subtle.importKey('raw', utf8.encode(secret),
      {name:'HMAC', hash:'SHA-256'}, false, ['verify']);
    const valid = await Promise.all(macs.map(pair => {
      const bytes = Uint8Array.from(pair.slice(3).match(/../g)!, b => parseInt(b,16));
      return crypto.subtle.verify('HMAC', key, bytes, msg);
    }));
    check(valid.includes(true));
    const e = object(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body)));
    check(e.object === 'event' && e.livemode === live && e.account == null && e.context == null);
    const data = object(object(e.data).object);
    check(typeof e.type === 'string' && typeof data.id === 'string');
    return {id:id(e.id,'evt'), type:e.type, created:time(e.created), objectId:data.id};
  } catch {
    throw new Error('invalid_stripe_event');
  }
}

// Endive may truncate fractional invoice quantities in the integer field.
// Check the exact decimal too, while accepting earlier integer-only payloads.
function singleUnit(item: Obj): boolean {
  const decimal = item.quantity_decimal;
  if (decimal == null) return item.quantity === 1;
  return (item.quantity == null || item.quantity === 1) && typeof decimal === 'string' && /^1(?:\.0+)?$/.test(decimal);
}
function offer(item: Obj, opts: StripeOptions): Offer | null {
  const price = object(item.price);
  const priceId = id(price,'price');
  const matches = Object.entries(opts.prices).filter(([,p]) => p.priceId === priceId);
  if (matches.length === 0) return null;
  check(matches.length === 1 && matches[0]);
  const [plan,p] = matches[0];
  check(price.livemode === opts.live && price.currency === 'gbp' && price.unit_amount === p.amount &&
    Number.isSafeInteger(p.amount) && p.amount > 0 && singleUnit(item));
  if (p.mode === 'subscription') {
    const recurring = object(price.recurring);
    check(price.type === 'recurring' && recurring.interval === (p.interval ?? 'month') &&
      recurring.interval_count === (p.intervalCount ?? 1));
  } else {
    check(p.mode === 'payment' && price.type === 'one_time' && !price.recurring);
  }
  return {plan,price:p};
}
function result(o: Offer, customerId: string, sessionId: string | null, status: string): StripeResult {
  return {kind:'pending', customerId, sessionId, subscriptionId:null, invoiceId:null,
    paymentIntentId:null, plan:o.plan, amount:o.price.amount, startsAt:null, endsAt:null,
    status, cancelAtPeriodEnd:false};
}

// A partial refund keeps access. Stripe marks a charge as disputed even after a
// win, so check the current disputes before allowing access on a later refresh.
async function reversal(c: Obj, opts: StripeOptions): Promise<string | null> {
  check(typeof c.refunded === 'boolean' && typeof c.disputed === 'boolean' &&
    typeof c.amount_refunded === 'number' && Number.isSafeInteger(c.amount_refunded));
  if (c.refunded) {
    check(c.amount_refunded === c.amount);
    return 'refunded';
  }
  check(typeof c.amount === 'number' && c.amount_refunded >= 0 && c.amount_refunded < c.amount);
  if (!c.disputed) return null;
  const list = object(await opts.get('/v1/disputes?charge=' + id(c,'ch') + '&limit=100'));
  check(list.has_more === false && Array.isArray(list.data) && list.data.length > 0);
  for (const entry of list.data) {
    const d = own(entry,'dispute',id(entry,'dp'),opts);
    check(id(d.charge,'ch') === c.id && typeof d.status === 'string');
    if (['needs_response','under_review','lost'].includes(d.status)) return 'disputed';
    check(['won','prevented','warning_closed','warning_under_review','warning_needs_response'].includes(d.status));
  }
  return null;
}

// Charge events have no trusted plan or user identity. The ledger must find
// the original receipt by PaymentIntent and cross-check customer and amount.
async function reversalEvent(event: StripeEvent, opts: StripeOptions): Promise<StripeResult | null> {
  let chargeId: string;
  if (event.type === 'charge.refunded') chargeId = id(event.objectId,'ch');
  else {
    const key = id(event.objectId,'dp');
    const d = own(await opts.get('/v1/disputes/' + key),'dispute',key,opts);
    chargeId = id(d.charge,'ch');
  }
  const c = own(await opts.get('/v1/charges/' + chargeId),'charge',chargeId,opts);
  if (!c.customer || !c.payment_intent || c.currency !== 'gbp') return null;
  const status = await reversal(c,opts);
  if (!status) return null;
  check(typeof c.amount === 'number' && Number.isSafeInteger(c.amount) && c.amount > 0);
  return {kind:'reversed', status, paymentIntentId:id(c.payment_intent,'pi'), customerId:id(c.customer,'cus'),
    amount:c.amount, sessionId:null, subscriptionId:null, invoiceId:null, plan:'',
    startsAt:null, endsAt:null, cancelAtPeriodEnd:false};
}

// Do not trust a manually marked invoice. Require settled funds on the correct
// PaymentIntent and link the charge to its original customer.
async function receipt(key: string, r: StripeResult, opts: StripeOptions): Promise<number | null> {
  const pi = own(await opts.get('/v1/payment_intents/' + key + '?expand[]=latest_charge'),
    'payment_intent',key,opts);
  check(pi.status === 'succeeded' && pi.amount === r.amount && pi.amount_received === r.amount &&
    pi.currency === 'gbp' && id(pi.customer,'cus') === r.customerId);
  const c = own(pi.latest_charge, 'charge', id(pi.latest_charge,'ch'), opts);
  check(c.paid === true && c.captured === true && c.status === 'succeeded' &&
    c.amount === r.amount && c.amount_captured === r.amount && c.currency === 'gbp' &&
    id(c.payment_intent,'pi') === key && id(c.customer,'cus') === r.customerId);
  r.paymentIntentId = key;
  const reason = await reversal(c,opts);
  if (reason) { r.status = reason; return null; }
  return time(c.created);
}

function invoiceSubscription(invoice: Obj): string | null {
  // 2025-03-31.basil moved subscription and price links into typed parents.
  if (invoice.parent != null) {
    const parent = object(invoice.parent);
    return parent.type === 'subscription_details' ?
      id(object(parent.subscription_details).subscription,'sub') : null;
  }
  return invoice.subscription ? id(invoice.subscription,'sub') : null;
}
async function loadInvoice(key: string, opts: StripeOptions): Promise<Obj> {
  const url = '/v1/invoices/' + key + (opts.legacyInvoices ? '' : '?expand[]=payments');
  return own(await opts.get(url), 'invoice',key,opts);
}
function invoiceIntent(inv: Obj, r: StripeResult, opts: StripeOptions): string {
  if (inv.payments == null) return id(inv.payment_intent,'pi');
  const list = object(inv.payments);
  check(list.has_more === false && Array.isArray(list.data));
  const paid = list.data.map(object).filter(p => p.status === 'paid');
  const entry = paid[0];
  check(paid.length === 1 && entry && entry.livemode === opts.live && entry.currency === 'gbp' &&
    entry.amount_paid === r.amount && id(entry.invoice,'in') === r.invoiceId);
  const payment = object(entry.payment);
  check(payment.type === 'payment_intent');
  return id(payment.payment_intent,'pi');
}

type Source = {session?: StripeResult; invoice?: Obj; type?: string; refresh?: boolean; unpaid?: boolean};
async function subscription(
  key: string, opts: StripeOptions, source: Source,
): Promise<StripeResult | null> {
  const sub = own(await opts.get('/v1/subscriptions/' + key), 'subscription',key,opts);
  const item = await checkoutItem(sub.items,key,opts);
  const o = item && offer(item,opts);
  if (!item || !o) {
    check(!source.session); // A confirmed HerTech Checkout must reference a matching subscription.
    return null;
  }
  check(o.price.mode === 'subscription' && typeof sub.status === 'string' && sub.currency === 'gbp');
  const customer = id(sub.customer,'cus');
  const r = source.session ?? result(o,customer,null,sub.status);
  check(r.customerId === customer && r.plan === o.plan);
  r.status = sub.status;
  r.subscriptionId = key;
  r.cancelAtPeriodEnd = sub.cancel_at_period_end === true;
  if (source.invoice) check(id(source.invoice.customer,'cus') === customer);

  // A subscription lifecycle event controls state, never creates payment evidence.
  if (!source.session && !source.invoice && !source.refresh) return {...r,kind:'status'};
  if (source.invoice && id(source.invoice,'in') !== id(sub.latest_invoice,'in')) {
    return null; // A delayed or replayed event for an older billing period.
  }
  // A completed Checkout can still be awaiting bank settlement. Bind the
  // verified subscription so later invoice events can find the original order.
  // Never release access on the unpaid Checkout or its asserted event type.
  if (source.unpaid) {
    if (r.invoiceId && r.invoiceId !== id(sub.latest_invoice,'in')) return null;
    if (['canceled','paused'].includes(sub.status) || sub.pause_collection) return {...r,kind:'status'};
    const failed = source.type === 'checkout.session.async_payment_failed' ||
      ['unpaid','past_due','incomplete_expired'].includes(sub.status);
    return {...r,kind:failed ? 'failed':'pending'};
  }
  if (sub.status !== 'active' || sub.pause_collection) {
    if (['canceled','paused'].includes(sub.status) || sub.pause_collection) return {...r,kind:'status'};
    const failed = source.type === 'invoice.payment_failed' ||
      ['unpaid','past_due','incomplete_expired'].includes(sub.status);
    return {...r,kind:failed ? 'failed':'pending'};
  }

  const invoiceId = id(sub.latest_invoice,'in');
  if (r.invoiceId && r.invoiceId !== invoiceId) return null;
  const inv = source.invoice ?? await loadInvoice(invoiceId, opts);
  check(invoiceSubscription(inv) === key && id(inv.customer,'cus') === customer);
  r.invoiceId = invoiceId;
  if (inv.status !== 'paid') {
    return {...r,kind:source.type === 'invoice.payment_failed' ? 'failed':'pending'};
  }
  check((inv.billing_reason === 'subscription_create' || inv.billing_reason === 'subscription_cycle') &&
    inv.collection_method === 'charge_automatically' && inv.currency === 'gbp' &&
    inv.amount_paid === r.amount && inv.amount_due === r.amount &&
    inv.amount_remaining === 0 && inv.total === r.amount);
  const line = single(inv.lines);
  const pricing = line.pricing == null ? null : object(line.pricing);
  if (pricing) check(pricing.type === 'price_details');
  const priceId = id(pricing ? object(pricing.price_details).price : line.price,'price');
  check(priceId === o.price.priceId && singleUnit(line) && line.currency === 'gbp');
  if (line.parent) {
    const parent = object(line.parent);
    const detail = object(parent.subscription_item_details);
    check(parent.type === 'subscription_item_details' && detail.proration === false &&
      id(detail.subscription_item,'si') === id(item,'si'));
  } else {
    check(line.type === 'subscription' && line.proration === false && id(line.subscription_item,'si') === id(item,'si'));
  }
  const period = object(line.period);
  const start = time(period.start), end = time(period.end);
  check(start < end && start === (item.current_period_start ?? sub.current_period_start) &&
    end === (item.current_period_end ?? sub.current_period_end));
  const captured = await receipt(invoiceIntent(inv,r,opts),r,opts);
  if (!captured) return {...r,kind:'reversed'};
  return {...r,kind:'paid',startsAt:start,endsAt:end};
}

export async function readStripeSession(
  sessionId: string, opts: StripeOptions, eventType = '',
): Promise<StripeResult | null> {
  const key = id(sessionId,'cs');
  check(key.startsWith(opts.live ? 'cs_live_' : 'cs_test_'));
  const session = own(await opts.get('/v1/checkout/sessions/' + key + '?expand[]=line_items'),
    'checkout.session',key,opts);
  if (session.mode !== 'subscription' && session.mode !== 'payment') return null;
  const item = await checkoutItem(session.line_items,key,opts);
  if (!item) return null;
  const o = offer(item,opts);
  if (!o) return null;
  check(session.mode === o.price.mode && session.amount_total === o.price.amount &&
    item.amount_total === o.price.amount && item.currency === 'gbp' && session.currency === 'gbp' &&
    typeof session.status === 'string');
  const r = result(o,id(session.customer,'cus'),key,session.status);
  if (session.status === 'expired') return {...r,kind:'expired'};
  if (o.price.mode === 'subscription' && session.status === 'complete') {
    check(session.payment_status === 'paid' || session.payment_status === 'unpaid');
    if (session.invoice) r.invoiceId = id(session.invoice,'in');
    return subscription(id(session.subscription,'sub'),opts,{
      session:r,unpaid:session.payment_status === 'unpaid',type:eventType
    });
  }
  if (session.status !== 'complete' || session.payment_status !== 'paid') {
    return {...r,kind:eventType === 'checkout.session.async_payment_failed' ? 'failed':'pending'};
  }
  const start = await receipt(id(session.payment_intent,'pi'),r,opts);
  if (!start) return {...r,kind:'reversed'};
  const days = o.price.days;
  if (days != null) check(Number.isSafeInteger(days) && days > 0);
  return {...r,kind:'paid',startsAt:start,endsAt:days ? start + days * 86400 : null};
}

export async function readStripeSubscription(key: string, opts: StripeOptions): Promise<StripeResult | null> {
  return subscription(id(key,'sub'),opts,{refresh:true});
}

export async function readStripeEvent(event: StripeEvent, opts: StripeOptions): Promise<StripeResult | null> {
  switch (event.type) {
    case 'charge.refunded':
    case 'charge.dispute.created':
    case 'charge.dispute.closed':
    case 'charge.dispute.funds_withdrawn':
    case 'charge.dispute.funds_reinstated':
      return reversalEvent(event,opts);
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired':
      return readStripeSession(event.objectId,opts,event.type);
    case 'invoice.paid':
    case 'invoice.payment_succeeded':
    case 'invoice.payment_failed': {
      const invoice = await loadInvoice(id(event.objectId,'in'),opts);
      const key = invoiceSubscription(invoice);
      return key ? subscription(key,opts,{invoice,type:event.type}) : null;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
      return subscription(id(event.objectId,'sub'),opts,{});
    default:
      return null;
  }
}
