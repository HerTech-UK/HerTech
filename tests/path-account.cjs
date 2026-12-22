'use strict';
// Run with node tests/path-account.cjs. Synthetic Supabase session and intercepted
// requests as in community-feed.cjs. No network requests reach the live service.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const site=path.resolve(__dirname,'..');
const origin='https://hertech.test';

function fakeClient(){
  const profile=id=>({id,name:'Demo '+id,email_confirmed_at:'2026-01-02',created_at:'2025-01-01',
    is_admin:id==='team',bio:'QA'});
  const users=['alpha','beta','team'].map(profile);
  let who=sessionStorage.getItem('qa-id')||null,onAuth;
  const wait=new Map();
  const m=window.qa={calls:[],pending:{},missing:false,queue:[],
    auth(id) {
      who=id;if(id)sessionStorage.setItem('qa-id',id);else sessionStorage.removeItem('qa-id');
      onAuth(id?'SIGNED_IN':'SIGNED_OUT',id?{user:profile(id)}:null);
    },
    hold(name){let release;const promise=new Promise(resolve=>release=resolve);wait.set(name,{release,promise});},
    release(name){wait.get(name).release();wait.delete(name);}
  };
  async function record(key,payload,id=who){
    m.calls.push({key,id,payload});
    if(wait.has(key)){
      m.pending[key]=true;
      await wait.get(key).promise;
      delete m.pending[key];
    }
  }
  const client={
    auth:{
      async getSession(){return {data:{session:who?{user:profile(who)}:null}};},
      onAuthStateChange(fn){onAuth=fn;},
      async signOut(){m.auth(null);return {error:null};},
      async signInWithPassword({email}){
        const id=email.split('@')[0];if(!users.find(u=>u.id===id))throw Error('Unknown fixture');
        m.auth(id);return {data:{user:profile(id)}};
      }
    },
    channel(){return {on(){return this},subscribe(){return this}};},removeChannel(){},
    rpc:async (name,payload)=>{
      const id=who;
      await record(name,payload,id);
      if(m.missing&&['ht_deletion_request','pilot_admin_counts','pilot_join'].includes(name))
        return {error:{code:'PGRST202',message:'Synthetic missing migration'}};
      if(name==='ht_deletion_request'){
        if(!id||(payload.operation!=='request'&&id!=='team'))return {error:{message:'denied'}};
        if(payload.operation==='request'){
          const row={member_id:id,requested_at:'2026-12-17T09:00:00Z'};
          m.queue=m.queue.filter(x=>x.member_id!==id).concat([row]);
          return {data:[row]};
        }
        if(payload.operation==='resolve')m.queue=m.queue.filter(x=>x.member_id!==payload.target);
        return {data:m.queue.slice()};
      }
      if(name==='pilot_admin_counts'){
        if(id!=='team')return {error:{message:'denied'}};
        return {data:{enrolled:9,first_role:6,next_role:4,mature:5,repeat:2,interest:3}};
      }
      if(name==='admin_job_stats')return {data:null};
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:0,deep_limit:1,deep_used:0,fast_days:30}};
      return {data:[]};
    },
    from(table){
      const id=who;
      const q={select(){return this},order(){return this},limit(){return this},eq(){return this},
        neq(){return this},gt(){return this},maybeSingle(){return run(true)},single(){return run(true)},
        then(resolve,reject){return run(false).then(resolve,reject)}};
      async function run(single){
        await record('read:'+table,null,id);
        if(table==='profiles')return {data:single?{email_notifications:false}:users};
        if(table==='resources')return {data:[{id:'guide',title:'Study guide',status:'approved',category:'Learning',
          format:'Article',cost:'Free',description:'An example guide.',url:'https://test.invalid/guide',
          author_id:'beta',created_at:'2026-01-02'}]};
        return {data:single?null:[]};
      }
      return q;
    }
  };
  window.supabase={createClient:()=>client};
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  const errors=[];
  try{
    const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())
          return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      if(url.hostname.includes('supabase.co'))errors.push('Unexpected direct Supabase request');
      return route.fulfill({status:200,contentType:route.request().resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient);
    const p=await context.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('console',msg=>{if(msg.type()==='error'&&!/Failed to load resource/.test(msg.text()))errors.push(msg.text().slice(0,120));});
    let confirmNext=true;
    p.on('dialog',d=>confirmNext?d.accept():d.dismiss());
    const text=async (selector,phrase)=>p.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[selector,phrase]);
    const load=async (hash,selector)=>{await p.evaluate(h=>location.hash=h,hash);await p.locator(selector).first().waitFor();};
    const calls=key=>p.evaluate(k=>qa.calls.filter(c=>c.key===k),key);
    const state=id=>p.evaluate(u=>JSON.parse(localStorage.getItem('ht-plan-1:'+u)||'null'),id);
    const login=async id=>{
      await p.click('#account [data-action=login]');
      await p.fill('#dialog #email',id+'@example.test');await p.fill('#dialog #password','mock-account');
      await p.click('#dialog [type=submit]');await text('.hp-greeting h1','Demo '+id);
      assert.equal(new URL(p.url()).hash,'#home');
    };
    const setGoal=async (focus,remember)=>{
      await p.click('.hp-greeting [href="#start"]');
      await p.fill('#hp-setup [name=focus]',focus);
      await p.fill('#hp-setup [name=skills]','Private SQL experience');
      await p.selectOption('#hp-setup [name=track]','data');
      await p.selectOption('#hp-setup [name=city]','Manchester');
      await p.locator('#hp-setup [name=saved]').setChecked(remember);
      await p.click('#hp-setup [type=submit]');await text('.hp-feature h2',focus);
    };
    const switchTo=async id=>{
      await p.evaluate(id=>qa.auth(id),id);
      await p.waitForFunction(id=>(me?.id||null)===id,id);
    };
    await p.goto(origin+'/#home');
    await p.locator('#hc-title').waitFor();
    await login('alpha');
    assert.equal(await p.locator('[data-hp-task]').count(),3);
    await setGoal('Ephemeral entry',false);
    const practice=[{key:'C++',done:1,pace:15},{key:'@impact',done:7,pace:60},{key:'A/B testing',done:3,pace:30}];
    const progress=()=>p.evaluate(()=>HTPath.practiceRecords());
    assert.equal(await p.evaluate(records=>HTPath.savePractice(records),practice),true);
    assert.deepEqual(await progress(),practice);
    assert.equal(await p.evaluate(()=>HTPath.practiceSaved()),false);
    assert.equal(await state('alpha'),null);
    await p.reload();await text('.hp-greeting h1','Demo alpha');
    assert.deepEqual(await progress(),[]);
    assert.equal(await p.evaluate(records=>{
      HTPath.savePractice(records);
      return HTPath.enablePracticeSave();
    },practice),true);
    assert.equal(await p.evaluate(()=>HTPath.practiceSaved()),true);
    assert.deepEqual((await state('alpha')).practice,practice);
    await p.evaluate(records=>{
      const row=records[0];
      HTPath.savePractice([
        null,{...row,key:'@bad\nvalue'},{...row,key:'<tag>'},{...row,key:'X'.repeat(65)},
        {...row,done:8},{...row,done:1.5},{...row,pace:0},
        {...row,cv:'Private CV',role:'Private job',advert:'Private JD'},...records,
        ...Array.from({length:40},(_,i)=>({...row,key:'@topic'+i}))
      ]);
      HTPath.practiceRecords()[0].done=6;
    },practice);
    assert.equal((await progress()).length,30);
    assert.deepEqual((await progress()).slice(0,3),practice);
    assert.deepEqual((await state('alpha')).practice,await progress());
    await p.evaluate(records=>HTPath.savePractice(records),practice);
    assert.doesNotMatch(await p.innerText('#app'),/Ephemeral entry/);
    const alpha='Private alpha <b>plan</b>';
    await setGoal(alpha,true);
    assert.equal(await p.locator('.hp-feature h2 b').count(),0);
    await p.check('.hp-task input:not(:disabled)');
    assert.equal((await state('alpha')).done.length,1);
    await load('#journal','#hp-journal');
    for(const name of ['project','action','outcome'])await p.fill('#hp-journal [name='+name+']','Alpha-private-'+name);
    await p.check('#hp-journal [name=confirmed]');await p.click('#hp-journal button');
    await text('#hp-projects','Alpha-private-project');
    await load('#r-guide','[data-hp-book="r:guide"]');await p.click('[data-hp-book="r:guide"]');
    assert.deepEqual((await state('alpha')).bookmarks,['r:guide']);
    assert.doesNotMatch(JSON.stringify(await p.evaluate(()=>qa.calls)),/Private alpha|Alpha-private|Private SQL/);
    await load('#home','.hp-greeting h1');await p.reload();await text('.hp-feature h2',alpha);
    assert.deepEqual(await progress(),practice);
    assert.equal(await p.locator('.hp-task input:checked:not(:disabled)').count(),1);
    assert.equal(await p.locator('.hp-fav').count(),1);
    await switchTo('beta');await text('.hp-greeting h1','Demo beta');
    assert.deepEqual(await progress(),[]);
    assert.equal(await p.evaluate(()=>HTPath.practiceSaved()),false);
    assert.doesNotMatch(await p.innerText('#app'),/Private alpha/);
    assert.equal(await p.locator('.hp-fav').count(),0);
    assert.equal(await p.locator('.hp-task input:checked').count(),0);
    await load('#journal','#hp-journal');assert.equal(await p.locator('#hp-projects article').count(),0);
    await load('#home','.hp-greeting');await setGoal('Private beta',true);
    await load('#account','.hp-control');await p.click('#app [data-action=logout]');
    await p.locator('#hc-title').waitFor();
    assert.doesNotMatch(await p.innerText('#app'),/Private beta|Private alpha/);
    await login('alpha');await text('.hp-feature h2',alpha);
    assert.deepEqual(await progress(),practice);
    await load('#journal','#hp-journal');await text('#hp-projects','Alpha-private-project');
    await load('#start','#hp-setup');
    const remember=p.locator('#hp-setup [name=saved]');
    assert.equal(await remember.isChecked(),true);
    await remember.uncheck();confirmNext=false;await p.click('#hp-setup [type=submit]');
    assert.equal((await state('alpha')).focus,alpha);
    confirmNext=true;await p.click('#hp-setup [type=submit]');await text('.hp-feature h2',alpha);
    assert.equal(await state('alpha'),null);
    assert.equal((await state('beta')).focus,'Private beta');
    await p.reload();await text('.hp-greeting h1','Demo alpha');
    assert.deepEqual(await progress(),[]);
    assert.doesNotMatch(await p.innerText('#app'),/Private alpha|Private beta/);
    console.log('PASS signed-in home, consent on/off, journal, bookmarks, account switch and login isolation');

    await load('#account','.hp-control');await p.click('#app [href="#pilot"]');
    await p.locator('[data-hp=share]').waitFor();
    assert.equal(await p.locator('[data-hp=summary]').count(),0);
    await p.evaluate(()=>{qa.missing=true;});
    await p.click('[data-hp=share]');await text('.hp-body [role=status]','Sharing unavailable');
    await load('#account','.hp-control');await p.click('#app [href="#delete-account"]');
    await p.click('#hp-delete button');assert.equal((await calls('ht_deletion_request')).length,0);
    await p.check('#hp-delete input');await p.click('#hp-delete button');
    await text('#hp-delete-state','Could not confirm');
    assert.match(await p.getAttribute('#hp-delete-state a','href'),/^mailto:/);
    await p.evaluate(()=>{qa.missing=false;});await p.click('#hp-delete button');
    await text('#hp-delete-state','Request recorded.');
    const deletion=(await calls('ht_deletion_request')).at(-1);
    assert.deepEqual(deletion,{key:'ht_deletion_request',id:'alpha',payload:{operation:'request',target:null}});
    assert.equal(await p.evaluate(()=>me.id),'alpha');
    await p.evaluate(()=>qa.hold('ht_deletion_request'));await p.click('#hp-delete button');
    await p.waitForFunction(()=>qa.pending.ht_deletion_request);
    await switchTo('beta');await p.locator('#hp-delete button:enabled').waitFor();
    await p.evaluate(()=>qa.release('ht_deletion_request'));await p.waitForFunction(()=>!qa.pending.ht_deletion_request);
    assert.equal(await p.textContent('#hp-delete-state'),'');
    await load('#admin','#app .empty');
    assert.equal(await p.locator('[data-hp=summary],[data-hp-requests]').count(),0);
    await switchTo('team');await p.locator('[data-hp=summary]').waitFor();
    await p.evaluate(()=>{qa.missing=true;});
    await p.click('[data-hp=summary]');await text('[data-hp-dashboard]','Totals unavailable');
    await p.click('details:has([data-hp-requests]) summary');await p.click('[data-hp-requests]');
    await text('#hp-requests','Could not confirm');
    await p.evaluate(()=>{qa.missing=false;});
    await p.click('[data-hp=summary]');await text('[data-hp-dashboard]','40.0%');
    await text('[data-hp-dashboard]','Not connected to billing');
    await p.click('[data-hp-requests]');await text('#hp-requests','Demo alpha');
    await p.click('[data-hp-resolve="alpha"]');await text('#hp-requests','No open requests.');
    assert.deepEqual((await calls('ht_deletion_request')).at(-1).payload,{operation:'resolve',target:'alpha'});
    await switchTo('alpha');await p.locator('#app .empty').first().waitFor();
    assert.equal(await p.locator('.hp-admin,#hp-requests').count(),0);
    await switchTo(null);await load('#delete-account','#app [href^="mailto:"]');
    assert.equal(await p.locator('#hp-delete').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS pilot and deletion controls, optional RPC fallback, delayed response guard, admin totals and request queue');
  }catch(err){console.error('Page errors',errors);throw err;}finally{await browser.close();}
})().catch(err=>{console.error(err.stack?.slice(0,1200));process.exitCode=1;});
