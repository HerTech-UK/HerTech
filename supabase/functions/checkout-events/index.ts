// Stripe cannot send a Supabase JWT. Only a valid Stripe v1 signature is accepted.
import { mode, StripeClient } from '../_shared/checkout-gateway.ts';
import { verifyStripeEvent, readStripeEvent } from '../_shared/stripe-events.ts';
const end=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
export async function handle(req:Request) {
  if(req.method!=='POST')return end(405);
  const sig=req.headers.get('stripe-signature');
  if(!sig||Number(req.headers.get('content-length')||0)>2097152)return end(400);
  const live=mode();
  if(live===null)return end(503);
  try{
    const c=new StripeClient(live);
    const cfg=await c.config();
    if(!cfg)return end(503);
    const event=await verifyStripeEvent(await req.arrayBuffer(),sig,cfg.signingSecret,live).catch(()=>null);
    if(!event)return end(400);
    const result=await readStripeEvent(event,c.options(cfg));
    if(result){
      const applied=await c.apply(result);
      if(!applied.ok)return end(503);
    }
    return end(200);
  }catch{return end(503);}
}
Deno.serve(handle);
