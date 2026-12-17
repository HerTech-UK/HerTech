'use strict';
// Use with Playwright Chromium. All requests are intercepted. No credentials or provider needed.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:390,height:850}});
    const errors=[],requests=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>{requests.push(r.request().url());return r.abort();});
    page.setDefaultTimeout(4000);
    await page.setContent('<meta charset="utf-8"><style>*{box-sizing:border-box}</style><main id="app"></main>');
    await page.evaluate(()=>{
      Object.assign(window,{
        app:document.querySelector('#app'), tell(msg){window.notice=msg;},
        esc(s){return String(s||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');},
        route:()=>({path:'studio'}),lang:'zh',me:{id:'alpha'},accountEpoch:1,db:{loaded:true},
        cv:{},qa:{calls:[],reply:{ok:true,suggestion:'I used SQL for reporting.'}},
        sb:{functions:{async invoke(key,{body}){
          if(key!=='career-coach')throw Error('Unexpected call');
          qa.calls.push(body);
          if(qa.hold)await new Promise(resolve=>{qa.release=resolve});
          return {data:qa.reply};
        }}}
      });
    });
    for(const name of ['studio.css','coach.css'])await page.addStyleTag({path:path.resolve(__dirname,'..',name)});
    for(const name of ['career-engine.js','coach.js','studio.js'])await page.addScriptTag({path:path.resolve(__dirname,'..',name)});
    await page.evaluate(()=>HTStudio.mount('studio'));
    const field=name=>page.locator('[data-hv="'+name+'"]');
    const btn=name=>page.locator('[data-ht="'+name+'"]').first().click();
    const click=selector=>page.locator(selector).first().click();
    const requestsCount=()=>page.evaluate(()=>qa.calls.length);
    const AI=async()=>{
      await page.check('[data-hm-consent]');
      await click('[data-hm-ask]');
    };
    await field('role').fill('Data Analyst');
    await field('company').fill('Sample');
    await field('ad').fill('Write reports in SQL. Experience of Python is useful.');
    await btn('check');
    await field('evidence').fill('Maya\npersonal@example.invalid\nUsed SQL for monthly reports.\nI cleaned data in Python.');
    await field('checked').check();await btn('confirm');
    await click('[data-tab="answer"]');
    await field('question').fill('Tell us about working with Python.');
    const original=await field('answer').inputValue();
    await click('[data-hm-local]');
    assert.equal(await field('answer').inputValue(),original);
    assert.match(await page.innerText('.hm-suggestion'),/I cleaned data in Python/);
    await click('[data-hm-apply]');
    assert.match(await field('answer').inputValue(),/I cleaned data in Python/);
    await click('[data-tab="letter"]');
    await field('letter').fill('My own draft.');
    await field('approved').check();
    await click('.hm-remote summary');
    await page.waitForSelector('.hm-source b');
    assert(!await page.isEnabled('[data-hm-ask]'));assert.equal(await requestsCount(),0);
    assert.doesNotMatch(await page.innerText('.hm-source'),/personal@example.invalid|Maya/);
    await AI();
    await page.waitForSelector('[data-hm-apply]');
    assert.equal(await field('letter').inputValue(),'My own draft.');
    assert.equal(await requestsCount(),1);
    await click('[data-hm-apply]');
    assert.equal(await field('letter').inputValue(),'I used SQL for reporting.');
    assert(!await field('approved').isChecked());
    await page.evaluate(()=>qa.reply={ok:true,suggestion:'I improved performance by 88%.'});
    await AI();
    await page.waitForSelector('.hm-caution');
    assert.equal(await page.locator('[data-hm-apply]').count(),0);
    await page.evaluate(()=>qa.reply={ok:true,suggestion:'I used Tableau for my reports.'});
    await AI();
    await page.waitForSelector('.hm-caution');
    assert.match(await page.innerText('.hm-caution'),/Tableau/);
    assert.equal(await page.locator('[data-hm-apply]').count(),0);
    await page.evaluate(()=>qa.reply=null);
    await AI();
    await page.waitForFunction(()=>document.querySelector('.hm-status').textContent.includes('暂不可用'));
    assert.equal(await field('letter').inputValue(),'I used SQL for reporting.');
    await page.evaluate(()=>{qa.hold=true;qa.reply={ok:true,suggestion:'Slow suggestion'}});
    await AI();
    await field('letter').fill('Preserve newer changes');
    await page.evaluate(()=>qa.release());
    assert.equal(await field('letter').inputValue(),'Preserve newer changes');
    assert.equal(await page.locator('.hm-output button').count(),0);
    await field('approved').check();await btn('freeze');
    await field('practice').fill('我们团队在这个项目中做了 SQL 报表。');
    assert.match(await page.innerText('.hm-feedback'),/由你完成/);
    await field('practice').fill('我在项目中制作了 SQL 报表，减少了 30% 重复记录。');
    assert.match(await page.innerText('.hm-feedback'),/30%/);
    for(const lang of ['zh','en']){
      await page.evaluate(code=>{window.lang=code;HTStudio.mount('studio')},lang);
      for(const width of [320,390,760,1050,1440]){
        await page.setViewportSize({width,height:900});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }
    await click('.hm-remote summary');
    await page.waitForSelector('.hm-source b');
    await AI();await page.evaluate(()=>{accountEpoch++;me={id:'beta'};qa.release()});
    assert.equal(await page.locator('.hm-suggestion').count(),0);
    await page.evaluate(()=>{me=null;sb=null;HTStudio.reset();HTStudio.mount('studio')});
    await btn('example');await btn('sample-cv');await field('checked').check();await btn('confirm');
    await click('[data-tab="letter"]');
    assert.equal(await page.locator('[data-hm-ask]').count(),0);
    await click('[data-hm-local]');assert.match(await page.innerText('.hm-suggestion'),/SQL/);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log('PASS local edits, explicit consent, blocked figures, failure, stale response, web-only input, language & screen sizes, offline preview.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,740));process.exitCode=1});
