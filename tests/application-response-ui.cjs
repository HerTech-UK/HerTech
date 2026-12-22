'use strict';
// Offline studio regression. The extension bridge captures packets, never opens a vacancy.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const fixtures=require('./helpers/interview-media.cjs');
const pdf=require('../cv-pdf.js');
const root=path.resolve(__dirname,'..'),origin='https://hertech.uk';
const key='hertech:studio:v2:member:alpha';
const url='https://job-boards.eu.greenhouse.io/dexory/jobs/5041632101';
const linkedin='https://www.linkedin.com/in/casey-example';
const website='https://portfolio.example.test/casey';
const copy=['Casey Example','casey@example.test | +44 7700 900123',linkedin+' | Portfolio: '+website,
  'Experience','Wrote and tested control software for a laboratory robot arm.'].join('\n');
const role={company:'Dexory',role:'Robotics Manufacturing Software Engineer',url,ad:'Build reliable robot controls.',
  evidence:copy,confirmed:copy,checked:true,stage:3,copy,note:'PRIVATE_NOTE',
  frozen:{copy,at:Date.now(),letter:'PRIVATE_LETTER',answer:'PRIVATE_DRAFT',answers:['PRIVATE_INTERVIEW','','']}};
const archive={format:'hertech-studio-2',time:Date.now(),current:role,others:[]};

function bridge({key,archive}){
  localStorage.setItem(key,JSON.stringify(archive));
  window.packets=[];
  window.addEventListener('message',e=>{
    if(e.source!==window||e.origin!==location.origin)return;
    const m=e.data;
    if(m?.type==='HERTECH_APPLY_PING'&&window.helperVersion){
      window.postMessage({type:'HERTECH_APPLY_REPLY',v:3,id:m.id,status:'ready',batch:true,version:window.helperVersion},location.origin);
    }
    if(['HERTECH_APPLY_V1','HERTECH_APPLY_BATCH'].includes(m?.type))packets.push(m);
  });
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    const errors=[];
    const context=await browser.newContext({serviceWorkers:'block'});
    await context.addInitScript(fixtures,'zh');
    await context.addInitScript(bridge,{key,archive});
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()!=='GET'||['fetch','xhr'].includes(req.resourceType())||
        (url.origin!==origin&&req.isNavigationRequest())||url.hostname.endsWith('greenhouse.io')){
        errors.push('Unexpected request '+url.origin+url.pathname);
        return route.abort();
      }
      if(url.origin!==origin)return route.fulfill({body:'',contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript'});
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    const panel=page.locator('[data-apply-panel=studio]');
    const act=k=>panel.locator('[data-apply="'+k+'"]');
    const response=panel.locator('[data-ha-response]'),error=panel.locator('[data-ha-error]');
    const noSend=async()=>{
      assert.equal(await page.evaluate(()=>packets.length),0);
      assert.deepEqual(await page.evaluate(()=>qa.applications||[]),[]);
    };
    await page.goto(origin+'/#studio');
    await page.waitForFunction(()=>me?.id==='alpha'&&db.loaded&&!db.failed);
    await act('detect').waitFor();
    assert.equal(await panel.locator('.ha-install a[download]').getAttribute('href'),'./hertech-apply-0.5.0.zip');
    assert.equal(await act('fill').count(),0);
    await page.evaluate(()=>window.helperVersion='0.4.0');
    await act('detect').click();
    await panel.getByText('更新助手以使用 Greenhouse 欧洲站').waitFor();
    assert.equal(await act('fill').count(),0);
    await noSend();
    await page.evaluate(()=>window.helperVersion='0.5.0');
    await act('detect').click();
    await act('fill').waitFor();
    assert.equal(await response.inputValue(),'');
    for(const [field,value] of Object.entries({linkedin,website})){
      assert.equal(await panel.locator('[data-ha-field="'+field+'"]').inputValue(),value);
    }
    await act('fill').click();
    await error.waitFor();
    assert.ok((await error.textContent()).trim());
    await noSend();
    await act('bulk').click();
    assert.equal(await panel.locator('[data-ha-result=response]').count(),1);
    assert.equal(await act('all').count(),0);
    await act('individual').click();
    await response.fill('test '.repeat(151));
    await act('approve-response').click();
    assert.match(await error.textContent(),/150/);
    assert.equal(await response.isEditable(),true);
    await noSend();
    const answer='I controlled a robot arm in software. I traced overshoot to delayed encoder updates and corrected the sampling interval.';
    await response.fill(answer);
    await act('fill').click();
    await noSend();
    await act('approve-response').click();
    await act('edit-response').waitFor();
    assert.equal(await response.isEditable(),false);
    const text=copy+'\n\nAPPLICATION RESPONSE\n'+answer;
    assert.equal(await panel.locator('.ha-preview pre').textContent(),text);
    await act('bulk').click();
    assert.equal(await panel.locator('[data-ha-result=ready]').count(),1);
    assert.equal(await panel.locator('.ha-preview pre').textContent(),text);
    await act('individual').click();
    await act('edit-response').click();
    assert.equal(await panel.locator('.ha-preview pre').textContent(),copy);
    await act('fill').click();
    await error.waitFor();
    await act('approve-response').click();
    await noSend();
    await act('fill').click();
    await page.waitForFunction(()=>packets.length===1);
    const sent=await page.evaluate(()=>({...packets[0],pdf:Array.from(packets[0].pdf)}));
    assert.equal(sent.type,'HERTECH_APPLY_V1');
    assert.equal(sent.url,url);
    assert.equal(sent.submit,true);
    assert.deepEqual(sent.profile,{firstName:'Casey',lastName:'Example',phone:'+44 7700 900123',email:'casey@example.test',linkedin,website});
    assert.deepEqual(sent.pdf,Array.from(pdf.create(text)));
    assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).current.frozen.copy,key),copy);
    assert.deepEqual(await page.evaluate(()=>qa.calls),[]);
    assert.deepEqual(await page.evaluate(()=>qa.applications||[]),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS offline EU application response approval, limits and PDF attachment');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
