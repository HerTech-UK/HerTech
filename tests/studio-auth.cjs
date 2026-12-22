'use strict';
// Run with Node and Playwright Chromium installed. Uses a synthetic Supabase client before the real page loads.
// Every browser request is intercepted. No HTTP request is forwarded.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const site = path.resolve(__dirname, '..');
const origin = 'https://hertech.test';
function fakeClient() {
  const profile = id=>({id, name:'Demo '+id, email_confirmed_at:'2026-01-02',created_at:'2025-01-01',bio:'QA'});
  const users=['alpha','beta'].map(profile);
  const cv=id=>'PRIVATE_CV_'+id+'\nGraduate Data Analyst\nUsed SQL to prepare extracts and Python to check data quality.\n'+
      'Built analytical dashboards and tested new reporting logic with project teammates.\n'+
      'University coursework. Designed user interviews and analysed feedback for a student design project.';
  const wait=new Map(), list={alpha:[],beta:[]};
  let who='alpha',onAuth;
  const m=window.qa={calls:[],pending:{},list,cv,allow:3,fail:false,
    auth(id) {who=id;onAuth(id?'SIGNED_IN':'SIGNED_OUT',id?{user:profile(id)}:null)},
    hold(name){ let release;const promise=new Promise(resolve=>release=resolve);wait.set(name,{release,promise}) },
    release(name){ wait.get(name).release();wait.delete(name) }
  };
  async function record(key, payload, id=who) {
    m.calls.push({key,id,payload});
    if(wait.has(key)) {
      m.pending[key]=true;
      await wait.get(key).promise;
      delete m.pending[key];
    }
  }
  const client={
    auth:{
      async getSession(){return {data:{session:{user:profile(who)}}}},
      onAuthStateChange(fn){onAuth=fn},
      async signOut() {m.auth(null);return {error:null}},
      async signInWithPassword(){m.auth('alpha');return {data:{user:profile('alpha')}}}
    },
    channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
    rpc:async (name,payload)=>{
      await record(name,payload);
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:3-m.allow,deep_limit:1,deep_used:0,fast_days:30}};
      return {data:[]};
    },
    functions:{async invoke(key,{body}) {
      const id=who;
      await record(key,body,id);
      if (key==='job-from-url')return {data:{ok:true,job:{role:'Data Analyst',company:'Example '+id,url:body.url,ad:'Build weekly SQL dashboards. Explain your results to stakeholders.'}}};
      if(key==='cv-review'){
        if(m.fail)return {error:{message:'mock failure'}};
        if(m.preview)return {data:{ok:true,quality_hold:true,result:{rewritten_cv:m.preview,agent:{attempts:2,needsEvidence:true}}}};
        m.allow-=1;
        return {data:{ok:true,id:'review-'+id,target:body.target,result:{agent:{attempts:1},missing_keywords:['AWS'],rewritten_cv:m.replacement||'## Tailored for '+id+'\n'+body.cv}}};
      }
      throw Error('Unexpected function '+key);
    }},
    from(table){
      let id=who,insert,fields;
      const q={select(cols){fields=cols;return this},insert(v){insert=v;return this},order(){return this},limit(){return this},
        eq(){return this},gt(){return this},maybeSingle(){return run(true)},single(){return run(true)},then(resolve,reject){return run(false).then(resolve,reject)}};
      async function run(single){
        await record((insert?'insert:':'read:')+table,insert||fields,id);
        if(table==='profiles')return {data:single?{email_notifications:false}:users};
        if(table==='career_profiles')return {data:{cv_text:cv(id),updated_at:'2026-12-17'}};
        if(table==='applications'){
          if(insert){
            const row={...insert,id:id+'-application',created_at:'2026-12-17'};
            list[id].push(row);return {data:row};
          }
          return {data:list[id].slice()};
        }
        return {data:single?null:[]};
      }
      return q;
    }
  };
  window.supabase={createClient:()=>client};
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  const findings=[],errors=[];
  try {
    const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        const fn=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(fn.startsWith(site+path.sep)&&fs.existsSync(fn)&&fs.statSync(fn).isFile())return route.fulfill({path:fn});
        return route.fulfill({status:404,body:''});
      }
      if(url.hostname.includes('supabase.co'))errors.push('Unexpected direct Supabase request');
      return route.fulfill({status:200,contentType:route.request().resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient);
    const p=await context.newPage();p.setDefaultTimeout(5000);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('console',msg=>{if(msg.type()==='error'&&!/Failed to load resource/.test(msg.text()))errors.push(msg.text().slice(0,120))});
    let allowConfirm=true,dialog='';
    p.on('dialog',d=>{dialog=d.message();return allowConfirm?d.accept():d.dismiss();});
    const hv=name=>p.locator('[data-hv="'+name+'"]');
    const click=async name=>p.locator('[data-ht="'+name+'"]').first().click();
    const hold=key=>p.evaluate(k=>qa.hold(k),key);
    const release=async key=>{await p.evaluate(k=>qa.release(k),key);await p.waitForFunction(k=>!qa.pending[k],key);await p.waitForTimeout(70)};
    const waiting=key=>p.waitForFunction(k=>qa.pending[k],key);
    const idle=()=>p.locator('#ht[aria-busy="false"]').waitFor();
    const switchTo=async id=>{await p.evaluate(i=>qa.auth(i),id);await p.waitForFunction(i=>(me?.id||null)===i,id)};
    const collect=async key=>p.evaluate(k=>qa.calls.filter(c=>c.key===k),key);
    let visit=0;
    async function load(){
      await p.goto(origin+'/?fixture='+(++visit)+'#studio');
      await p.waitForFunction(()=>window.HTStudio&&db.loaded&&me?.id==='alpha'&&!db.failed);
      await idle();
    }
    async function read(){
      assert.ok(await hv('url').isVisible(), 'Show application link with the role');
      await hv('url').fill('https://jobs.example.test/analyst');
      await click('read');await idle();
      assert.equal(await hv('company').inputValue(),'Example alpha');
      await click('check');
      await hv('evidence').waitFor();
    }
    async function evidence(){
      await click('profile');await idle();
      const cv=await p.evaluate(()=>qa.cv('alpha'));assert.equal(await hv('evidence').inputValue(),cv);
      await hv('checked').check();await click('confirm');await hv('copy').waitFor();
      assert.equal(await hv('copy').inputValue(),cv);
    }
    async function tailor(){
      const before=await hv('copy').inputValue();
      await click('tailor');await idle();
      assert.equal(await hv('copy').inputValue(),before);
      assert.ok(await p.locator('#ht-cv-candidate').isVisible());
      await click('use-candidate');
      assert.match(await hv('copy').inputValue(),/^Tailored for alpha/);
    }
    async function freeze(){
      await hv('approved').check();await click('freeze');await hv('practice').waitFor();
      await hv('practice').fill('PRIVATE_ANSWER');
    }
    try {
      await load();
      assert.equal((await collect('read:career_profiles')).length,0);
      await read();await evidence();
      assert.equal((await collect('cv-review')).length,0);
      allowConfirm=false;await click('tailor');await idle();allowConfirm=true;
      assert.equal((await collect('cv-review')).length,0);
      await p.evaluate(()=>qa.allow=0);await click('tailor');await idle();
      assert.equal((await collect('cv-review')).length,0);
      const original=await hv('copy').inputValue();
      const score=p.locator('#ht-cv-score');
      const rescore=p.locator('[data-ht=score-copy]');
      const sameScore=original.replace('University coursework','Academic coursework');
      assert.notEqual(sameScore,original);
      assert.ok(await rescore.isDisabled());
      assert.equal(await score.getAttribute('data-state'),'original');
      await hv('copy').fill(sameScore);
      await click('score-copy');
      assert.equal(await score.getAttribute('data-state'),'compared');
      assert.match(await score.locator('.cv-report-change').innerText(),/each section scored the same/);
      await hv('copy').fill(original);
      assert.ok(await rescore.isDisabled());
      assert.equal(await score.getAttribute('data-state'),'original');
      await p.evaluate(()=>{qa.allow=3;qa.fail=true});await click('tailor');await idle();
      assert.equal(await hv('copy').inputValue(),original);
      const panel=p.locator('#ht-cv-candidate');
      const agent=p.locator('#ht-practice-plan [data-ca-panel=studio]');
      const weaker='Responsible for dashboards. '.repeat(11)+'<img src=x onerror=alert(1)>';
      await hv('approved').check();
      await p.evaluate(t=>{qa.fail=false;qa.preview=t},original);
      await click('tailor');await idle();
      assert.equal(await p.locator('[data-ht="use-candidate"]').count(),0);
      assert.ok(await hv('approved').isChecked());
      assert.match(await panel.innerText(),/No tailoring credit/);
      assert.match(await panel.innerText(),/no new version to compare/);
      assert.match(await agent.locator('.ca-meta').innerText(),/2.*not applied/);
      await panel.locator('[data-ca-review=studio]').click();
      assert.ok(await agent.evaluate(el=>el.contains(document.activeElement)));
      assert.equal(await score.getAttribute('data-state'),'original');
      await click('discard-candidate');
      assert.equal(await agent.locator('.ca-meta').count(),0);
      await p.evaluate(t=>qa.preview=t,sameScore);
      await click('tailor');await idle();
      assert.match(await panel.innerText(),/each section scored the same/);
      assert.equal(await score.getAttribute('data-state'),'original');
      assert.equal(await hv('copy').inputValue(),original);
      await click('discard-candidate');
      await p.evaluate(t=>qa.preview=t,weaker);
      await click('tailor');await idle();
      assert.equal(await hv('copy').inputValue(),original);
      assert.ok(await hv('approved').isChecked());
      assert.equal(await panel.locator('img').count(),0);
      assert.equal(await p.evaluate(()=>qa.allow),3);
      await click('discard-candidate');
      const improved='Graduate Data Analyst\nExperience\n'+original+'\nSkills\nPython and SQL';
      await p.evaluate(t=>{qa.preview=null;qa.replacement=t},improved);
      await click('tailor');await idle();
      assert.equal(await hv('copy').inputValue(),improved);
      assert.match(await agent.locator('.ca-meta').textContent(),/attempts.*1/);
      assert.match(await p.locator('#ht-practice-plan [data-rp-field=skill]').textContent(),/AWS/);
      assert.equal(await panel.count(),0);
      assert.ok(!await hv('approved').isChecked());
      const best=improved+'\nProjects\nBuilt a SQL dashboard adopted by the student project team.';
      await hv('copy').fill(best);
      const beforeCancel=(await collect('cv-review')).length;
      allowConfirm=false;await click('tailor');await idle();allowConfirm=true;
      assert.match(dialog,/manual edits.*Anthropic/);
      assert.equal((await collect('cv-review')).length,beforeCancel);
      await click('tailor');await idle();
      assert.equal((await collect('cv-review')).at(-1).payload.cv,best);
      assert.equal(await hv('copy').inputValue(),best);
      assert.ok(await panel.isVisible());
      await hv('copy').fill(original);
      assert.equal(await panel.count(),0);
      assert.ok(await rescore.isDisabled());
      assert.equal(await score.getAttribute('data-state'),'original','Reverting to the original clears the comparison despite a previous review');
      await p.evaluate(()=>qa.replacement=null);
      await tailor();
      console.log('PASS studio candidate quality checks, free preview, protected manual edits and explicit adoption');
      const submitted=(await collect('cv-review')).at(-1);
      assert.deepEqual(submitted.payload,{cv:original,target:'Data Analyst',ad:'Build weekly SQL dashboards. Explain your results to stakeholders.',mode:'fast',lang:'en',qualityVersion:1});
      await freeze();await click('save');await idle();
      assert.equal((await collect('insert:applications')).length,1);
      const row=(await collect('insert:applications'))[0].payload;
      assert.equal(row.status,'saved');assert.equal(row.cv_review_id,'review-alpha');assert.equal(row.company,'Example alpha');
      assert(!JSON.stringify(row).includes('PRIVATE_'));
      assert.equal(await p.locator('[data-ht="save"]').count(),0);
      await p.locator('#ht .ht-grid a[href="#jobs"]').click();
      await p.waitForFunction(()=>jobs.listFor==='alpha'&&jobs.list?.[0]?.status==='saved');
      assert.match(await p.locator('#app').innerText(),/Example alpha/);
      await p.evaluate(()=>location.hash='#studio');await hv('practice').waitFor();
      assert.equal(await hv('practice').inputValue(),'PRIVATE_ANSWER');
      await p.evaluate(()=>location.hash='#jobs');
      await p.locator('[data-action="job-studio"]').first().click();await hv('evidence').waitFor();
      assert.equal(await hv('company').inputValue(),'Example alpha');
      await p.selectOption('#ht-roles','0');await hv('practice').waitFor();
      assert.equal(await hv('practice').inputValue(),'PRIVATE_ANSWER');
      console.log('PASS logged-in import, saved CV, cancelled request, 0 credits, failure, AI request, user confirmation, saved application, return from #jobs');
      await hold('read:ledger');await switchTo('beta');await waiting('read:ledger');
      if(await p.evaluate(()=>document.querySelector('#app').innerText.includes('PRIVATE_CV_alpha')||document.querySelector('[data-hv="practice"]')?.value==='PRIVATE_ANSWER'))findings.push('A -> B: previous private draft visible while new private data loads');
      await release('read:ledger');await hv('ad').waitFor();assert.equal(await hv('ad').inputValue(),'');
      for(const [key,fn] of [
        ['read:career_profiles',async()=>click('profile')],
        ['cv-review',async()=>{await evidence();await click('tailor')}]
      ]) {
        await load();await read();await hold(key);await fn();await waiting(key);
        await switchTo(null);await hv('ad').waitFor();await release(key);await idle();
        assert.equal(await hv('ad').inputValue(),'');
        assert.equal(await hv('copy').count(),0);
        assert(!await p.evaluate(()=>document.body.innerText.includes('PRIVATE_CV_')));
        console.log('PASS sign out during '+key);
      }
      await load();await read();await evidence();await tailor();await freeze();
      await hold('insert:applications');await click('save');await waiting('insert:applications');
      await switchTo('beta');await hv('ad').waitFor();await p.evaluate(()=>location.hash='#jobs');await p.waitForFunction(()=>jobs.listFor==='beta');
      await release('insert:applications');
      const stale=await p.evaluate(()=>jobs.list?.some(row=>row.company==='Example alpha'));
      if(stale)findings.push('addApplication inserts old account row into new account jobs.list');
      else console.log('PASS save completed after user switch');
      await load();await hold('read:career_profiles');await p.evaluate(()=>location.hash='#jobs');await waiting('read:career_profiles');
      await switchTo(null);await release('read:career_profiles');
      if(await p.evaluate(()=>jobs.profile?.cv_text?.includes('PRIVATE_CV_alpha')||cv.text.includes('PRIVATE_CV_alpha')))findings.push('loadCareerProfile repopulates cached CV after signout');
      else console.log('PASS legacy #jobs sign out during career profile fetch');
      await load();
      const paused=['read:applications','read:cv_reviews','read:mail_connections','read:messages','cv_allowance'];
      for(const key of paused) await hold(key);
      await p.evaluate(()=>{window.loads=Promise.all([loadJobs(true),loadCvHistory(),loadMailConnections(true),loadPrivate(),loadCvAllowance(true)])});
      for(const key of paused) await waiting(key);
      await switchTo(null);
      for(const key of paused) await release(key);
      await p.evaluate(()=>window.loads);
      assert.deepEqual(await p.evaluate(()=>[jobs.list,jobs.mail,cv.allow,cv.history,db.messages]),[null,null,null,null,[]]);
      console.log('PASS delayed jobs, CV history, mail, private account data and quota after sign-out');
      await hv('role').fill('Manual example');
      await hv('ad').fill('Build weekly reports using SQL and present the results.');
      await click('check');
      await hv('evidence').fill('Guest evidence remains local');
      await switchTo('alpha');
      await p.locator('[data-ht="profile"]').waitFor();
      assert.equal(await hv('evidence').inputValue(),'Guest evidence remains local');
      assert.equal((await collect('cv-review')).length,0);
      console.log('PASS guest sign-in preserves draft without sending it to AI');
      await load();await read();await evidence();
      await p.click('[data-road=toggle]');
      const skill=p.locator('[data-rp-field=skill]');
      await skill.selectOption(await skill.locator('option').filter({hasText:'SQL'}).first().getAttribute('value'));
      await p.click('[data-road=evidence]');
      await p.fill('[data-rp-field=project]','Quality control');
      await p.fill('[data-rp-field=action]','Built a SQL test for 14 tables');
      await p.fill('[data-rp-field=outcome]','The team reproduced the results.');
      await p.check('[data-rp-field=confirm]');
      await p.click('[data-road=insert]');
      const project=await hv('copy').inputValue();
      assert.match(project,/14 tables/);
      allowConfirm=false;await click('tailor');await idle();allowConfirm=true;
      assert.equal((await collect('cv-review')).length,0);
      const proposal='Graduate Data Analyst\nExperience\n'+project+'\nSkills\nPython and SQL';
      await p.evaluate(v=>qa.replacement=v,proposal);
      await click('tailor');await idle();
      assert.equal((await collect('cv-review')).at(-1).payload.cv,project);
      assert.equal(await hv('copy').inputValue(),proposal);
      assert.match(await p.locator('#ht-practice-plan [data-rp-field=skill]').textContent(),/AWS/);
      console.log('PASS studio project retained after consent, accepted review keywords available');
      console.log('Findings:',findings, 'Browser errors:',errors);
      if(findings.length||errors.length)process.exitCode=2;
    }catch(err){console.error('Page errors:',errors,'findings:',findings,await p.locator('#app').innerText({timeout:1000}).then(s=>s.slice(0,430)).catch(()=>''));throw err}
  } finally {await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,1300),e.stack?.split('\n').slice(-4));process.exitCode=1});
