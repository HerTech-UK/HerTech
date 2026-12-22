'use strict';
// node tests/cv-unchanged-ui.cjs — local browser regression for identical held CVs.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const rubric=require('../cv-score.js');
const root=path.resolve(__dirname,'..'),origin='https://hertech.test';
const role='Robotics Manufacturing Software Engineer';
const advert='Build a dashboard for robot assembly and testing. Python and REST APIs are required.';
const source=[
  'RECOVERY_FIXTURE',role,'Education','Harbour College, Robotics BEng, 2025',
  'Experience','Workshop Intern at Sample Factory',
  '- Designed a prototype for the workshop; led a 12-person team and tested',
  'the product with students.',
  '- Was responsible for preparing monthly progress reports for the team.',
  'Skills','Python, REST APIs'
].join('\n');

// The server explicitly holds the rewrite, returning its exact input. No saved review.
function fakeClient(){
  const profile=id=>({id,name:'Example '+id,email_confirmed_at:'2026-01-01',created_at:'2025-12-01',bio:'QA'});
  let auth;
  const qa=window.qa={calls:[],switchUser:()=>auth('SIGNED_IN',{user:profile('beta')})};
  const client={
    auth:{async getSession(){return {data:{session:{user:profile('alpha')}}};},onAuthStateChange(fn){auth=fn;}},
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(name){
      return {data:name==='cv_allowance'?{fast_limit:6,fast_used:0,fast_days:30,deep_limit:1,deep_used:0}:[]};
    },
    from(table){
      const read=async single=>({data:single?null:table==='profiles'?['alpha','beta'].map(profile):[]});
      return {select(){return this;},eq(){return this;},order(){return this;},gt(){return this;},limit(){return this;},
        maybeSingle(){return read(true);},single(){return read(true);},then(ok,fail){return read(false).then(ok,fail);}};
    },
    functions:{async invoke(name,{body}){
      qa.calls.push([name,body.cv]);
      return {data:{ok:true,quality_hold:true,target:body.target,result:{
        mode:'fast',rewritten_cv:body.cv,fixes:[],agent:{attempts:2,needsEvidence:['Python'],
          nextQuestion:body.lang==='zh'?'你在项目里怎样使用 Python？':'How did you use Python in this project?'}
      }}};
    }}
  };
  window.supabase={createClient:()=>client};
}

async function run(browser,surface,lang,adopt){
  const isCV=surface==='cv',errors=[];
  const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block',isMobile:true,
    hasTouch:true,viewport:{width:375,height:812}});
  await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()!=='GET'||url.hostname.endsWith('supabase.co')||req.url().includes('RECOVERY_FIXTURE'))
      errors.push('Unexpected network request');
    if(url.origin===origin&&req.method()==='GET'){
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      if(/^\/cv-.*\.(css|js)$/.test(url.pathname))errors.push('Missing asset '+url.pathname);
      return route.fulfill({status:404,body:''});
    }
    return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
  });
  await context.addInitScript(fakeClient);
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  const dialogs=[];
  page.on('dialog',dialog=>{dialogs.push(dialog.type());return dialog.accept();});
  page.on('pageerror',e=>errors.push(e.message));
  const $=s=>page.locator(s),field=name=>$('[data-hv="'+name+'"]');
  const draft=isCV?$('#cvDraft'):field('copy');
  const recovery=$('[data-cv-recovery]');
  const score=text=>rubric.evaluate({text,role,advert,lang}).total;
  const calls=()=>page.evaluate(()=>qa.calls);
  try{
    await page.goto(origin+'/#'+surface);
    await page.waitForFunction(()=>db.loaded&&!db.failed&&me?.id==='alpha');
    await page.evaluate(code=>setLang(code),lang);
    if(isCV){
      await $('#cvTarget').fill(role);
      await $('#cvAd').fill(advert);
      await $('#cvText').fill(source);
      await $('#cvScore').click();
    }else{
      await field('role').fill(role);
      await field('company').fill('Sample Factory');
      await field('ad').fill(advert);
      await $('[data-ht=check]').click();
      await field('evidence').fill(source);
      await field('checked').check();
      await $('[data-ht=confirm]').click();
    }
    assert.equal(await draft.inputValue(),source);
    assert.equal(await recovery.count(),0);
    const open=$('[data-open-recovery]');
    await open.click();
    await recovery.waitFor();
    assert.ok(await recovery.locator('[data-local-apply]').first().isVisible());
    assert.equal(await recovery.locator('[data-diff-unchanged]').count(),0);
    assert.deepEqual(await calls(),[]);
    assert.equal(await draft.inputValue(),source);
    await draft.fill(source+'\nAdditional coursework in robotics');
    assert.equal(await recovery.count(),0,'Stale local preview after manual edit');
    await draft.fill(source);
    if(isCV){
      if(!await $('#cvAI').evaluate(el=>el.open))await $('#cvAI summary').first().click();
      await $('#cvAI input[value=fast]').check();
      await $('#cvSubmit').click();
    }else await $('[data-ht=tailor]').click();

    await recovery.locator('[data-diff-unchanged]').waitFor();
    const request=[['cv-review',source]];
    assert.deepEqual(await calls(),request);
    assert.equal(await draft.inputValue(),source);
    assert.match(await recovery.innerText(),lang==='zh'?/你在项目里怎样使用 Python/:/How did you use Python/);
    await open.click();
    assert.equal(await recovery.count(),1);
    assert.ok(await recovery.evaluate(el=>el===document.activeElement),'Entry did not focus the result');
    const breakdown=recovery.locator('[data-recovery-score]');
    assert.ok(await breakdown.isVisible());
    const breakdownText=await breakdown.textContent();
    for(const dimension of rubric.evaluate({text:source,role,advert,lang}).dimensions){
      assert.ok(breakdownText.includes(dimension.label+dimension.score),'Missing '+dimension.label);
    }
    const proposals=recovery.locator('[data-local-proposal]');
    assert.ok(await proposals.count()>0,'Identical result needs actionable local suggestions');
    const first=proposals.first();
    for(const field of ['before','after','why'])assert.ok(await first.locator('[data-local-'+field+']').isVisible());
    const before=await first.locator('[data-local-before]').textContent();
    const after=await first.locator('[data-local-after]').textContent();
    assert.ok(source.includes(before)&&before.trim()&&after.trim()&&before!==after);
    assert.ok((await first.locator('[data-local-why]').textContent()).trim().length>3);
    assert.ok(await recovery.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Recovery overflows');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflows');
    assert.equal(await draft.inputValue(),source,'Preview must not edit the draft');

    if(adopt){
      const expected=source.replace(before,after);
      const promptCount=dialogs.length;
      await first.locator('[data-local-apply]').click();
      const applied=$('[data-cv-changes][data-source=local]');
      await applied.waitFor();
      assert.equal(dialogs.length,promptCount,'Unexpected second confirmation');
      assert.equal(await draft.inputValue(),expected);
      assert.ok((await applied.locator('[data-diff-score]').first().textContent()).includes(score(source)+' → '+score(expected)));
      assert.ok(score(expected)>=score(source));
      if(isCV)assert.equal(await page.evaluate(()=>HTCvFlow.original().text),source);
      else assert.ok((await $('#ht .ht-pre').allTextContents()).includes(source));
    }
    assert.deepEqual(await calls(),request,'Preview and local adoption must not call the model again');
    await page.evaluate(()=>qa.switchUser());
    await page.waitForFunction(()=>me?.id==='beta');
    assert.equal(await $('[data-cv-recovery],[data-open-recovery],[data-cv-changes]').count(),0);
    assert.doesNotMatch(await $('body').innerText(),/RECOVERY_FIXTURE/);
    assert.deepEqual(errors,[]);
    console.log('PASS',surface,lang,'mobile held CV',adopt?'adoption, re-score and original':'preview','with account switch');
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    for(const surface of ['studio','cv']){
      await run(browser,surface,'zh',true);
      await run(browser,surface,'en',false);
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
