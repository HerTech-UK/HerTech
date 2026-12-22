'use strict';
// node tests/opportunities-ui.cjs. No account, external navigation or paid calls.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const opportunities=require('../opportunity-guides.js');
const root=path.resolve(__dirname,'..');
const origin='https://hertech.test';
const role='Staff Machine Learning Engineer - Search';
const advert='Machine learning, Python, NLP and LLMs for search ranking. OPP_PRIVATE_AD_719';
const original=[
  'OPP_PRIVATE_USER_95','Graduate','Experience',
  'Assisted the project coordinator with written documentation and weekly progress reports.',
  'Maintained a meeting calendar and organised interviews for the research team.',
  'Education','BSc in Computer Science'
].join('\n');

function fixtures(language){
  localStorage.setItem('hertech-lang',language);
  let auth;
  const profile=id=>({id,name:'Demo '+id,email_confirmed_at:'2026-01-01',created_at:'2025-12-01',bio:'Test'});
  const qa=window.qa={errors:[],login(id){auth('SIGNED_IN',{user:profile(id)});}};
  const client={
    auth:{async getSession(){return {data:{session:null}};},onAuthStateChange(fn){auth=fn;}},
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(name,args){
      if(JSON.stringify(args||{}).includes('OPP_PRIVATE'))qa.errors.push('Private text in RPC '+name);
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:0,deep_limit:1,deep_used:0,fast_days:30,deep_days:30}};
      return {data:[]};
    },
    from(table){
      const read=async single=>({data:single?null:table==='profiles'?['alpha','beta'].map(profile):[]});
      return {select(){return this;},eq(){return this;},order(){return this;},gt(){return this;},limit(){return this;},
        maybeSingle(){return read(true);},single(){return read(true);},then(ok,fail){return read(false).then(ok,fail);}};
    },
    functions:{async invoke(name){qa.errors.push('Unexpected Edge Function '+name);return {error:{message:'Blocked'}};}}
  };
  window.supabase={createClient:()=>client};
}

async function exercise(browser,language){
  const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block',isMobile:true,hasTouch:true,
    viewport:{width:375,height:812}});
  const errors=[];
  try{
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(decodeURIComponent(url.href).includes('OPP_PRIVATE')||req.postData()?.includes('OPP_PRIVATE'))
        errors.push('Private text in request');
      if(req.method()!=='GET'||['xhr','fetch'].includes(req.resourceType())&&url.origin!==origin)
        errors.push('Unexpected API request to '+url.hostname);
      if(url.origin===origin){
        const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fixtures,language);
    const page=await context.newPage();
    page.setDefaultTimeout(6500);
    page.on('pageerror',e=>errors.push(e.message));
    const confirmations=[];
    let accept=false;
    page.on('dialog',d=>{
      confirmations.push(d.type());
      return accept?d.accept():d.dismiss();
    });
    const $=s=>page.locator(s);
    const plan=$('[data-rp]');
    const road=name=>plan.locator('[data-road="'+name+'"]');
    const field=name=>plan.locator('[data-rp-field="'+name+'"]');
    const progress=plan.locator('[data-rp-route-step="1"]');
    const score=async()=>Number(await $('#cvReport .cv-report-total strong').innerText());
    const login=async id=>{
      await page.evaluate(id=>qa.login(id),id);
      await page.waitForFunction(id=>me?.id===id,id);
    };
    const layout=async stage=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),stage+' viewport overflow');
      assert.ok(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth+1),stage+' panel overflow');
    };
    const privateOnly=async()=>{
      assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/OPP_PRIVATE|Staff Machine Learning Engineer/);
      assert.deepEqual(await page.evaluate(()=>qa.errors),[]);
      assert.deepEqual(errors,[]);
      assert.equal(context.pages().length,1,'A route must not automatically open an external page');
    };
    const stored=()=>page.evaluate(()=>localStorage.getItem('ht-plan-1:alpha'));
    const selected=opportunities.suggest({role,advert,lang:language,skill:'Machine learning / Search'})
      .find(route=>route.kind==='competition');
    const verifySelection=async()=>{
      const source=plan.locator('a[href="'+selected.url+'"]').first();
      assert.ok(await source.isVisible(),'Selected competition should retain its official reference');
      assert.equal(await source.getAttribute('target'),'_blank');
      assert.match(await source.getAttribute('rel'),/noreferrer/);
    };
    const resume=async()=>{
      await $('[data-rp="today"]').waitFor();
      await road('opportunities').click();
      await verifySelection();
      assert.equal(await field('days').inputValue(),'14');
      assert.ok(await progress.isChecked());
      assert.ok(await road('forget-route').isVisible());
      assert.equal(await road('route-note').count(),0,'Only the CV editor can create a CV preview');
      await layout('restored plan');
    };

    await page.goto(origin+'/#cv');
    await page.waitForFunction(code=>db.loaded&&!db.failed&&!me&&lang===code&&window.HTCvFlow&&window.HTRoadmap,language);
    await login('alpha');
    await $('#cvTarget').fill(role);
    await $('#cvAd').fill(advert);
    await $('#cvText').fill(original);
    await $('#cvScore').click();
    const baseline=await score();
    assert.ok(Number.isFinite(baseline));
    const unchanged=async()=>{
      assert.equal(await page.evaluate(()=>HTCvFlow.original().text),original);
      assert.equal(await $('#cvDraft').inputValue(),original);
      assert.equal(await score(),baseline);
    };
    await road('toggle').click();
    assert.equal(await plan.getAttribute('lang'),language==='zh'?'zh-CN':'en-GB');
    await road('opportunities').click();
    const choices=road('view-route');
    assert.ok(await choices.count()>=3,'At least three ways to gain experience');
    const competition=language==='zh'?/比赛|竞赛/:/competition/i;
    const entry=choices.filter({hasText:competition}).first();
    await entry.waitFor();
    const choice=await entry.getAttribute('data-route-row');
    assert.match(choice,/^\d+$/);
    await entry.click();
    await verifySelection();
    assert.deepEqual(await field('days').locator('option').evaluateAll(rows=>rows.map(o=>o.value)),['3','7','14','30']);
    for(const days of ['3','7','30','14']){
      await field('days').selectOption(days);
      assert.equal(await field('days').inputValue(),days);
    }
    await layout('competition details');
    await unchanged();
    await road('save-route').click();
    assert.equal(await field('project').count(),0,'Saving a plan must not start a CV entry');
    assert.ok(!await progress.isChecked());
    await progress.check();
    assert.ok(await progress.isChecked());
    assert.equal(await stored(),null,'Saving a route alone must not turn on browser persistence');
    await unchanged();
    await privateOnly();

    // Returning to a mounted CV must show changes made on the plan page.
    await page.evaluate(()=>location.hash='#today');
    await resume();
    await field('days').selectOption('30');
    const saved=()=>page.evaluate(()=>HTPath.practiceRecords());
    const current=await saved();
    assert.equal(current[0].days,30);
    await page.evaluate(()=>location.hash='#cv');
    await $('[data-rp="cv"]').waitFor();
    await verifySelection();
    assert.equal(await field('days').inputValue(),'30','The CV view retained a stale deadline');
    assert.ok(await progress.isChecked());

    // A preview has its own deadline until the user confirms the replacement.
    await choices.filter({hasText:language==='zh'?/作品集/:/portfolio/i}).first().click();
    await field('days').selectOption('7');
    assert.equal(await field('days').inputValue(),'7');
    assert.deepEqual(await saved(),current,'Preview changed the saved competition');
    const previewDialogs=confirmations.length;
    await road('save-route').click();
    assert.deepEqual(confirmations.slice(previewDialogs),['confirm']);
    assert.deepEqual(await saved(),current,'Dismissing the replacement changed the saved competition');
    await entry.click();
    await verifySelection();
    assert.equal(await field('days').inputValue(),'30');
    assert.ok(await progress.isChecked());
    await field('days').selectOption('14');
    await unchanged();

    await road('route-note').click();
    assert.match(await field('kind').locator('option:checked').innerText(),competition);
    for(const name of ['project','action','outcome'])assert.equal(await field(name).inputValue(),'');
    assert.ok(!await field('confirm').isChecked());
    assert.ok(await road('insert').isDisabled());
    assert.equal(await plan.locator('[data-rp-preview]').textContent(),'');
    await layout('empty CV entry');
    await unchanged();
    await privateOnly();
    console.log('PASS',language,'mobile routes, competition timing, empty CV preview and unchanged score');

    // Explicit opt-in is necessary before saved progress can survive an account switch.
    accept=true;
    await road('remember').click();
    accept=false;
    assert.ok(await stored());
    await unchanged();
    await page.evaluate(()=>location.hash='#today');
    await resume();
    const before=await stored();
    const dialogs=confirmations.length;
    await road('forget-route').click();
    assert.deepEqual(confirmations.slice(dialogs),['confirm']);
    assert.equal(await stored(),before);
    assert.ok(await progress.isChecked());
    await login('beta');
    await plan.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>HTPath.practiceRecords()),[]);
    assert.doesNotMatch(await $('#app').innerText(),/OPP_PRIVATE|Staff Machine Learning Engineer/);
    await login('alpha');
    await resume();
    const count=confirmations.length;
    accept=true;
    await road('forget-route').click();
    assert.deepEqual(confirmations.slice(count),['confirm']);
    assert.notEqual(await stored(),before);
    assert.equal(await road('forget-route').count(),0);
    assert.equal(await plan.locator('[data-rp-route-step]:checked').count(),0);
    await privateOnly();
    console.log('PASS',language,'today restores progress, account isolation, cancel and confirm removal, no private text stored or sent');
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{for(const lang of ['en','zh'])await exercise(browser,lang);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
