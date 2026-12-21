'use strict';
// Run with Node 22.18+ or Node 24+. All data and Stripe responses are synthetic.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');
const {verifyStripeEvent, readStripeEvent, readStripeSession, readStripeSubscription} =
  require('../supabase/functions/_shared/stripe-events.ts');

const localSecret='whsec_fixture_signing_key';
const now=Math.floor(Date.now()/1000);
const signed=(text,t=now)=>{
  const mac=createHmac('sha256',localSecret).update(t+'.').update(text).digest('hex');
  return 't='+t+',v1='+mac;
};
const event=(type,objectId)=>({id:'evt_ABC',type,objectId,created:now-7200});
function snapshot(extra={}){
  return Buffer.from(JSON.stringify({
    id:'evt_ABC',object:'event',type:'checkout.session.completed',livemode:false,created:now-7200,
    data:{object:{id:'cs_test_Session',object:'checkout.session',metadata:{user:'山',tier:'max'}}},
    ...extra
  },null,2));
}
test('authenticates exact UTF-8 bytes, multiple signatures and legitimate redelivery of an older event',async()=>{
  const bytes=snapshot();
  const header='v1='+'1'.repeat(64)+', '+signed(bytes)+',payload=ignored';
  const expected=event('checkout.session.completed','cs_test_Session');
  for(const b of [bytes,bytes.toString(),Uint8Array.from(bytes).buffer]){
    assert.deepEqual(await verifyStripeEvent(b,header,localSecret,false),expected);
  }
});
test('rejects missing, stale, future, malformed, spoofed, wrong-mode and connected-account events',async()=>{
  const bytes=snapshot();
  const h=signed(bytes);
  for(const header of [null,'',h.replace('v1=','v0='),signed(bytes,now-310),signed(bytes,now+340),
      h+',t='+now,'t='+now+',payload='+h.split('v1=')[1],signed(bytes).slice(0,-1)]){
    await assert.rejects(verifyStripeEvent(bytes,header,localSecret,false),/invalid_stripe_event/);
  }
  for(const invalid of [JSON.stringify(JSON.parse(bytes)),Buffer.from('no'),snapshot({livemode:true}),
      snapshot({context:'acct_other'}),snapshot({account:'acct_other'}),snapshot({id:'not_event'})]){
    const header=typeof invalid==='string'?h:signed(invalid);
    await assert.rejects(verifyStripeEvent(invalid,header,localSecret,false),/invalid_stripe_event/);
  }
  await assert.rejects(verifyStripeEvent(bytes,h,'whsec_wrong',false),/invalid_stripe_event/);
  await assert.rejects(verifyStripeEvent(bytes,h,localSecret,true),/invalid_stripe_event/);
});

const checkout='/v1/checkout/sessions/cs_test_Session?expand[]=line_items';
const sub='/v1/subscriptions/sub_Month';
const inv='/v1/invoices/in_Current';
const pay='/v1/payment_intents/pi_Current?expand[]=latest_charge';
const ch='/v1/charges/ch_Current';
const d='/v1/disputes/dp_Current';
const dl='/v1/disputes?charge=ch_Current&limit=100';
const customer='cus_Team',piId='pi_Current',sid='cs_test_Session';
const list=(...data)=>({object:'list',has_more:false,data});
function fixture(subscription=false,legacy=false){
  const prices={
    single:{priceId:'price_Fixed',amount:1200,mode:'payment',days:30},
    monthly:{priceId:'price_Recurring',amount:1500,mode:'subscription',interval:'month',intervalCount:1}
  };
  const p=prices[subscription?'monthly':'single'];
  const base={livemode:false,currency:'gbp'};
  const price={...base,id:p.priceId,object:'price',unit_amount:p.amount,type:subscription?'recurring':'one_time',
    recurring:subscription?{interval:'month',interval_count:1}:null};
  const line={quantity:1,amount_total:p.amount,price,currency:'gbp'};
  const session={...base,id:sid,object:'checkout.session',customer,mode:p.mode,
    line_items:list(line),status:'complete',payment_status:'paid',amount_total:p.amount,
    payment_intent:subscription?null:piId,subscription:subscription?'sub_Month':null,
    invoice:subscription?'in_Current':null,metadata:{tier:'wrong'}};
  const c={...base,id:'ch_Current',object:'charge',payment_intent:piId,customer,created:now-2000,amount:p.amount,
    amount_captured:p.amount,amount_refunded:0,captured:true,paid:true,status:'succeeded',refunded:false,disputed:false};
  const pi={...base,id:piId,object:'payment_intent',status:'succeeded',amount:p.amount,
    amount_received:p.amount,customer,latest_charge:c};
  const period={start:now-2700,end:now+2560000};
  const item={id:'si_One',quantity:1,price:structuredClone(price)};
  const s={...base,object:'subscription',id:'sub_Month',customer,status:'active',cancel_at_period_end:false,
    latest_invoice:'in_Current',items:list(item)};
  Object.assign(legacy?s:item,{current_period_start:period.start,current_period_end:period.end});
  const invoiceLine={currency:'gbp',quantity:1,period};
  const i={...base,id:'in_Current',object:'invoice',customer,billing_reason:'subscription_cycle',
    collection_method:'charge_automatically',status:'paid',lines:list(invoiceLine),
    total:p.amount,amount_remaining:0,amount_paid:p.amount,amount_due:p.amount};
  if(legacy) {
    i.subscription=s.id;i.payment_intent=piId;
    Object.assign(invoiceLine,{price,type:'subscription',proration:false,subscription_item:item.id});
  }else{
    i.parent={type:'subscription_details',subscription_details:{subscription:s.id}};
    i.payments=list({...base,status:'paid',payment:{type:'payment_intent',payment_intent:piId},
      amount_paid:p.amount,invoice:i.id});
    invoiceLine.parent={type:'subscription_item_details',subscription_item_details:{subscription_item:item.id,proration:false}};
    invoiceLine.pricing={type:'price_details',price_details:{price:price.id}};
  }
  const dispute={...base,object:'dispute',id:'dp_Current',charge:c.id,status:'under_review'};
  const endpoints={[checkout]:session,[sub]:s,[legacy?inv:inv+'?expand[]=payments']:i,[pay]:pi,
    [ch]:c,[d]:dispute,[dl]:list(dispute)};
  const gets=[];
  const opts={live:false,prices,legacyInvoices:legacy,async get(path){
    gets.push(path);
    assert(Object.hasOwn(endpoints,path),'Unexpected Stripe read '+path);
    return structuredClone(endpoints[path]);
  }};
  return {gets,opts,endpoints,c,pi,s,i,session,item,invoiceLine,dispute,period};
}
test('Endive invoices use exact decimal quantities and ignore metadata overrides',async()=>{
  const f=fixture(true);
  f.i.parent.subscription_details.metadata={plan:'max',tier:'max',amount:'1'};
  f.i.metadata=null;
  f.invoiceLine.quantity_decimal='1.00000';
  const r=await readStripeSession(sid,f.opts);
  assert.equal(r.kind,'paid');
  assert.equal(r.plan,'monthly');
  for(const value of ['1.0000001','1.20','0.9999','1e0',true,{},'']){
    f.invoiceLine.quantity_decimal=value;
    await assert.rejects(readStripeSession(sid,f.opts),/stripe_data_invalid/);
  }
});
test('one-time payment can be verified server-side without a webhook; the period is stable on replay',async()=>{
  const f=fixture();
  const r=await readStripeSession(sid,f.opts);
  assert.deepEqual(f.gets,[checkout,pay]);
  assert.deepEqual(r,{kind:'paid',status:'complete',customerId:customer,sessionId:sid,
    subscriptionId:null,invoiceId:null,paymentIntentId:piId,plan:'single',amount:1200,
    startsAt:f.c.created,endsAt:f.c.created+30*86400,cancelAtPeriodEnd:false});
  const again=await readStripeEvent(event('checkout.session.completed',sid),f.opts);
  assert.deepEqual(again,r);
});
test('asynchronous bank payments remain pending until API verification succeeds',async()=>{
  const f=fixture();
  f.session.payment_status='unpaid';
  for(const [phase,kind] of [['completed','pending'],['async_payment_succeeded','pending'],['async_payment_failed','failed']]){
    const r=await readStripeEvent(event('checkout.session.'+phase,sid),f.opts);
    assert.equal(r.kind,kind);assert.equal(r.endsAt,null);
  }
  assert(!f.gets.includes(pay));
  f.session.payment_status='paid';
  for(const phase of ['async_payment_succeeded','async_payment_failed']){
    assert.equal((await readStripeEvent(event('checkout.session.'+phase,sid),f.opts)).kind,'paid');
  }
});
test('a completed unpaid subscription binds to a verified customer and plan without activating access',async()=>{
  const f=fixture(true);
  f.session.payment_status='unpaid';
  for(const [phase,kind] of [['completed','pending'],['async_payment_succeeded','pending'],['async_payment_failed','failed']]){
    const r=await readStripeEvent(event('checkout.session.'+phase,sid),f.opts);
    assert.equal(r.kind,kind);
    assert.equal(r.customerId,customer);
    assert.equal(r.subscriptionId,f.s.id);
    assert.equal(r.sessionId,sid);
    assert.equal(r.invoiceId,f.i.id);
    assert.equal(r.plan,'monthly');
    assert.equal(r.status,'active');
    assert.equal(r.endsAt,null);
    assert.equal(r.paymentIntentId,null);
  }
  assert(!f.gets.includes(pay));
  f.session.invoice=null;
  f.s.status='incomplete';
  assert.equal((await readStripeSession(sid,f.opts)).kind,'pending');
  f.s.status='unpaid';
  assert.equal((await readStripeSession(sid,f.opts)).kind,'failed');
  f.s.status='canceled';
  assert.equal((await readStripeSession(sid,f.opts)).kind,'status');
  f.s.status='active';
  const settled=await readStripeEvent(event('invoice.paid',f.i.id),f.opts);
  assert.equal(settled.kind,'paid');
  assert.equal(settled.subscriptionId,f.s.id);
  assert.equal(settled.paymentIntentId,piId);
  f.session.payment_status='paid';
  assert.equal((await readStripeEvent(event('checkout.session.async_payment_failed',sid),f.opts)).kind,'paid');
});
test('unpaid Checkout cannot bind another customer, an unrelated product, or an unverified subscription',async()=>{
  for(const change of [
    f=>f.s.customer='cus_Different',f=>f.s.livemode=true,f=>f.s.currency='eur',
    f=>f.item.price.id='price_Unrelated',f=>f.item.quantity=2,f=>f.session.subscription=null,
    f=>f.session.payment_status='no_payment_required'
  ]){
    const f=fixture(true);
    f.session.payment_status='unpaid';
    change(f);
    await assert.rejects(readStripeSession(sid,f.opts),/stripe_data_invalid/);
    assert(!f.gets.includes(pay));
  }
});
test('account-wide multi-item webhooks ignore other products but reject carts mixed with a HerTech price',async()=>{
  for(const type of ['checkout.session.completed','customer.subscription.updated','invoice.paid']){
    const f=fixture(true);
    const items=type.startsWith('checkout')?f.session.line_items:f.s.items;
    const key=type.startsWith('checkout')?sid:type.startsWith('invoice')?f.i.id:f.s.id;
    const foreign={price:{id:'price_Other'}};
    const own=items.data[0];
    items.data=[foreign,{price:{id:'price_Elsewhere'}}];
    assert.equal(await readStripeEvent(event(type,key),f.opts),null);
    for(const cart of [[foreign,own],[own,foreign],[foreign,{price:null}]]){
      items.data=cart;
      await assert.rejects(readStripeEvent(event(type,key),f.opts),/stripe_data_invalid/);
    }
    assert(!f.gets.includes(pay));
  }
});
test('a truncated foreign cart is only ignored after checking its remaining prices',async()=>{
  for(const subscription of [true,false]){
    const f=fixture(subscription);
    const items=subscription?f.s.items:f.session.line_items;
    const own=items.data[0];
    const foreign={id:subscription?'si_Last':'li_Last',price:{id:'price_Foreign'}};
    items.data=[foreign];items.has_more=true;
    const page=subscription?'/v1/subscription_items?subscription=sub_Month&limit=100&starting_after=si_Last':
      '/v1/checkout/sessions/cs_test_Session/line_items?limit=100&starting_after=li_Last';
    const read=()=>subscription?readStripeSubscription(f.s.id,f.opts):readStripeSession(sid,f.opts);
    f.endpoints[page]=list({price:{id:'price_NotHerTech'}});
    assert.equal(await read(),null);
    assert.ok(f.gets.includes(page));
    for(const last of [list(own),list(),{data:[foreign]}]){
      f.endpoints[page]=last;
      await assert.rejects(read(),/stripe_data_invalid/);
    }
    assert(!f.gets.includes(pay));
  }
});
test('expired or open sessions and unsupported events never grant access',async()=>{
  const f=fixture();
  assert.equal(await readStripeEvent(event('customer.updated',customer),f.opts),null);
  assert.equal(f.gets.length,0);
  f.session.status='open';assert.equal((await readStripeSession(sid,f.opts)).kind,'pending');
  f.session.status='expired';assert.equal((await readStripeSession(sid,f.opts)).kind,'expired');
  assert(!f.gets.includes(pay));
});
test('metadata and unrecognised prices cannot select a plan; malformed objects are rejected',async()=>{
  const unknown=fixture();unknown.session.line_items.data[0].price.id='price_Unknown';
  assert.equal(await readStripeSession(sid,unknown.opts),null);
  for(const change of [
    f=>f.session.id='cs_test_Another',f=>f.session.livemode=true,f=>f.session.customer='cus_Wrong',
    f=>f.session.amount_total--,f=>f.session.currency='usd',f=>f.session.line_items.has_more=true,
    f=>f.session.line_items.data[0].quantity=2, f=>f.session.line_items.data[0].price.unit_amount--,
    f=>f.session.line_items.data[0].price.livemode=true,
    f=>f.pi.amount_received--,f=>f.pi.status='processing',f=>f.c.status='failed',
    f=>f.c.captured=false,f=>f.c.customer='cus_Other',f=>f.c.payment_intent='pi_Unrelated',
    f=>f.opts.prices.extra={...f.opts.prices.single}
  ]){
    const f=fixture();change(f);
    await assert.rejects(readStripeSession(sid,f.opts),/stripe_data_invalid/);
  }
  const f=fixture();await assert.rejects(readStripeSession('cs_test_invalid/path',f.opts));
  assert.equal(f.gets.length,0);
});

for (const legacy of [true,false]) test('subscription fulfilment and renewal use one verified invoice and paid period ('+
    (legacy?'pre-Basil':'Basil')+')',async()=>{
  const f=fixture(true,legacy);
  f.s.cancel_at_period_end=true;
  const expected={kind:'paid',status:'active',customerId:customer,sessionId:sid,subscriptionId:f.s.id,
    invoiceId:f.i.id,paymentIntentId:piId,plan:'monthly',amount:1500,
    startsAt:f.period.start,endsAt:f.period.end,cancelAtPeriodEnd:true};
  assert.deepEqual(await readStripeSession(sid,f.opts),expected);
  const renewal={...expected,sessionId:null};
  for(const phase of ['invoice.paid','invoice.payment_succeeded','invoice.payment_failed']){
    assert.deepEqual(await readStripeEvent(event(phase,f.i.id),f.opts),renewal);
  }
  assert.deepEqual(await readStripeSubscription(f.s.id,f.opts),renewal);
  f.s.latest_invoice='in_Next';
  assert.equal(await readStripeEvent(event('invoice.paid',f.i.id),f.opts),null);
  assert.equal(await readStripeSession(sid,f.opts),null);
});
test('a lifecycle event is state only; a cancellation schedule preserves an existing paid period',async()=>{
  const f=fixture(true);
  f.s.cancel_at_period_end=true;
  let r=await readStripeEvent(event('customer.subscription.updated',f.s.id),f.opts);
  assert.equal(r.kind,'status');assert.equal(r.status,'active');assert(r.cancelAtPeriodEnd);
  f.s.status='canceled';r=await readStripeEvent(event('customer.subscription.deleted',f.s.id),f.opts);
  assert.equal(r.kind,'status');assert.equal(r.status,'canceled');
  assert.equal((await readStripeEvent(event('invoice.paid',f.i.id),f.opts)).kind,'status');
  assert(!f.gets.includes(pay));
});
test('past due, inactive, unpaid, paused and failed renewals do not add access',async()=>{
  const f=fixture(true);
  for(const status of ['past_due','incomplete','trialing','unpaid','paused','incomplete_expired']){
    f.s.status=status;
    const r=await readStripeEvent(event('invoice.paid',f.i.id),f.opts);
    assert.notEqual(r.kind,'paid');assert.equal(r.endsAt,null);
  }
  f.s.status='active';f.i.status='open';
  assert.equal((await readStripeEvent(event('invoice.payment_failed',f.i.id),f.opts)).kind,'failed');
  f.i.status='paid';f.s.pause_collection={behavior:'void'};
  assert.notEqual((await readStripeSubscription(f.s.id,f.opts)).kind,'paid');
  assert(!f.gets.includes(pay));
});
test('cannot grant from customer credit, manual invoice, mismatched invoice, proration or wrong price',async()=>{
  const standalone=fixture(true);standalone.i.parent=null;
  assert.equal(await readStripeEvent(event('invoice.paid',standalone.i.id),standalone.opts),null);
  for(const change of [
    f=>f.i.customer='cus_Different',f=>f.s.customer='cus_Other',f=>f.s.livemode=true,
    f=>f.item.price.recurring.interval='year',f=>f.item.current_period_end+=86400,
    f=>f.i.livemode=true,f=>f.i.amount_paid=0,f=>f.i.amount_remaining=10,
    f=>f.i.total--,f=>f.i.currency='eur',f=>f.i.billing_reason='manual',
    f=>f.i.payments.has_more=true,f=>f.i.payments.data[0].amount_paid--,
    f=>f.i.payments.data[0].payment.type='payment_record',f=>f.i.payments.data=[],
    f=>f.i.lines.data.push(f.invoiceLine),f=>f.invoiceLine.pricing.price_details.price='price_Other',
    f=>f.invoiceLine.parent.subscription_item_details.proration=true,
    f=>f.invoiceLine.parent.subscription_item_details.subscription_item='si_other'
  ]){
    const f=fixture(true);change(f);
    await assert.rejects(readStripeEvent(event('invoice.paid',f.i.id),f.opts),/stripe_data_invalid/);
  }
});
test('partial refunds preserve access, full refunds reverse only the associated PaymentIntent',async()=>{
  const f=fixture(true);
  const refund=event('charge.refunded',f.c.id);
  f.c.amount_refunded=1;
  assert.equal(await readStripeEvent(refund,f.opts),null);
  assert.equal((await readStripeSubscription(f.s.id,f.opts)).kind,'paid');
  f.c.amount_refunded=f.c.amount;f.c.refunded=true;
  for(const r of [await readStripeEvent(refund,f.opts),await readStripeSession(sid,f.opts)]){
    assert.equal(r.kind,'reversed');assert.equal(r.status,'refunded');
    assert.equal(r.paymentIntentId,piId);assert.equal(r.customerId,customer);assert.equal(r.amount,1500);
    assert.equal(r.endsAt,null);
  }
});
test('disputes are checked against current status; a won case can be re-verified',async()=>{
  const f=fixture();
  f.c.disputed=true;
  const dispute=event('charge.dispute.created',f.dispute.id);
  for(const status of ['under_review','lost','needs_response']){
    f.dispute.status=status;
    const r=await readStripeEvent(dispute,f.opts);
    assert.equal(r.kind,'reversed');assert.equal(r.status,'disputed');assert.equal(r.paymentIntentId,piId);
    assert.equal((await readStripeSession(sid,f.opts)).kind,'reversed');
  }
  f.dispute.status='won';
  assert.equal(await readStripeEvent(dispute,f.opts),null);
  assert.equal((await readStripeSession(sid,f.opts)).kind,'paid');
});
