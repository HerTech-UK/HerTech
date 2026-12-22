'use strict';
// node tests/cv-changes-ui.cjs — synthetic accounts and model responses. No external requests.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const rubric=require('../cv-score.js');
const root=path.resolve(__dirname,'..');
const origin='https://hertech.test';

const role='Robotics Software Engineer';
const advert='Write Python tools for a robot assembly station. Integration with REST APIs and SQL is required.';
const task='Responsible for writing a Python script to check readings from 12 sensors.';
const stronger='Wrote a Python script to check readings from 12 sensors.';
const source=['CVONLY_DEMO',role,'Education','BEng in Robotics at Harbour Campus, 2025',
  'Academic coursework in electronics, robot arms and machine calibration.',
  'Skills','Python, REST APIs','Experience','Test Intern at Sample Factory',task,
  'Documented the steps for restoring a stalled robot.'].join('\n');
const edit=source.replace('Academic coursework','University coursework');
const enhanced=source.replace(task,stronger);
const score=text=>rubric.evaluate({text,role,advert,lang:'en'}).total;

function fakeClient(){
  const profile=id=>({id,name:'Demo '+id,email_confirmed_at:'2026-01-01',created_at:'2025-12-01',bio:'Test'});
  let onAuth;
  const qa=window.qa={
    calls:[],reply:null,
    switchAccount(){onAuth('SIGNED_IN',{user:profile('beta')});}
  };
  const client={
    auth:{
      async getSession(){return {data:{session:{user:profile('alpha')}}};},
      onAuthStateChange(fn){onAuth=fn;}
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(name){
      if(name==='cv_allowance')return {data:{fast_limit:6,fast_used:0,fast_days:30,deep_limit:1,deep_used:0}};
      return {data:[]};
    },
    from(table){
      const read=async single=>({data:single?null:table==='profiles'?['alpha','beta'].map(profile):[]});
      return {select(){return this;},eq(){return this;},order(){return this;},gt(){return this;},limit(){return this;},
        maybeSingle(){return read(true);},single(){return read(true);},then(ok,fail){return read(false).then(ok,fail);}};
    },
    functions:{async invoke(name,{body}){
      qa.calls.push({name,body});
      const {draft,hold}=qa.reply;
      return {data:{ok:true,quality_hold:hold,...(hold?{}:{id:'fixture-review',created_at:'2026-01-01'}),
        target:body.target,result:{
          mode:'fast',summary:'Review the example.',rewritten_cv:draft,
          fixes:[{section:'Experience',problem:'The task is buried.',suggestion:'Lead with the action in the Python example.'}],
          agent:{attempts:hold?2:1}
        }}};
    }}
  };
  window.supabase={createClient:()=>client};
}

async function run(browser,surface){
  const isCV=surface==='cv';
  const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block',
    viewport:isCV?{width:375,height:812}:{width:1366,height:900}});
  const errors=[];
  await context.route('**/*',route=>{
    const req=route.request();
    const url=new URL(req.url());
    if(req.method()!=='GET'||url.hostname.endsWith('supabase.co')||req.url().includes('CVONLY_DEMO'))
      errors.push('Unexpected network request');
    if(url.origin===origin&&req.method()==='GET'){
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())
        return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    }
    return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
  });
  await context.addInitScript(fakeClient);
  const p=await context.newPage();
  p.setDefaultTimeout(6000);
  p.on('dialog',d=>d.accept());
  p.on('pageerror',e=>errors.push(e.message));
  const $=selector=>p.locator(selector);
  const field=name=>$('[data-hv="'+name+'"]');
  const button=name=>$('['+(isCV?'data-cv-flow':'data-ht')+'="'+name+'"]').first();
  const draft=isCV?$('#cvDraft'):field('copy');
  const rescore=button(isCV?'rescore':'score-copy');
  const panels='[data-cv-changes="'+surface+'"]';
  const bySource=source=>$(panels+'[data-source="'+source+'"]');
  const requests=()=>p.evaluate(()=>qa.calls);
  async function rewrite(next,hold){
    const input=await draft.inputValue(),count=(await requests()).length;
    await p.evaluate(reply=>qa.reply=reply,{draft:next,hold});
    if(isCV){
      if(!await $('#cvAI').evaluate(el=>el.open))await $('#cvAI summary').first().click();
      await $('#cvAI input[value=fast]').check();
      await $('#cvSubmit').click();
      await p.waitForFunction(()=>!cv.busy&&!!cv.allow);
    }else{
      await button('tailor').click();
      await $('#ht[aria-busy="false"]').waitFor();
    }
    const calls=await requests();
    assert.equal(calls.length,count+1);
    assert.equal(calls.at(-1).name,'cv-review');
    assert.equal(calls.at(-1).body.cv,input);
    assert.equal(await draft.inputValue(),hold?input:next);
  }
  async function compare(kind,before,after,oldText,newText,view='input'){
    const panel=bySource(kind).locator('[data-diff-view="'+view+'"]');
    await panel.waitFor();
    const summary=await panel.locator('[data-diff-score]').textContent();
    assert.ok(summary.includes(score(before)+' → '+score(after)),summary);
    const rows=panel.locator('[data-diff-row]');
    assert.ok(await rows.count()>0);
    const oldLines=[],newLines=[];
    for(const row of await rows.all()){
      oldLines.push(await row.locator('[data-diff-before]').textContent());
      newLines.push(await row.locator('[data-diff-after]').textContent());
      assert.ok((await row.locator('[data-diff-why]').textContent()).trim().length>2);
    }
    assert.ok(oldLines.some(s=>s.includes(oldText)),'Previous text missing from '+kind);
    assert.ok(newLines.some(s=>s.includes(newText)),'Updated text missing from '+kind);
    assert.equal(await panel.locator('img,script').count(),0);
    assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Comparison overflows');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Page overflows');
  }
  try{
    await p.goto(origin+'/#'+surface);
    await p.waitForFunction(()=>db.loaded&&!db.failed&&me?.id==='alpha');
    if(isCV){
      await p.evaluate(()=>setLang('zh'));
      await $('#cvTarget').fill(role);
      await $('#cvAd').fill(advert);
      await $('#cvText').fill(source);
      await $('#cvScore').click();
    }else{
      await field('role').fill(role);
      await field('company').fill('Sample Factory');
      await field('ad').fill(advert);
      await button('check').click();
      await field('evidence').fill(source);
      await field('checked').check();
      await button('confirm').click();
    }
    await draft.waitFor();
    assert.equal(await draft.inputValue(),source);
    assert.ok(await rescore.isDisabled());
    assert.equal(await $(panels).count(),0);
    assert.equal(score(edit),score(source));
    assert.ok(score(enhanced)>score(source));

    await draft.fill(edit);
    await rescore.click();
    await compare('manual',source,edit,'Academic coursework','University coursework');
    await draft.fill(source);
    assert.ok(await rescore.isDisabled());
    assert.equal(await $(panels).count(),0);
    assert.deepEqual(await requests(),[]);

    await rewrite(source,true);
    assert.ok(await bySource('held').locator('[data-diff-unchanged]').isVisible());
    assert.equal(await bySource('held').locator('[data-diff-row]').count(),0);
    assert.equal(await button('use-candidate').count(),0);
    await button('discard-candidate').click();
    assert.equal(await $(panels).count(),0);

    await rewrite(edit,true);
    await compare('held',source,edit,'Academic coursework','University coursework');
    await button('use-candidate').click();
    assert.equal(await draft.inputValue(),edit);
    await compare('chosen',source,edit,'Academic coursework','University coursework');
    assert.equal(await bySource('held').count(),0);

    const next=edit.replace(task,stronger);
    await rewrite(next,false);
    await compare('auto',edit,next,'Responsible for writing','Wrote a Python script');
    assert.equal(await bySource('chosen').count(),0);
    const auto=bySource('auto');
    assert.equal(await auto.locator('[data-diff-view=input] [data-diff-row]').count(),1);
    await auto.locator('[data-diff-select=original]').click();
    assert.ok(await auto.locator('[data-diff-view=input]').isHidden());
    await compare('auto',source,next,'Academic coursework','University coursework','original');
    await auto.locator('[data-diff-select=input]').click();
    assert.ok(await auto.locator('[data-diff-view=original]').isHidden());
    assert.equal(await auto.locator('[data-diff-select=input]').getAttribute('aria-pressed'),'true');
    assert.equal(await draft.inputValue(),next);
    assert.equal((await requests()).length,3);

    await draft.fill(source);
    assert.equal(await $(panels).count(),0);
    const weaker=edit.replace('Python, REST APIs','Python')+'\n<img src=x onerror=alert(1)>';
    assert.ok(score(weaker)<score(source));
    await rewrite(weaker,true);
    await compare('held',source,weaker,'Academic coursework','University coursework');
    await p.evaluate(()=>qa.switchAccount());
    await p.waitForFunction(()=>me?.id==='beta');
    assert.equal(await $(panels).count(),0);
    assert.doesNotMatch(await p.locator('body').innerText(),/CVONLY_DEMO/);
    assert.doesNotMatch(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage])),/CVONLY_DEMO/);
    assert.deepEqual(errors,[]);
    console.log('PASS '+surface+' change evidence, unchanged, held, adopted, manual tie, automatic improvement and account switch');
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    for(const surface of ['cv','studio'])await run(browser,surface);
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
