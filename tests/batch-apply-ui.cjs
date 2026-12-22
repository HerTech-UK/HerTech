'use strict';
// Offline browser exercise. The test bridge captures packets and simulates replies.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const fixtures=require('./helpers/interview-media.cjs');
const pdf=require('../cv-pdf.js');
const root=path.resolve(__dirname,'..'),origin='https://hertech.uk';
const key='hertech:studio:v2:member:alpha';
const contact={firstName:'Casey',lastName:'Example',email:'casey@example.test'};
const examples=[
  ['Northwell Robotics','Robotics Software Engineer'],['Millway Automation','Controls Engineer'],
  ['Pinebridge Labs','Embedded Systems Engineer'],['Oakfield Motion','Automation Engineer'],
  ['Amberfield Systems','Robotics Engineer'],['Stonebridge Works','Integration Engineer'],
  ['Greenvale Robotics','Test Engineer'],['Fictional Lab','Automation Engineer'],['Elmford Systems','Firmware Engineer']
];
async function capture(panel,name){
  const dir=process.env.HT_QA_OUT;
  if(!dir)return;
  fs.mkdirSync(dir,{recursive:true});
  await panel.screenshot({path:path.join(dir,'batch-'+name+'.png'),animations:'disabled',
    style:'body > header,#hp-bottom {visibility:hidden !important}'});
}

function draft(n,overrides={}){
  const [company,role]=examples[n-1];
  const evidence='Casey Example\ncasey@example.test\nRobotics engineer\nExperience\nDesigned and tested control software for a robot arm.';
  const copy=evidence+'\nValidated the readings of sensor '+n+' against the laboratory reference encoder.';
  return {role,company,url:'https://job-boards.greenhouse.io/lab'+n+'/jobs/12345'+n,
    ad:'Build reliable APIs for robot control. PRIVATE_AD',evidence,confirmed:evidence,checked:true,
    stage:3,copy,note:'PRIVATE_NOTE',frozen:{copy,letter:'PRIVATE_LETTER',answer:'PRIVATE_ANSWER',
      at:Date.now(),answers:['PRIVATE_PRACTICE','','']},...overrides};
}
const roles=[draft(1),draft(2),draft(3)];
const archive={format:'hertech-studio-2',time:Date.now(),current:roles[0],others:[
  roles[1],roles[2],
  draft(2,{url:'https://boards.greenhouse.io/lab2/jobs/123452?utm_source=test'}),
  draft(4,{url:'https://careers.example.test/opening/4'}),
  draft(5,{stage:2,frozen:null}),
  draft(6,{ad:'Do not use AI in this application.'}),
  draft(7,{appliedAt:Date.now()}),
  draft(8,{sample:true}),
  draft(9,{copy:'PRIVATE_CHANGED_AFTER_REVIEW'})
]};

function bridge({archive,key,batch}){
  if(archive)localStorage.setItem(key,JSON.stringify(archive));
  const packets=window.packets=[];
  window.respond=(id,status,batchId)=>new Promise(resolve=>{
    function received(e){
      if(e.data?.type!=='HERTECH_APPLY_REPLY'||e.data.id!==id||e.data.status!==status)return;
      window.removeEventListener('message',received);
      resolve();
    }
    window.addEventListener('message',received);
    window.postMessage({type:'HERTECH_APPLY_REPLY',v:3,id,status,batchId,batch,count:3,uploaded:true},location.origin);
  });
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin)return;
    const m=event.data;
    if(m?.type==='HERTECH_APPLY_PING')respond(m.id,'ready');
    if(['HERTECH_APPLY_V1','HERTECH_APPLY_BATCH','HERTECH_APPLY_STOP'].includes(m?.type))packets.push(m);
  });
}

// Account jobs use the profile CV unless a tailored version is linked.
async function savedJobs(page,mode,readPacket){
  const choices=roles.map(({company,role,url,ad},i)=>({
    id:'saved-'+i,company,role,url,ad,status:'saved',cv_review_id:i===1?'review-1':null
  }));
  const all=mode==='jobs-all';
  if(all)choices.push({...choices[0],id:'missing',url:draft(4).url,company:'Oakfield Motion',cv_review_id:'missing'});
  await page.evaluate(({choices,profile,tailored})=>{
    qa.updates=[];
    const original=sb.from.bind(sb);
    sb.from=table=>{
      if(!['applications','cv_reviews','career_profiles'].includes(table))return original(table);
      const filters={};
      let patch;
      function rows(){
        if(table==='career_profiles')return [{cv_text:profile,updated_at:'2026-01-01'}];
        if(table==='cv_reviews')return filters.id==='review-1'?[{id:'review-1',result:{rewritten_cv:tailored}}]:[];
        const matches=choices.filter(row=>Object.entries(filters).every(([k,v])=>
          (k==='member_id'?'alpha':row[k])===v));
        if(patch)qa.updates.push({filters,patch});
        return matches;
      }
      return {
        select(){return this;},order(){return this;},limit(){return this;},
        eq(k,v){filters[k]=v;return this;},update(update){patch=update;return this;},
        async maybeSingle(){return {data:rows()[0]||null};},
        then(ok,fail){return Promise.resolve({data:rows()}).then(ok,fail);}
      };
    };
    location.hash='#jobs';
  },{choices,profile:roles[0].copy,tailored:roles[1].copy});
  const panel=page.locator('[data-apply-panel=jobs]');
  const button=name=>panel.locator('[data-apply="'+name+'"]');
  await page.locator('[data-job-pick="saved-2"]').uncheck();
  await page.locator('[data-action="job-send-'+(all?'all':'one')+'"]').click();
  await panel.waitFor();
  assert.equal(await button(all?'bulk':'individual').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>packets.length),0);
  assert.deepEqual(await page.evaluate(()=>qa.updates),[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(all)assert.equal(await panel.locator('[data-ha-result=incomplete]').count(),1,
    'An unavailable tailored CV must not cause an automatic fallback to the profile CV');
  if(!all)await panel.locator('[data-ha-choose]').selectOption({index:1});
  await capture(panel,mode);
  await button(all?'all':'fill').click();
  await page.waitForFunction(()=>packets.length===1);
  const sent=await readPacket();
  assert.equal(sent.type,all?'HERTECH_APPLY_BATCH':'HERTECH_APPLY_V1');
  const items=all?sent.items:[sent];
  assert.deepEqual(items.map(item=>item.url),roles.slice(all?0:1,2).map(job=>job.url));
  for(const item of items){
    const job=roles.find(job=>job.url===item.url);
    assert.equal(item.submit,true);
    assert.deepEqual(item.pdf,Array.from(pdf.create(job.copy)));
    assert.deepEqual(item.profile,contact);
    const reply=status=>page.evaluate(args=>respond(...args),[item.id,status,all?sent.id:undefined]);
    await reply('opened');
    if(job===roles[0])await reply('partial');
    else{
      await reply('submitting');
      await reply('submitted');
    }
  }
  if(all)await page.evaluate(id=>respond(id,'done'),sent.id);
  await page.waitForFunction(()=>qa.updates.length===1);
  const [update]=await page.evaluate(()=>qa.updates);
  assert.deepEqual(update.filters,{id:'saved-1',member_id:'alpha',status:'saved'});
  assert.equal(update.patch.status,'applied');
  assert.doesNotMatch(JSON.stringify(update),/PRIVATE_|casey@example\.test/);
  assert.equal(await page.evaluate(()=>packets.length),1);
}

async function exercise(browser,scenario,language,width){
  const errors=[];
  const saved=scenario.startsWith('jobs-');
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width,height:940}});
  try{
    await context.addInitScript(fixtures,language);
    await context.addInitScript(bridge,{archive:saved?null:archive,key,batch:scenario!=='legacy'});
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.method()!=='GET'||['fetch','xhr'].includes(request.resourceType())||
          (url.origin!==origin&&request.isNavigationRequest())){
        errors.push('Unexpected request '+url.origin+url.pathname);
        return route.abort();
      }
      if(url.origin!==origin)return route.fulfill({contentType:request.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',dialog=>{errors.push('Unexpected dialog');return dialog.dismiss();});
    const panel=page.locator('[data-apply-panel=studio]');
    const action=k=>panel.locator('[data-apply="'+k+'"]');
    const history=()=>page.evaluate(()=>qa.applications||[]);
    const readPacket=()=>page.evaluate(()=>{
      const item=m=>({...m,pdf:Array.from(m.pdf)});
      const m=packets[0];
      return m.items?{...m,items:m.items.map(item)}:item(m);
    });
    await page.goto(origin+'/#studio');
    await page.waitForFunction(()=>me?.id==='alpha'&&db.loaded&&!db.failed);
    if(saved){
      await savedJobs(page,scenario,readPacket);
      assert.deepEqual(await page.evaluate(()=>qa.calls),[]);
      assert.deepEqual(errors,[]);
      console.log('PASS application mode',scenario,language,width);
      return;
    }
    await action('fill').waitFor();
    assert.equal(await action('individual').getAttribute('aria-pressed'),'true');
    assert.ok(await action('bulk').isVisible());
    await action('bulk').click();
    assert.equal(await action('bulk').getAttribute('aria-pressed'),'true');
    const result=name=>panel.locator('[data-ha-result="'+name+'"]');
    assert.equal(await result('ready').count(),3);
    for(const reason of ['duplicate','unsupported','restricted','incomplete','submitted']){
      assert.equal(await result(reason).count(),1,reason);
    }
    assert.equal(await page.evaluate(()=>packets.length),0);
    assert.deepEqual(await history(),[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(scenario==='individual'||scenario==='legacy'){
      if(scenario==='legacy')assert.ok(!await action('all').count()||await action('all').isDisabled());
      await action('individual').click();
      await panel.locator('[data-ha-choose]').selectOption({index:1});
      assert.equal(await page.evaluate(()=>packets.length),0);
      if(scenario==='individual')await capture(panel,'individual-'+language+'-'+width);
      await action('fill').click();
      await page.waitForFunction(()=>packets.length===1);
      const sent=await readPacket();
      assert.equal(sent.type,'HERTECH_APPLY_V1');
      assert.equal(sent.submit,true);
      assert.equal(sent.url,roles[1].url);
      assert.deepEqual(sent.pdf,Array.from(pdf.create(roles[1].copy)));
      await page.evaluate(id=>respond(id,'partial'),sent.id);
      await action('record').waitFor();
      assert.deepEqual(await history(),[]);
    }else{
      for(const row of roles)assert.ok((await panel.innerText()).includes(row.role));
      const selected=scenario==='stop'?roles.slice(0,2):roles;
      if(scenario==='stop')await panel.locator('[data-ha-pick]').last().uncheck();
      if(language==='zh')await capture(panel,'review-'+language+'-'+width);
      await action('all').evaluate(button=>button.click());
      assert.equal(await page.evaluate(()=>packets.length),0,'Programmatic clicks cannot start a run');
      await action('all').click();
      await page.waitForFunction(()=>packets.length===1);
      const {id,type,items}=await readPacket();
      assert.equal(type,'HERTECH_APPLY_BATCH');
      assert.equal(new Set([id,...items.map(item=>item.id)]).size,selected.length+1);
      assert.deepEqual(items.map(item=>item.url).sort(),selected.map(job=>job.url).sort());
      for(const item of items){
        const job=roles.find(job=>job.url===item.url);
        assert.equal(item.submit,true);
        assert.deepEqual(item.profile,contact);
        assert.deepEqual(item.pdf,Array.from(pdf.create(job.copy)));
      }
      assert.doesNotMatch(JSON.stringify(await readPacket()),/PRIVATE_/);
      await action('stop').waitFor();
      const reply=(item,status,batchId=id)=>page.evaluate(args=>respond(...args),[item.id,status,batchId]);
      const done=()=>page.evaluate(id=>respond(id,'done'),id);
      const [first,second,third]=items;
      await reply(first,'opened');
      await reply(first,'submitted',id+'-stale');
      await reply({id:'unknown-item'},'submitted');
      if(scenario==='stop'||scenario==='switch'){
        if(scenario==='stop')await action('stop').click();
        else{
          await page.evaluate(()=>qa.switchTo('beta'));
          await page.waitForFunction(()=>me?.id==='beta');
        }
        await page.waitForFunction(()=>packets.length===2);
        assert.deepEqual(await page.evaluate(()=>[packets[1].type,packets[1].id]),['HERTECH_APPLY_STOP',id]);
        await reply(first,'partial');
        await done();
        await action('stop').waitFor({state:'hidden'});
        await reply(second,'submitted');
        if(scenario==='switch')assert.equal(await panel.count(),0);
        assert.deepEqual(await history(),[]);
      }else{
        await reply(first,'partial');
        await reply(second,'opened');
        await reply(second,'submitting');
        assert.deepEqual(await history(),[]);
        await reply(second,'submitted');
        await reply(second,'submitted');
        await reply(third,'opened');
        await reply(third,'submitting');
        await reply(third,'unconfirmed');
        await done();
        await action('stop').waitFor({state:'hidden'});
        await page.waitForFunction(()=>qa.applications?.length);
        const rows=await history();
        assert.equal(rows.length,1);
        const job=roles.find(row=>row.url===second.url);
        assert.equal(rows[0].company,job.company);
        assert.equal(rows[0].role,job.role);
        assert.equal(rows[0].status,'applied');
        assert.equal(rows[0].url,job.url);
        assert.doesNotMatch(JSON.stringify(rows),/PRIVATE_|casey@example\.test/);
        const applied=await page.evaluate(()=>HTStudio.summary().roles.filter(r=>r.applied).map(r=>r.url));
        assert.deepEqual(applied.sort(),[job.url,draft(7).url].sort());
        assert.equal(await result('submitted').count(),2);
        assert.equal(await result('partial').count(),1);
        assert.equal(await result('unconfirmed').count(),1);
        await capture(panel,'results-'+language+'-'+width);
        assert.equal(await page.evaluate(()=>packets.length),1,'No retries on ambiguous results');
      }
    }
    assert.deepEqual(await page.evaluate(()=>qa.calls),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS application mode',scenario,language,width);
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{
    await exercise(browser,'bulk','zh',1366);
    await exercise(browser,'individual','en',390);
    await exercise(browser,'stop','zh',390);
    await exercise(browser,'switch','en',1366);
    await exercise(browser,'legacy','zh',1366);
    await exercise(browser,'jobs-all','zh',1366);
    await exercise(browser,'jobs-one','en',390);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
