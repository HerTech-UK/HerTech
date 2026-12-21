'use strict';
const { chromium } = require('playwright');
const { createFixture } = require('./fixture.cjs');
const assert = require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'../..');
const origin='https://transfer.test';
function simulate({members,language}){
  let actor='admin',onAuth;
  const getPerson=()=>members[actor]?{...members[actor],email_confirmed_at:members[actor].confirmed_at}:null;
  window.takeRole=(role)=>{actor=role;onAuth(role?'SIGNED_IN':'SIGNED_OUT',role?{user:getPerson()}:null);};
  localStorage.setItem('hertech-lang',language);
  for(const x of Object.values(members))localStorage.setItem('hertech-welcome-'+x.id,'1');
  window.supabase={createClient:()=>({
    auth:{async getSession(){return {data:{session:{user:getPerson()}}}},onAuthStateChange(fn){onAuth=fn}},
    channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
    functions:{invoke(){throw Error('No functions in this isolated test')}},
    async rpc(name,args){
      if(name==='admin_members')return {data:actor==='admin'?Object.values(members):null};
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:0,deep_limit:1,deep_used:0,fast_days:30}};
      if(name==='admin_job_stats')return {data:null};
      if(name.startsWith('ht_'))return window.mockDb(actor,name,args||{});
      return {data:[]};
    },
    from(table) {
      const q={select(){return this},order(){return this},eq(){return this},neq(){return this},gt(){return this},limit(){return this},
        async maybeSingle(){return {data:table==='profiles'?{email_notifications:false}:null}},
        then(ok,err){
          let data=table==='profiles'?Object.values(members):[];
          return (table==='memberships'?window.mockDb(actor,'ledger',{}):Promise.resolve({data})).then(ok,err);
        }};
      return q;
    }
  })};
}
async function run(browser,width,language) {
  const {db,ids,as,one,val,query,close}=await createFixture();
  const context=await browser.newContext({viewport:{width,height:880},locale:'en-GB',serviceWorkers:'block'});
  const errors=[],calls=[],dialogs=[];
  let allowed=true,stage='initialise';
  try{
    const migration=fs.readFileSync(path.join(base,'supabase-migration-013-transfers.sql'),'utf8');
    await db.exec("set time zone 'Europe/London'; begin;"+migration+"\ncommit;");
    await query("insert into hertech_transfers.destination(holder,sort_code,account_number,account_type) values ($1,$2,$3,$4)",['SYNTHETIC PAYEE','0'.repeat(6),'0'.repeat(8),'personal']);
    const {today,end}=await one('select current_date::text as today,(current_date+29)::text as end');
    const members={};
    for(const role of ['admin','alice','bob','banned','unconfirmed'])members[role]={id:ids[role],is_admin:role==='admin',is_banned:role==='banned',confirmed_at:role==='unconfirmed'?null:'2024-03-01',name:'Offline '+role,email:role+'@example.org',created_at:'2024-02-28',answers:0,questions:0,messages_sent:0,beans:0,resources:0,swaps:0};
    let next=Promise.resolve();
    await context.exposeFunction('mockDb',(actor,fn,args)=>{
      const job=next.then(async()=>{
        calls.push([actor,fn]);
        await as(actor||'anon');
        if(fn==='ledger')return {data:await query('select id,member_id,plan,amount_pence,paid_on::text,starts_on::text,ends_on::text,method,note,now()::text as created_at from public.memberships')};
        const names={ht_admin_transfers:[],ht_my_transfers:[],ht_issue_transfer:['p_member_id','p_plan','p_amount_pence','p_starts_on','p_ends_on'],ht_transfer_details:['p_id'],ht_mark_transfer_sent:['p_id'],ht_reconcile_transfer:['p_id','p_reference','p_amount_pence','p_paid_on'],ht_cancel_transfer:['p_id']}[fn];
        if(!Array.isArray(names))return {data:[]};
        assert.deepEqual(Object.keys(args).sort(),names.slice().sort(),'RPC signature '+fn);
        const data=await val('select public.'+fn+'('+names.map((name,i)=>name+'=> $'+(i+1)).join(',')+')',names.map(n=>args[n]));
        return {data:data??null,error:null};
      }).catch(e=>{errors.push([actor,fn,e.code||e.name,e.message.slice(0,120)]);return {error:{message:'Isolated database rejected request'}}});
      next=job.then(()=>{});
      return job;
    });
    await context.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin){
        const file=path.resolve(base,'.'+(u.pathname==='/'?'/index.html':u.pathname));
        if(file.startsWith(base+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});
        return r.fulfill({status:404,body:''});
      }
      if(u.hostname.includes('supabase.co')||u.hostname.includes('stripe.com'))errors.push('Unexpected backend request');
      return r.fulfill({status:200,contentType:r.request().resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(simulate,{members,language});
    const p=await context.newPage();
    p.on('pageerror',err=>errors.push(err.message.slice(0,140)));
    p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('resource'))errors.push(m.text().slice(0,130))});
    p.on('dialog',async d=>{dialogs.push(d.type());if(allowed)await d.accept();else await d.dismiss()});
    p.setDefaultTimeout(6000);
    const actor=async name=>{
      await p.evaluate(x=>window.takeRole(x),name);
      await p.waitForFunction(id=>(me?.id||null)===id,ids[name]||null);
      await p.waitForTimeout(190);
    };
    const to=async hash=>{
      await p.evaluate(h=>{location.hash=h},hash);
      await p.waitForFunction(h=>location.hash===h,hash);await p.waitForTimeout(120);
    };
    const same=(s,n)=>p.locator(s).count().then(k=>assert.equal(k,n,'Unexpected count '+s));
    const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow at '+stage);
    const sent='[data-ht-transfer="sent"]',details='[data-ht-transfer="details"]';
    const record='[data-bank-order]',root='#ht-bank-member';
    const issue='[data-bank-issue="'+ids.alice+'"]';
    const stageData=async()=>p.evaluate(()=>({hash:location.hash,admin:!!document.getElementById('ht-bank-admin'),member:!!document.getElementById('ht-bank-member'),adminText:document.querySelector('#ht-bank-admin')?.innerText.slice(0,256),memberText:document.querySelector('#ht-bank-member')?.innerText.slice(0,256),width:document.documentElement.scrollWidth}));
    try{
      stage='admin first';
      await p.goto(origin+'/#admin');
      await p.waitForSelector(issue);
      await p.waitForSelector('#ht-bank-admin .hba-list p:not([role])');
      await same('[data-bank-issue]',2);await fits();
      stage='issue';
      await p.click(issue);
      await p.selectOption('#ht-bank-issue-form [name=plan]','Monthly');
      await p.fill('#ht-bank-issue-form [name=amount]','17.99');
      await p.fill('#ht-bank-issue-form [name=starts_on]',today);
      await p.fill('#ht-bank-issue-form [name=ends_on]',end);
      await fits();
      await p.click('#ht-bank-issue-form [type=submit]');
      await p.waitForSelector(record+'[data-status=open]');
      const ref=await p.locator(record+' bdi').textContent();
      assert(/^HT[A-Z0-9]{12}$/.test(ref));
      assert.equal(calls.filter(c=>c[1]==='ht_issue_transfer').length,1);
      assert.equal(await p.evaluate(()=>location.hash),'#admin');
      stage='other member';
      await actor('bob');
      await same('#ht-bank-admin',0);await same('[data-bank-issue]',0);
      await to('#membership');await same(root,1);
      await same(details,0);await same(sent,0);
      stage='intended member';
      await actor('alice');
      await p.waitForSelector(details);
      await same(details,1);await same(sent,1);
      assert.equal((await p.locator(root+' [data-reference]').textContent()),ref);
      await same('[data-action=buy-plan]',0);
      await p.click(details);await p.waitForSelector(root+' .htb-details bdi');
      await fits();
      assert((await p.locator('.htb-details').innerText()).includes('SYNTHETIC PAYEE'));
      stage='route change hides details';
      await to('#terms');
      assert(!(await p.locator('body').innerText()).includes('SYNTHETIC PAYEE'));
      await to('#membership');
      await p.waitForSelector(details);
      await same(root+' .htb-details bdi',0);
      await p.click(details);await p.waitForSelector(root+' .htb-details bdi');
      stage='member confirm';
      allowed=false;await p.click(sent);
      assert.equal(calls.filter(c=>c[1]==='ht_mark_transfer_sent').length,0);
      allowed=true;await p.click(sent);await p.waitForSelector(root+' [data-state=sent]');
      assert.equal(calls.filter(c=>c[1]==='ht_mark_transfer_sent').length,1);
      await same(details,0);await same(sent,0);
      await next;
      await as('owner');assert.equal(await val('select count(*)::int from public.memberships'),0);
      stage='admin review';
      await actor('admin');await to('#admin');
      await p.waitForSelector(record+'[data-status=sent]');
      await same('[data-bank-cancel]',0);
      await p.click('[data-bank-reconcile]');
      await p.fill('#ht-bank-reconcile-form [name=reference]',ref);
      await p.fill('#ht-bank-reconcile-form [name=amount]','17.98');
      await p.fill('#ht-bank-reconcile-form [name=paid_on]',today);
      await p.click('#ht-bank-reconcile-form [type=submit]');
      await p.waitForSelector('#ht-bank-admin [data-bank-alert]:not(:empty)');
      assert.equal(calls.filter(c=>c[1]==='ht_reconcile_transfer').length,0);
      stage='admin payment confirmed';
      await p.fill('#ht-bank-reconcile-form [name=amount]','17.99');
      await p.click('#ht-bank-reconcile-form [type=submit]');
      await p.waitForSelector(record+'[data-status=paid]',{state:'attached'});
      await same('[data-bank-reconcile]',0);
      await same('.dash-table button[data-table=memberships]',1);
      assert.equal(calls.filter(c=>c[1]==='ht_reconcile_transfer').length,1);
      stage='member sees paid';
      await actor('alice');await to('#membership');await p.waitForSelector(root+' [data-state=paid]');
      await same(sent,0);await same(details,0);
      assert.equal(await p.evaluate(()=>[...Object.values(localStorage),...Object.values(sessionStorage)].some(v=>v.includes('SYNTHETIC PAYEE'))),false);
      await actor(null);await same(details,0);
      assert(!(await p.locator('body').innerText()).includes(ref));
      await next;await as('owner');
      assert.deepEqual(await query('select member_id,plan,amount_pence,method,note from public.memberships'),[{member_id:ids.alice,plan:'Monthly',amount_pence:1799,method:'Bank transfer',note:ref}]);
      assert.deepEqual(errors,[]);
      assert.deepEqual(dialogs,['confirm','confirm','confirm','confirm']);
      console.log('PASS',width,language,'whole website + offline database: admin issue, account isolation, routing, member report, checks, single reconciliation, visible receipt, logout.');
    }catch(e){console.log(stage,await stageData(),calls.slice(-8),errors);throw e;}
  }finally{await context.close();await close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking']});
  try{await run(browser,1366,'en');await run(browser,390,'zh')}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,540));process.exitCode=1});
