'use strict';
// node tests/extension-batch.cjs. Real Chromium MV3 worker, isolated scripts and
// file inputs. Every page and multipart response is served from local fixtures.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const pdf=require('../cv-pdf.js');
const ext=path.resolve(__dirname,'../extension');
const origin='https://hertech.uk/';
const lever='https://jobs.lever.co/example/11111111-1111-4111-8111-111111111111';
const greenhouse='https://job-boards.greenhouse.io/fictional/jobs/123';
const ashby='https://jobs.ashbyhq.com/example/22222222-2222-4222-8222-222222222222';
const stopHere='https://job-boards.greenhouse.io/fictional/jobs/124';
const skip='https://job-boards.greenhouse.io/fictional/jobs/125';
const form='<form method="post" enctype="multipart/form-data" id="application-form">'+
  '<input name="name" required><input name="email" type="email" required>'+
  '<input name="resume" type="file" required><button type="submit">Submit application</button></form>';
const human=form.replace('</form>','<textarea name="visa" required></textarea><input name="consent" type="checkbox" required></form>');
const forms=new Map([[lever+'/apply',form],[greenhouse,human],[ashby+'/application',form],[stopHere,form],[skip,form]]);
const profile={firstName:'Casey',lastName:'Tester',email:'casey@example.test'};
const item=(id,url)=>({id,url,profile,pdf:Array.from(pdf.create('Casey Tester\nCV for '+id)),submit:true});

(async()=>{
  // An ephemeral profile keeps the test independent of the user's browser.
  const qaProfile=fs.mkdtempSync(path.join(process.cwd(),'ht-batch-qa-'));
  const launch=()=>chromium.launchPersistentContext(qaProfile,{
    channel:'chromium',headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-background-networking','--disable-sync','--disable-component-update',
      '--proxy-server=http://127.0.0.1:1','--host-resolver-rules=MAP * ~NOTFOUND','--disable-quic',
      '--disable-extensions-except='+ext,'--load-extension='+ext]
  });
  let context;
  try{
    context=await launch();
    const posts=[],opened=[],unexpected=[];
    await context.route('**/*',route=>{
      const req=route.request(),url=req.url().split('#')[0];
      if(url.startsWith('chrome-extension://'))return route.continue();
      if(req.method()==='GET'&&url===origin)
        return route.fulfill({contentType:'text/html',body:'<button id="send">Apply all</button>'});
      if(forms.has(url)&&req.method()==='GET'){
        opened.push(url);
        return route.fulfill({contentType:'text/html',body:forms.get(url)});
      }
      if(forms.has(url)&&req.method()==='POST'){
        posts.push({url,body:req.postDataBuffer()});
        return route.fulfill({contentType:'text/html',body:'<h1>Application received.</h1>'});
      }
      if(req.resourceType()!=='image')unexpected.push(req.method()+' '+url);
      return route.abort();
    });
    const page=await context.newPage();
    await page.goto(origin);
    await page.evaluate(()=>{
      window.replies=[];
      addEventListener('message',e=>{
        if(e.source!==window||e.origin!==location.origin||e.data?.type!=='HERTECH_APPLY_REPLY')return;
        replies.push(e.data);
        if(e.data.id==='cancel'&&e.data.status==='opened')
          postMessage({type:'HERTECH_APPLY_STOP',id:e.data.batchId},location.origin);
      });
      document.querySelector('button').onclick=()=>postMessage(window.batch,location.origin);
      postMessage({type:'HERTECH_APPLY_PING',id:'probe'},location.origin);
    });
    await page.waitForFunction(()=>replies.some(r=>r.id==='probe'&&r.status==='ready'),null,{timeout:8000});
    assert.equal(await page.evaluate(()=>replies.find(r=>r.id==='probe').batch),true);
    async function send(id,items){
      await page.bringToFront();
      await page.evaluate(({id,items})=>{
        window.batch={type:'HERTECH_APPLY_BATCH',id,items:items.map(m=>({...m,pdf:new Uint8Array(m.pdf)}))};
      },{id,items});
      await page.locator('#send').click();
      try{
        await page.waitForFunction(id=>replies.some(r=>r.id===id&&['done','error'].includes(r.status)),id,{polling:150,timeout:45000});
      }catch(error){
        console.error(id,opened,posts.map(p=>p.url),unexpected,await page.evaluate(()=>replies));
        throw error;
      }
      const result=await page.evaluate(id=>replies.filter(r=>r.id===id||r.batchId===id),id);
      assert.equal(result.at(-1).status,'done',JSON.stringify(result));
      return result.slice(0,-1);
    }

    const first=item('first',lever),manual=item('manual',greenhouse),last=item('last',ashby);
    const replies=await send('run',[first,manual,last]);
    assert.deepEqual(replies.map(r=>r.id+' '+r.status),[
      'first opened','first submitting','first submitted',
      'manual opened','manual partial',
      'last opened','last submitting','last submitted'
    ]);
    assert.deepEqual(opened,[lever+'/apply',greenhouse,ashby+'/application']);
    assert.deepEqual(posts.map(r=>r.url),[lever+'/apply',ashby+'/application']);
    for(const [index,source] of [first,last].entries()){
      const payload=posts[index].body;
      assert.ok(payload.includes('casey@example.test')&&payload.includes('Casey Tester'));
      for(const cv of [first,manual,last])assert.equal(payload.includes(Buffer.from(cv.pdf)),cv===source);
    }
    const blocked=context.pages().find(tab=>tab.url().split('#')[0]===greenhouse);
    assert.equal(await blocked.locator('[name=visa]').inputValue(),'');
    assert.equal(await blocked.locator('[name=consent]').isChecked(),false);
    assert.deepEqual(await blocked.locator('[name=resume]').evaluate(async el=>
      Array.from(new Uint8Array(await el.files[0].arrayBuffer()))),manual.pdf);

    const duplicate=await send('duplicate',[item('repeat',lever+'/apply')]);
    assert.equal(duplicate.length,1);
    assert.ok(duplicate[0].duplicate&&duplicate[0].status==='partial');
    assert.equal(opened.length,3);

    const stopped=await send('stop',[item('cancel',stopHere),item('never',skip)]);
    assert.ok(stopped.some(r=>r.id==='cancel'&&r.status==='opened'));
    assert.ok(!stopped.some(r=>r.id==='never'||r.status==='submitting'||r.status==='submitted'));
    assert.equal(posts.length,2);
    assert.ok(!opened.includes(skip));
    assert.deepEqual(unexpected,[]);
    console.log('PASS offline Chromium batch, two matched receipts, distinct CVs, required questions left untouched, duplicate and stop');
  }finally{
    await context?.close();
    if(path.dirname(qaProfile)!==process.cwd()||!path.basename(qaProfile).startsWith('ht-batch-qa-'))
      throw new Error('Unexpected profile directory');
    fs.rmSync(qaProfile,{recursive:true,force:true,maxRetries:3});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
