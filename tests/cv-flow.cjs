'use strict';
// node tests/cv-flow.cjs · local app assets, synthetic users and rewrites, no network.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname,'..');
const origin = 'https://hertech.test';
const role = 'Robotics Engineer';
const advert = 'Use Python, C++ and ROS to build and test robotic systems. Experience with sensor calibration is desirable.';
const original = [
  'SYNTHETIC_CV_32',role,'Experience',
  'Developed a sensor calibration tool in Python and reduced calibration time by 25%.',
  'Built a ROS controller in C++ and tested it on a robot to reduce drift by 10%.',
  'Skills','Python, ROS, C++','Education','BSc in Engineering'
].join('\n');
const weaker = 'Responsible for project work. Attended meetings with colleagues and assisted the team. '.repeat(3).trim();

function fakeClient() {
  const profile=id=>({id,name:'Demo '+id,email_confirmed_at:'2026-01-01',created_at:'2025-12-01',bio:'Test'});
  let onAuth,who=null;
  const qa=window.qa={
    reviews:[],used:{fast:0,deep:0},
    login(id){who=id;onAuth('SIGNED_IN',{user:profile(id)});}
  };
  const client={
    auth:{async getSession(){return {data:{session:null}};},onAuthStateChange(fn){onAuth=fn;}},
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(name){
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:qa.used.fast,deep_limit:1,deep_used:qa.used.deep,fast_days:30,deep_days:30}};
      return {data:[]};
    },
    from(table){
      const read=async single=>({data:single?null:table==='profiles'?['alpha','beta'].map(profile):[]});
      return {select(){return this;},eq(){return this;},order(){return this;},gt(){return this;},limit(){return this;},
        maybeSingle(){return read(true);},single(){return read(true);},then(ok,fail){return read(false).then(ok,fail);}};
    },
    functions:{async invoke(name,{body}){
      if(name!=='cv-review')throw Error('Unexpected call '+name);
      const id=who;
      qa.reviews.push(body);
      if(qa.hold)await new Promise(resolve=>{qa.release=resolve;});
      if(qa.fail)return {error:{message:'Synthetic failure'}};
      qa.used[body.mode]++;
      return {data:{ok:true,id:id+'-'+qa.reviews.length,target:body.target,created_at:'2026-12-01',
        result:{score:1,summary:'Feedback only',rewritten_cv:'## '+id+' '+body.mode+'\n'+body.cv}}};
    }}
  };
  window.supabase={createClient:()=>client};
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block'});
    const errors=[];
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      if(url.hostname.endsWith('supabase.co')||route.request().method()!=='GET')errors.push('Unexpected remote request');
      return route.fulfill({contentType:route.request().resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient);
    const page=await context.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    const $=s=>page.locator(s);
    const click=action=>$('[data-cv-flow="'+action+'"]').first().click();
    const total=async()=>Number(await $('#cvReport .cv-report-total strong').innerText());
    const trend=$('#cvReport .cv-report-heading .cv-report-delta');
    const calls=()=>page.evaluate(()=>qa.reviews);
    const ai=async mode=>{
      if(!await $('#cvAI').evaluate(el=>el.open))await $('#cvAI summary').first().click();
      await $('#cvAI input[value="'+mode+'"]').check();
      await $('#cvSubmit').click();
      await page.waitForFunction(()=>!cv.busy&&!!cv.allow);
    };
    await page.goto(origin+'/#cv');
    await page.waitForFunction(()=>db.loaded&&!db.failed&&!me&&window.HTCvFlow);
    await $('#cvTarget').fill(role);
    await $('#cvAd').fill(advert);
    await $('#cvText').fill('Too short');
    await $('#cvScore').click();
    assert.ok(await $('#cvLocalError').textContent());
    await $('#cvImport').setInputFiles({name:'cv.txt',mimeType:'text/plain',buffer:Buffer.from(original)});
    await page.waitForFunction(text=>document.querySelector('#cvText')?.value===text,original);
    await $('#cvScore').click();
    const baseline=await total();
    assert.ok(baseline>0);
    assert.equal(await $('#cvReport .cv-report-label').count(),5);
    assert.equal(await $('#cvSubmit').count(),0);
    await click('rescore');
    assert.equal(await trend.getAttribute('data-trend'),'same');
    await $('#cvDraft').fill(weaker);
    assert.equal(await trend.count(),0);
    await click('rescore');
    assert.ok(await total()<baseline);
    assert.equal(await trend.getAttribute('data-trend'),'down');
    await click('locate');
    assert.match(await $('#cvDraft').evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),/^Responsible for project work/);
    await click('source');
    assert.equal(await $('#cvText').inputValue(),original);
    await $('#cvTarget').fill('Designer');
    await click('cancel');
    assert.equal(await $('#cvDraft').inputValue(),weaker);
    await click('source');
    await $('#cvAd').fill('');
    await $('#cvTarget').fill('Designer');
    await $('#cvScore').click();
    assert.equal(await trend.count(),0);
    assert.equal(await $('#cvDraft').inputValue(),original);
    assert.ok(await $('#cvReport .cv-report-general').isVisible());
    await click('source');
    await $('#cvTarget').fill(role);
    await $('#cvAd').fill(advert+' Do not use AI to write your application.');
    await $('#cvScore').click();
    assert.equal(await $('#cvAI').count(),0);
    await click('source');
    await $('#cvAd').fill(advert);
    await $('#cvScore').click();
    assert.equal(await total(),baseline);
    assert.deepEqual(await calls(),[]);
    assert.ok(!await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('SYNTHETIC_CV_32')));
    console.log('PASS guest upload, same/lower scores, invalidation, changed advert and AI policy');

    await page.evaluate(()=>qa.login('alpha'));
    await $('#cvSubmit').waitFor({state:'attached'});
    await page.evaluate(()=>setLang('zh'));
    assert.equal(await total(),baseline);
    await ai('deep');
    assert.deepEqual(await calls(),[{cv:original,target:role,ad:advert,lang:'zh',mode:'deep'}]);
    assert.match(await $('#cvDraft').inputValue(),/^## alpha deep/);
    assert.match(await $('#cvReport h2').innerText(),/修改后/);
    assert.equal(await total(),await page.evaluate(()=>HTCvScore.evaluate({text:document.querySelector('#cvDraft').value,role:HTCvFlow.original().role,advert:HTCvFlow.original().advert,lang}).total));
    assert.ok(await $('#cvSubmit').isDisabled());
    await page.evaluate(()=>setLang('en'));
    await $('#cvDraft').fill(weaker);
    await click('rescore');
    await page.evaluate(()=>qa.fail=true);
    await ai('fast');
    assert.equal(await $('#cvDraft').inputValue(),weaker);
    assert.equal(await trend.getAttribute('data-trend'),'down');
    assert.deepEqual(await page.evaluate(()=>qa.used),{fast:0,deep:1});
    await page.evaluate(()=>qa.fail=false);
    await ai('fast');
    assert.equal((await calls()).length,3);
    assert.deepEqual((await calls()).at(-1),{cv:original,target:role,ad:advert,lang:'en',mode:'fast'});
    assert.match(await $('#cvDraft').inputValue(),/^## alpha fast/);
    assert.deepEqual(await page.evaluate(()=>qa.used),{fast:1,deep:1});
    console.log('PASS deep and quick rewrites, language switch, quotas and retained edits on failure');

    await page.evaluate(()=>qa.hold=true);
    const pending=ai('fast');
    await page.waitForFunction(()=>!!qa.release);
    assert.ok(await $('#cvSubmit').isDisabled());
    await page.evaluate(()=>qa.login('beta'));
    await page.waitForFunction(()=>me?.id==='beta'&&!!document.querySelector('#cvText'));
    await page.evaluate(()=>qa.release());
    await pending;
    assert.equal((await calls()).length,4);
    assert.equal(await $('#cvText').inputValue(),'');
    assert.equal(await $('#cvReport').count(),0);
    assert.deepEqual(await page.evaluate(()=>cv.history),[]);
    console.log('PASS stale rewrite discarded on account switch');

    await page.evaluate(()=>HTStudio.openExample());
    await page.evaluate(()=>location.hash='#studio');
    await $('[data-ht="sample-cv"]').click();
    await $('[data-hv="checked"]').check();
    await $('[data-ht="confirm"]').click();
    const card=$('#ht-cv-score');
    assert.equal(await card.getAttribute('data-state'),'original');
    await $('[data-hv="copy"]').fill(weaker);
    assert.equal(await card.getAttribute('data-state'),'pending');
    await $('[data-ht="score-copy"]').click();
    assert.equal(await card.getAttribute('data-state'),'compared');
    await $('[data-tab="letter"]').click();
    assert.equal(await card.count(),0);
    assert.equal((await calls()).length,4);
    assert.deepEqual(errors,[]);
    console.log('PASS studio CV-only comparison without a rewrite');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
