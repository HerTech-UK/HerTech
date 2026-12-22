'use strict';
// Offline, with an in-page mock extension. No employer receives a request.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const pdf=require('../cv-pdf.js');
const root=path.resolve(__dirname,'..'),origin='https://hertech.uk';
const ats='https://job-boards.greenhouse.io/fictitiousrobotics/jobs/123456789';
const contact={firstName:'Casey',lastName:'Example',email:'casey@example.test',phone:'020 0000 0000'};
const source=['Casey Example','casey@example.test | 020 0000 0000','Mechanical engineer','Work experience',
  'Designed and tested a fixture to position a robotic assembly arm.',
  'Verified the sensor readings against reference marks and presented the findings to the university workshop.'].join('\n');
const reviewed=source+'\n• Calibrated a second actuator under supervision.';

function fixtures(locale){
  localStorage.setItem('hertech-lang',locale);
  const profiles=['alpha','beta'].map(id=>({id,name:id,bio:'QA',created_at:'2025-01-01',email_confirmed_at:'2025-01-02'}));
  let user=profiles[0],notify;
  const qa=window.qa={pings:[],requests:[],records:[],open:[],api:[],
    changeUser(){user=profiles[1];notify('SIGNED_IN',{user});},
    reply(id,status){
      window.postMessage({type:'HERTECH_APPLY_REPLY',id,v:3,status,count:4,uploaded:!['opened','ready','partial'].includes(status),
        fields:['firstName','lastName','email','phone']},location.origin);
    }
  };
  window.open=url=>{qa.open.push(url);return {focus(){}};};
  const files=new Map(),makeURL=URL.createObjectURL.bind(URL);
  URL.createObjectURL=blob=>{
    const url=makeURL(blob);files.set(url,blob);return url;
  };
  const click=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
    if(this.target==='_blank'){qa.open.push(this.href);return;}
    if(this.download&&files.has(this.href)){qa.filename=this.download;qa.file=files.get(this.href);return;}
    click.call(this);
  };
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin)return;
    const m=event.data;
    if(m?.type==='HERTECH_APPLY_PING'){
      qa.pings.push(Object.keys(m).sort());
      qa.reply(m.id,'ready');
    }
    if(m?.type==='HERTECH_APPLY_V1'){
      qa.requests.push(m);
      qa.reply(m.id,'opened');
    }
  });
  window.supabase={createClient:()=>({
    auth:{
      async getSession(){return {data:{session:{user}}};},
      onAuthStateChange(fn){notify=fn;}
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(){return {data:[]};},
    from(table){
      let inserted;
      return {
        select(){return this;},order(){return this;},limit(){return this;},eq(){return this;},
        gt(){return this;},neq(){return this;},async maybeSingle(){return {data:null};},
        insert(row){inserted=row;qa.records.push({row,table,owner:user.id});return this;},
        async single(){return {data:{...inserted,id:'synthetic-application'}};},
        then(ok,err){return Promise.resolve({data:table==='profiles'?profiles:[]}).then(ok,err);}
      };
    },
    functions:{async invoke(name){if(name!=='notify')qa.api.push(name);return {data:null};}}
  })};
}

async function exercise(browser,mode,url){
  const locale=mode==='manual'?'zh':'en',errors=[];
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:locale==='zh'?390:1280,height:900}});
  try{
    await context.addInitScript(fixtures,locale);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()!=='GET'||(url.origin!==origin&&req.isNavigationRequest())||url.hostname.includes('supabase.co'))
        errors.push('Unexpected request '+url.origin+url.pathname);
      if(url.origin!==origin)return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(7000);
    const dialogs=[];
    let accept=true;
    page.on('dialog',d=>{dialogs.push(d.type());return accept?d.accept():d.dismiss();});
    page.on('pageerror',e=>errors.push(e.message));
    const $=s=>page.locator(s),field=k=>$('[data-hv="'+k+'"]'),button=k=>$('[data-ht="'+k+'"]');
    const panel=$('[data-apply-panel=studio]'),act=k=>panel.locator('[data-apply="'+k+'"]');
    const changes=()=>page.evaluate(()=>qa.records);
    await page.goto(origin+'/#studio');
    await page.waitForFunction(()=>me?.id==='alpha'&&db.loaded&&!db.failed);
    if(mode==='sample')await button('example').click();
    else{
      await field('role').fill('Mechanical engineer');
      await field('company').fill('Sample Robotics');
      await field('ad').fill('Manufacture robot arms and validate each actuator. AD_PRIVATE_MARKER');
      if(!await field('url').isVisible())await field('url').locator('xpath=ancestor::details[1]').locator('summary').click();
      await field('url').fill(url);
      await button('check').click();
    }
    await field('evidence').fill(source);await field('checked').check();await button('confirm').click();
    await field('copy').fill(reviewed);
    await field('approved').check();
    if(mode==='sample'){
      assert.equal(await button('freeze-apply').count(),0);
      await button('freeze').click();
      await field('practice').waitFor();
      assert.equal(await act('fill').count(),0);
      assert.equal(await act('manual').count(),0);
    }else{
      await button('freeze-apply').click();
      await panel.waitFor();
      assert.equal(await page.evaluate(()=>qa.requests.length),0);
      assert.deepEqual(await changes(),[]);
      if(mode==='blocked'){
        assert.equal(await act('fill').count(),0);
        assert.equal(await act('manual').count(),0);
      }else if(mode==='manual'){
        assert.equal(await act('fill').count(),0);
        const manual=act('manual');
        await manual.waitFor();
        const href=await manual.getAttribute('href');
        if(href)assert.equal(href,url);
        else{
          await manual.click();
          assert.equal(await page.evaluate(()=>qa.filename),'HerTech-CV.pdf');
          const bytes=await page.evaluate(async()=>Array.from(new Uint8Array(await qa.file.arrayBuffer())));
          assert.deepEqual(bytes,Array.from(pdf.create(reviewed)));
          assert.deepEqual(await page.evaluate(()=>qa.open),[url]);
        }
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }else{
        await act('fill').waitFor();
        for(const [name,value] of Object.entries(contact)){
          const input=panel.locator('[data-ha-field="'+name+'"]');
          if(!await input.isVisible())await input.locator('xpath=ancestor::details[1]').locator('summary').click();
          await input.fill(value);
        }
        const beforeFill=dialogs.length;
        await act('fill').click();
        await page.waitForFunction(()=>qa.requests.length===1);
        assert.equal(dialogs.length,beforeFill,'One click opens the authorised handoff');
        const sent=await page.evaluate(()=>{
          const m=qa.requests[0];
          return {data:{...m,pdf:Array.from(m.pdf)},typed:m.pdf instanceof Uint8Array,pings:qa.pings};
        });
        assert.ok(sent.pings.length&&sent.typed);
        for(const ping of sent.pings)assert.deepEqual(ping,['id','type']);
        const {id,filename}=sent.data;
        assert.ok(id);assert.match(filename,/\.pdf$/i);
        assert.deepEqual(sent.data,{type:'HERTECH_APPLY_V1',id,url,filename,submit:true,profile:contact,pdf:Array.from(pdf.create(reviewed))});
        await page.evaluate(id=>qa.reply(id+'-wrong','submitted'),id);
        if(['stale','submitted','unconfirmed'].includes(mode)){
          await page.evaluate(id=>qa.reply(id,'submitting'),id);
          await panel.getByText(/waiting for confirmation/i).waitFor();
        }
        assert.deepEqual(await changes(),[]);
        if(mode==='stale'){
          await page.evaluate(()=>qa.changeUser());
          await page.waitForFunction(()=>me?.id==='beta');
          await page.evaluate(id=>qa.reply(id,'submitted'),id);
          await page.waitForTimeout(80);
          assert.equal(await panel.count(),0);
          assert.doesNotMatch(await $('body').innerText(),/casey@example.test|Sample Robotics/i);
          assert.deepEqual(await changes(),[]);
        }else if(mode==='unconfirmed'){
          await page.evaluate(id=>qa.reply(id,'unconfirmed'),id);
          await panel.getByText(/no automatic retry/i).waitFor();
          assert.equal(await act('fill').count(),0);
          assert.deepEqual(await changes(),[]);
          assert.equal(await page.evaluate(()=>qa.requests.length),1);
        }else{
          await page.evaluate(([id,status])=>qa.reply(id,status),[id,mode]);
          if(mode!=='submitted'){
            await act('record').waitFor();
            assert.deepEqual(await changes(),[]);
            const before=dialogs.length;
            accept=false;await act('record').click();
            assert.deepEqual(dialogs.slice(before),['confirm']);
            assert.deepEqual(await changes(),[]);
            accept=true;await act('record').click();
          }
          await page.waitForFunction(()=>qa.records.length===1);
          if(mode==='submitted')assert.equal(dialogs.length,beforeFill);
          await page.evaluate(id=>qa.reply(id,'submitted'),id);
          await panel.locator('a[href="#jobs"]').waitFor();
          assert.equal((await changes()).length,1);
          const [{table,row,owner}]=await changes();
          assert.equal(table,'applications');assert.equal(owner,'alpha');
          assert.equal(row.status,'applied');assert.equal(row.url,url);
          assert.equal(row.company,'Sample Robotics');assert.equal(row.role,'Mechanical engineer');
          assert.doesNotMatch(JSON.stringify(row),/casey@example.test|AD_PRIVATE_MARKER|actuator/);
          assert.equal(await page.evaluate(()=>qa.requests.length),1);
        }
      }
    }
    if(['blocked','sample','manual'].includes(mode)){
      assert.deepEqual(await changes(),[]);
      assert.equal(await page.evaluate(()=>qa.requests.length),0);
    }
    assert.deepEqual(await page.evaluate(()=>qa.api),[]);
    assert.deepEqual(errors,[]);
    console.log('PASS offline application',mode);
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    await exercise(browser,'filled',ats);
    await exercise(browser,'partial',ats);
    await exercise(browser,'submitted',ats);
    await exercise(browser,'unconfirmed',ats);
    await exercise(browser,'stale',ats);
    await exercise(browser,'manual','https://careers.example.test/vacancy/robotics');
    await exercise(browser,'blocked','javascript:alert(1)');
    await exercise(browser,'sample');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
