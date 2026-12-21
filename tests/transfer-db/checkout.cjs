'use strict';
// Run with node tests/transfer-db/checkout.cjs and @electric-sql/pglite available.
// Only an ephemeral database, synthetic members and locally generated events are used.
const {createFixture}=require('./fixture.cjs');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const sql=name=>readFileSync(resolve(__dirname,'../../supabase-migration-'+name+'.sql'),'utf8');
let stage='setup',checks=0;
function equal(actual,expected) {assert.deepEqual(actual,expected,stage);++checks;}
async function run(){
  const {db,as,ids,query,val,one,close}=await createFixture();
  try {
    await db.exec(`
      set timezone='UTC';
      alter table public.memberships add recorded_by uuid, add stripe_ref text unique, add created_at timestamptz default now();
      begin;
      ${sql('013-transfers')}
      ${sql('014-checkout')}
      ${sql('015-checkout-config')}
      ${sql('016-checkout-guards')}
      commit;
    `);
    const {now,month,end,today,tomorrow}=await one(`select extract(epoch from current_date)::bigint::text as now,
      current_date::text as today,(current_date+1)::text as tomorrow,
      (current_date+29)::text as month,(current_date+30)::text as end`);
    const day=86400,start=Number(now)+1200;
    const rpc=(action,payload)=>val('select public.ht_checkout($1,$2)',[action,payload]);
    const user=(name,live=true)=>(action,data={})=>rpc(action,{userId:ids[name],live,...data});
    const a=user('alice'),b=user('bob'),test=user('admin',false);
    const apply=(result,live=true)=>rpc('apply',{result,live}).then(r=>r.status||r.error);
    const owner=async(fn)=>{await as();try{return await fn();}finally{await as('service_role');}};
    const transfer=async(name,from=today,to=month)=>{
      await as('admin');
      try{return await val("select public.ht_issue_transfer($1,'Monthly',1999,$2,$3)",[ids[name],from,to]);}
      finally{await as('service_role');}
    };
    const cancel=async id=>{
      await as('admin');
      try{await query('select public.ht_cancel_transfer($1)',[id]);}finally{await as('service_role');}
    };
    const noTransfer=async(name,from,to)=>{
      await assert.rejects(()=>transfer(name,from,to),{code:'23514',message:/live checkout/});++checks;
    };
    const noDeletion=async name=>{
      await assert.rejects(()=>owner(()=>query('delete from auth.users where id=$1',[ids[name]])),
        {code:'23503',message:/Resolve the live checkout/});++checks;
    };
    const ledger=()=>owner(()=>query('select member_id,amount_pence,method,plan,note,stripe_ref,starts_on::text,ends_on::text from public.memberships order by stripe_ref'));
    const single={
      kind:'paid',customerId:'cus_a',sessionId:'cs_live_a',subscriptionId:null,invoiceId:null,
      paymentIntentId:'pi_a',plan:'pro_30d',amount:1999,startsAt:start,endsAt:start+30*day,
      status:'complete',cancelAtPeriodEnd:false
    };
    const monthly={...single,plan:'pro_monthly',customerId:'cus_b',sessionId:'cs_live_b',
      subscriptionId:'sub_b',invoiceId:'in_b',paymentIntentId:'pi_b',status:'active'};
    const reverse=(cust='cus_a',pi='pi_a')=>({kind:'reversed',customerId:cust,paymentIntentId:pi,status:'refunded',
      plan:'',amount:1999,sessionId:null,invoiceId:null,subscriptionId:null,startsAt:null,endsAt:null,cancelAtPeriodEnd:false});
    const create=async(fn,customerId,plan,sessionId)=>{
      equal((await fn('customer',{customerId})).customerId,customerId);
      const {orderId}=await fn('reserve',{plan});
      equal(typeof orderId,'string');
      equal(await fn('bind',{orderId,sessionId}),{ok:true});
      return orderId;
    };

    stage='access control';
    for(const role of ['anon','authenticated','service_role']){
      equal(await val(`select has_schema_privilege($1,'hertech_checkout','usage')`,[role]),false);
      equal(await val(`select has_function_privilege($1,'public.ht_checkout(text,jsonb)','execute')`,[role]),role==='service_role');
      equal(await val(`select bool_or(has_function_privilege($1,p.oid,'execute')) from pg_proc p
        where p.pronamespace='hertech_checkout'::regnamespace`,[role]),false);
    }
    equal(await val(`select count(*)::int from pg_class where relnamespace='hertech_checkout'::regnamespace and relkind='r' and relrowsecurity`),5);
    await query("insert into hertech_transfers.destination (holder,sort_code,account_number,account_type) values ('SYNTHETIC','000000','00000000','personal')");
    for(const role of ['anon','alice','admin']){
      await as(role);
      await assert.rejects(()=>a('state'),{code:'42501'});
      await assert.rejects(()=>apply(single),{code:'42501'});
    }
    await as('service_role');
    equal(await rpc('state',{userId:ids.alice}),{error:'forbidden'});
    equal(await rpc('state',{userId:ids.alice,live:'true'}),{error:'forbidden'});
    equal(await rpc('state',{live:true}),{error:'forbidden'});
    for(const role of ['unconfirmed','banned','missingProfile','bannedAdmin','noUser']){
      equal(await user(role)('state'),{error:'forbidden'});
    }
    equal(await user('alice',false)('state'),{error:'forbidden'});
    equal(await user('alice',false)('customer',{customerId:'cus_test'}),{error:'forbidden'});
    equal((await a('state')).active,false);
    equal((await test('state')).admin,true);

    stage='customer ownership and creation lease';
    equal(await a('reserve',{plan:single.plan}),{error:'customer'});
    equal(await a('customer',{customerId:'cus_a'}),{ok:true,customerId:'cus_a'});
    equal(await a('customer',{customerId:'cus_unrelated'}),{error:'forbidden'});
    equal(await b('customer',{customerId:'cus_a'}),{error:'forbidden'});
    equal(await a('reserve',{plan:'unknown'}),{error:'forbidden'});
    const lease=await a('reserve',{plan:single.plan});
    await noTransfer('alice');
    await noDeletion('alice');
    await cancel(await transfer('bob'));
    equal(await a('reserve',{plan:single.plan}),lease);
    equal(await a('reserve',{plan:monthly.plan}),{error:'busy',sessionId:null});
    await owner(()=>query("update hertech_checkout.orders set created_at=now()-interval '16 minutes' where id=$1",[lease.orderId]));
    await cancel(await transfer('alice'));
    const order=await a('reserve',{plan:single.plan});
    equal(order.orderId!==lease.orderId,true);
    const binding={...order,sessionId:single.sessionId};
    equal(await a('bind',{...binding,orderId:lease.orderId}),{error:'forbidden'});
    equal(await a('bind',{...binding,sessionId:'cs_test_a'}),{error:'forbidden'});
    equal(await b('bind',binding),{error:'forbidden'});
    equal(await a('bind',binding),{ok:true});
    equal(await a('bind',binding),{ok:true});
    equal(await a('bind',{...binding,sessionId:'cs_live_mutation'}),{error:'forbidden'});
    await owner(()=>query("update hertech_checkout.orders set created_at=now()-interval '16 hours' where id=$1",[order.orderId]));
    equal(await a('reserve',{plan:single.plan}),binding);
    equal(await a('reserve',{plan:monthly.plan}),{error:'busy',sessionId:'cs_live_a'});
    equal(await a('lookup',binding),{plan:single.plan,customerId:'cus_a'});
    equal(await b('lookup',binding),{error:'forbidden'});
    equal((await a('state')).sessionId,single.sessionId);
    await noTransfer('alice');
    await noDeletion('alice');

    stage='non-payment events and malformed captures';
    equal(await apply({...single,kind:'pending',status:'open'}),'open');
    equal(await apply({...single,kind:'pending'}),'pending');
    await noTransfer('alice');
    await noDeletion('alice');
    for(const malformed of [{sessionId:null},{customerId:'cus_wrong'},{sessionId:'cs_live_diff'},
      {plan:monthly.plan},{invoiceId:'in_extra'},{amount:1998},{amount:null},{amount:'1999'},
      {endsAt:null},{endsAt:start+32*day},{paymentIntentId:null},{status:'failed'}]){
      equal(await apply({...single,...malformed}),'ignored');
    }
    equal(await apply(single,false),'ignored');
    equal(await ledger(),[]);

    stage='sandbox isolation and sequential retries';
    await create(test,'cus_a',single.plan,'cs_test_admin');
    const fake={...single,sessionId:'cs_test_admin'};
    equal(await apply(fake,false),'active');
    equal(await apply(fake,false),'active');
    equal((await test('state')).active,true);
    equal((await user('admin')('state')).active,false);
    equal((await a('state')).active,false);
    equal(await ledger(),[]);

    stage='atomic receipt and real entitlement projection';
    await owner(()=>db.exec("alter table hertech_checkout.receipts add constraint simulated_failure check(not live)"));
    await assert.rejects(()=>apply(single),{code:'23514'});
    equal(await ledger(),[]);
    await owner(()=>db.exec('alter table hertech_checkout.receipts drop constraint simulated_failure'));
    equal(await apply(single),'active');
    equal(await apply(single),'active');
    equal(await apply({...single,paymentIntentId:'pi_duplicate'}),'ignored');
    equal(await apply({...single,kind:'expired',status:'expired'}),'ignored');
    equal(await a('reserve',{plan:monthly.plan}),{error:'active'});
    equal((await a('state')).activeUntil,end);
    equal(await ledger(),[{member_id:ids.alice,amount_pence:1999,method:'Stripe',plan:'Pro 30 days',
      note:'HerTech Checkout',stripe_ref:'pi_a',starts_on:today,ends_on:end}]);
    await noTransfer('alice',end,end);
    const afterPass=await val('select (current_date+31)::text');
    await cancel(await transfer('alice',afterPass,afterPass));
    equal(await apply(reverse(),false),'failed');
    equal((await test('state')).active,false);
    equal((await a('state')).active,true);

    stage='subscription binding, invoice deliveries and renewals';
    await create(b,monthly.customerId,monthly.plan,monthly.sessionId);
    equal(await apply({...monthly,sessionId:null}),'ignored');
    equal(await apply({...monthly,customerId:'cus_a'}),'ignored');
    equal(await apply({...monthly,invoiceId:null}),'ignored');
    equal(await apply(monthly),'active');
    equal(await apply({...monthly,sessionId:null}),'active');
    equal(await apply({...monthly,sessionId:null,paymentIntentId:'pi_duplicate'}),'ignored');
    equal(await apply({...monthly,subscriptionId:'sub_different'}),'ignored');
    equal((await b('state')).subscriptionId,'sub_b');
    equal((await b('state')).activeUntil,end);
    await noTransfer('bob',afterPass,afterPass);
    equal((await ledger()).length,2);
    const lifecycle={...monthly,kind:'status',sessionId:null,invoiceId:null,paymentIntentId:null,startsAt:null,endsAt:null};
    await apply({...lifecycle,kind:'failed',status:'past_due'});
    equal((await b('state')).subscriptionStatus,'past_due');
    equal((await b('state')).activeUntil,end);
    await noTransfer('bob',afterPass,afterPass);
    await apply({...lifecycle,cancelAtPeriodEnd:true});
    equal((await b('state')).cancelAtPeriodEnd,true);
    const renewal={...monthly,sessionId:null,invoiceId:'in_b2',paymentIntentId:'pi_b2',
      startsAt:start+30*day,endsAt:start+60*day};
    await apply(renewal);await apply(renewal);
    equal((await ledger()).length,3);
    equal((await ledger())[2].starts_on,end);
    equal((await ledger())[2].plan,'Pro monthly');
    await apply({...lifecycle,status:'canceled'});
    equal((await b('state')).subscriptionId,null);
    equal((await b('state')).active,true);
    await apply(lifecycle);
    equal((await b('state')).subscriptionId,null);

    stage='refund/dispute ownership, late events and early reversals';
    equal(await apply(reverse('cus_b','pi_a')),'ignored');
    equal(await apply({...reverse(),amount:1998}),'ignored');
    equal((await ledger()).length,3);
    equal(await apply(reverse()),'failed');
    equal(await apply(reverse()),'ignored');
    equal(await apply(single),'ignored');
    equal((await a('state')).active,false);
    equal(await apply({...reverse('cus_b','pi_b2'),status:'disputed'}),'failed');
    equal(await apply(renewal),'ignored');
    equal((await ledger()).map(r=>r.stripe_ref),['pi_b']);
    equal((await b('state')).active,true);
    await create(a,'cus_a',single.plan,'cs_live_another');
    equal(await apply(reverse('cus_a','pi_early')),'ignored');
    equal((await a('state')).sessionId,'cs_live_another');
    equal(await apply({...single,sessionId:'cs_live_another',paymentIntentId:'pi_early'}),'ignored');
    equal((await a('state')).active,false);
    equal((await a('state')).sessionId,null);

    stage='verified refunded or disputed sessions before the first receipt';
    await create(a,'cus_a',single.plan,'cs_live_direct');
    const verified={...reverse('cus_a','pi_direct'),plan:single.plan,sessionId:'cs_live_direct'};
    for(const bad of [{customerId:'cus_b'},{plan:'pro_monthly'},{sessionId:'cs_live_x'},{amount:1},
      {paymentIntentId:'pi_b'},{invoiceId:'in_Unexpected'}]){
      equal(await apply({...verified,...bad}),'ignored');
      equal((await a('state')).sessionId,verified.sessionId);
    }
    equal(await apply(verified),'ignored');
    equal((await a('state')).sessionId,null);
    equal(await apply({...single,sessionId:verified.sessionId,paymentIntentId:verified.paymentIntentId}),'ignored');
    equal((await a('state')).active,false);
    await create(a,'cus_a',monthly.plan,'cs_live_dispute');
    const disputed={...reverse('cus_a','pi_dispute'),plan:monthly.plan,sessionId:'cs_live_dispute',
      subscriptionId:'sub_dispute',invoiceId:'in_dispute',status:'disputed'};
    equal(await apply({...disputed,subscriptionId:null}),'ignored');
    equal((await a('state')).sessionId,disputed.sessionId);
    equal(await apply(disputed),'ignored');
    equal((await a('state')).sessionId,null);
    equal((await a('state')).subscriptionId,disputed.subscriptionId);
    equal((await a('state')).active,false);
    equal((await a('state')).blocked,true);
    await noTransfer('alice');
    await noDeletion('alice');
    const disputedSub={...lifecycle,customerId:'cus_a',subscriptionId:disputed.subscriptionId};
    for(const status of ['active','past_due','paused','unpaid']){
      await apply({...disputedSub,status,cancelAtPeriodEnd:true});
      await noDeletion('alice');
      await noTransfer('alice');
      equal(await a('reserve',{plan:single.plan}),{error:'blocked'});
    }
    await apply({...disputedSub,status:'canceled'});
    equal((await a('state')).blocked,false);
    equal((await ledger()).map(r=>r.stripe_ref),['pi_b']);

    stage='exclusive UTC boundary at midnight, then a second before midnight';
    for(const [offset,expected] of [[0,month],[86399,end]]){
      const sessionId='cs_live_limit'+offset,paymentIntentId='pi_limit'+offset;
      await create(a,'cus_a',single.plan,sessionId);
      const startsAt=Number(now)+offset;
      const timed={...single,sessionId,paymentIntentId,startsAt,endsAt:startsAt+30*day};
      equal(await apply(timed),'active');
      equal(await apply(timed),'active');
      equal((await a('state')).activeUntil,expected);
      equal((await ledger()).find(r=>r.stripe_ref===paymentIntentId).ends_on,expected);
      equal(await apply(reverse('cus_a',paymentIntentId)),'failed');
    }

    stage='manually confirmed transfers and legacy memberships';
    const manualId=await transfer('alice');
    equal((await a('state')).blocked,true);
    equal(await a('reserve',{plan:monthly.plan}),{error:'blocked'});
    await cancel(manualId);
    await owner(()=>query("insert into public.memberships(member_id,plan,starts_on,ends_on) values($1,'Other',$2,$3)",[ids.alice,today,tomorrow]));
    equal((await a('state')).active,true);
    equal((await a('state')).blocked,true);
    equal(await a('reserve',{plan:single.plan}),{error:'active'});
    equal((await test('state')).blocked,false);
    await create(test,'cus_a',single.plan,'cs_test_expired');
    equal(await apply({...fake,sessionId:'cs_test_expired',kind:'expired',status:'expired'},false),'expired');
    equal((await test('state')).sessionId,null);

    stage='account deletion allowed when billing is settled or sandbox only';
    await create(test,'cus_a',single.plan,'cs_test_open');
    equal(await owner(()=>val('delete from auth.users where id=$1 returning id',[ids.admin])),ids.admin);
    equal(await owner(()=>val('delete from auth.users where id=$1 returning id',[ids.banned])),ids.banned);
    await owner(()=>query("delete from public.memberships where member_id=$1 and plan='Other'",[ids.alice]));
    equal(await owner(()=>val('delete from auth.users where id=$1 returning id',[ids.alice])),ids.alice);
    equal((await ledger()).map(r=>r.stripe_ref),['pi_b']);
    console.log('PASS',checks,'checks: service-only RPC, sandbox isolation, UTC dates, checkout, renewal, rollback, reversals, transfer and deletion guards');
  }finally{await close();}
}
run().catch(e=>{console.error('FAIL',stage,e.code||'',e.message?.slice(0,140),e.where?.slice(0,130));process.exitCode=1;});
