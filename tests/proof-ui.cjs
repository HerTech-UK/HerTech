'use strict';
// Run with Playwright Chromium. The actual HTML, router and proof scripts run
// against an in-memory Supabase double. Every browser request is intercepted.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const site=path.resolve(__dirname,'..');
const origin='https://hertech.test';

function fakeClient(){
  const users=['alpha','beta'].map(id=>({id,name:'Demo '+id,bio:'QA',email_confirmed_at:'2026-01-02',created_at:'2025-01-01'}));
  let user=users[0],notify;
  const qa=window.qa={calls:[],reply:null,hold:false,
    switchTo(id){
      user=users.find(x=>x.id===id);
      notify(user?'SIGNED_IN':'SIGNED_OUT',user?{user}:null);
    }};
  const client={
    auth:{
      async getSession(){return {data:{session:{user}}};},
      onAuthStateChange(fn){notify=fn;}
    },
    channel(){return {on(){return this},subscribe(){return this}};},removeChannel(){},
    async rpc(){return {data:[]};},
    from(table){
      const data=table==='profiles'?users:[];
      const q={select(){return this},order(){return this},limit(){return this},eq(){return this},
        neq(){return this},gt(){return this},maybeSingle(){return Promise.resolve({data:null})},
        single(){return this.maybeSingle()},then(resolve,reject){return Promise.resolve({data}).then(resolve,reject)}};
      return q;
    },
    functions:{async invoke(name,{body}){
      if(name==='notify')return {data:null};
      qa.calls.push({name,body});
      const response=qa.reply;
      if(qa.hold)await new Promise(resolve=>{qa.release=()=>{qa.hold=false;delete qa.release;resolve()};});
      return response;
    }}
  };
  window.supabase={createClient:()=>client};
  // Keep clipboard assertions local to this page.
  Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){qa.copied=value;}}});
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try {
    const errors=[];
    const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block',viewport:{width:390,height:844}});
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin===origin){
        const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())
          return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      if(url.hostname.endsWith('.supabase.co')||url.hostname.endsWith('.anthropic.com')||request.method()!=='GET')
        errors.push('Unexpected request to '+url.hostname);
      return route.fulfill({status:200,contentType:request.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient);
    const p=await context.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push(e.message));
    const click=key=>p.locator('[data-pr="'+key+'"]').first().click();
    const calls=()=>p.evaluate(()=>qa.calls);
    const draft=p.locator('#pr-text'),approved=p.locator('#pr-check'),send=p.locator('[data-pr="online"]');
    const requirement='Use Python to clean sensor data.';
    const source='I cleaned sensor data using Python and removed duplicate records.';
    const ad='Private vacancy Alpha\n'+requirement+'\nSQL is desirable.';
    const evidence='I designed a prototype in Figma for client Vellum.\n'+source+'\nI queried sales records in SQL.';
    const suggestion='Removed duplicate records and cleaned sensor data using Python.';
    const submit=async(vacancy=ad,projects=evidence)=>{
      await p.locator('#pr-ad').fill(vacancy);
      await p.locator('#pr-evidence').fill(projects);
      await p.locator('#pr-form [type=submit]').click();
      await p.waitForURL(origin+'/#proof-result');
      await p.locator('#pr-title').waitFor();
    };
    const switchTo=async id=>{
      await p.evaluate(id=>qa.switchTo(id),id);
      await p.waitForFunction(id=>(me?.id||null)===id,id);
      await p.locator('#pr-ad').waitFor();
      assert.equal(await p.inputValue('#pr-ad'),'');
      assert.equal(await p.inputValue('#pr-evidence'),'');
    };
    await p.goto(origin+'/#proof');
    await p.waitForFunction(()=>me?.id==='alpha'&&db.loaded);
    await submit();
    assert.deepEqual(await p.locator('.pr-sources p[dir]').allTextContents(),[requirement,source]);
    const original=await draft.inputValue();
    assert.match(original,/Python/);
    await p.click('.pr-compare summary');
    await click('pick');
    assert.equal(await draft.inputValue(),'Queried sales records in SQL.');
    await p.click('.pr-compare summary');
    await click('pick');
    assert.equal(await draft.inputValue(),original);
    assert.deepEqual(await calls(),[]);
    await p.fill('#pr-answer','Private rehearsal for my interview.');
    await approved.check();
    await p.click('#pr-online summary');
    assert.deepEqual(await calls(),[]);
    assert.match(await send.innerText(),/Agree and send/i);
    await p.evaluate(s=>{qa.reply={data:{ok:true,suggestion:s}};},suggestion);
    await send.click();
    await p.locator('[data-pr="apply"]').waitFor();
    assert.deepEqual(await calls(),[{name:'career-coach',body:{task:'bullet',lang:'en',advert:requirement,evidence:source,consent:true}}]);
    assert.equal(await draft.inputValue(),original);
    assert(await approved.isChecked());
    await click('apply');
    assert.equal(await draft.inputValue(),suggestion);
    assert(!await approved.isChecked());
    await click('copy');
    assert.equal(await p.evaluate(()=>qa.copied),undefined);
    await approved.check();await click('copy');
    assert.equal(await p.evaluate(()=>qa.copied),suggestion);
    const manual='My own revised sentence.';
    await draft.fill(manual);
    assert(!await approved.isChecked());
    await click('continue');
    assert.equal(new URL(p.url()).hash,'#proof-result');
    assert.equal((await calls()).length,1);

    // Insufficient input and provider limits never replace the user's draft.
    for(const [reply,pattern] of [[{data:{ok:false,error:'clarify'}},/specific example/i],[{error:{context:{status:429}}},/limit/i]]){
      await p.evaluate(reply=>{qa.reply=reply;},reply);
      await send.click();
      await p.locator('#pr-status').filter({hasText:pattern}).waitFor();
      assert.equal(await draft.inputValue(),manual);
      assert.equal(await p.locator('[data-pr="apply"]').count(),0);
    }
    await click('own');
    await submit(ad+'\nAI-generated applications will not be considered.');
    assert.match(await p.innerText('#pr-title'),/application rules/i);
    assert.equal(await send.count(),0);assert.equal(await draft.count(),0);
    assert.equal((await calls()).length,3);

    // A delayed reply must not appear after changing the skill or account.
    const requestDelayed=async()=>{
      await p.evaluate(()=>{qa.hold=true;qa.reply={data:{ok:true,suggestion:'Stale private suggestion'}};});
      await p.click('#pr-online summary');
      await send.click();
      await p.waitForFunction(()=>!!qa.release);
      assert(await send.isDisabled());
    };
    const release=async()=>{
      await p.evaluate(()=>{qa.release();return new Promise(resolve=>requestAnimationFrame(()=>resolve()));});
      assert.equal(await p.locator('[data-pr="apply"]').count(),0);
      assert.doesNotMatch(await p.innerText('#app'),/Stale private suggestion/);
    };
    await click('own');await submit();await requestDelayed();
    await draft.fill('Updated locally while the suggestion was pending.');
    await release();
    assert.match(await draft.inputValue(),/Updated locally/);
    await click('own');await submit();await requestDelayed();
    await p.locator('[data-pr="choose"]').filter({hasText:'SQL'}).click();
    await release();
    assert.match(await draft.inputValue(),/SQL/);
    await requestDelayed();
    assert.deepEqual((await calls()).at(-1).body,{task:'bullet',lang:'en',advert:'SQL is desirable.',evidence:'I queried sales records in SQL.',consent:true});
    await switchTo('beta');
    const betaAd='Build web applications using React.';
    await submit(betaAd,'I built a booking interface using React.');
    await release();
    assert.match(await draft.inputValue(),/React/);
    assert.doesNotMatch(await p.innerText('#app'),/client Vellum|sensor data|sales records|Private vacancy/);
    assert(!await approved.isChecked());
    assert.equal(await p.inputValue('#pr-answer'),'');
    // Switch languages on the real results route and review the same example.
    await p.evaluate(()=>setLang('zh'));
    await p.click('#pr-online summary');
    assert.match(await send.innerText(),/同意/);
    assert.equal((await calls()).length,6);
    const betaSuggestion='Built a booking interface with React.';
    await p.evaluate(s=>{qa.reply={data:{ok:true,suggestion:s}};},betaSuggestion);
    await send.click();
    await click('apply');
    assert.deepEqual((await calls()).at(-1).body,{task:'bullet',lang:'zh',advert:betaAd,evidence:'I built a booking interface using React.',consent:true});
    await approved.check();
    await click('continue');
    await p.waitForURL(origin+'/#studio');
    assert.equal(await p.inputValue('[data-hv="evidence"]'),betaSuggestion);
    await p.click('[data-ht="edit"]');
    assert.equal(await p.inputValue('[data-hv="ad"]'),betaAd);
    await p.evaluate(()=>{location.hash='#proof';});
    await p.locator('#pr-ad').waitFor();
    await switchTo(null);
    await submit();
    assert.equal(await send.count(),0);
    assert.match(await draft.inputValue(),/Python/);
    assert.equal((await calls()).length,7);
    assert.deepEqual(errors,[]);
    console.log('PASS proof route, scoped consent, draft confirmation, restricted adverts, skill and account isolation, Chinese and English, studio handoff, guest mode.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e.stack.slice(0,1100));process.exitCode=1});
