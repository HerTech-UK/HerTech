'use strict';
// Run with node tests/writing-ui.cjs and Playwright Chromium. No real account,
// network connection, billing or model calls are used.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const origin='https://hertech.test';
const site=path.resolve(__dirname,'..');

function fixtures(language){
  localStorage.setItem('hertech-lang',language);
  const users=['alpha','beta'].map(id=>({id,name:id,bio:'QA',created_at:'2025-01-01',email_confirmed_at:'2025-01-02'}));
  let current=users[0],notify;
  const qa=window.qa={
    calls:[],
    switchTo(id){
      current=users.find(u=>u.id===id);
      notify(current?'SIGNED_IN':'SIGNED_OUT',current?{user:current}:null);
    }
  };
  const client={
    auth:{
      async getSession(){return {data:{session:{user:current}}};},
      onAuthStateChange(cb){notify=cb;}
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(){return {data:[]};},
    from(table){
      const data=table==='profiles'?users:[];
      return {
        select(){return this;},order(){return this;},limit(){return this;},eq(){return this;},
        gt(){return this;},neq(){return this;},async maybeSingle(){return {data:null};},
        then(ok,fail){return Promise.resolve({data}).then(ok,fail);}
      };
    },
    functions:{async invoke(name,{body}){
      if(name==='notify')return {data:null};
      qa.calls.push({name,body:structuredClone(body)});
      const reply=qa.reply;
      if(qa.hold)await new Promise(resolve=>{qa.release=()=>{delete qa.release;qa.hold=false;resolve();};});
      return reply;
    }}
  };
  window.supabase={createClient:()=>client};
  Object.defineProperty(navigator,'clipboard',{value:{async writeText(text){qa.copied=text;}}});
}

async function exercise(browser,width,language){
  const context=await browser.newContext({locale:'en-GB',viewport:{width,height:844},serviceWorkers:'block'});
  const errors=[];
  try{
    await context.addInitScript(fixtures,language);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()!=='GET'||['fetch','xhr'].includes(req.resourceType()))errors.push('Unexpected '+req.method()+' to '+url.hostname);
      if(url.origin===origin){
        const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      return route.fulfill({status:200,contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    const p=await context.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror',e=>errors.push(e.message));
    const changes=p.locator('#hw-consent'),send=p.locator('#hw-form button[type=submit]');
    const draft=p.locator('#hw-draft'),error=p.locator('#hw-error');
    const role='Embedded software engineer',company='Forest Instruments';
    const advert='Test sensors and investigate timing errors using Python.';
    const evidence='I tested sensor delays using Python and traced a timing error to the driver.';
    const question='How did you investigate a timing issue?';
    const restricted=advert+' AI-generated applications will not be considered.';
    const suggested={
      letter:'Dear hiring team,\n\nI tested sensor delays using Python. I would like to apply for this role.',
      answer:'I measured the delay in Python and traced the problem to a driver.',
      bullet:'Tested sensor delays in Python and traced a timing error to the driver.'
    };
    const current='My own edited cover letter for a robotics role.';
    const action=key=>p.locator('[data-hw="'+key+'"]').click();
    const calls=()=>p.evaluate(()=>qa.calls);
    const prepare=(value,hold=false)=>p.evaluate(({value,hold})=>{qa.reply=value;qa.hold=hold;},{value,hold});
    const expected=task=>({name:'career-coach',body:{
      task,lang:language,consent:true,advert,evidence,
      ...(task==='bullet'?{}:{role,company,question:task==='answer'?question:'',response:''})
    }});
    const fits=async stage=>{
      const diff=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(diff<=1,stage+' overflow '+diff+'px at '+width+' '+language);
    };
    const checkBlank=async()=>{
      await draft.waitFor();
      for(const id of ['role','company','advert','evidence','draft'])assert.equal(await p.inputValue('#hw-'+id),'');
    };
    const switchTo=async id=>{
      await p.evaluate(id=>qa.switchTo(id),id);
      await p.waitForFunction(id=>(me?.id||null)===id,id);
      await checkBlank();
    };
    const openTool=async(name,selector)=>{
      await p.click(selector);
      await p.waitForURL(origin+'/#'+name);
      await p.locator(name==='interview'?'#hi-setup':'#hw-form').waitFor();
    };
    await p.goto(origin+'/#agent');
    await p.waitForFunction(langCode=>db.loaded&&!db.failed&&lang===langCode&&me?.id==='alpha',language);
    await fits('careers');
    await openTool('writing','#ha-page a[href="#writing"]');
    await checkBlank();
    await p.click('#hp-work-nav a[href="#agent"]');
    await openTool('interview','#ha-page a[href="#interview"]');
    assert.equal(await p.inputValue('#hi-role'),'');
    await p.click('#hi-page a[href="#studio"]');
    await p.fill('[data-hv=role]',role);
    await p.fill('[data-hv=company]',company);
    await p.fill('[data-hv=ad]',restricted);
    await fits('workspace');
    for(const key of ['writing','interview']){
      await p.click('[data-ht="'+key+'"]');
      assert.equal(new URL(p.url()).hash,'#studio','restricted advert cannot start '+key);
    }
    await p.fill('[data-hv=ad]',advert);
    await openTool('interview','[data-ht=interview]');
    assert.equal(await p.inputValue('#hi-role'),role);
    assert.equal(await p.inputValue('#hi-advert'),advert);
    assert.equal(await p.locator('#hi-consent').count(),0);
    await p.click('#hi-page a[href="#studio"]');
    await openTool('writing','[data-ht=writing]');
    assert.equal(await p.inputValue('#hw-role'),role);
    assert.equal(await p.inputValue('#hw-company'),company);
    assert.equal(await p.inputValue('#hw-advert'),advert);
    assert.equal(await p.inputValue('#hw-evidence'),'');
    assert(!await changes.isChecked());
    assert.deepEqual(await calls(),[],'Opening a writing or interview tool must not call the coach');
    assert(await p.locator('#hw-page a[href="#interview"]').isVisible());

    // The employer policy and obvious private information are checked locally.
    await p.fill('#hw-evidence',evidence);
    await p.locator('#hw-form').evaluate(form=>form.requestSubmit());
    assert.deepEqual(await calls(),[]);
    for(const [id,value,restore] of [
      ['role','Private contact name@example.invalid',role],
      ['company','01234567890',company],
      ['advert','https://example.invalid/opening',advert],
      ['evidence','Please contact user@example.invalid',evidence],
      ['advert',restricted,advert]
    ]){
      await changes.check();
      await p.fill('#hw-'+id,value);
      assert(!await changes.isChecked(),'Edit must revoke consent for '+id);
      await changes.check();
      await send.click();
      const text=await error.innerText();
      assert.match(text,value===restricted?/restricts AI|限制 AI/i:/links|邮箱/i);
      assert.deepEqual(await calls(),[]);
      await p.fill('#hw-'+id,restore);
    }
    const generate=async task=>{
      assert(!await changes.isChecked());
      await prepare({data:{ok:true,suggestion:suggested[task]}});
      await changes.check();
      await send.click();
      await p.waitForFunction(value=>document.querySelector('#hw-draft')?.value===value,suggested[task]);
      assert(!await changes.isChecked(),'A successful request must consume the consent');
      assert.deepEqual((await calls()).at(-1),expected(task));
      await fits(task);
    };
    await generate('letter');
    await draft.fill(current);
    await action('copy');
    assert.equal(await p.evaluate(()=>qa.copied),current);

    // A manual draft must survive both a cancelled replacement and an unavailable service.
    await changes.check();
    p.once('dialog',d=>d.dismiss());
    await send.click();
    assert.equal(await draft.inputValue(),current);
    assert.deepEqual(await calls(),[expected('letter')]);
    await prepare({error:{context:{status:404}}});
    p.once('dialog',d=>d.accept());
    await changes.check();
    await send.click();
    await error.filter({hasText:/unavailable|暂不可用/i}).waitFor();
    assert.equal(await p.inputValue('#hw-evidence'),evidence);
    assert.equal(await draft.inputValue(),current);
    assert(!await changes.isChecked());
    assert(await send.isEnabled());
    await fits('unavailable');

    // Hidden job details, the employer question and unrelated drafts must not reach CV bullet requests.
    await action('answer');
    assert.equal(await draft.inputValue(),'');
    await changes.check();
    await p.fill('#hw-question',question);
    assert(!await changes.isChecked());
    await generate('answer');
    await action('bullet');
    assert.equal(await p.locator('#hw-role,#hw-company,#hw-question').count(),0);
    assert.equal(await draft.inputValue(),'');
    await generate('bullet');
    assert.deepEqual(await calls(),['letter','letter','answer','bullet'].map(expected));
    for(const task of ['answer','bullet','letter']){
      await action(task);
      assert.equal(await draft.inputValue(),task==='letter'?current:suggested[task]);
    }
    const stored=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    for(const value of [evidence,current,question,suggested.bullet])assert(!stored.includes(value),'Private writing session leaked to storage');
    await p.click('#hp-work-nav a[href="#agent"]');
    await openTool('writing','#ha-page a[href="#writing"]');
    assert.equal(await draft.inputValue(),current);

    // Clearing a session requires confirmation and removes drafts for all three tasks.
    p.once('dialog',d=>d.dismiss());
    await action('clear');
    assert.equal(await draft.inputValue(),current);
    p.once('dialog',d=>d.accept());
    await action('clear');
    await checkBlank();
    for(const task of ['answer','bullet','letter']){
      await action(task);
      assert.equal(await draft.inputValue(),'');
      if(task==='answer')assert.equal(await p.inputValue('#hw-question'),'');
    }
    // A response delayed across an account change cannot overwrite the new writer's draft.
    await p.fill('#hw-advert',advert);
    await p.fill('#hw-evidence',evidence);
    await changes.check();
    await prepare({data:{ok:true,suggestion:'Old account response.'}},true);
    await send.click();
    await p.waitForFunction(()=>!!qa.release);
    assert(await send.isDisabled());
    assert(!await draft.isEditable());
    await switchTo('beta');
    assert(!await changes.isChecked());
    await draft.fill('A new private draft.');
    await p.evaluate(()=>{qa.release();return new Promise(resolve=>requestAnimationFrame(()=>resolve()));});
    assert.equal(await draft.inputValue(),'A new private draft.');
    assert.equal(await error.innerText(),'');
    await switchTo(null);
    assert(await p.locator('#hw-form [data-action=login]').isVisible());
    assert(!await changes.isVisible());
    assert(!await send.isVisible());
    assert.equal((await calls()).length,5);
    await fits('guest');
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'careers and workspace links, letter, application answer, CV bullet, consent, restriction, 404, privacy and sign-out');
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    for(const width of [1366,390])for(const lang of ['en','zh'])await exercise(browser,width,lang);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
