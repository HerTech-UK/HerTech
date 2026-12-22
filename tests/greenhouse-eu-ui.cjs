'use strict';
// node tests/greenhouse-eu-ui.cjs. All pages, job data and receipts are local
// fixtures. HT_EXT_PATH may point at the unpacked release. No external hosts.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const fixtures=require('./helpers/interview-media.cjs');
const pdf=require('../cv-pdf.js');
const root=path.resolve(__dirname,'..');
const extension=path.resolve(process.env.HT_EXT_PATH||path.join(root,'extension'));
const site='https://hertech.uk';
const vacancy='https://job-boards.eu.greenhouse.io/fictional/jobs/1234567';
const linkedin='https://www.linkedin.com/in/fictional-example-qa/';
const website='https://casey.example.test/';
const cv=[
  'Casey (Alex) Example','Robotics engineer',
  'London, UK | casey@example.test | +44 7700 900174',linkedin+' | Portfolio: '+website,
  'Projects','Built a test rig for a robot arm and compared its motion with encoder data.'
].join('\n');
const draft={
  role:'Robotics Manufacturing Software Engineer',company:'Example Robotics',url:vacancy,
  ad:'Build manufacturing software and integrate robotic systems.',
  evidence:cv,copy:cv,confirmed:cv,stage:3,checked:true,
  frozen:{copy:cv,letter:'PRIVATE_LETTER',answer:'PRIVATE_ANSWER',at:Date.now(),answers:['PRIVATE_INTERVIEW','','']}
};

// Synthetic React-style contact controls, dialling code, separate file pickers
// and a human verification step. Native form submission is never allowed.
const form=`<!doctype html><html lang="en"><body>
  <h1>Robotics Manufacturing Software Engineer</h1>
  <form id="application-form" class="application--form" method="get" action="/fictional/jobs/1234567">
    <label for="first_name">First Name*</label><input type="text" id="first_name" aria-label="First Name" aria-required="true">
    <label for="last_name">Last Name*</label><input type="text" id="last_name" aria-label="Last Name" aria-required="true">
    <label for="preferred_name">Preferred First Name</label><input type="text" id="preferred_name">
    <label for="email">Email*</label><input type="text" id="email" aria-label="Email" aria-required="true">
    <fieldset class="phone-input"><legend>Phone</legend>
      <div class="phone-input__country">
        <label id="country-label" for="country">Country*</label>
        <input id="country" role="combobox" aria-controls="dial-list" aria-expanded="false" aria-required="true" aria-labelledby="country-label">
        <div id="dial-list" role="listbox" hidden>
          <div role="option">France +33</div><div role="option">United Kingdom +44</div>
        </div>
      </div>
      <div class="phone-input__phone"><label for="phone">Phone*</label><input type="tel" id="phone" aria-required="true"></div>
    </fieldset>
    <label for="resume">Attach</label><input id="resume" type="file" accept=".pdf,.doc,.docx,.txt,.rtf">
    <label for="cover_letter">Attach</label><input id="cover_letter" type="file" accept=".pdf,.doc,.docx,.txt,.rtf">
    <label for="question_101">LinkedIn Profile</label><input id="question_101" type="text">
    <label for="question_102">Website</label><input id="question_102" type="text">
    <button type="submit">Submit application</button><div class="application--turnstile"></div>
  </form>
  <script>
    const dial=document.querySelector('#country'),options=document.querySelector('#dial-list');
    dial.addEventListener('keydown',e=>{
      if(e.key!=='ArrowDown')return;
      dial.setAttribute('aria-expanded','true');options.hidden=false;
    });
    options.addEventListener('click',e=>{
      dial.value=e.target.textContent;
      dial.setAttribute('aria-expanded','false');options.hidden=true;
    });
    window.submissions=0;
    document.querySelector('form').addEventListener('submit',e=>{
      e.preventDefault();submissions++;
      document.body.innerHTML='<h1>Application received.</h1>';
    });
  </script>
</body></html>`;

async function capture(panel,stage){
  if(!process.env.HT_QA_OUT)return;
  fs.mkdirSync(process.env.HT_QA_OUT,{recursive:true});
  await panel.evaluate(node=>node.scrollIntoView({behavior:'instant',block:'start'}));
  await panel.screenshot({path:path.join(process.env.HT_QA_OUT,'eu-apply-'+stage+'-zh.png'),
    animations:'disabled',style:'body>header,#hp-bottom{visibility:hidden!important}'});
}

(async()=>{
  const profile=fs.mkdtempSync(path.join(process.cwd(),'ht-eu-qa-'));
  let context;
  const errors=[],opened=[];
  try{
    context=await chromium.launchPersistentContext(profile,{
      channel:'chromium',headless:true,viewport:{width:1366,height:1140},
      ignoreDefaultArgs:['--disable-extensions'],
      args:['--disable-background-networking','--disable-component-update','--disable-sync',
        '--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1','--disable-quic',
        '--disable-extensions-except='+extension,'--load-extension='+extension]
    });
    context.on('page',tab=>{
      tab.on('pageerror',e=>errors.push(e.message));
      tab.on('dialog',d=>{errors.push('Unexpected dialog');return d.dismiss();});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(18000);
    await page.addInitScript(({site,draft})=>{
      if(location.origin!==site)return;
      delete Navigator.prototype.serviceWorker;
      localStorage.setItem('hertech:studio:v2:member:alpha',
        JSON.stringify({format:'hertech-studio-2',time:Date.now(),current:draft,others:[]}));
      window.replies=[];
      addEventListener('message',e=>{
        if(e.source===window&&e.origin===site&&e.data?.type==='HERTECH_APPLY_REPLY')replies.push(e.data);
      });
    },{site,draft});
    await page.addInitScript(fixtures,'zh');
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.protocol==='chrome-extension:')return route.continue();
      if(request.method()!=='GET'||['fetch','xhr'].includes(request.resourceType())){
        errors.push('Unexpected request '+request.method()+' '+url.pathname);
        return route.abort();
      }
      if(url.origin===site){
        const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      if(request.isNavigationRequest()){
        if(url.href.split('#')[0]!==vacancy){errors.push('Unexpected page '+url.href);return route.abort();}
        opened.push(url.href);
        return route.fulfill({contentType:'text/html',body:form});
      }
      return route.fulfill({contentType:request.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    const panel=page.locator('[data-apply-panel=studio]');
    const act=name=>panel.locator('[data-apply="'+name+'"]');
    const history=()=>page.evaluate(()=>qa.applications||[]);
    await page.goto(site+'/#studio');
    await page.waitForFunction(()=>me?.id==='alpha'&&db.loaded&&!db.failed);
    await act('fill').waitFor();
    assert.equal(await panel.locator('[data-ha-field=linkedin]').inputValue(),linkedin);
    assert.equal(await panel.locator('[data-ha-field=website]').inputValue(),website);
    assert.equal(opened.length,0);
    await capture(panel,'ready');
    const target=context.waitForEvent('page',{timeout:14000});
    await act('fill').click();
    const employer=await target;
    await page.waitForFunction(()=>replies.some(r=>r.status==='partial'),null,{polling:100});
    const handoff=await page.evaluate(()=>replies.find(r=>r.status==='partial'));
    assert.ok(handoff.canFocus);
    assert.ok(handoff.reasons.includes('verification'));
    assert.equal(handoff.uploaded,true);
    assert.deepEqual([...handoff.fields].sort(),['email','firstName','lastName','linkedin','phone','website']);
    const worker=context.serviceWorkers().find(w=>w.url().startsWith('chrome-extension:'));
    assert.ok(worker);
    const activeTab=()=>worker.evaluate(async()=>(await chrome.tabs.query({active:true,lastFocusedWindow:true}))[0].id);
    const originalTab=await activeTab();
    assert.equal(await employer.locator('#first_name').inputValue(),'Casey');
    assert.equal(await employer.locator('#last_name').inputValue(),'Example');
    assert.equal(await employer.locator('#preferred_name').inputValue(),'');
    assert.equal(await employer.locator('#email').inputValue(),'casey@example.test');
    assert.equal(await employer.locator('#phone').inputValue(),'+44 7700 900174');
    assert.equal(await employer.locator('#country').inputValue(),'United Kingdom +44');
    assert.equal(await employer.locator('#question_101').inputValue(),linkedin);
    assert.equal(await employer.locator('#question_102').inputValue(),website);
    assert.equal(await employer.locator('#cover_letter').inputValue(),'');
    const bytes=await employer.locator('#resume').evaluate(async node=>Array.from(new Uint8Array(await node.files[0].arrayBuffer())));
    assert.deepEqual(bytes,Array.from(pdf.create(cv)));
    assert.equal(await employer.evaluate(()=>submissions),0);
    assert.deepEqual(await history(),[]);

    await page.bringToFront();
    await act('focus').waitFor();
    assert.match(await panel.innerText(),/尚未提交/);
    assert.equal(await page.evaluate(()=>HTStudio.summary().applied),false);
    assert.notEqual(await activeTab(),originalTab);
    await capture(panel,'review');
    await act('focus').click();
    await page.waitForFunction(id=>replies.some(r=>r.id===id&&r.status==='focused'),handoff.id,{polling:100});
    assert.equal(await activeTab(),originalTab);
    assert.equal(opened.length,1,'Focus must return to the existing tab');
    assert.deepEqual(await history(),[]);
    // A user completes the local fixture. The original tab now shows a receipt.
    await employer.locator('button[type=submit]').click();
    assert.equal(await employer.evaluate(()=>submissions),1);
    await page.waitForFunction(id=>replies.some(r=>r.id===id&&r.status==='receipt')&&qa.applications?.length===1,
      handoff.id,{polling:100});
    await page.bringToFront();
    await panel.locator('.ha-success').waitFor();
    const [row]=await history();
    assert.equal(row.status,'applied');
    assert.equal(row.role,draft.role);
    assert.equal(row.company,draft.company);
    assert.equal(row.url,vacancy);
    assert.doesNotMatch(JSON.stringify(row),/PRIVATE_|casey@example/);
    assert.ok(await page.evaluate(()=>HTStudio.summary().applied));
    assert.match(await panel.innerText(),/招聘页面已确认收到申请/);
    assert.equal(await act('fill').count(),0);
    assert.equal(await act('focus').count(),0);
    await capture(panel,'received');
    assert.deepEqual(errors,[]);
    console.log('PASS offline EU application, matched contact data and PDF, verification handoff, return to same tab and one recorded receipt');
  }finally{
    await context?.close();
    if(path.dirname(profile)!==process.cwd()||!path.basename(profile).startsWith('ht-eu-qa-'))throw Error('Unexpected profile');
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
