'use strict';
// Node 22.18+/24+. Run the real Edge handlers and Stripe adapter in process.
// Every network call is intercepted. No .env, database, Stripe or card is used.
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');
const serve=[],originalDeno=globalThis.Deno;
let env={};
globalThis.Deno={env:{get:key=>env[key]},serve:fn=>serve.push(fn)};
const {handle:checkout}=require('../supabase/functions/self-checkout/index.ts');
const {handle:events}=require('../supabase/functions/checkout-events/index.ts');
const {apiVersion}=require('../supabase/functions/_shared/checkout-gateway.ts');
after(()=>{if(originalDeno===undefined)delete globalThis.Deno;else globalThis.Deno=originalDeno;});

const project='https://lpnfipdrxmdolqlsvkos.supabase.co';
const frontend='https://hertech.uk';
const receiver=project+'/functions/v1/checkout-events';
const userId='00000000-0000-4000-8000-000000000090';
const orderId='00000000-0000-4000-8000-000000000080';
const customer='cus_TestMember';
const eventsRequired=[
  'checkout.session.completed','checkout.session.expired',
  'checkout.session.async_payment_succeeded','checkout.session.async_payment_failed',
  'invoice.paid','invoice.payment_succeeded','invoice.payment_failed',
  'customer.subscription.created','customer.subscription.updated','customer.subscription.deleted',
  'customer.subscription.paused','customer.subscription.resumed',
  'charge.refunded','charge.dispute.created','charge.dispute.closed',
  'charge.dispute.funds_withdrawn','charge.dispute.funds_reinstated'
];
const start={action:'start',plan:'pro_30d'};
const list=item=>({data:[item],has_more:false});
function fixture(t,{live=true,monthly=false}={}){
  const mode=live?'live':'test';
  const sid='cs_'+mode+'_FakeSession',plan=monthly?'pro_monthly':'pro_30d';
  env={SUPABASE_URL:project,SUPABASE_ANON_KEY:'synthetic-public',SUPABASE_SERVICE_ROLE_KEY:'synthetic-service',
    HT_STRIPE_MODE:mode,HT_STRIPE_KEY:['sk',mode,'SYNTHETIC'].join('_'),HT_STRIPE_PUBLISHABLE_KEY:['pk',mode,'SYNTHETIC'].join('_')};
  const calls=[],db=[],unexpected=[];
  const owner={id:userId,email:'member@example.invalid',email_confirmed_at:'2026-01-01',is_anonymous:false};
  const cfg={accountId:'acct_Fake',oncePrice:'price_Pass',monthlyPrice:'price_Month',hookId:'we_Fake',
    portalId:'bpc_Fake',signingSecret:'whsec_test_fixture',domain:false,bank:false};
  const state={admin:!live,active:false,blocked:false,activeUntil:null,sessionId:null,plan:null,customerId:customer};
  const merchant={id:cfg.accountId,object:'account',country:'GB',charges_enabled:true,payouts_enabled:true,
    capabilities:{card_payments:'active'}};
  const hook={id:cfg.hookId,object:'webhook_endpoint',livemode:live,url:receiver,status:'enabled',
    api_version:apiVersion,enabled_events:[...eventsRequired],metadata:{hertech_owner:'hertech_uk_pro_checkout_v1'}};
  const price={id:monthly?cfg.monthlyPrice:cfg.oncePrice,object:'price',livemode:live,currency:'gbp',unit_amount:1999,
    type:monthly?'recurring':'one_time',recurring:monthly?{interval:'month',interval_count:1}:null};
  const session={id:sid,livemode:live,customer,object:'checkout.session',currency:'gbp',amount_total:1999,
    mode:monthly?'subscription':'payment',status:'open',payment_status:'unpaid',
    url:'https://checkout.stripe.com/c/pay/'+sid+'#fixture',payment_intent:'pi_Fake',
    line_items:list({quantity:1,price,currency:'gbp',amount_total:1999})};
  const charge={object:'charge',id:'ch_Fake',livemode:live,created:1750000000,customer,payment_intent:'pi_Fake',
    amount:1999,currency:'gbp',captured:true,amount_captured:1999,amount_refunded:0,paid:true,status:'succeeded',
    refunded:false,disputed:false};
  const intent={id:charge.payment_intent,object:'payment_intent',livemode:live,customer,status:'succeeded',
    currency:'gbp',amount:1999,amount_received:1999,latest_charge:charge};
  const portal={id:'bps_Fake',object:'billing_portal.session',livemode:live,url:'https://billing.stripe.com/p/session/Fake'};
  const reserve={orderId,plan,sessionId:null};
  const methods={
    state:()=>state,
    customer:data=>({ok:true,customerId:data.customerId}),
    lookup:()=>({customerId:customer,plan}),
    reserve:()=>reserve,bind:()=>({ok:true}),
    apply:({result})=>{
      if(result.kind==='paid')Object.assign(state,{active:true,activeUntil:'2026-12-31'});
      return {ok:true,status:result.kind==='paid'?'active':result.kind};
    }
  };
  const paths={
    '/v1/account':merchant,
    ['/v1/webhook_endpoints/'+hook.id]:hook,
    '/v1/customers':{id:customer,livemode:live,object:'customer'},
    '/v1/checkout/sessions':session,
    ['/v1/checkout/sessions/'+sid]:session,
    ['/v1/checkout/sessions/'+sid+'?expand[]=line_items']:session,
    ['/v1/checkout/sessions/'+sid+'/expire']:()=>Object.assign(session,{status:'expired'}),
    '/v1/payment_intents/pi_Fake?expand[]=latest_charge':intent,
    '/v1/charges/ch_Fake':charge,
    '/v1/billing_portal/sessions':portal
  };
  const f={env,calls,db,owner,cfg,state,merchant,hook,session,price,intent,charge,portal,paths,methods,reserve,plan,sid};
  // A 503 must be a deliberate test outcome, never an unnoticed mock routing error.
  t.after(()=>assert.deepEqual(unexpected,[]));
  t.mock.method(globalThis,'fetch',async (input,init={})=>{
    const url=new URL(input),path=url.pathname+url.search;
    const headers=new Headers(init.headers),method=init.method||'GET';
    const body=init.body instanceof URLSearchParams?Object.fromEntries(init.body):init.body?JSON.parse(init.body):null;
    const call={path,method,headers,body,redirect:init.redirect};calls.push(call);
    let response;
    if(url.origin===project){
      if(path==='/auth/v1/user')response=f.owner;
      else if(path==='/rest/v1/rpc/ht_checkout_config'){
        if(body.p_live!==live||body.p_setup!==null)unexpected.push('unexpected configuration access');
        response=f.cfg;
      }else if(path==='/rest/v1/rpc/ht_checkout'&&Object.hasOwn(methods,body.p_action)){
        const data=body.p_data;db.push({action:body.p_action,...data});
        if(data.live!==live)unexpected.push('wrong ledger mode');
        response=methods[body.p_action](data);
      }
    }else if(url.origin==='https://api.stripe.com'&&Object.hasOwn(paths,path)){
      const item=paths[path];response=typeof item==='function'?item():item;
    }
    if(response===undefined){unexpected.push(method+' '+path);throw Error('Unexpected request');}
    return response instanceof Response?response:Response.json(response);
  });
  f.stripe=()=>calls.filter(c=>c.path.startsWith('/v1/'));
  f.call=async(payload,expected=200,headers={},method='POST')=>{
    const req=new Request(project+'/functions/v1/self-checkout',{method,headers:{
      origin:frontend,authorization:'Bearer fake.member.jwt','content-type':'application/json',...headers},
      body:method==='POST'?(typeof payload==='string'?payload:JSON.stringify(payload)):undefined});
    const response=await checkout(req);
    assert.equal(response.status,expected);
    if(method==='OPTIONS')return response;
    assert.equal(response.headers.get('cache-control'),'no-store');
    const text=await response.text();
    for(const forbidden of ['synthetic-service','whsec_test_fixture','fake.member.jwt','secret-error-detail',env.HT_STRIPE_KEY]){
      if(forbidden)assert(!text.includes(forbidden),'Sensitive field leaked into response');
    }
    return JSON.parse(text);
  };
  f.event=async({type='checkout.session.completed',id=sid,mode=live,signature,method='POST',length}={})=>{
    const now=Math.floor(Date.now()/1000);
    const body=JSON.stringify({object:'event',id:'evt_Fake',type,livemode:mode,created:now,
      data:{object:{id,amount_total:1,customer:'cus_Other',metadata:{userId:'other'}}}});
    const mac=createHmac('sha256',cfg.signingSecret).update(now+'.'+body).digest('hex');
    const headers={'stripe-signature':signature??('t='+now+',v1='+mac)};
    if(length)headers['content-length']=String(length);
    const res=await events(new Request(receiver,{method,headers,body:method==='POST'?body:undefined}));
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.equal(await res.text(),'');
    return res.status;
  };
  return f;
}

test('Deno handlers register and refuse cross-origin, invalid method, malformed or oversized input before API calls',async t=>{
  assert.deepEqual(serve,[checkout,events]);
  const f=fixture(t);
  const preflight=await f.call(null,200,{},'OPTIONS');
  assert.equal(preflight.headers.get('access-control-allow-origin'),frontend);
  await f.call(null,405,{},'GET');
  await f.call(start,403,{origin:'https://untrusted.invalid'});
  for(const raw of ['{','null','[]','123','"text"','x'.repeat(1501)])await f.call(raw,400);
  await f.call(start,401,{authorization:''});
  await f.call(start,401,{authorization:'Token invalid'});
  assert.equal(f.calls.length,0);
});
test('only a confirmed Supabase member may query the catalogue, even with a supplied user ID',async t=>{
  const f=fixture(t);
  for(const user of [{...f.owner,email_confirmed_at:null},{...f.owner,is_anonymous:true},
    {...f.owner,id:null},{...f.owner,email:null},Response.json({},{status:401})]){
    f.owner=user;
    await f.call({action:'catalog',userId,admin:true},401);
  }
  assert(f.calls.every(c=>c.path==='/auth/v1/user'&&c.headers.get('authorization')==='Bearer fake.member.jwt'));
  assert.equal(f.db.length,0);
});
test('off, missing credentials, forbidden accounts and test non-admin all fail closed',async t=>{
  const f=fixture(t);
  const original=f.env.HT_STRIPE_KEY;
  for(const mode of ['off','arbitrary','test']){
    f.env.HT_STRIPE_MODE=mode;
    assert.equal((await f.call({action:'catalog'})).mode,'off');
    await f.call(start,403);
  }
  f.env.HT_STRIPE_MODE='live';f.env.HT_STRIPE_KEY='';
  f.env.STRIPE_SECRET_KEY=original;
  await f.call(start,403);
  assert.equal(f.db.length,0);
  f.env.HT_STRIPE_KEY=original;
  f.methods.state=()=>({error:'forbidden'});
  await f.call(start,403);
  assert.equal(f.stripe().length,0);
});
test('test mode is limited to admins and never mixed with live checkout',async t=>{
  const f=fixture(t,{live:false});
  f.state.admin=false;
  assert.equal((await f.call({action:'catalog'})).mode,'off');
  await f.call(start,403);
  f.state.admin=true;
  assert.equal((await f.call({action:'catalog'})).mode,'test');
  await f.call({action:'provision'},403);
  assert.equal((await f.call(start)).mode,'test');
  assert(f.db.every(c=>!c.live));
  f.session.livemode=true;
  await f.call(start,503);
});
test('new Supabase server keys stay on internal RPC requests and never replace the member JWT',async t=>{
  const f=fixture(t);
  const serverKey=['sb','secret','FAKE'].join('_');
  delete f.env.SUPABASE_SERVICE_ROLE_KEY;
  f.env.SUPABASE_SECRET_KEYS=JSON.stringify({default:serverKey});
  const result=await f.call({action:'catalog'});
  assert(!JSON.stringify(result).includes(serverKey));
  assert.equal(f.calls[0].headers.get('authorization'),'Bearer fake.member.jwt');
  assert.equal(f.calls[0].headers.get('apikey'),f.env.SUPABASE_ANON_KEY);
  for(const call of f.calls.slice(1)){
    assert.equal(call.headers.get('apikey'),serverKey);
    assert(!call.headers.has('authorization'));
  }
  delete f.env.SUPABASE_SECRET_KEYS;
  await f.call(start,503);
  assert.equal(f.stripe().length,0);
});
test('viewing plans never creates prices, customers or a webhook; setup is explicit and admin-only',async t=>{
  const f=fixture(t);
  const catalog=await f.call({action:'catalog'});
  assert.deepEqual(catalog.plans.map(p=>[p.id,p.mode,p.amount,p.days??p.interval]),[
    ['pro_30d','payment',1999,30],['pro_monthly','subscription',1999,'month']]);
  assert.equal(catalog.mode,'live');
  await f.call({action:'provision'},403);
  assert.equal(f.stripe().length,0);
  f.state.admin=true;
  assert.deepEqual(await f.call({action:'provision'}),{ok:true});
  f.cfg={};
  assert.equal((await f.call({action:'catalog'})).setup,true);
  await f.call(start,403);
  f.state.admin=false;
  assert.equal((await f.call({action:'catalog'})).mode,'off');
  assert.deepEqual(f.stripe().map(c=>c.path),['/v1/account','/v1/webhook_endpoints/we_Fake']);
});
test('one-off purchase uses verified member, British merchant and server price regardless of client fields',async t=>{
  const f=fixture(t);
  f.state.customerId=null;
  const result=await f.call({...start,userId:'other',customerId:'cus_Else',orderId:'other',amount:1,
    currency:'usd',priceId:'price_Other',quantity:20,live:false,returnUrl:'https://untrusted.invalid'});
  assert.deepEqual(result,{ok:true,mode:'live',sessionId:f.sid,url:f.session.url});
  assert.deepEqual(f.db.map(c=>c.action),['state','customer','reserve','bind']);
  assert(f.db.every(c=>c.userId===userId&&c.live));
  assert(f.calls.every(c=>c.redirect==='error'));
  assert(f.stripe().every(c=>c.headers.get('authorization')==='Bearer '+env.HT_STRIPE_KEY&&
    c.headers.get('stripe-version')===apiVersion));
  const [create,buy]=f.stripe().filter(c=>c.method==='POST');
  assert.deepEqual(create.body,{email:f.owner.email});
  assert.equal(create.headers.get('idempotency-key'),'hertech:customer:v1:'+userId);
  assert.equal(buy.headers.get('idempotency-key'),'hertech:v1:order:'+orderId);
  assert.equal(buy.body.customer,customer);
  assert.equal(buy.body.mode,'payment');
  assert.equal(buy.body['line_items[0][price]'],f.cfg.oncePrice);
  assert.equal(buy.body['line_items[0][quantity]'],'1');
  assert(!('amount' in buy.body));
  assert.equal(buy.body.success_url,frontend+'/#membership?checkout={CHECKOUT_SESSION_ID}');
  assert.equal(buy.body.cancel_url,frontend+'/#membership');
  assert.equal(f.db.at(-1).sessionId,f.sid);
});
test('monthly embedded checkout returns only the matching client secret and public key',async t=>{
  const f=fixture(t,{monthly:true});
  f.cfg.domain=true;f.session.url=null;f.session.client_secret=f.sid+'_secret_fixture';
  const subscribe={...start,plan:f.plan};
  const result=await f.call(subscribe);
  assert.deepEqual(result,{ok:true,mode:'live',sessionId:f.sid,publishableKey:env.HT_STRIPE_PUBLISHABLE_KEY,
    clientSecret:f.session.client_secret});
  const buy=f.stripe().at(-1).body;
  assert.equal(buy.mode,'subscription');
  assert.equal(buy['line_items[0][price]'],f.cfg.monthlyPrice);
  assert.equal(buy.ui_mode,'embedded_page');
  assert.equal(buy.return_url,frontend+'/#membership?checkout={CHECKOUT_SESSION_ID}');
  assert.equal(buy.redirect_on_completion,'if_required');
  assert(!buy.success_url&&!buy.cancel_url);
  f.session.client_secret='cs_other_secret_fixture';
  await f.call(subscribe,503);
});
test('bad plans, active memberships and conflicting reservations never make a new chargeable session',async t=>{
  const f=fixture(t);
  for(const plan of [null,[],{},'max_monthly','pro_weekly','__proto__'])await f.call({...start,plan},400);
  f.state.active=true;
  await f.call(start,409);
  f.state.active=false;f.state.blocked=true;
  await f.call(start,409);
  f.state.blocked=false;f.state.sessionId=f.sid;f.state.plan='pro_monthly';
  assert.equal((await f.call(start,409)).error,'busy');
  assert.equal(f.stripe().length,0);
  f.state.plan=f.plan;f.reserve.sessionId=f.sid;
  assert.equal((await f.call(start)).sessionId,f.sid);
  assert(f.stripe().every(c=>c.method==='GET'));
  assert(!f.db.some(c=>c.action==='bind'));
  f.methods.reserve=()=>({error:'busy',sessionId:f.sid});
  assert.equal((await f.call(start,409)).sessionId,f.sid);
});
test('retries after a lost bind response reuse the same Stripe idempotency key and order',async t=>{
  const f=fixture(t);
  f.methods.bind=()=>Response.json({},{status:503});
  await f.call(start,503);
  f.methods.bind=()=>({ok:true});
  assert.equal((await f.call(start)).sessionId,f.sid);
  const creates=f.stripe().filter(c=>c.path==='/v1/checkout/sessions');
  assert.equal(creates.length,2);
  assert.deepEqual(creates[0].body,creates[1].body);
  assert(creates.every(c=>c.headers.get('idempotency-key')==='hertech:v1:order:'+orderId));
  assert(f.db.filter(c=>c.action==='bind').every(c=>c.sessionId===f.sid&&c.orderId===orderId));
});
test('renewal recovery will not unblock a member on provider failure or another customer’s subscription',async t=>{
  const f=fixture(t,{monthly:true});
  const sub={id:'sub_Fake',livemode:true,object:'subscription',currency:'gbp',status:'canceled',
    customer:'cus_Else',items:list({quantity:1,price:f.price})};
  Object.assign(f.state,{subscriptionId:sub.id,blocked:true});
  const path='/v1/subscriptions/'+sub.id,request={action:'catalog'};
  f.paths[path]=Response.json({},{status:503});
  assert.equal((await f.call(request)).blocked,true);
  f.paths[path]=sub;
  assert.equal((await f.call(request)).blocked,true);
  assert(!f.db.some(c=>c.action==='apply'));
  sub.customer=customer;
  f.methods.apply=({result})=>{
    if(result.kind==='status'&&result.status==='canceled'&&result.customerId===customer)f.state.blocked=false;
    return {ok:true,status:'ignored'};
  };
  const refreshed=await f.call(request);
  assert.equal(refreshed.blocked,false);
  assert.equal(refreshed.active,false);
  assert.deepEqual(f.db.slice(-2).map(c=>c.action),['apply','state']);
});
test('wrong merchant, disabled payouts, obsolete endpoint or incomplete events stop checkout',async t=>{
  const f=fixture(t);
  for(const [obj,invalid] of [[f.merchant,{country:'US'}],[f.merchant,{id:'acct_Other'}],
    [f.merchant,{payouts_enabled:false}],[f.merchant,{charges_enabled:false}],[f.merchant,{capabilities:{}}],
    [f.hook,{url:'https://untrusted.invalid'}],[f.hook,{api_version:'obsolete'}],[f.hook,{livemode:false}],
    [f.hook,{id:'we_Different'}],[f.hook,{status:'disabled'}],[f.hook,{enabled_events:eventsRequired.slice(1)}]]){
    const original={...obj};Object.assign(obj,invalid);
    await f.call(start,503);Object.assign(obj,original);
  }
  assert(!f.db.some(c=>c.action==='reserve'));
  assert(f.stripe().every(c=>c.method==='GET'));
});
test('Endive hosted URLs carry the same session under /g/pay/',async t=>{
  const f=fixture(t);
  f.session.url='https://checkout.stripe.com/g/pay/'+f.sid+'#fixture';
  assert.equal((await f.call(start)).url,f.session.url);
});
test('rejects wrong Stripe session or unsafe redirect and does not leak server error details',async t=>{
  const f=fixture(t);
  for(const invalid of [{amount_total:1},{currency:'usd'},{customer:'cus_Else'},{mode:'subscription'},
    {object:'invoice'},{id:'cs_test_Wrong'},{url:'https://checkout.stripe.com.invalid/c/pay/'+f.sid},
    {url:'https://checkout.stripe.com/c/pay/cs_live_else'},{url:'https://u:p@checkout.stripe.com/c/pay/'+f.sid}]){
    const original={...f.session};Object.assign(f.session,invalid);
    await f.call(start,503);Object.assign(f.session,original);
  }
  f.methods.bind=()=>({error:'forbidden'});
  await f.call(start,503);
  f.paths['/v1/checkout/sessions']=Response.json({error:{message:'secret-error-detail'}},{status:402});
  assert.deepEqual(await f.call(start,503),{error:'unavailable'});
});
test('portal uses the member’s stored customer, allowed portal and return destination only',async t=>{
  const f=fixture(t);
  const payload={action:'portal',customerId:'cus_Wrong',return_url:'http://untrusted.invalid'};
  f.state.customerId=null;
  await f.call(payload,403);
  assert.equal(f.stripe().length,0);
  f.state.customerId=customer;
  assert.equal((await f.call(payload)).url,f.portal.url);
  assert.deepEqual(f.stripe().at(-1).body,{customer,configuration:f.cfg.portalId,return_url:frontend+'/#membership'});
  f.portal.url='https://billing.stripe.com.invalid/';
  await f.call(payload,503);
  f.portal.url='https://someone@billing.stripe.com/';
  await f.call(payload,503);
});
test('session ownership precedes API calls; only server-confirmed receipt and refreshed access may show active',async t=>{
  const f=fixture(t);
  const payload={action:'status',sessionId:f.sid};
  await f.call({...payload,sessionId:'not-a-session'},400);
  f.methods.lookup=()=>({error:'forbidden'});
  await f.call(payload,404);await f.call({...payload,action:'expire'},404);
  assert.equal(f.stripe().length,0);
  f.methods.lookup=()=>({customerId:customer,plan:f.plan});
  f.session.status='complete';
  assert.equal((await f.call(payload)).status,'pending');
  f.session.payment_status='paid';
  f.intent.amount_received=1;
  await f.call(payload,503);
  assert(!f.db.some(c=>c.result?.kind==='paid'));
  f.intent.amount_received=1999;
  const payment=f.methods.apply;
  f.methods.apply=()=>({ok:true,status:'active'});
  await f.call(payload,503);
  f.methods.apply=payment;
  const result=await f.call(payload);
  assert.equal(result.status,'active');assert.equal(result.activeUntil,f.state.activeUntil);
  assert.equal(f.db.find(c=>c.result?.kind==='paid').result.paymentIntentId,f.intent.id);
});
test('expiry is bound to the exact open session and confirmed by another Stripe retrieval',async t=>{
  const f=fixture(t),payload={action:'expire',sessionId:f.sid};
  f.session.status='complete';
  await f.call(payload,409);
  f.session.status='open';f.session.id='cs_live_Different';
  await f.call(payload,503);
  assert(f.stripe().every(c=>c.method==='GET'));
  f.session.id=f.sid;
  assert.deepEqual(await f.call(payload),{ok:true});
  assert.equal(f.db.at(-1).result.kind,'expired');
  assert.equal(f.stripe().find(c=>c.method==='POST').headers.get('idempotency-key'),'hertech:expire:'+f.sid);
});
test('invalid webhook signatures, environment and oversized notifications never apply events',async t=>{
  const f=fixture(t);
  assert.equal(await f.event({method:'GET'}),405);
  assert.equal(await f.event({length:2097153}),400);
  assert.equal(await f.event({signature:''}),400);
  assert.equal(f.calls.length,0);
  assert.equal(await f.event({signature:'invalid'}),400);
  assert.equal(await f.event({mode:false}),400);
  assert.equal(await f.event({type:'unrelated.event'}),200);
  assert.equal(f.stripe().length,0);assert.equal(f.db.length,0);
  f.cfg={};
  assert.equal(await f.event(),503);
});
test('signed events re-fetch payment details, handle reversal and request retry on ledger failure',async t=>{
  const f=fixture(t);
  f.session.status='complete';f.session.payment_status='paid';
  assert.equal(await f.event(),200);
  const paid=f.db.at(-1);
  assert.equal(paid.action,'apply');assert.equal(paid.result.customerId,customer);
  assert.equal(paid.result.amount,1999);assert.equal(paid.result.plan,'pro_30d');
  assert.equal(paid.result.kind,'paid');assert.equal(paid.result.paymentIntentId,f.intent.id);
  assert.equal(f.calls.some(c=>c.path==='/auth/v1/user'),false);
  f.charge.refunded=true;f.charge.amount_refunded=1999;
  assert.equal(await f.event({type:'charge.refunded',id:f.charge.id}),200);
  assert.equal(f.db.at(-1).result.kind,'reversed');
  f.methods.apply=()=>({error:'unavailable'});
  assert.equal(await f.event(),503);
  f.methods.apply=()=>Response.json({error:'unavailable'},{status:500});
  assert.equal(await f.event(),503);
});
