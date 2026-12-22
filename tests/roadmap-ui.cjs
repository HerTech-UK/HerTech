'use strict';
// node tests/roadmap-ui.cjs · served from disk. All browser network requests are intercepted.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const origin = 'https://hertech.test';
const role = 'Machine Learning Engineer';
const advert = 'Python is essential for data processing. NLP and ROS are preferred. RMAP_ADVERT_27';
const original = [
  'RMAP_USER_42', 'Graduate', 'Experience',
  'Assisted colleagues with project documentation and weekly updates for the wider team.',
  'Helped maintain a calendar of meetings and scheduled interviews with programme partners.',
  'Education', 'BSc in Engineering'
].join('\n');
const project = 'RMAP_PROJECT_12';
const action = 'Built a Python pipeline to validate training records';
const outcome = 'Reduced duplicate records by 25% in a test set.';
const answer = 'I built a Python validator for RMAP_DRILL_75 and checked it against known duplicates.';

function fakeClient() {
  let auth;
  const profile = id => ({id,name:'Demo '+id,email_confirmed_at:'2026-01-01',created_at:'2025-12-01',bio:'Test'});
  const qa = window.qa = {
    errors:[],
    login(id){auth('SIGNED_IN',{user:profile(id)});}
  };
  const client = {
    auth:{async getSession(){return {data:{session:null}};},onAuthStateChange(fn){auth=fn;}},
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(name,args){
      if(JSON.stringify(args||{}).includes('RMAP_'))qa.errors.push('Private data in RPC '+name);
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:0,deep_limit:1,deep_used:0,fast_days:30,deep_days:30}};
      return {data:[]};
    },
    from(table){
      const read = async single => ({data:single?null:table==='profiles'?['alpha','beta'].map(profile):[]});
      return {select(){return this;},eq(){return this;},order(){return this;},gt(){return this;},limit(){return this;},
        maybeSingle(){return read(true);},single(){return read(true);},then(ok,fail){return read(false).then(ok,fail);}};
    },
    functions:{async invoke(name){qa.errors.push('Unexpected Edge Function '+name);return {error:{message:'Blocked'}};}}
  };
  window.supabase = {createClient:()=>client};
}

(async()=>{
  const browser = await chromium.launch({headless:true,args:['--disable-background-networking']});
  try {
    const context = await browser.newContext({locale:'en-GB',serviceWorkers:'block',isMobile:true,
      hasTouch:true,viewport:{width:375,height:812}});
    const errors = [];
    await context.route('**/*',route=>{
      const req = route.request(), url = new URL(req.url());
      if(decodeURIComponent(url.href).includes('RMAP_') || req.postData()?.includes('RMAP_'))errors.push('Unexpected private data in request');
      if(req.method()!=='GET' || ['xhr','fetch'].includes(req.resourceType()) && url.origin!==origin)
        errors.push('Unexpected API request to '+url.hostname);
      if(url.origin===origin){
        const file = path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient);
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    let accept = false;
    page.on('dialog',d=>accept?d.accept():d.dismiss());
    const $ = s=>page.locator(s);
    const plan = $('[data-rp]');
    const road = name=>plan.locator('[data-road="'+name+'"]');
    const field = key=>plan.locator('[data-rp-field="'+key+'"]');
    const step = n=>plan.locator('[data-rp-step="'+n+'"]');
    const score = async()=>Number(await $('#cvReport .cv-report-total strong').innerText());
    const login = async id=>{
      await page.evaluate(id=>qa.login(id),id);
      await page.waitForFunction(id=>me?.id===id,id);
    };
    const layout = async()=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile viewport overflow');
      assert.ok(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Practice panel overflow');
    };
    const privateOnly = async()=>{
      assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/RMAP_/);
      assert.deepEqual(await page.evaluate(()=>qa.errors),[]);
      assert.deepEqual(errors,[]);
    };
    const selectSkill = async (skill,language,host)=>{
      const option = field('skill').locator('option').filter({hasText:skill}).first();
      await field('skill').selectOption(await option.getAttribute('value'));
      const link = plan.locator('.rp-steps a');
      const url = new URL(await link.getAttribute('href'));
      assert.equal(url.protocol,'https:');
      assert.equal(url.hostname,host);
      assert.equal(url.search,'');
      assert.equal(await link.getAttribute('target'),'_blank');
      assert.match(await link.getAttribute('rel'),/noreferrer/);
      const guide = await page.evaluate(([skill,language])=>HTLearningGuides.get(skill,language),[skill,language]);
      assert.equal(guide.url,url.href);
      assert.deepEqual(await plan.locator('.rp-steps p').allInnerTexts(),[guide.learn,guide.project,guide.check]);
    };
    await page.goto(origin+'/#cv');
    await page.waitForFunction(()=>db.loaded&&!db.failed&&!me&&window.HTCvFlow&&window.HTRoadmap);
    await login('alpha');
    await $('#cvTarget').fill(role);
    await $('#cvAd').fill(advert);
    await $('#cvText').fill(original);
    await $('#cvScore').click();
    const baseline = await score();
    await road('toggle').click();
    assert.equal(await plan.getAttribute('lang'),'en-GB');
    await selectSkill('NLP','en','scikit-learn.org');
    await layout();
    await page.evaluate(()=>setLang('zh'));
    assert.equal(await plan.getAttribute('lang'),'zh-CN');
    assert.match(await road('toggle').innerText(),/岗位提升计划/);
    await selectSkill('ROS','zh','github.com');
    await selectSkill('Python','zh','docs.python.org');
    await layout();
    assert.match(await plan.locator('.rp-time').innerText(),/3 天/);
    await field('pace').selectOption('15');
    assert.match(await plan.locator('.rp-time').innerText(),/6 天/);
    await field('pace').selectOption('60');
    assert.match(await plan.locator('.rp-time').innerText(),/2 天/);
    for(const i of [0,1,2])await step(i).check();
    assert.match(await plan.locator('.rp-time').innerText(),/3 \/ 3/);
    assert.equal(await $('#cvDraft').inputValue(),original);
    assert.equal(await score(),baseline);
    const stored = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ht-plan-1:alpha')));
    assert.equal(await stored(),null);
    await road('remember').click(); // dismiss
    assert.equal(await stored(),null);
    accept=true;
    await road('remember').click();
    assert.deepEqual((await stored()).practice,[{key:'Python',done:7,pace:60}]);
    await privateOnly();
    console.log('PASS mobile EN/ZH skills, trusted sources, adjustable schedule, optional progress and unchanged CV');

    await road('evidence').click();
    await field('project').fill(project);
    await field('action').fill('Built a pipeline to validate training records');
    await field('outcome').fill(outcome);
    assert.ok(await road('insert').isDisabled());
    await field('confirm').check();
    await road('insert').click();
    assert.ok(await plan.locator('[data-rp-error]').innerText());
    assert.equal(await $('#cvDraft').inputValue(),original);
    await field('action').fill(action);
    assert.ok(!await field('confirm').isChecked());
    assert.ok(await road('insert').isDisabled());
    assert.equal(await plan.locator('[data-rp-preview]').textContent(),project+'\n- '+action+'. '+outcome);
    assert.equal(await $('#cvDraft').inputValue(),original);
    await privateOnly();
    await field('confirm').check();
    await layout();
    await road('insert').click();
    const draft = await $('#cvDraft').inputValue();
    assert.equal(draft,original+'\n\nProjects\n'+project+'\n- '+action+'. '+outcome);
    assert.equal(await page.evaluate(()=>HTCvFlow.original().text),original);
    assert.ok(await score()>baseline);
    assert.equal(await score(),await page.evaluate(({draft,role,advert})=>HTCvScore.evaluate({text:draft,role,advert,lang}).total,{draft,role,advert}));
    await privateOnly();
    console.log('PASS unsubstantiated skill rejected, confirmation resets on edit, only confirmed work added and re-scored');

    await page.evaluate(()=>location.hash='#today');
    await $('[data-rp="today"]').waitFor();
    assert.equal(await field('pace').inputValue(),'60');
    assert.ok(await step(2).isChecked());
    await step(2).uncheck();
    assert.deepEqual((await stored()).practice,[{key:'Python',done:3,pace:60}]);
    await layout();
    await login('beta');
    await plan.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>HTPath.practiceRecords()),[]);
    await login('alpha');
    await $('[data-rp="today"]').waitFor();
    assert.ok(await step(0).isChecked());
    assert.ok(!await step(2).isChecked());
    await road('practise').click();
    await $('#hi-question').waitFor();
    assert.match(await $('#hi-question').innerText(),/Python/);
    assert.doesNotMatch(await $('#hi-page').innerText(),/RMAP_/);
    await $('[data-hi="type-drill"]').click();
    await $('#hi-correction').fill(answer);
    await $('[data-hi="send-typed"]').click();
    await $('#hi-summary').waitFor();
    assert.equal(await $('#hi-summary .vi-answer').innerText(),answer);
    await page.evaluate(()=>location.hash='#today');
    await road('unpin').click();
    await plan.waitFor({state:'detached'});
    assert.deepEqual((await stored()).practice,[]);
    await privateOnly();
    console.log('PASS #today, per-account progress, local interview drill, removal, no remote calls or private text stored');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
