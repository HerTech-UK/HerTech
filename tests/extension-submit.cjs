'use strict';
// Run the actual destination scripts on a local Playwright fixture with a fake extension port.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
  try{
    const page=await browser.newPage({serviceWorkers:'block'});
    const url='https://job-boards.greenhouse.io/fictional/jobs/123';
    const requests=[];
    await page.route('**/*',route=>{
      const req=route.request();
      if(req.url()===url&&req.method()==='GET')
        return route.fulfill({body:'<html><body></body></html>',contentType:'text/html'});
      requests.push(req.method());
      return route.abort();
    });
    await page.goto(url);
    for(const name of ['target','form','submit'])await page.addScriptTag({path:path.resolve(__dirname,'../extension',name+'.js')});
    const base='<form id="application-form" method="post" enctype="multipart/form-data">'+
      '<input name="first_name" required><input name="last_name" required>'+
      '<input type="email" name="email" required><input name="phone"><input type="file" name="resume" required>'+
      '<button type="submit">Submit application</button></form>';
    const profile={firstName:'Casey',lastName:'Tester',email:'casey@example.test',phone:'020 0000 0000'};
    const packet={type:'fill',profile,pdf:Buffer.from('%PDF-1.4 demo').toString('base64'),submit:true};
    async function start(markup,confirmed=true){
      await page.evaluate(({markup,confirmed})=>{
        window.disconnect?.();
        document.body.innerHTML=markup;
        window.out=[];window.submits=0;
        document.querySelector('form').onsubmit=e=>{
          e.preventDefault();
          window.submits++;
          if(confirmed)document.body.innerHTML='<h1>Your application has been submitted!</h1>';
          else document.body.innerHTML='<h1>Thank you</h1>';
        };
        const port={onMessage:{addListener:f=>window.msg=f},onDisconnect:{addListener:f=>window.disconnect=f},
          postMessage:m=>window.out.push(m),disconnect:()=>window.disconnect()};
        window.chrome??={};
        window.chrome.runtime={connect:()=>port};
      },{markup,confirmed});
      await page.addScriptTag({path:path.resolve(__dirname,'../extension/destination.js')});
      await page.evaluate(()=>msg({type:'inspect',job:HTApplyRules.target(location.href)}));
      await page.waitForFunction(()=>out.find(m=>m.type==='ready'));
      await page.evaluate(packet=>msg(packet),packet);
      await page.waitForFunction(()=>out.find(m=>m.type==='result'));
      return page.evaluate(()=>out.find(m=>m.type==='result').eligible);
    }
    for(const mode of ['ok','unconfirmed','changed','preexisting']){
      const text=mode==='preexisting'?base.replace('name="email"','name="email" value="owner@example.test"'):base;
      const ready=await start(text,mode==='ok');
      assert.equal(ready,mode!=='preexisting',mode);
      if(mode==='changed')await page.evaluate(()=>document.querySelector('[name=phone]').value='invalid');
      await page.evaluate(()=>{msg({type:'go'});msg({type:'go'});});
      assert.equal(await page.evaluate(()=>submits),['ok','unconfirmed'].includes(mode)?1:0);
      assert.equal(await page.evaluate(()=>out.some(m=>m.type==='confirmed')),mode==='ok');
    }
    const rules=await page.evaluate(({base,packet})=>{
      disconnect();
      const data={};
      for(const variant of ['allowed','optionalPhone','requiredPhone','visa','consent','captcha','progress','other','get','missing','ajax','selection']){
        const extra={consent:'<input type="checkbox" required>',visa:'<input name="visa" value="Yes">',
          captcha:'<div class="g-recaptcha"></div>',progress:'<progress></progress>',selection:'<select></select>'};
        let html=base.replace('</form>',(extra[variant]||'')+'</form>');
        if(variant==='other')html=html.replace('Submit application','Continue');
        if(variant==='get')html=html.replace('method="post"','method="get"');
        if(variant==='missing')html=html.replace('</form>','<textarea required></textarea></form>');
        if(variant==='ajax')html=html.replace('enctype="multipart/form-data"','');
        document.body.innerHTML=html;
        const identity={...packet.profile};
        if(variant.endsWith('Phone')){
          delete identity.phone;
          if(variant==='requiredPhone')document.querySelector('[name=phone]').setAttribute('aria-required','true');
        }
        const map=HTApplicationForm.find();
        const result=HTApplicationForm.fill(map,identity,packet.pdf,()=>true);
        data[variant]=!!HTApplicationSubmit.button(map,result,identity);
      }
      return data;
    },{base,packet});
    for(const [label,value] of Object.entries(rules))assert.equal(value,label==='allowed'||label==='optionalPhone',label);
    assert.deepEqual(requests,[]);
    console.log('PASS offline final click, uncertain receipt, stale form, prefilled identity, 10 blocking conditions, no network');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
