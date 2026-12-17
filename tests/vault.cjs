'use strict';
// Browser regression test against local project files. All requests intercepted.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const origin='https://studio.test';
function fake() {
  const profile=id=>({id,name:'Tester',bio:'QA',created_at:'2025-01-01',email_confirmed_at:'2025-01-01'});
  let uid=null,notify;
  const copies={};
  const activity=window.fixture={
    touches:[],copies,
    login(id){uid=id;notify(id?'SIGNED_IN':'SIGNED_OUT',id?{user:profile(id)}:null);}
  };
  const db={
    auth:{async getSession(){return {data:{session:null}}},onAuthStateChange(fn){notify=fn;}},
    channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
    async rpc(){return {data:[]}},functions:{async invoke(){return {data:{}}}},
    from(table){
      const owner=uid;let action='get',payload;
      const result=async single=>{
        if(table==='profiles')return {data:['alpha','beta'].map(profile)};
        if(table!=='studio_backups')return {data:single?null:[]};
        activity.touches.push(action);
        if(activity.fail)return {error:'disabled'};
        if(action==='get'&&activity.wait)await new Promise(resolve=>activity.release=resolve);
        if(action==='delete'){delete copies[owner];return {data:{updated_at:Date.now()}};}
        if(payload)copies[owner]={snapshot:structuredClone(payload.snapshot),updated_at:new Date().toISOString()};
        return {data:structuredClone(copies[owner])||null};
      };
      return {order(){return this},select(){return this},eq(){return this},limit(){return this},gt(){return this},then(a,b){return result(false).then(a,b)},maybeSingle(){return result(true)},
        update(v){action='update';payload=v;return this},insert(v){action='insert';payload=v;return this},delete(){action='delete';return this}};
    }
  };
  window.supabase={createClient:()=>db};
}
(async()=>{
  const browser=await chromium.launch({args:['--disable-background-networking'],
    downloadsPath:path.resolve(process.env.HT_TEST_DOWNLOADS||process.cwd())});
  try{
    const ctx=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true});
    await ctx.addInitScript(fake);
    await ctx.route('**/*',r=>{
      const url=new URL(r.request().url());
      if(url.origin!==origin)return r.fulfill({status:200,body:'',contentType:r.request().resourceType()==='stylesheet'?'text/css':'application/javascript'});
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return r.fulfill({status:404,body:''});
      if(url.pathname==='/'){
        const html=fs.readFileSync(file,'utf8');
        return r.fulfill({status:200,body:html,contentType:'text/html'});
      }
      return r.fulfill({path:file});
    });
    let accept=true;
    const errors=[];
    const init=async()=>{
      const page=await ctx.newPage();
      page.setDefaultTimeout(4500);
      page.on('dialog',d=>accept?d.accept():d.dismiss());
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(origin+'/#studio');
      await page.waitForFunction(()=>db.loaded&&!db.failed&&window.HTVault&&document.querySelector('.hv-bar'));
      return page;
    };
    const p=await init();
    const act=async id=>p.locator('[data-ht="'+id+'"]').first().click();
    const input=id=>p.locator('[data-hv="'+id+'"]');
    const summary=()=>p.evaluate(()=>HTStudio.summary());
    const cloud=async op=>{await act('cloud-menu');await act('cloud-'+op);await p.waitForSelector('#ht[aria-busy=false]')};
    const login=async uid=>{await p.evaluate(id=>fixture.login(id),uid);await p.waitForFunction(id=>(me?.id||null)===id&&document.querySelector('#ht[aria-busy=false]'),uid)};
    const read=()=>p.evaluate(()=>localStorage.getItem(HTVault.key(me?.id)));
    const reload=async()=>{await p.reload();await p.waitForFunction(()=>db.loaded&&!db.failed&&document.querySelector('.hv-bar'))};
    await input('role').fill('Junior Analyst');
    accept=false;await act('device-on');accept=true;
    assert.equal(await read(),null);
    await reload();assert.equal(await input('role').inputValue(),'');
    await act('device-on');
    await input('role').fill('Analyst');
    await input('company').fill('Example');
    await input('ad').fill('SQL, Excel and basic Python skills required.');
    await act('check');
    const evidence='I used SQL and Python to verify project outputs for my team.';
    await input('evidence').fill(evidence);
    await input('checked').check();await act('confirm');
    await input('copy').fill('CV_FINAL_123');
    await p.click('[data-tab=letter]');await input('letter').fill('LETTER_FINAL');
    await p.click('[data-tab=answer]');await input('answer').fill('ANSWER_FINAL');
    await input('approved').check();await act('freeze');await act('pin-submission');
    await input('practice').fill('My first response');await act('next');await input('practice').fill('NEXT_ANSWER');await input('note').fill('PRIVATE_NOTE');
    assert.equal((await summary()).applied,true);
    await reload();
    assert.equal(await input('practice').inputValue(),'NEXT_ANSWER');
    assert.equal(await input('note').inputValue(),'PRIVATE_NOTE');
    assert.match(await p.innerText('#ht'),/CV_FINAL_123/);
    assert.equal(await p.locator('[data-ht=revise]').count(),0);
    const downloading=p.waitForEvent('download');
    await act('bundle');
    const file=await downloading;
    assert.equal(file.suggestedFilename(),'HerTech-application.txt');
    const exported=fs.readFileSync(await file.path(),'utf8');
    await file.delete();
    assert.match(exported,/CV_FINAL_123[\s\S]+LETTER_FINAL[\s\S]+ANSWER_FINAL/);
    assert.doesNotMatch(exported,/PRIVATE_NOTE|NEXT_ANSWER/);
    await p.evaluate(()=>HTStudio.startNew());
    await input('ad').fill('Excel and Python for product reporting');
    await act('check');assert.equal(await input('evidence').inputValue(),evidence);
    await reload();assert.equal((await summary()).roles.length,2);
    await p.evaluate(()=>HTStudio.resume(1));assert.equal(await input('practice').inputValue(),'NEXT_ANSWER');
    await p.evaluate(()=>HTStudio.resume(1));await act('drop-role');
    await reload();assert.equal((await summary()).roles.length,1);
    assert.equal(await input('practice').inputValue(),'NEXT_ANSWER');
    const second=await init();
    await input('note').fill('Changes on another tab');
    await second.locator('[data-ht=device-reload]').waitFor();
    assert.equal((await second.evaluate(()=>HTStudio.summary())).stored,false);
    await act('clear');assert.equal(await read(),null);
    await second.waitForFunction(()=>HTStudio.summary()===null);await second.close();
    await p.evaluate(()=>HTStudio.fromProject('Private project note'));
    await input('ad').fill('A project role');await act('check');
    assert.equal(await input('evidence').inputValue(),'Private project note');
    assert.equal(await input('checked').isChecked(),false);
    await login('alpha');await act('device-on');
    assert.deepEqual(await p.evaluate(()=>fixture.touches),[]);
    await cloud('push');
    assert.deepEqual(await p.evaluate(()=>fixture.touches),['get','insert']);
    await cloud('push');
    assert.deepEqual(await p.evaluate(()=>fixture.touches),['get','insert','get','update']);
    await login('beta');
    assert.equal(await summary(),null);
    assert.equal(await read(),null);
    await login(null);assert.equal(await summary(),null);
    await login('alpha');assert.equal(await input('evidence').inputValue(),'Private project note');
    await act('clear');assert.equal(await summary(),null);
    await cloud('pull');assert.equal(await input('evidence').inputValue(),'Private project note');
    assert.equal(await read(),null);
    await p.evaluate(()=>fixture.fail=true);await cloud('push');assert.equal(await input('evidence').inputValue(),'Private project note');
    await p.evaluate(()=>{fixture.wait=true;fixture.fail=false;});
    await act('cloud-menu');await act('cloud-pull');await p.waitForFunction(()=>!!fixture.release);
    await login('beta');await p.evaluate(()=>fixture.release());assert.equal(await summary(),null);
    await login('alpha');await p.evaluate(()=>fixture.wait=false);await cloud('erase');assert.equal(await p.evaluate(()=>!!fixture.copies.alpha),false);
    for(const width of [320,375,768,1280]){
      await p.setViewportSize({width,height:895});
      assert((await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)));
    }
    assert.deepEqual(errors,[]);
    console.log('PASS private studio: opt-in, reload, locked versions, repeat role, downloads, tab conflict, clear, user switch, manual cloud backup, outage and stale responses');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
