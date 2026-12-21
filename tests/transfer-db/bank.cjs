'use strict';
// From the repository root with Node.js 24 and @electric-sql/pglite@0.6.4 available:
//   node tests/transfer-db/bank.cjs
// Optional isolated installation in PowerShell:
//   npm install --ignore-scripts --prefix "$env:TEMP/hertech-pg" @electric-sql/pglite@0.6.4
//   $env:NODE_PATH="$env:TEMP/hertech-pg/node_modules"
// Run only against ephemeral PostgreSQL. No live host, tokens, email, member or financial data.
const {createFixture}=require('./fixture.cjs');
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const migration=readFileSync(resolve(__dirname,'../../supabase-migration-013-transfers.sql'),'utf8');
// All values are generated in memory. Do not substitute an actual payee.
const dummy={holder:'SYNTHETIC PAYEE TEST ONLY',sort_code:'0'.repeat(6),account_number:'0'.repeat(8),account_type:'personal'};
let section='',checks=0,denials=0;
function start(name){section=name;}
function ok(value,msg){assert.ok(value,msg);checks++;}
function eq(actual,expected,msg){assert.deepEqual(actual,expected,msg);checks++;}
function clean(x){
  const serial=JSON.stringify(x);
  for(const key of ['account_number','sort_code','account_type','holder','destination_id','version_id','issued_by','closed_by',dummy.holder]){
    ok(!serial.includes(key),'Sensitive destination escaped via a list');
  }
}
async function denied(call,reason,code){
  try{await call();}
  catch(e){
    if(code)assert.equal(e.code,code,reason);
    else if(!['P0001','42501','23505','22023','23514','P0002','23502','P0003','22004','PT400','PT401','PT403','PT404','PT409','PT422'].includes(e.code))throw e;
    denials++;return;
  }
  assert.fail('Expected denial: '+reason);
}
async function run(){
  const {db,ids,as,one,val,query,close}=await createFixture();
  try{
    start('Apply migration once in a transaction');
    await db.exec("set time zone 'Europe/London'; begin;"+migration+"\ncommit;");
    const {today,end,yesterday,tomorrow}=await one('select current_date::text as today, (current_date+29)::text as end, (current_date-1)::text as yesterday, (current_date+1)::text as tomorrow');
    const issue=(member='alice',plan='Monthly',amount=1750,from=today,to=end)=>
      val('select public.ht_issue_transfer($1,$2,$3,$4,$5)',[ids[member],plan,amount,from,to]);
    const list=()=>val('select public.ht_my_transfers()');
    const adminList=()=>val('select public.ht_admin_transfers()');
    const details=id=>val('select public.ht_transfer_details($1)',[id]);
    const sent=id=>val('select public.ht_mark_transfer_sent($1)',[id]);
    const cancel=id=>val('select public.ht_cancel_transfer($1)',[id]);
    const reconcile=(id,ref,amount=1750,day=today)=>val('select public.ht_reconcile_transfer($1,$2,$3,$4)',[id,ref,amount,day]);
    const records=()=>query('select member_id,plan,amount_pence,paid_on::text,starts_on::text,ends_on::text,method,note from public.memberships');
    const own=async(id,status)=>{
      const data=await list();clean(data);ok(Array.isArray(data),'Member list must be an array');
      ok(!data.some(t=>'member_id' in t),'Member list should omit even own internal identity');
      const item=data.find(t=>t.id===id);
      ok(item,'Missing transfer');eq(item.status,status);return item;
    };
    const ownerSetup=()=>query('insert into hertech_transfers.destination(holder,sort_code,account_number,account_type) values ($1,$2,$3,$4)',Object.values(dummy));
    start('Private destination setup, grants and validation');
    await as('admin');await denied(()=>issue(),'unconfigured payee');
    await as('owner');await ownerSetup();
    await denied(ownerSetup,'singleton payee');
    for(const name of ['anon','authenticated','service_role']){
      const accessible=await query(`select c.relname from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on c.relnamespace=n.oid
        where n.nspname='hertech_transfers' and c.relkind in ('r','v','m')
          and has_schema_privilege($1,n.oid,'USAGE')
          and has_table_privilege($1,c.oid,'SELECT, UPDATE, INSERT, DELETE, TRUNCATE')`,[name]);
      eq(accessible,[],name+' must not query private transfer tables');
      const count=await val(`select count(*)::int from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname like 'ht_%transfer%'
          and has_function_privilege($1,p.oid,'EXECUTE')`,[name]);
      eq(count,name==='authenticated'?7:0,'RPC execute grants');
    }
    for(const name of ['anon','alice','admin']){
      await as(name);
      await denied(()=>query('select * from hertech_transfers.destination'),name+' direct payee read','42501');
      await denied(()=>query("update hertech_transfers.destination set holder='TEST'"),name+' direct payee edit','42501');
    }
    start('Invalid account, self-invoice and malformed orders');
    await as('admin');eq(await adminList(),[]);
    for(const target of ['admin','banned','unconfirmed','missingProfile','noUser']){
      await denied(()=>issue(target),'invalid recipient '+target);
    }
    await denied(()=>issue('alice','Free trial'),'free trial');
    await denied(()=>issue('alice','Bad plan'),'unknown plan');
    await denied(()=>issue('alice','Monthly',0),'zero amount');
    await denied(()=>issue('alice','Monthly',-1),'negative amount');
    await denied(()=>issue('alice','Monthly',1750,end,today),'reversed period');
    await denied(()=>issue('alice','Monthly',1750,yesterday,yesterday),'already expired');
    await denied(()=>issue('alice','Monthly',1750,today,'infinity'),'unbounded service');
    eq(await adminList(),[]);
    start('Open order, no competing order, lists contain no payee');
    const alice=await issue();
    ok(typeof alice==='string'&&alice.length===36,'Must return a UUID');
    await denied(()=>issue('alice','Yearly'),'duplicate open');
    const bob=await issue('bob','Other',2300);
    const all=await adminList();clean(all);eq(all.length,2);
    await as('alice');
    eq((await list()).length,1);
    const opened=await own(alice,'open');
    const ref=opened.reference;
    ok(/^HT[0-9A-F]{12}$/.test(ref),'Missing usable payment reference');
    await db.exec('begin');
    eq(await details(alice),{...dummy,reference:ref,amount_pence:1750},'Unexpected payee details');
    const headers=await val("select current_setting('response.headers',true)::jsonb");
    eq(headers,[{'Cache-Control':'private, no-store'}]);
    await db.exec('commit');
    await as('bob');
    eq((await list()).length,1);
    const bobRef=(await own(bob,'open')).reference;ok(bobRef!==ref,'Unique reference');
    await denied(()=>details(alice),'cross-account read');
    await denied(()=>sent(alice),'cross-account declaration');
    start('Role barriers for every RPC');
    for(const name of ['anon','banned','unconfirmed','missingProfile','bannedAdmin','noUser']){
      await as(name);
      await denied(()=>issue('bob'),'issue as '+name);
      await denied(list,'list as '+name);
      await denied(adminList,'admin panel as '+name);
      await denied(()=>details(alice),'details as '+name);
      await denied(()=>sent(alice),'mark as '+name);
      await denied(()=>cancel(alice),'cancel as '+name);
      await denied(()=>reconcile(alice,ref),'reconcile as '+name);
    }
    // A valid payer once had access. Check that a later suspension or loss of
    // confirmation blocks access, including to a member's own existing order.
    for(const change of [
      ['update public.profiles set is_banned=true where id=$1','update public.profiles set is_banned=false where id=$1'],
      ['update auth.users set email_confirmed_at=null where id=$1','update auth.users set email_confirmed_at=now() where id=$1']
    ]){
      await as('owner');await query(change[0],[ids.alice]);
      await as('alice');
      await denied(()=>details(alice),'previously eligible payee read');
      await denied(()=>sent(alice),'previously eligible payee declaration');
      await as('admin');
      await denied(()=>reconcile(alice,ref),'reconciliation for restricted member');
      await as('owner');await query(change[1],[ids.alice]);
    }
    await as('alice');
    await denied(()=>issue('alice'),'self-created order');
    await denied(adminList,'member reads admin list');
    await denied(()=>cancel(alice),'member cancels');
    await denied(()=>reconcile(alice,ref),'member grants self access');
    await denied(()=>query('insert into public.memberships(member_id) values ($1)',[ids.alice]),'direct grant','42501');
    await as('admin');
    await denied(()=>details(alice),'admin reads another payee response');
    await denied(()=>sent(alice),'admin marks on behalf of member');
    start('Reconciliation requires matching amount and reference');
    await denied(()=>reconcile(alice,bobRef),'wrong reference');
    await denied(()=>reconcile(alice,ref,1751),'wrong amount');
    await denied(()=>reconcile(alice,null),'missing reference');
    await denied(()=>reconcile(alice,ref,null),'missing amount');
    await denied(()=>reconcile(alice,ref,1750,null),'missing payment date');
    await denied(()=>reconcile(alice,ref,1750,yesterday),'before request');
    await denied(()=>reconcile(alice,ref,1750,tomorrow),'future payment');
    eq(await records(),[]);
    start('Declaration is not proof of funds; forbidden state transitions');
    await as('alice');await own(alice,'open');await sent(alice);
    await own(alice,'sent');
    await denied(()=>details(alice),'repeat payment advice after declaration');
    await denied(()=>sent(alice),'repeat declaration');
    await as('admin');eq(await records(),[]);
    await denied(()=>cancel(alice),'cancel sent');
    await denied(()=>issue('alice','Yearly'),'duplicate pending order');
    start('Cancelled and terminal orders cannot be replayed');
    await cancel(bob);
    await denied(()=>cancel(bob),'repeat cancellation');
    await denied(()=>reconcile(bob,bobRef,2300),'settle cancelled');
    await as('bob');await own(bob,'cancelled');
    await denied(()=>details(bob),'cancelled details');
    await denied(()=>sent(bob),'cancelled declaration');
    start('Inject membership write error to ensure atomic rollback');
    await as('owner');
    await db.exec(`create function public.artificial_decline() returns trigger language plpgsql as $$
       begin raise exception 'Synthetic rollback test' using errcode='P0099';end;$$;
       create trigger artificial_decline before insert on public.memberships for each row execute function public.artificial_decline();`);
    await as('admin');await denied(()=>reconcile(alice,ref),'insertion fault','P0099');
    eq(await records(),[]);
    await as('alice');await own(alice,'sent');
    await as('owner');await db.exec('drop trigger artificial_decline on public.memberships');
    start('Sent to paid, exactly once across queued attempts');
    await as('admin');
    // PGlite has one connection. This verifies replay only, not interconnection lock behaviour.
    const res=await Promise.allSettled([reconcile(alice,ref),reconcile(alice,ref)]);
    eq(res.filter(r=>r.status==='fulfilled').length,1,'Single successful reconciliation');
    await denied(()=>reconcile(alice,ref),'replay paid transfer');
    await denied(()=>cancel(alice),'cancel paid');
    const paid=await records();
    eq(paid.length,1);
    const {note,...row}=paid[0];
    eq(row,{member_id:ids.alice,plan:'Monthly',amount_pence:1750,paid_on:today,starts_on:today,ends_on:end,method:'Bank transfer'});
    ok(note?.includes(ref),'Membership note includes reconciliation reference');
    await as('alice');await own(alice,'paid');
    await denied(()=>sent(alice),'declare after payment');
    await denied(()=>details(alice),'payment advice after settlement');
    start('New order after terminal state, open directly to paid');
    await as('admin');
    const next=await issue('bob','Max monthly',3200);
    const again=await issue('alice','Yearly',2600);
    await cancel(again);
    await as('bob');
    const nextRef=(await own(next,'open')).reference;
    ok(![ref,bobRef].includes(nextRef),'Fresh reference');
    await as('admin');
    await db.exec('begin');
    await query('insert into public.memberships(member_id,note) values ($1,$2)',[ids.bob,nextRef]);
    await denied(()=>reconcile(next,nextRef,3200),'manually recorded duplicate');
    await db.exec('rollback');
    await reconcile(next,' '+nextRef.toLowerCase()+' ',3200);
    await denied(()=>reconcile(next,nextRef,3200),'duplicate direct settlement');
    eq((await records()).length,2);
    clean(await adminList());
    await as('bob');await own(next,'paid');
    start('Expired order never discloses bank details');
    await as('admin');
    const expired=await issue('alice');
    await as('owner');
    await query('update hertech_transfers.requests set starts_on=current_date-29,ends_on=current_date-1 where id=$1',[expired]);
    await as('alice');
    ok(!(await list()).some(item=>item.id===expired),'Expired open order not shown to payer');
    await denied(()=>details(expired),'expired destination','42501');
    await denied(()=>sent(expired),'expired declaration','42501');
    await as('admin');
    ok((await adminList()).some(item=>item.id===expired),'Admin must be able to cancel expired requests');
    await cancel(expired);
    start('Result');
    console.log('PASS: '+checks+' assertions, '+denials+' expected errors. Member isolation, destination privacy, payment state, rollback, replay.');
  }finally{await close();}
}
run().catch(e=>{console.error('FAIL:',section,e.code||e.name,String(e.message).slice(0,250));console.error(e.stack?.split('\n').filter(l=>l.includes('bank.cjs')).slice(0,3));process.exitCode=1;});
