// All network access uses the fixed HerTech project and the Stripe v1 REST API.
// New customers are isolated from the historical billing_customers/test webhook.
import type { StripeOptions, StripeResult } from './stripe-events.ts';
import { endpoint, provision } from './stripe-provision.ts';

export const back='https://hertech.uk/#membership';
export const apiVersion='2026-12-16.endive';
type Json=Record<string,any>;
type Fields=Record<string,string>;
export type Gateway={accountId:string;oncePrice:string;monthlyPrice:string;hookId:string;portalId:string;
  signingSecret:string;bank:boolean;domain:boolean};
export const env=(name:string)=>Deno.env.get(name)?.trim()||'';
export function required(condition:unknown): asserts condition {
  if(!condition)throw Error('Invalid payment service response');
}
function adminKey():string{
  if(env('SUPABASE_SERVICE_ROLE_KEY'))return env('SUPABASE_SERVICE_ROLE_KEY');
  return JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}').default||'';
}
export async function member(req:Request):Promise<{id:string,email:string}|null>{
  const auth=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9_.-]+$/i.test(auth))return null;
  const res=await fetch(env('SUPABASE_URL')+'/auth/v1/user',{headers:{apikey:env('SUPABASE_ANON_KEY')||adminKey(),authorization:auth},
    redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)return null;
  const data=await res.json();
  return data.id&&data.email&&data.email_confirmed_at&&!data.is_anonymous?{id:data.id,email:data.email}:null;
}
async function rpc(fn:string,body:Json):Promise<Json>{
  const key=adminKey();
  required(key);
  const headers:Fields={apikey:key,'Content-Type':'application/json'};
  if(!key.startsWith('sb_secret_'))headers.authorization='Bearer '+key;
  const r=await fetch(env('SUPABASE_URL')+'/rest/v1/rpc/'+fn,{
    method:'POST',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'
  });
  required(r.ok);
  return r.json();
}
export function mode():boolean|null{
  const m=env('HT_STRIPE_MODE')||'test';
  if(m==='off'||!['test','live'].includes(m))return null;
  const k=env('HT_STRIPE_KEY')||(m==='test'?env('STRIPE_SECRET_KEY'):'');
  return k.match(/^[rs]k_(test|live)_\S+$/)?.[1]===m?m==='live':null;
}
export class StripeClient {
  readonly live:boolean;
  readonly publicKey:string;
  #key:string;
  constructor(live:boolean){
    this.live=live;
    required(mode()===live);
    this.#key=env('HT_STRIPE_KEY')||(live?'':env('STRIPE_SECRET_KEY'));
    const pk=env('HT_STRIPE_PUBLISHABLE_KEY')||env('STRIPE_PUBLISHABLE_KEY');
    this.publicKey=pk.startsWith(live?'pk_live_':'pk_test_')?pk:'';
  }
  async #stripe(path:string,fields?:Fields,idempotency?:string):Promise<Json>{
    required(path.startsWith('/v1/')&&!path.includes('..'));
    const headers:Fields={Authorization:'Bearer '+this.#key,'Stripe-Version':apiVersion};
    if(fields)headers['Content-Type']='application/x-www-form-urlencoded';
    if(idempotency)headers['Idempotency-Key']=idempotency;
    const r=await fetch('https://api.stripe.com'+path,{method:fields?'POST':'GET',headers,
      ...(fields?{body:new URLSearchParams(fields)}:{}),signal:AbortSignal.timeout(12500),redirect:'error'});
    const data=await r.json();
    if(!r.ok){
      // Never include the provider's message, user data, URLs, session secrets or tokens.
      const category=[data?.error?.type,data?.error?.code,data?.error?.param]
        .filter(v=>typeof v==='string'&&/^[\w[\].-]{1,45}$/.test(v)).join('/');
      throw Error('provider '+r.status+' '+category);
    }
    if('livemode' in data)required(data.livemode===this.live);
    return data;
  }
  get=(path:string)=>this.#stripe(path);
  post=(path:string,fields:Fields,key:string)=>this.#stripe(path,fields,key);
  db=(action:string,fields:Json)=>rpc('ht_checkout',{p_action:action,p_data:{...fields,live:this.live}});
  apply=(result:StripeResult)=>this.db('apply',{result});
  async config():Promise<Gateway|null>{
    const data=await rpc('ht_checkout_config',{p_live:this.live,p_setup:null});
    return data.hookId?data as Gateway:null;
  }
  async setup():Promise<Gateway>{
    const existing=await this.config();
    if(existing)return existing;
    const setting=await provision({live:this.live,embedded:!!this.publicKey,get:this.get,post:this.post,
      url:env('SUPABASE_URL')+'/functions/v1/checkout-events'});
    required((await rpc('ht_checkout_config',{p_live:this.live,p_setup:setting})).ok);
    const saved=await this.config();
    required(saved&&saved.accountId===setting.accountId&&saved.signingSecret===setting.signingSecret);
    return saved;
  }
  options(g:Gateway):StripeOptions{
    return {live:this.live,get:this.get,prices:{
      pro_30d:{priceId:g.oncePrice,amount:1999,mode:'payment',days:30},
      pro_monthly:{priceId:g.monthlyPrice,amount:1999,mode:'subscription',interval:'month',intervalCount:1}
    }};
  }
  async checkMerchant(g:Gateway){
    const a=await this.get('/v1/account');
    required(a.id===g.accountId&&a.country==='GB'&&(!this.live||
      (a.charges_enabled===true&&a.payouts_enabled===true&&a.capabilities?.card_payments==='active')));
    const hook=await this.get('/v1/webhook_endpoints/'+g.hookId);
    required(endpoint(hook,this.live)===g.hookId&&hook.url===env('SUPABASE_URL')+'/functions/v1/checkout-events');
  }
  async createSession(g:Gateway,customer:string,order:string,plan:string):Promise<Json>{
    const offer=this.options(g).prices[plan];
    required(offer&&/^cus_[A-Za-z0-9]+$/.test(customer));
    const embedded=!!this.publicKey&&g.domain;
    const url=back+'?checkout={CHECKOUT_SESSION_ID}';
    const fields:Fields={
      customer,mode:offer.mode,'line_items[0][price]':offer.priceId,'line_items[0][quantity]':'1',
      'adaptive_pricing[enabled]':'false',integration_identifier:'hertech_pro_hvpxwqsd'
    };
    if(embedded)Object.assign(fields,{ui_mode:'embedded_page',return_url:url,redirect_on_completion:'if_required'});
    else Object.assign(fields,{success_url:url,cancel_url:back});
    return this.post('/v1/checkout/sessions',fields,'hertech:v1:order:'+order);
  }
}
