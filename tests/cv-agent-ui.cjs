'use strict';
// node tests/cv-agent-ui.cjs · served from disk. All browser network requests are intercepted.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname, '..');
const origin = 'https://hertech.test';
// All names, employers, roles and claims below are fictional.
const target={
  role:'Backend Engineer',
  advert:'Python is essential. REST APIs are required. SQL is preferred. Ref CVQA_AD_14.',
  text:[
    'CVQA_USER_32','Profile','Software developer interested in tools for manufacturing teams.',
    'Experience','Software Engineering Intern | Demo Studio | 2025',
    'Built a Python script to validate sensor readings before each shift.',
    'Skills','Python, REST APIs','Education','BSc in Computer Science'
  ].join('\n')
};
const project='CVQA_PROJECT_12';
const action='Connected the inspection REST API to the production dashboard';
const outcome='Workshop supervisors use the dashboard to check calibration before each shift.';
const robotics={
  role:'Robotics Manufacturing Engineer',
  advert:'Design automation for our manufacturing line. Build robot tooling in Python, C++ and ROS 2. Integrate REST APIs and query SQL databases. Test embedded systems, design fixtures in CAD and test electronics. Develop on Linux with Git and Docker. Knowledge of MATLAB and CI/CD is desirable.',
  text:[
    'Maya Lane',
    'Bristol, UK',
    'Summary',
    'Mechanical engineering graduate with a focus on robotics, station diagnostics and fixture design.',
    'Current interests include practical methods for keeping inspection tools reliable on a pilot line.',
    'Education',
    'University of Northmere — BEng Mechanical Engineering, 2025',
    'Final project on sensor alignment during repeated pick and place cycles.',
    'Skills',
    'Python, Git, Linux, REST APIs, CAD',
    'Experience',
    'Test Engineering Intern | Halcyon Fixture Works | 2024',
    '- Wrote a Python script to compare alignment readings from 12 devices.',
    '- Designed a CAD fixture for the sensor mount and checked tolerances.',
    '- Tested a robot arm against a reference point at the start of each shift.',
    'Projects',
    'Inspection station dashboard',
    '- My part was connecting the REST API to the station dashboard.',
    '- Workshop supervisors use the dashboard when checking alignment before each shift.',
    '- Documented how to restore a stalled inspection run.'
  ].join('\n')
};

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
      if(JSON.stringify(args||{}).includes('CVQA_'))qa.errors.push('Private data in RPC '+name);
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
      if(decodeURIComponent(url.href).includes('CVQA_') || req.postData()?.includes('CVQA_'))errors.push('Unexpected private data in request');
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
    page.on('dialog',d=>d.accept());
    const $ = s=>page.locator(s);
    const agent = $('[data-ca-panel="cv"]');
    const plan = $('[data-rp="cv"]');
    const button = key=>agent.locator('[data-ca="'+key+'"]');
    const field = key=>plan.locator('[data-rp-field="'+key+'"]');
    const total = async()=>Number(await $('#cvReport .cv-report-total strong').innerText());
    const draft = ()=>$('#cvDraft').inputValue();
    const original = ()=>page.evaluate(()=>HTCvFlow.original().text);
    const report = ()=>page.evaluate(()=>HTCvScore.evaluate({...HTCvFlow.original(),text:document.querySelector('#cvDraft').value,lang:'en'}));
    const login = async id=>{
      await page.evaluate(id=>qa.login(id),id);
      await page.waitForFunction(id=>me?.id===id&&document.querySelector('#cvText'),id);
    };
    const review = async ({role,advert,text})=>{
      await $('#cvTarget').fill(role);
      await $('#cvAd').fill(advert);
      await $('#cvText').fill(text);
      await $('#cvScore').click();
      await agent.waitFor();
      assert.equal(await draft(),text);
      return total();
    };
    const open = async()=>{
      if(await button('toggle').getAttribute('aria-expanded')==='false')await button('toggle').click();
      await agent.locator('[data-ca-select]').waitFor();
    };
    const choose = async (skill,expected)=>{
      const select=agent.locator('[data-ca-select]');
      const option=select.locator('option').filter({hasText:skill});
      assert.equal(await option.count(),1);
      await select.selectOption(await option.getAttribute('value'));
      assert.match(await select.locator('option:checked').textContent(),expected);
    };
    const layout = async()=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile viewport overflow');
      assert.ok(await agent.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Coach panel overflow');
    };
    const privateOnly = async()=>{
      assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/CVQA_|Halcyon Fixture Works/);
      assert.deepEqual(await page.evaluate(()=>qa.errors),[]);
      assert.deepEqual(errors,[]);
    };

    await page.goto(origin+'/#cv');
    await page.waitForFunction(()=>db.loaded&&!db.failed&&!me&&window.HTCvFlow&&window.HTRoadmap&&window.HTCvAgent);
    await login('alpha');
    const baseline=await review(target);
    await open();
    const initial=await report();
    assert.deepEqual(initial.applied,['Python']);
    assert.ok(initial.matched.includes('APIs'));
    assert.deepEqual(initial.missing,['SQL']);
    await choose('Python',/Evidence found/);
    assert.match(await agent.innerText(),/Built a Python script/);
    await choose('APIs',/Mentioned only/);
    assert.match(await agent.innerText(),/REST APIs are required/);
    await layout();
    await button('answer').click();
    await field('kind').waitFor();
    assert.equal(await field('kind').inputValue(),'project');
    await field('project').fill(project);
    await field('action').fill(action);
    await field('outcome').fill(outcome);
    const insert=plan.locator('[data-road="insert"]');
    assert.ok(await insert.isDisabled());
    assert.equal(await draft(),target.text);
    assert.equal(await total(),baseline);
    await field('confirm').check();
    await insert.click();
    const changed=await draft();
    for(const fact of [project,action,outcome])assert.ok(changed.includes(fact));
    assert.equal(await original(),target.text);
    const after=await report();
    assert.ok(after.applied.includes('APIs'));
    assert.deepEqual(after.missing,['SQL']);
    assert.ok(after.total>baseline);
    assert.equal(await total(),after.total);
    await open();
    await choose('APIs',/Evidence found/);
    assert.ok((await agent.innerText()).includes(action));
    await layout();
    await privateOnly();
    console.log('PASS English mobile CV review, confirmed API example, source intact, evidence re-scored');

    await page.evaluate(()=>setLang('zh'));
    await open();
    assert.equal(await agent.getAttribute('lang'),'zh-CN');
    await choose('APIs',/有具体经历/);
    await choose('SQL',/未找到直接证据/);
    await button('practice').click();
    await field('skill').waitFor();
    assert.match(await field('skill').locator('option:checked').textContent(),/SQL/);
    const guide=await page.evaluate(()=>HTLearningGuides.get('SQL','zh'));
    assert.equal(await plan.locator('.rp-steps a').getAttribute('href'),guide.url);
    assert.ok((await plan.innerText()).includes(guide.project));
    assert.equal(await draft(),changed);
    assert.equal(await total(),after.total);
    await layout();
    await privateOnly();
    console.log('PASS Chinese mobile SQL practice handoff with no invented skills');

    await login('beta');
    assert.equal(await $('#cvText').inputValue(),'');
    assert.equal(await agent.count(),0);
    assert.doesNotMatch(await $('body').innerText(),/CVQA_/);
    const beforeOrder=await review(robotics);
    await open();
    assert.doesNotMatch(await agent.innerHTML(),/CVQA_/);
    await choose('APIs',/有具体经历/);
    assert.match(await agent.innerText(),/Workshop supervisors use the dashboard/);
    const apply=button('apply');
    assert.equal(await apply.count(),1,'Expected a local section-order preview for the robotics fixture');
    const details=apply.locator('xpath=ancestor::details[1]');
    if(!await details.evaluate(node=>node.open))await details.locator('summary').click();
    const preview=await details.locator('pre').textContent();
    const lines=text=>text.split(/\r?\n/).filter(Boolean).sort();
    assert.deepEqual(lines(preview),lines(robotics.text));
    assert.ok(preview.indexOf('\nProjects\n')<preview.indexOf('\nEducation\n'));
    assert.equal(await draft(),robotics.text);
    await layout();
    await apply.click();
    assert.equal(await draft(),preview);
    assert.equal(await original(),robotics.text);
    assert.equal(await total(),(await report()).total);
    assert.ok(await total()>beforeOrder);
    await login('alpha');
    assert.equal(await $('#cvText').inputValue(),'');
    assert.doesNotMatch(await $('body').innerText(),/Halcyon Fixture Works|CVQA_/);
    await privateOnly();
    console.log('PASS full Projects section moved after approval, account isolation and no network or AI calls');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
