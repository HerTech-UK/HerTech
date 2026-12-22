'use strict';
// node tests/role-brief-ui.cjs. Set HT_QA_OUT to capture the expanded plan.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='https://hertech.test';
const role='Robotics Manufacturing Software Engineer';
const ad='Design scalable, maintainable systems spanning services, databases, queues and APIs, with reliable operation as manufacturing capacity grows.';
const cv=[
  'Casey Example','Graduate engineer','Technical skills','APIs','Experience',
  'Prepared weekly workshop notes for the student engineering society and collected feedback from members.',
  'Maintained a calendar of demonstrations and arranged meetings with the university team.',
  'Education','BSc Engineering'
].join('\n');

function account(language){
  localStorage.setItem('hertech-lang',language);
  const user={id:'casey',name:'Casey Example',bio:'QA',created_at:'2025-01-01',email_confirmed_at:'2025-01-02'};
  window.supabase={createClient:()=>({
    auth:{async getSession(){return {data:{session:{user}}};},onAuthStateChange(){}},
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(){return {data:[]};},
    from(table){
      return {
        select(){return this;},order(){return this;},limit(){return this;},eq(){return this;},
        gt(){return this;},neq(){return this;},async maybeSingle(){return {data:null};},
        then(ok,err){return Promise.resolve({data:table==='profiles'?[user]:[]}).then(ok,err);}
      };
    },
    functions:{async invoke(name){throw new Error('Unexpected function '+name);}}
  })};
}

async function exercise(browser,language,width){
  const mobile=width<500,errors=[];
  const context=await browser.newContext({serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,
    viewport:{width,height:mobile?844:960}});
  try{
    await context.addInitScript(account,language);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()!=='GET'||['fetch','xhr'].includes(req.resourceType())&&url.origin!==origin){
        errors.push('Unexpected request '+url.pathname);
        return route.abort();
      }
      if(url.origin!==origin)return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    const field=k=>page.locator('[data-hv="'+k+'"]');
    const press=k=>page.locator('[data-ht="'+k+'"]').click();
    const panel=page.locator('[data-rp="studio"]');
    const road=k=>panel.locator('[data-road="'+k+'"]');
    const option=k=>panel.locator('[data-rp-field="'+k+'"]');
    const step=panel.locator('[data-rp-step="0"]');
    async function checkLayout(tab){
      assert.equal(await road(tab).getAttribute('aria-pressed'),'true',tab);
      const overflow=await panel.evaluate(el=>{
        const box=el.getBoundingClientRect();
        return el.scrollWidth>el.clientWidth+1||box.left< -1||box.right>innerWidth+1||
          document.documentElement.scrollWidth>innerWidth+1;
      });
      assert.ok(!overflow,[language,width,tab,'horizontal overflow'].join(' '));
    }

    await page.goto(origin+'/#studio');
    await page.waitForFunction(()=>me?.id==='casey'&&db.loaded&&!db.failed&&window.HTRoadmap);
    await field('role').fill(role);
    await field('company').fill('Example Robotics');
    await field('ad').fill(ad);
    await press('check');
    await field('evidence').fill(cv);
    await field('checked').check();
    await press('confirm');
    await road('toggle').click();
    assert.equal(await road('toggle').getAttribute('aria-expanded'),'true');
    assert.equal(await panel.getAttribute('lang'),language==='zh'?'zh-CN':'en-GB');
    assert.match(await option('skill').locator('option:checked').innerText(),/API/i);
    assert.equal(await panel.locator('[data-rp-step]').count(),3);
    assert.equal(await option('pace').inputValue(),'30');
    await checkLayout('practice');
    const {key,guide}=await page.evaluate(({role,ad})=>{
      const key=HTLearningGuides.specialise('APIs',role,ad);
      return {key,guide:HTLearningGuides.get(key,lang)};
    },{role,ad});
    assert.notEqual(key,'APIs','The role should have a manufacturing brief');
    const initial=await panel.innerText();
    assert.ok(guide.brief&&initial.includes(guide.brief),'Show the project title for this role');
    assert.ok(initial.includes(guide.project),'Show the manufacturing task');
    assert.ok(initial.includes(guide.deliverable),'Show what to deliver');
    const schedule=panel.locator('.rp-time');
    const before=await schedule.innerText();
    if(process.env.HT_QA_OUT){
      fs.mkdirSync(process.env.HT_QA_OUT,{recursive:true});
      await panel.screenshot({path:path.join(process.env.HT_QA_OUT,'role-brief-'+language+'-'+width+'.png'),
        animations:'disabled',style:'body > header {visibility:hidden !important}'});
    }
    const source=panel.locator('blockquote');
    assert.ok(!await source.isVisible());
    assert.equal(await road('source').getAttribute('aria-expanded'),'false');
    await road('source').click();
    await source.waitFor();
    assert.equal(await road('source').getAttribute('aria-expanded'),'true');
    assert.ok((await source.innerText()).includes(ad));
    await checkLayout('practice');
    await road('source').click();
    assert.ok(!await source.isVisible());
    await option('pace').selectOption('60');
    assert.equal(await option('pace').inputValue(),'60');
    assert.notEqual(await schedule.innerText(),before);
    await step.check();
    assert.ok(await step.isChecked());
    assert.equal(await schedule.locator('progress').getAttribute('value'),'1');
    assert.deepEqual(await page.evaluate(()=>HTPath.practiceRecords()),[{key,pace:60,done:1}]);
    await road('opportunities').click();
    await checkLayout('opportunities');
    await road('notes').click();
    await checkLayout('notes');
    assert.ok(await option('kind').isVisible());
    await road('practice').click();
    await checkLayout('practice');
    assert.ok(await step.isChecked());
    assert.equal(await option('pace').inputValue(),'60');
    assert.equal(await field('copy').inputValue(),cv);
    await road('practise').click();
    await page.locator('#hi-question').waitFor();
    assert.ok((await page.locator('#hi-question').innerText()).includes(guide.question));
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'manufacturing API plan, advert, schedule, progress, tabs and unchanged CV');
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{
    await exercise(browser,'zh',1366);
    await exercise(browser,'en',1366);
    await exercise(browser,'zh',390);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
