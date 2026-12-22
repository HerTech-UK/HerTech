'use strict';
// Hosted EU form shape, synthetic DOM only. Neither the employer nor HerTech is contacted.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const url='https://job-boards.eu.greenhouse.io/fictional/jobs/123';
const profile={firstName:'Casey',lastName:'Example',email:'casey@example.test',phone:'+44 7700 900123',
  linkedin:'https://www.linkedin.com/in/example',website:'https://portfolio.example.test'};
const markup='<div style="height:1200px"></div><form method="get" id="application-form" class="application--form">'+
  '<label for="first_name">First Name*</label><input id="first_name" aria-label="First Name" aria-required="true">'+
  '<label for="last_name">Last Name*</label><input id="last_name" aria-label="Last Name" aria-required="true">'+
  '<input id="preferred_name" aria-label="Preferred First Name">'+
  '<input id="email" aria-label="Email" aria-required="true">'+
  '<fieldset class="phone-input"><legend>Phone</legend><div class="phone-input__country">'+
  '<label for="country">Country*</label><input id="country" role="combobox" aria-required="true" aria-expanded="false" aria-controls="codes">'+
  '<div id="codes" role="listbox" hidden><div role="option">United States (+1)</div>'+
  '<div role="option">United Kingdom (+44)</div><div role="option">Jersey (+44)</div></div></div>'+
  '<label for="phone">Phone*</label><input id="phone" type="tel" aria-required="true"></fieldset>'+
  '<div role="group" aria-labelledby="upload-label-resume"><span id="upload-label-resume">Resume/CV*</span>'+
  '<label for="resume">Attach</label><input id="resume" type="file" accept=".pdf,.txt"></div>'+
  '<label for="cover_letter">Attach</label><input id="cover_letter" type="file">'+
  '<input id="question_123" aria-label="LinkedIn Profile"><input id="question_124" aria-label="Website">'+
  '<button type="submit">Submit application</button><div class="application--turnstile"></div></form>';
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{
    const page=await browser.newPage({serviceWorkers:'block'});
    page.setDefaultTimeout(7000);
    const unexpected=[];
    page.on('pageerror',error=>unexpected.push(error.message));
    await page.route('**/*',route=>{
      if(route.request().url()===url&&route.request().method()==='GET')
        return route.fulfill({contentType:'text/html',body:markup});
      unexpected.push(route.request().method());return route.abort();
    });
    await page.goto(url);
    await page.evaluate(()=>{
      window.out=[];window.submits=0;
      document.forms[0].onsubmit=e=>{e.preventDefault();window.submits++;};
      window.chrome??={};
      window.chrome.runtime={connect:()=>({
        onMessage:{addListener:f=>window.receive=f},onDisconnect:{addListener:f=>window.closePort=f},
        postMessage:m=>out.push(m),disconnect:()=>closePort()
      })};
      const picker=document.querySelector('#country'),list=document.querySelector('#codes');
      picker.onkeydown=e=>{
        if(e.key==='ArrowDown'){list.hidden=false;picker.setAttribute('aria-expanded','true');}
      };
      list.onclick=e=>{
        picker.value=e.target.textContent;picker.setAttribute('aria-expanded','false');list.hidden=true;
      };
    });
    for(const name of ['target','form','submit','destination'])
      await page.addScriptTag({path:path.resolve(__dirname,'../extension',name+'.js')});
    await page.evaluate(()=>receive({type:'inspect',job:HTApplyRules.target(location.href)}));
    await page.waitForFunction(()=>out.some(x=>x.type==='ready'));
    assert.ok(await page.evaluate(()=>scrollY>0));
    await page.evaluate(packet=>receive(packet),{type:'fill',submit:true,profile,pdf:Buffer.from('%PDF-1.4 fixture').toString('base64')});
    await page.waitForFunction(()=>out.some(m=>m.type==='result'));
    const result=await page.evaluate(()=>out.find(m=>m.type==='result'));
    assert.deepEqual(result.fields,Object.keys(profile));
    assert.ok(result.uploaded&&!result.eligible);
    assert.deepEqual(result.reasons,['verification']);
    assert.doesNotMatch(JSON.stringify(result),/casey|example\.test/i);
    for(const [id,key] of Object.entries({first_name:'firstName',last_name:'lastName',email:'email',phone:'phone',
      question_123:'linkedin',question_124:'website'}))assert.equal(await page.locator('#'+id).inputValue(),profile[key]);
    assert.equal(await page.locator('#country').inputValue(),'United Kingdom (+44)');
    assert.equal(await page.locator('#preferred_name').inputValue(),'');
    assert.equal(await page.locator('#cover_letter').inputValue(),'');
    assert.match(await page.locator('#resume').inputValue(),/HerTech-CV\.pdf$/);
    await page.evaluate(()=>{receive({type:'go'});receive({type:'watch',job:HTApplyRules.target(location.href)});});
    assert.equal(await page.evaluate(()=>submits),0);
    assert.deepEqual(await page.evaluate(async()=>{
      const helper=HTApplicationForm;
      const group=document.querySelector('fieldset'),input=document.querySelector('#country');
      document.querySelector('#phone').value='';
      const outcomes=[];
      for(const [title,prior,phone] of [['Phone','United States (+1)','+447700900123'],
          ['Phone','','07700 900123'],['Residence','','+447700900123'],['Phone','','+337700900123']]){
        group.querySelector('legend').textContent=title;input.value=prior;
        await helper.selectDial(helper.find(),{phone},()=>true);
        outcomes.push(input.value);
      }
      return outcomes;
    }),['United States (+1)','','','']);
    await page.evaluate(()=>{document.body.innerHTML='<h1>Thank you</h1>';});
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(()=>out.some(m=>m.type==='confirmed')),false);
    await page.evaluate(()=>{document.body.innerHTML='<h1>We’ve received your application.</h1>';});
    await page.waitForFunction(()=>out.some(m=>m.type==='confirmed'));
    assert.equal(await page.evaluate(()=>out.filter(m=>m.type==='confirmed').length),1);
    assert.deepEqual(unexpected,[]);
    console.log('PASS EU hosted form, visible dial code, CV attachment, optional profile links, verification handoff, receipt');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
