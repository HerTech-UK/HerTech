import { back, member, mode, required, StripeClient } from '../_shared/checkout-gateway.ts';
import type { Gateway } from '../_shared/checkout-gateway.ts';
import { readStripeSession, readStripeSubscription } from '../_shared/stripe-events.ts';

type Json=Record<string,any>;
const off={ok:true,mode:'off',plans:[]};
const features={
  en:['Up to 50 quick CVs per rolling day','Up to 40 in-depth CV reviews per rolling 30 days','Interview and writing limits stay the same'],
  zh:['每 24 小时最多快速定制 50 份简历','每 30 天最多深度精修 40 次','面试和写作额度保持不变']
};
const plans=[
  {id:'pro_30d',tier:'pro',mode:'payment',amount:1999,days:30,features},
  {id:'pro_monthly',tier:'pro',mode:'subscription',amount:1999,interval:'month',intervalCount:1,features}
];
const headers={
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
  'Access-Control-Allow-Origin':'https://hertech.uk','Access-Control-Allow-Methods':'OPTIONS, POST',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'
};
const reply=(body:Json,status=200)=>Response.json(body,{headers,status});
function hosted(s:Json) {
  const u=new URL(s.url);
  required(u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password&&['/c/pay/'+s.id,'/g/pay/'+s.id].includes(u.pathname));
  return {url:u.href};
}
function checkSession(s:Json,live:boolean,cus:string,plan:string){
  required(typeof s.id==='string' && /^cs_(test|live)_[a-zA-Z0-9]+$/.test(s.id) && s.object==='checkout.session' &&
    s.id.startsWith(live?'cs_live_':'cs_test_')&&s.customer===cus&&s.livemode===live&&s.currency==='gbp'&&
    s.amount_total===1999&&s.mode===(plan==='pro_30d'?'payment':'subscription'));
}
async function getStatus(c:StripeClient,g:Gateway,userId:string,id:string,expire:boolean){
  if(!/^cs_(live|test)_[A-Za-z0-9]+$/.test(id))return reply({error:'input'},400);
  const owned=await c.db('lookup',{userId,sessionId:id});
  if(!owned.customerId)return reply({error:'unavailable'},404);
  if(expire){
    const current=await c.get('/v1/checkout/sessions/'+id);
    checkSession(current,c.live,owned.customerId,owned.plan);
    required(current.id===id);
    if(current.status!=='open')return reply({error:'busy'},409);
    const ended=await c.post('/v1/checkout/sessions/'+id+'/expire',{},'hertech:expire:'+id);
    required(ended.id===id&&ended.status==='expired');
  }
  const result=await readStripeSession(id,c.options(g));
  if(!result||result.customerId!==owned.customerId||result.plan!==owned.plan)return reply({error:'unavailable'},409);
  const saved=await c.apply(result);
  required(saved.ok);
  if(expire)return saved.status==='expired'?reply({ok:true}):reply({error:'busy'},409);
  if(saved.status==='active'){
    const a=await c.db('state',{userId});
    required(a.active && a.activeUntil);
    return reply({ok:true,status:'active',activeUntil:a.activeUntil,portal:true});
  }
  return reply({ok:true,status:saved.status==='ignored'?'failed':saved.status,plan:owned.plan});
}
export async function handle(req:Request){
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST')return reply({error:'input'},405);
  const origin=req.headers.get('origin');
  if(origin&&origin!=='https://hertech.uk')return reply({error:'origin'},403);
  try{
    const raw=await req.text();
    if(raw.length>1500)return reply({error:'input'},400);
    let data;
    try{data=JSON.parse(raw);}catch{return reply({error:'input'},400);}
    if(!data||typeof data!=='object'||Array.isArray(data))return reply({error:'input'},400);
    const {action,plan,sessionId}=data;
    const user=await member(req);
    if(!user)return reply({error:'login'},401);
    const userId=user.id;
    const live=mode();
    if(live===null)return action==='catalog'?reply(off):reply({error:'disabled'},403);
    const c=new StripeClient(live);
    let a=await c.db('state',{userId});
    if(a.error||(!live&&!a.admin))return action==='catalog'?reply(off):reply({error:'disabled'},403);
    const g=await c.config();
    const modeName=live?'live':'test';
    if(action==='provision'){
      // No transaction or price is created by simply viewing a page. The owner
      // must explicitly enable live mode in Edge secrets AND confirm in HerTech.
      if(!a.admin||!live)return reply({error:'disabled'},403);
      await c.checkMerchant(g||await c.setup());
      return reply({ok:true});
    }
    if(!g){
      if(action==='catalog')return reply(a.admin&&live?{ok:true,mode:'live',setup:true,plans:[]}:off);
      return reply({error:'disabled'},403);
    }
    if(action==='status'||action==='expire'){
      if(typeof sessionId!=='string')return reply({error:'input'},400);
      return await getStatus(c,g,userId,sessionId,action==='expire');
    }
    if(action==='catalog'){
      // A missed renewal webhook can also be recovered by re-reading Stripe.
      if(a.subscriptionId&&!a.active&&!a.sessionId){
        try{
          const r=await readStripeSubscription(a.subscriptionId,c.options(g));
          if(r&&r.customerId===a.customerId){
            await c.apply(r);
            a=await c.db('state',{userId});
          }
        }catch{ /* Never clear an existing block when the processor is unavailable. */ }
      }
      return reply({ok:true,mode:modeName,plans,active:a.active,activeUntil:a.activeUntil,
        blocked:a.blocked,portal:!!a.customerId,bank:g.bank===true,subscriptionStatus:a.subscriptionStatus,
        cancelAtPeriodEnd:a.cancelAtPeriodEnd,pendingPlan:a.plan,pendingSessionId:a.sessionId,sandboxSetup:!live});
    }
    if(action==='portal'){
      if(!a.customerId)return reply({error:'disabled'},403);
      const portal=await c.post('/v1/billing_portal/sessions',{customer:a.customerId,configuration:g.portalId,
        return_url:back},'hertech:portal:'+crypto.randomUUID());
      const u=new URL(portal.url);
      required(u.origin==='https://billing.stripe.com'&&!u.username&&!u.password);
      return reply({ok:true,url:u.href});
    }
    if(action!=='start'||!plans.some(p=>p.id===plan))return reply({error:'input'},400);
    if(a.active||a.blocked&&!a.sessionId)return reply({error:'active'},409);
    if(a.sessionId&&a.plan!==plan)return reply({error:'busy',sessionId:a.sessionId},409);
    await c.checkMerchant(g);
    let customer=a.customerId;
    if(!customer){
      const created=await c.post('/v1/customers',{email:user.email},'hertech:customer:v1:'+userId);
      required(created.object==='customer'&&created.livemode===live&&/^cus_[A-Za-z0-9]+$/.test(created.id));
      const link=await c.db('customer',{userId,customerId:created.id});
      required(link.ok&&link.customerId===created.id);
      customer=link.customerId;
    }
    const order=await c.db('reserve',{userId,plan});
    if(order.error)return reply({error:order.error==='blocked'?'active':order.error,sessionId:order.sessionId},409);
    required(order.orderId&&order.plan===plan);
    const s=order.sessionId?await c.get('/v1/checkout/sessions/'+order.sessionId):
      await c.createSession(g,customer,order.orderId,plan);
    checkSession(s,live,customer,plan);
    if(order.sessionId)required(order.sessionId===s.id);
    else required((await c.db('bind',{userId,orderId:order.orderId,sessionId:s.id})).ok);
    if(s.status!=='open')return reply({error:'busy',sessionId:s.id},409);
    const response={ok:true,mode:modeName,sessionId:s.id};
    if(s.url)return reply({...response,...hosted(s)});
    required(c.publicKey&&typeof s.client_secret==='string'&&s.client_secret.startsWith(s.id+'_secret_'));
    return reply({...response,publishableKey:c.publicKey,clientSecret:s.client_secret});
  }catch{return reply({error:'unavailable'},503);}
}
Deno.serve(handle);
