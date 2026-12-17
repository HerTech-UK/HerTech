'use strict';
// node --test tests/pilot.test.cjs (Playwright and Chromium). All network routes intercepted.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const base=path.join(__dirname,'..');
const token='e6b52d30-39bc-41bf-b3d2-82ac07237b9b';
async function page(t) {
  const browser=await chromium.launch({headless:true});
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:320,height:840},serviceWorkers:'block'});
  const errors=[],requests=[];
  t.after(()=>{assert.deepEqual(errors,[]);assert.deepEqual(requests,[])});
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(3300);
  p.on('dialog',d=>d.accept());
  await p.route('**/*',route=>{
    if(route.request().url()==='https://test.invalid/')return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><body><main></main><button data-pilot-interest>Feedback</button></body></html>'});
    requests.push(route.request().url());
    return route.abort();
  });
  await p.goto('https://test.invalid/');
  await p.addStyleTag({path:path.join(base,'pilot.css')});
  await p.addScriptTag({path:path.join(base,'pilot.js')});
  await p.evaluate(token=>{
    const main=document.querySelector('main');
    Object.assign(window,{
      lang:'zh',accountEpoch:0,me:null,admin:false,db:{failed:false},today:'2026-10-23',
      isAdmin(){return admin;},ukDate(){return today;},
      redraw(){main.innerHTML=HTPilot.page();HTPilot.mount();},
      switchAccount(id,team=false){accountEpoch++;me=id?{id}:null;admin=team;redraw();},
      job(){return {confirmed:'Private sample CV',ad:'Sensitive job advert',frozen:{copy:'Private version'},practice:'Private answer'};},
      stats:{enrolled:8,first_role:6,next_role:4,mature:5,repeat:3,interest:2},
      calls:[],error:null,
      sb:{async rpc(name,params){
        calls.push({name,params});
        if(error)return {error};
        if(name==='pilot_admin_counts')return {data:stats};
        if(name==='pilot_join')return {data:token};
        return {data:true};
      }},
      counts(){return [...document.querySelectorAll('.hp-cell strong')].map(el=>el.textContent);}
    });
    window.redraw();
  },token);
  return p;
}
test('off by default; local opt-in deduplicates a role, excludes examples and never uploads',async t=>{
  const p=await page(t);
  assert.equal(await p.evaluate(()=>HTPilot.complete(job())),false);
  await p.click('[data-pilot-interest]');
  assert.equal(await p.evaluate(()=>localStorage.length),0);
  assert.equal(await p.locator('[data-hp=share]').count(),0);
  await p.click('[data-hp=local]');
  assert.equal(await p.evaluate(()=>HTPilot.complete({...job(),sample:true})),false);
  assert.equal(await p.evaluate(()=>HTPilot.complete({...job(),frozen:null})),false);
  assert.deepEqual(await p.evaluate(()=>{
    const d=job();
    return [HTPilot.complete(d),HTPilot.complete({...d}),HTPilot.complete(job())];
  }),[true,false,true]);
  assert.deepEqual(await p.evaluate(()=>counts()),['2','观察中','未点击']);
  await p.click('[data-pilot-interest]');
  await p.evaluate(()=>{today='2026-10-30';HTPilot.complete(job());redraw();});
  assert.deepEqual(await p.evaluate(()=>counts()),['3','已复用','已点击']);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/Private|Sensitive/);
  assert.deepEqual(await p.evaluate(()=>calls),[]);
  await p.evaluate(()=>switchAccount('alice'));
  assert.deepEqual(await p.evaluate(()=>counts()),[]);
  await p.evaluate(()=>switchAccount(null));
  await p.click('[data-hp=clear]');
  assert.equal(await p.evaluate(()=>localStorage.length),0);
});
test('UK day eight is too late; shared pilot starts with new events only; withdrawal erases consent and counts',async t=>{
  const p=await page(t);
  await p.evaluate(()=>switchAccount('alice'));
  await p.click('[data-hp=local]');
  await p.evaluate(()=>{HTPilot.complete(job());today='2026-10-31';HTPilot.complete(job());});
  assert.deepEqual(await p.evaluate(()=>counts()),['2','未复用','未点击']);
  await p.click('[data-hp=share]');
  assert.equal(await p.evaluate(()=>calls.length),1);
  await p.evaluate(()=>{const d=job();HTPilot.complete(d);HTPilot.complete(d);});
  await p.click('[data-pilot-interest]');
  await p.click('[data-pilot-interest]');
  const events=await p.evaluate(()=>calls);
  assert.deepEqual(events.map(v=>v.name),['pilot_join','pilot_record','pilot_record']);
  assert.equal(events[1].params.p_token,token);
  assert.equal(events[1].params.p_member,'alice');
  assert.equal(events[1].params.p_kind,'role');
  assert.match(events[1].params.p_role,/^[0-9a-f-]{36}$/i);
  assert.deepEqual(events[2].params,{p_kind:'interest',p_member:'alice',p_token:token,p_role:null});
  assert.doesNotMatch(JSON.stringify(events),/Private|Sensitive/);
  await p.evaluate(()=>switchAccount('bob'));
  assert.deepEqual(await p.evaluate(()=>counts()),[]);
  await p.evaluate(()=>switchAccount('alice'));
  await p.click('[data-hp=leave]');
  assert.equal(await p.evaluate(()=>calls.at(-1).name),'pilot_leave');
  assert.equal(await p.evaluate(()=>localStorage.length),0);
  assert.equal(await p.evaluate(()=>HTPilot.complete(job())),false);
});
test('missing migration, withdrawal failure and account switch do not authorise new sharing',async t=>{
  const p=await page(t);
  await p.evaluate(()=>{switchAccount('alice');error='migration missing';});
  await p.click('[data-hp=share]');
  assert.match(await p.locator('.hp-body [role=status]').innerText(),/暂时无法/);
  assert.equal(await p.evaluate(()=>HTPilot.complete(job())),false);
  await p.evaluate(()=>{error=null;});
  await p.click('[data-hp=share]');
  await p.evaluate(()=>{error='offline';});
  await p.click('[data-hp=leave]');
  assert.match(await p.locator('.hp-body [role=status]').innerText(),/联网重试/);
  assert.equal(await p.evaluate(()=>HTPilot.complete(job())),false);
  await p.evaluate(()=>{error=null;});
  await p.click('[data-hp=leave]');
  await p.evaluate(()=>{sb.rpc=async()=>new Promise(resolve=>{window.release=resolve;});});
  await p.click('[data-hp=share]');
  await p.evaluate(token=>{switchAccount('bob');release({data:token});},token);
  assert.equal(await p.evaluate(()=>localStorage.length),0);
});
test('only administrators can see aggregate counts; no ratio before maturity or made-up order count',async t=>{
  const p=await page(t);
  await p.evaluate(()=>switchAccount('ordinary'));
  assert.equal(await p.locator('[data-hp=summary]').count(),0);
  await p.evaluate(()=>switchAccount('owner',true));
  assert.equal(await p.locator('[data-hp=share]').count(),0);
  await p.click('[data-hp=summary]');
  assert.deepEqual(await p.evaluate(()=>counts()),['8','6','4','60.0%','3 / 5','2']);
  assert.match(await p.locator('.hp-admin').innerText(),/真实订单.*尚未接入/);
  await p.evaluate(()=>{stats.mature=0;stats.repeat=0;lang='en';redraw();});
  await p.click('[data-hp=summary]');
  assert.equal((await p.evaluate(()=>counts()))[3],'—');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await p.evaluate(()=>{stats.first_role='<img src="test">';});
  await p.click('[data-hp=summary]');
  assert.match(await p.locator('[data-hp-dashboard]').innerText(),/unavailable/);
});
