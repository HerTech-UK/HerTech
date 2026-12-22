'use strict';
// Run with node tests/video-apply-ui.cjs. Only local assets and synthetic accounts,
// media and responses. No account, employer, application API or paid service.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const fixtures=require('./helpers/interview-media.cjs');
const pdf=require('../cv-pdf.js');
const site=path.resolve(__dirname,'..');
const origin='https://hertech.uk';
const extension=process.argv.includes('--extension');
const vacancy='https://jobs.lever.co/workshop/11111111-1111-4111-8111-111111111111';
const form='<form method="post" enctype="multipart/form-data" id="application-form">'+
  '<input name="name" required><input name="email" type="email" required>'+
  '<input type="tel" name="phone"><input name="resume" type="file" required>'+
  '<button type="submit">Submit application</button></form>';
const captures=process.env.HT_QA_OUT;
async function capture(page,name){
  if(!captures||!extension)return;
  await page.screenshot({path:path.join(captures,'video-'+name+'-1366.png')});
}

async function journey(browser,language,width,edit=false){
  const posts=[];
  const context=extension?browser:await browser.newContext({locale:'en-GB',viewport:{width,height:870},serviceWorkers:'block'});
  const errors=[];
  try{
    if(extension)await context.addInitScript(()=>{delete Navigator.prototype.serviceWorker;});
    await context.addInitScript(fixtures,language);
    if(!extension)await context.addInitScript(desktop=>{
      window.addEventListener('message',e=>{
        if(e.source!==window||e.origin!==location.origin)return;
        const m=e.data;
        if(desktop&&m?.type==='HERTECH_APPLY_PING')
          window.postMessage({type:'HERTECH_APPLY_REPLY',v:3,id:m.id,status:'ready'},location.origin);
        if(m?.type!=='HERTECH_APPLY_V1')return;
        (qa.handoffs??=[]).push(m);
        window.postMessage({type:'HERTECH_APPLY_REPLY',v:3,id:m.id,status:'partial'},location.origin);
      });
    },width>1000);
    await context.route('**/*',route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.protocol==='chrome-extension:')return route.continue();
      if(extension&&url.href===vacancy+'/apply'){
        if(request.method()==='GET')return route.fulfill({contentType:'text/html',body:form});
        if(request.method()==='POST'){
          posts.push(request.postDataBuffer());
          return route.fulfill({contentType:'text/html',body:'<h1>Application received.</h1>'});
        }
        return route.abort();
      }
      const asset=url.origin===origin&&url.pathname==='/vendor/facefinder.bin';
      if(request.method()!=='GET'||(['fetch','xhr'].includes(request.resourceType())&&!asset))
        errors.push('Unexpected '+request.method()+' '+url.origin+url.pathname);
      if(url.origin!==origin){
        if(request.isNavigationRequest())errors.push('Unexpected navigation to '+url.origin);
        return route.fulfill({contentType:request.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
      }
      const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(extension?35000:12000);
    page.on('pageerror',err=>errors.push(err.message));
    const $=selector=>page.locator(selector);
    const field=name=>$('[data-hv="'+name+'"]');
    const click=name=>$('[data-ht="'+name+'"]').click();
    const role='Embedded software engineer',company='Workshop Robotics';
    const description='Calibrate the robot arm. Explain how you tested the interface and improved reliability.';
    const url=vacancy;
    const source='Casey (Alex) Example\ncasey@example.test\nPRIVATE_CV_MARKER\nRobotics MSc\n2025\nProjects\nBuilt a C++ interface to calibrate an industrial robot arm. '+
      'Validated the static pose against an external encoder. Recorded the difference in each test run and presented the findings to the workshop.';
    const questions=['Which part of the interface did you build?','How did you verify it?','What changed after your test?'];
    const answers=['I wrote a serial interface to control the robot arm.','I compared two tests against a reference encoder.','I adjusted the offset and documented the results.'];
    const report={strengths:'A specific example.',improvements:'Explain the impact.',practice:'Practise a trade-off.'};
    const reply=data=>page.evaluate(data=>{qa.reply={ok:true,...data};},data);
    const jump=ms=>page.evaluate(ms=>{qa.offset+=ms;},ms);
    await page.goto(origin+'/#studio',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(locale=>me?.id==='alpha'&&lang===locale&&db.loaded&&!db.failed,language);
    assert.ok(await page.evaluate(()=>!!window.HTApply),'Workspace application actions must load');
    await field('role').fill(role);await field('company').fill(company);
    await field('ad').fill(description+(extension?' '+url:'')+'\nMore information at https://example.test/workshop\njobs@example.test +44 1234 567890');
    const detail=field('url').locator('xpath=ancestor::details[1]');
    if(!await field('url').isVisible())await detail.locator('summary').click();
    if(!extension)await field('url').fill(url);
    await click('check');
    await field('evidence').fill(source);
    await field('checked').check();
    await click('confirm');
    assert.equal(await field('copy').inputValue(),source);
    await field('approved').check();
    await click('freeze-video');
    await page.waitForURL(origin+'/#interview');
    await $('#hi-setup').waitFor();
    assert.equal(await $('#hi-role').inputValue(),role);
    assert.equal(await $('#hi-company').inputValue(),company);
    const brief=await $('#hi-advert').inputValue();
    assert.ok(brief.includes(description));
    assert.doesNotMatch(brief,/example\.test|@|567890|PRIVATE_CV_MARKER/);
    assert.equal(await $('#hi-format').inputValue(),'live');
    assert.equal(await $('#hi-duration').inputValue(),'120');
    assert.deepEqual(await page.evaluate(()=>[qa.calls.length,qa.requests.length,qa.recognisers.length]),[0,0,0]);
    assert.ok(await $('.hi-studio-step').isVisible());
    if(edit){
      await $('#hi-company').fill('New target');
      assert.match(await $('#hi-studio-note').innerText(),/解除|return to the workspace/i);
      await $('#hi-company').fill(company);
    }
    await $('[data-hi=camera]').click();
    await page.waitForFunction(()=>document.querySelector('#hi-video')?.srcObject?.active);
    await capture(page,'setup');
    await reply({question:questions[0],feedback:'',report:null});
    await $('#hi-start').click();
    for(let i=0;i<3;i++){
      await $('#hi-question').filter({hasText:questions[i]}).waitFor();
      assert.equal(await $('#hi-question').getAttribute('lang'),'en-GB');
      await $('#hi-live[data-phase=countdown]').waitFor();
      await jump(3200);
      await page.waitForFunction(()=>qa.active?.lang==='en-GB');
      if(!i)await capture(page,'live');
      await page.evaluate(line=>qa.active.result(line,true),answers[i]);
      await $('#hi-silence-countdown').waitFor();
      await reply({question:questions[i+1]||'',feedback:'Good example.',report:i===2?report:null});
      await jump(7500);
    }
    await $('#hi-report').waitFor();
    assert.ok((await $('#hi-report').innerText()).includes(report.improvements));
    assert.ok(await page.evaluate(()=>qa.tracks.every(track=>track.readyState==='ended')&&!qa.active));
    const calls=await page.evaluate(()=>qa.calls);
    assert.equal(calls.length,4);
    calls.forEach(({name,body},i)=>{
      assert.equal(name,'career-coach');
      assert.deepEqual(body,{task:'mock',voice:true,lang:'en',role,company,advert:brief,
        turns:questions.slice(0,i).map((question,j)=>({question,answer:answers[j]})),consent:true});
    });
    const apply=$('[data-apply-panel=interview]');
    assert.equal(await page.evaluate(()=>qa.handoffs?.length||0),0,'Interview completion must not send an application');
    if(edit){
      assert.equal(await apply.count(),0);
      assert.match(await $('#hi-studio-note').innerText(),/解除|return to the workspace/i);
    }else{
      assert.ok(await apply.isVisible());
      const label=await apply.innerText();
      assert.ok(label.includes(company)&&label.includes(role));
      assert.ok(await apply.locator('[data-apply=manual]').isVisible());
      assert.ok(await apply.evaluate(el=>el.getBoundingClientRect().top<innerHeight));
      if(width>1000){
        await apply.locator('[data-apply=fill]').waitFor();
        await capture(page,'report');
        const contact=apply.locator('[data-ha-field=email]');
        await contact.fill('');
        await apply.locator('[data-apply=fill]').click();
        assert.equal(await page.evaluate(()=>qa.handoffs?.length||0),0);
        assert.ok(await contact.evaluate(el=>document.activeElement===el));
        await contact.fill('casey@example.test');
        await apply.locator('[data-apply=fill]').click();
        if(extension){
          try{await page.waitForFunction(()=>qa.applications?.length===1,null,{timeout:45000,polling:250});}
          catch(error){
            console.error('Intercepted forms',posts.length,errors,await apply.locator('.ha-status').innerText());
            throw error;
          }
          assert.equal(posts.length,1);
          assert.ok(posts[0].includes(Buffer.from(pdf.create(source))));
          assert.ok(posts[0].includes('Casey Example')&&posts[0].includes('casey@example.test'));
          for(const line of [...answers,...questions,report.improvements])assert.ok(!posts[0].includes(line));
          const [record]=await page.evaluate(()=>qa.applications);
          assert.equal(record.status,'applied');
          assert.equal(record.company,company);
          assert.equal(record.role,role);
          assert.equal(record.url,url);
          await page.bringToFront();
          assert.match(await apply.innerText(),/招聘页面已确认收到申请/);
          assert.equal(await apply.locator('[data-apply=fill]').count(),0);
          await capture(page,'receipt');
          assert.deepEqual(errors,[]);
          console.log('PASS full Chromium, video to one intercepted multipart submission, verified receipt and tracked application');
          return;
        }
        await page.waitForFunction(()=>qa.handoffs?.length===1);
        const sent=await page.evaluate(()=>({...qa.handoffs[0],pdf:Array.from(qa.handoffs[0].pdf)}));
        assert.deepEqual(sent,{type:'HERTECH_APPLY_V1',id:sent.id,submit:true,url,
          profile:{firstName:'Casey',lastName:'Example',email:'casey@example.test'},pdf:Array.from(pdf.create(source)),filename:'HerTech-CV.pdf'});
      }
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await $('.hi-studio-bar a[href="#studio"]').click();
    await page.waitForURL(origin+'/#studio');
    await $('[data-apply-panel=studio]').waitFor();
    assert.ok(await $('details[data-ht-text]').isVisible());
    assert.equal(await $('details[data-ht-text]').evaluate(el=>el.open),false);
    await page.evaluate(()=>qa.switchTo('beta'));
    await page.waitForFunction(()=>me?.id==='beta');
    assert.equal(await $('[data-apply-panel]').count(),0);
    await page.evaluate(()=>{location.hash='#interview';});
    await $('#hi-setup').waitFor();
    assert.equal(await $('#hi-role').inputValue(),'');
    assert.equal(await $('#hi-report,[data-apply-panel]').count(),0);
    assert.equal(await page.evaluate(()=>qa.handoffs?.length||0),width>1000&&!edit?1:0);
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'studio video, three spoken rounds, review,',edit?'disconnected job':'application panel','and account isolation');
  }finally{await context.close();}
}

(async()=>{
  if(extension){
    const dir=path.resolve(site,'extension');
    const qaProfile=fs.mkdtempSync(path.join(process.cwd(),'ht-qa-'));
    const context=await chromium.launchPersistentContext(qaProfile,{
      channel:'chromium',headless:true,locale:'en-GB',viewport:{width:1366,height:920},
      ignoreDefaultArgs:['--disable-extensions'],
      args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND',
        '--proxy-server=http://127.0.0.1:1','--disable-quic','--disable-sync','--disable-component-update',
        '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
        '--disable-extensions-except='+dir,'--load-extension='+dir]
    });
    try{await journey(context,'zh',1366);}
    finally{
      if(path.dirname(qaProfile)!==process.cwd()||!path.basename(qaProfile).startsWith('ht-qa-'))throw new Error('Unexpected test directory');
      fs.rmSync(qaProfile,{recursive:true,force:true,maxRetries:3});
    }
    return;
  }
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking',
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try{
    await journey(browser,'zh',1366);
    await journey(browser,'en',390);
    await journey(browser,'zh',390,true);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
