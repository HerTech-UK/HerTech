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
  'Built a ROS controller in C++ and tested it on a robot to reduce drift by 10%. The team adopted the controller.',
  'Skills','Python, ROS, C++','Education','BSc in Engineering'
].join('\n');
const weaker = 'Responsible for project work. Attended meetings with colleagues and assisted the team. '.repeat(3).trim();
const robotics = [
  'Demo Graduate',role,'Experience','Calibrated the robot arm and reduced setup time by 25%.',
  'Responsible for project work. Attended design meetings with colleagues and worked with a small team to develop a robotic prototype.',
  'Skills','CAD','Education','BSc in Engineering'
].join('\n');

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
      if(qa.preview)return {data:{ok:true,quality_hold:true,result:{
        rewritten_cv:qa.preview,summary:'Preview only',agent:{attempts:2,needsEvidence:true}
      }}};
      qa.used[body.mode]++;
      const improved=body.cv.replace('C++ and tested it','C++.\nTested the controller');
      return {data:{ok:true,id:id+'-'+qa.reviews.length,target:body.target,created_at:'2026-12-01',
        result:{score:1,summary:'Feedback only',rewritten_cv:qa.replacement||'## '+id+' '+body.mode+'\n'+improved}}};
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
    let approve=true,dialog='';
    page.on('dialog',d=>{dialog=d.message();return approve?d.accept():d.dismiss();});
    const $=s=>page.locator(s);
    const click=action=>$('[data-cv-flow="'+action+'"]').first().click();
    const total=async()=>Number(await $('#cvReport .cv-report-total strong').innerText());
    const trend=$('#cvReport .cv-report-heading .cv-report-delta');
    const agent=$('#cvReport [data-ca-panel=cv]');
    const calls=()=>page.evaluate(()=>qa.reviews);
    const ai=async mode=>{
      if(!await $('#cvAI').evaluate(el=>el.open))await $('#cvAI summary').first().click();
      await $('#cvAI input[value="'+mode+'"]').check();
      await $('#cvSubmit').click();
      await page.waitForFunction(()=>!cv.busy&&!!cv.allow);
    };
    await page.goto(origin+'/#cv');
    await page.waitForFunction(()=>db.loaded&&!db.failed&&!me&&window.HTCvFlow);
    const [offset,rounding]=await page.evaluate(()=>{
      const report=(a,b)=>({total:50,dimensions:[{weight:90,score:a},{weight:10,score:b}].map((d,id)=>({...d,id}))});
      const original=report(50,50);
      return [HTCvScoreUI.tieReason(original,report(51,41),'en'),HTCvScoreUI.tieReason(original,report(50,51),'zh')];
    });
    assert.match(offset,/offset by losses/);
    assert.match(rounding,/50\.1.*四舍五入/);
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
    const rescore=$('[data-cv-flow=rescore]');
    assert.ok(await rescore.isDisabled());
    assert.equal(await trend.count(),0);
    assert.match(await $('#cvDraftNote').innerText(),/still the original/);
    await $('#cvDraft').fill(original+'  \n');
    assert.ok(await rescore.isDisabled());
    await click('source');
    await $('#cvText').fill(robotics);
    await $('#cvScore').click();
    const robotScore=await total();
    assert.ok(await rescore.isDisabled());
    assert.equal(await trend.count(),0);
    await $('#cvDraft').fill(robotics.replace('project work','the project'));
    assert.equal(await $('.cv-flow-head li[aria-current=step] b').innerText(),'2');
    await click('rescore');
    assert.equal(await total(),robotScore);
    assert.equal(await trend.getAttribute('data-trend'),'same');
    assert.match(await $('#cvReport .cv-report-change').innerText(),/each section scored the same/);
    assert.equal(await agent.locator('[data-ca=toggle]').getAttribute('aria-expanded'),'true');
    assert.equal(await $('.cv-flow-head li[aria-current=step] b').innerText(),'3');
    await $('#cvDraft').fill(robotics);
    assert.equal(await trend.count(),0);
    assert.ok(await rescore.isDisabled());
    assert.equal(await $('.cv-flow-head li[aria-current=step] b').innerText(),'2');
    await click('source');
    await $('#cvText').fill(original);
    await $('#cvScore').click();
    assert.equal(await total(),baseline);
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
    assert.deepEqual(await page.evaluate(()=>[
      cvReviewScore({score:41,quality:{original:41,revised:45,accepted:true}}),
      cvReviewScore({score:41})]),['原稿 → 改稿 · 41 → 45','AI 初评 · 41']);
    const panel=$('#cvCandidate');
    const use=$('[data-cv-flow=use-candidate]');
    await page.evaluate(s=>qa.preview=s,original);
    await ai('fast');
    assert.equal(await $('#cvDraft').inputValue(),original);
    assert.equal(await use.count(),0,'An unchanged suggestion cannot reset the working CV');
    assert.equal(await trend.count(),0);
    assert.match(await panel.innerText(),/没有新版本可对比/);
    assert.match(await agent.locator('.ca-meta').innerText(),/2.*未写入/);
    await agent.locator('[data-ca=toggle]').click();
    await panel.locator('[data-ca-review=cv]').click();
    assert.ok(await agent.evaluate(el=>el.contains(document.activeElement)));
    assert.match(await panel.innerText(),/可补充的事实/);
    assert.match(await panel.innerText(),/未扣/);
    assert.equal(await total(),baseline);
    await click('discard-candidate');
    assert.equal(await agent.locator('.ca-meta').count(),0);
    await page.evaluate(s=>qa.preview=s+'\n<img src=x onerror=alert(1)>',weaker);
    await ai('fast');
    assert.equal(await panel.locator('img').count(),0);
    assert.equal(await $('#cvDraft').inputValue(),original);
    assert.equal(await trend.count(),0);
    assert.equal(await page.evaluate(()=>cv.history.length),0);
    assert.deepEqual(await page.evaluate(()=>qa.used),{fast:0,deep:0});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.setViewportSize({width:1366,height:844});
    await click('use-candidate');
    assert.match(await $('#cvDraft').inputValue(),/^Responsible/);
    assert.equal(await trend.getAttribute('data-trend'),'down');
    await $('#cvDraft').fill(original);
    await page.evaluate(()=>qa.preview=null);
    assert.equal((await calls()).length,2);
    console.log('PASS no-credit previews, explicit adoption, unchanged original and mobile layout');
    await ai('deep');
    assert.deepEqual((await calls()).slice(2),[{cv:original,target:role,ad:advert,lang:'zh',mode:'deep',qualityVersion:1}]);
    assert.match(await $('#cvDraft').inputValue(),/^## alpha deep/);
    assert.match(await $('#cvReport .cv-report-heading h2').innerText(),/修改后/);
    assert.ok(await total()>baseline);
    assert.equal(await total(),await page.evaluate(()=>HTCvScore.evaluate({text:document.querySelector('#cvDraft').value,role:HTCvFlow.original().role,advert:HTCvFlow.original().advert,lang}).total));
    assert.ok(await $('#cvSubmit').isDisabled());
    await page.evaluate(()=>setLang('en'));
    await $('#cvDraft').fill(weaker);
    await click('rescore');
    approve=false;
    await ai('fast');
    assert.match(dialog,/manual edits.*Anthropic/);
    assert.equal((await calls()).length,3);
    approve=true;
    await page.evaluate(()=>qa.fail=true);
    await ai('fast');
    assert.equal(await $('#cvDraft').inputValue(),weaker);
    assert.equal(await trend.getAttribute('data-trend'),'down');
    assert.deepEqual(await page.evaluate(()=>qa.used),{fast:0,deep:1});
    await page.evaluate(cv=>{
      qa.fail=false;
      qa.replacement='## alpha fast\n'+cv.replace('C++ and tested it','C++.\nTested the controller');
    },original);
    await ai('fast');
    assert.equal((await calls()).length,5);
    assert.deepEqual((await calls()).at(-1),{cv:weaker,target:role,ad:advert,lang:'en',mode:'fast',qualityVersion:1});
    // Details not supplied in this confirmed request require review.
    assert.ok(await panel.isVisible());
    assert.equal(await $('#cvDraft').inputValue(),weaker);
    if(await use.count())await click('use-candidate');
    assert.match(await $('#cvDraft').inputValue(),/^## alpha fast/);
    assert.deepEqual(await page.evaluate(()=>qa.used),{fast:1,deep:1});
    console.log('PASS deep and quick rewrites, language switch, quotas and retained edits on failure');

    const strongest=(await $('#cvDraft').inputValue()).replace('C++.','C++, adopted by the team.').replace(' The team adopted the controller.','');
    await $('#cvDraft').fill(strongest);
    await click('rescore');
    const best=await total();
    assert.ok(best>baseline);
    await ai('fast');
    assert.equal(await $('#cvDraft').inputValue(),strongest);
    assert.equal(await total(),best);
    assert.ok(await panel.isVisible());
    assert.doesNotMatch(await panel.innerText(),/No rewrite credit/);
    await $('#cvDraft').fill(original);
    assert.equal(await panel.count(),0);
    await page.evaluate(s=>qa.preview=s,weaker);
    await ai('fast');
    assert.equal(await $('#cvDraft').inputValue(),original);
    await click('discard-candidate');
    assert.equal(await panel.count(),0);
    await page.evaluate(()=>{qa.preview=null;qa.replacement=null;});
    console.log('PASS stronger manual draft protected, stale preview invalidation and discard');
    await page.evaluate(()=>qa.hold=true);
    const pending=ai('fast');
    await page.waitForFunction(()=>!!qa.release);
    assert.ok(await $('#cvSubmit').isDisabled());
    await page.evaluate(()=>qa.login('beta'));
    await page.waitForFunction(()=>me?.id==='beta'&&!!document.querySelector('#cvText'));
    await page.evaluate(()=>qa.release());
    await pending;
    assert.equal((await calls()).length,8);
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
    assert.equal((await calls()).length,8);
    await page.evaluate(()=>{qa.used.fast=0;qa.hold=false;cv.allow=null;location.hash='#cv';});
    await $('#cvText').fill(weaker);
    await $('#cvTarget').fill(role);
    await $('#cvAd').fill(advert);
    await $('#cvScore').click();
    await $('[data-road=toggle]').click();
    const skill=$('[data-rp-field=skill]');
    await skill.selectOption(await skill.locator('option').filter({hasText:'Python'}).first().getAttribute('value'));
    await $('[data-road=evidence]').click();
    await $('[data-rp-field=project]').fill('Sensor test');
    await $('[data-rp-field=action]').fill('Built a Python calibration tool for 16 sensors');
    await $('[data-rp-field=outcome]').fill('The team verified the readings.');
    await $('[data-rp-field=confirm]').check();
    await $('[data-road=insert]').click();
    const withProject=await $('#cvDraft').inputValue();
    assert.match(withProject,/16 sensors/);
    const edited=withProject+'\nManual detail';
    await $('#cvDraft').fill(edited);
    approve=false;
    await ai('fast');
    assert.match(dialog,/manual edits.*Anthropic/);
    assert.equal((await calls()).length,8);
    const proposal='Experience\n'+edited+'\nSkills\nPython';
    await page.evaluate(v=>qa.replacement=v,proposal);
    approve=true;
    await ai('fast');
    assert.equal((await calls()).at(-1).cv,edited);
    assert.equal(await $('#cvDraft').inputValue(),proposal);
    assert.equal(await page.evaluate(()=>HTCvFlow.original().text),weaker);
    await page.evaluate(v=>qa.replacement=v,weaker);
    await ai('fast');
    assert.equal(await $('#cvDraft').inputValue(),proposal);
    assert.ok(await panel.isVisible());
    console.log('PASS verified project continuity, explicit consent and protection of the improved CV');
    assert.deepEqual(errors,[]);
    console.log('PASS studio CV-only comparison without a rewrite');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
