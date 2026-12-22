'use strict';
// Run with node tests/evidence-ui.cjs. Synthetic accounts and a simulated coach.
// All resources come from disk or an intercepted response, including proof URLs.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const origin='https://hertech.test';
const role='Machine Learning Engineer';
const advert='Python is essential for data processing. NLP and ROS are preferred.';
const source=[
  'EVD_USER_42','Graduate','Experience',
  'Assisted colleagues with project documentation and weekly updates for the wider team.',
  'Helped maintain a calendar of meetings and scheduled interviews with programme partners.',
  'Education','BSc in Engineering'
].join('\n');
const suggestion='Built a Python script to verify data.';
const contest={kind:'competition',project:'EVD_HACKATHON',action:'Built a Python validator for event labels',
  outcome:'Delivered EVD_REPORT to the judges.',url:'https://proof.invalid/EVD_PROOF'};
const volunteer={kind:'volunteer',project:'EVD_VOLUNTEER',action:'Used Python to check a donated dataset',
  outcome:'Shared EVD_PRIVATE_NOTES with organisers.'};
const research={kind:'research',project:'EVD_STUDY',action:'Tested a Python parser against published examples',
  outcome:'Released EVD_TEST_CASES for peers.'};
const current={kind:'open',project:'EVD_OPEN',action:'I built a Python script to verify data',
  outcome:'Published EVD_DATA_RESULTS for maintainers.',url:'https://proof.invalid/EVD_LINK'};

function fakeClient(suggestion){
  let auth;
  const profile=id=>({id,name:'Demo '+id,email_confirmed_at:'2026-01-01',created_at:'2025-12-01',bio:'Test'});
  const qa=window.qa={calls:[],errors:[],login(id){auth('SIGNED_IN',{user:profile(id)});}};
  const client={
    auth:{async getSession(){return {data:{session:null}};},onAuthStateChange(fn){auth=fn;}},
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(name,args){
      if(/EVD_/.test(JSON.stringify(args||{})))qa.errors.push('Private data in RPC '+name);
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:0,deep_limit:1,deep_used:0,fast_days:30,deep_days:30}};
      return {data:[]};
    },
    from(table){
      const read=async single=>({data:single?null:table==='profiles'?['alpha','beta'].map(profile):[]});
      return {select(){return this;},eq(){return this;},order(){return this;},gt(){return this;},limit(){return this;},
        maybeSingle(){return read(true);},single(){return read(true);},then(ok,fail){return read(false).then(ok,fail);}};
    },
    functions:{async invoke(name,{body}){
      qa.calls.push({name,body:structuredClone(body)});
      if(name!=='career-coach'||body.task!=='bullet'){
        qa.errors.push('Unexpected function '+name);
        return {error:{message:'Blocked'}};
      }
      if(qa.hold)await new Promise(resolve=>{qa.release=resolve;});
      return {data:{ok:true,suggestion}};
    }}
  };
  window.supabase={createClient:()=>client};
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block',isMobile:true,
      hasTouch:true,viewport:{width:375,height:812}});
    const errors=[];
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(/EVD_|proof\.invalid/i.test(url.href)||req.postData()?.includes('EVD_'))errors.push('Unexpected proof request');
      if(req.method()!=='GET'||(['xhr','fetch'].includes(req.resourceType())&&url.origin!==origin))
        errors.push('Unexpected API request to '+url.hostname);
      if(url.origin===origin){
        const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient,suggestion);
    const page=await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>errors.push(e.message));
    let accept=false;
    const prompts=[];
    page.on('dialog',d=>{prompts.push(d.type());return accept?d.accept():d.dismiss();});
    const $=s=>page.locator(s);
    const plan=$('[data-rp="cv"]');
    const road=name=>plan.locator('[data-road="'+name+'"]');
    const field=key=>plan.locator('[data-rp-field="'+key+'"]');
    const pick=i=>plan.locator('[data-rp-pick="'+i+'"]');
    const calls=()=>page.evaluate(()=>qa.calls);
    const draft=()=>$('#cvDraft').inputValue();
    const login=async id=>{
      await page.evaluate(id=>qa.login(id),id);
      await page.waitForFunction(id=>me?.id===id,id);
      await $('#cvText').waitFor();
    };
    const scoreCV=async text=>{
      await $('#cvTarget').fill(role);
      await $('#cvAd').fill(advert);
      await $('#cvText').fill(text);
      await $('#cvScore').click();
      await plan.waitFor();
    };
    const open=async()=>{
      if(await road('toggle').getAttribute('aria-expanded')!=='true')await road('toggle').click();
      const python=field('skill').locator('option').filter({hasText:'Python'}).first();
      await field('skill').selectOption(await python.getAttribute('value'));
      if(!await field('project').isVisible())await road('evidence').click();
      await field('project').waitFor();
    };
    const fill=async data=>{
      await field('kind').selectOption(data.kind);
      await field('style').selectOption('action');
      for(const key of ['project','action','outcome','url'])await field(key).fill(data[key]||'');
    };
    const privateOnly=async()=>{
      assert.doesNotMatch(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/EVD_|proof\.invalid/);
      assert.deepEqual(await page.evaluate(()=>qa.errors),[]);
      assert.deepEqual(errors,[]);
    };
    const keep=async()=>{
      await field('confirm').uncheck();
      await road('keep-note').click();
      for(const name of ['project','action','outcome','url'])assert.equal(await field(name).inputValue(),'');
      assert.ok(!await field('confirm').isChecked());
      await privateOnly();
    };
    const fits=async()=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile viewport overflow');
      assert.ok(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Evidence panel overflow');
    };

    await page.goto(origin+'/#cv');
    await page.waitForFunction(()=>db.loaded&&!db.failed&&!me&&window.HTCvFlow&&window.HTRoadmap);
    await login('alpha');
    await scoreCV(source);
    const baseline=Number(await $('#cvReport .cv-report-total strong').innerText());
    await open();
    const options=name=>field(name).locator('option').evaluateAll(rows=>rows.map(row=>row.value).sort());
    assert.deepEqual(await options('kind'),['project','competition','open','volunteer','portfolio','research','community','certificate','work','skill'].sort());
    assert.deepEqual(await options('style'),['action','impact','plain']);
    await fill(contest);
    const preview=()=>plan.locator('[data-rp-preview]').textContent();
    const title=contest.project+' · '+contest.url;
    assert.equal(await preview(),title+'\n- '+contest.action+'. '+contest.outcome);
    await field('style').selectOption('impact');
    assert.equal(await preview(),title+'\n- '+contest.outcome+' '+contest.action);
    await field('style').selectOption('plain');
    assert.equal(await preview(),title+'\n- '+contest.action+'\n- '+contest.outcome);
    await fits();
    await keep();
    await fill(volunteer);await keep();
    await fill(research);await keep();
    assert.equal(await plan.locator('[data-rp-pick]').count(),3);
    assert.equal(await draft(),source);
    assert.deepEqual(await calls(),[]);
    console.log('PASS mobile evidence types, three preview styles and private unconfirmed notes');

    await fill(current);
    const multi=current.action+'. I tested the parser against incoming records.';
    await field('action').fill(multi);
    await road('polish').click();
    assert.deepEqual(prompts,[],'Multiple sentences must not prompt for a one-sentence rewrite');
    assert.deepEqual(await calls(),[]);
    assert.equal(await field('action').inputValue(),multi);
    assert.ok((await preview()).includes(multi));
    assert.equal(await road('use-polish').count(),0);
    assert.match(await page.evaluate(()=>[notice.textContent,
      ...Array.from(document.querySelectorAll('[data-rp-status],[data-rp-error]'),el=>el.textContent)].join(' ')),/sentence/i);
    await field('action').fill(current.action);
    console.log('PASS multi-sentence evidence stays intact and never reaches the single-sentence coach');
    await pick(0).check();
    await pick(1).uncheck();
    await pick(2).uncheck();
    await field('confirm').check();
    await pick(2).check();
    assert.ok(!await field('confirm').isChecked());
    assert.ok(await road('insert').isDisabled());
    await field('include').uncheck();
    assert.match(await plan.locator('[data-rp-consent]').innerText(),/\(2\)/);
    await field('confirm').check();
    await field('include').check();
    assert.match(await plan.locator('[data-rp-consent]').innerText(),/\(3\)/);
    assert.ok(!await field('confirm').isChecked());
    await field('confirm').check();
    await road('polish').click();
    assert.deepEqual(prompts,['confirm']);
    assert.deepEqual(await calls(),[]);
    assert.equal(await field('action').inputValue(),current.action);
    accept=true;
    await road('polish').click();
    await road('use-polish').waitFor();
    assert.deepEqual(prompts,['confirm','confirm']);
    const requests=await calls();
    assert.equal(requests.length,1);
    assert.equal(requests[0].name,'career-coach');
    const {body}=requests[0];
    assert.equal(body.task,'bullet');
    assert.equal(body.evidence,current.action);
    assert.match(body.advert,/Python|Machine Learning Engineer/);
    assert.doesNotMatch(JSON.stringify(body),/EVD_|proof\.invalid|donated dataset|event labels|published examples/);
    for(const key of ['project','outcome','url','cv'])assert.ok(!Object.hasOwn(body,key));
    assert.equal(await field('action').inputValue(),current.action);
    assert.equal(await draft(),source);
    await field('confirm').check();
    await road('use-polish').click();
    assert.equal(await field('action').inputValue(),suggestion);
    assert.ok(!await field('confirm').isChecked());
    assert.ok(await road('insert').isDisabled());
    await fits();
    await privateOnly();
    console.log('PASS selection resets confirmation, opt-in sends only the action and role context, adoption is explicit');

    await field('confirm').check();
    await road('insert').click();
    const result=await draft();
    assert.ok(result.includes('Competitions\n'+title+'\n- '+contest.action+'\n- '+contest.outcome));
    assert.ok(result.includes('Research experience\n'+research.project+'\n- '+research.action+'. '+research.outcome));
    assert.ok(result.includes('Open source contributions\n'+current.project+' · '+current.url+'\n- '+suggestion+' '+current.outcome));
    assert.doesNotMatch(result,/EVD_VOLUNTEER|EVD_PRIVATE_NOTES|donated dataset/);
    assert.ok(!result.includes(current.action));
    assert.equal(await page.evaluate(()=>HTCvFlow.original().text),source);
    assert.ok(Number(await $('#cvReport .cv-report-total strong').innerText())>baseline);
    assert.equal((await calls()).length,1);
    await privateOnly();
    console.log('PASS only selected entries and the edited current note reach the draft, preserving the source');

    await open();
    await fill(current);
    await page.evaluate(()=>{qa.hold=true;});
    await road('polish').click();
    await page.waitForFunction(()=>!!qa.release);
    await keep();
    await page.evaluate(()=>{qa.release();delete qa.release;});
    await page.waitForFunction(()=>document.querySelector('[data-road=polish]')?.disabled===false);
    assert.equal(await road('use-polish').count(),0);
    assert.equal(await field('action').inputValue(),'');
    console.log('PASS shortlisting during a request releases the button without leaking a suggestion into the next entry');
    await fill(research);
    await road('polish').click();
    await page.waitForFunction(()=>!!qa.release);
    await login('beta');
    assert.equal(await $('#cvText').inputValue(),'');
    await scoreCV(source.replace('EVD_USER_42','Other applicant'));
    await open();
    await page.evaluate(()=>qa.release());
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await plan.locator('[data-rp-pick]').count(),0);
    assert.equal(await road('use-polish').count(),0);
    for(const key of ['project','action','outcome','url'])assert.equal(await field(key).inputValue(),'');
    assert.doesNotMatch(await draft(),/EVD_|proof\.invalid/);
    assert.doesNotMatch(await plan.innerText(),/EVD_|proof\.invalid|Built a Python script to verify data/);
    await privateOnly();
    console.log('PASS account switch clears notes, resets the draft and ignores a delayed suggestion');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
