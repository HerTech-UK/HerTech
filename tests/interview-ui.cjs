'use strict';
// Run with node tests/interview-ui.cjs and Playwright Chromium. No real account,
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
  // Simulate a remote default voice and a local alternative. No audio leaves the browser.
  const locale='en-GB';
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text;}}});
  Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{localService:true,lang:'zh-CN'},...[false,true].map(localService=>({localService,lang:locale}))],
    speak(msg){qa.spoken={local:msg.voice?.localService,lang:msg.lang,text:msg.text};msg.onstart?.();},
    cancel(){qa.stopped=true;}
  }});
  // Keep the generated review in memory, outside the user's downloads folder.
  const createURL=URL.createObjectURL.bind(URL),click=HTMLAnchorElement.prototype.click;
  URL.createObjectURL=blob=>{qa.blob=blob;return createURL(blob);};
  HTMLAnchorElement.prototype.click=function(){
    if(this.download&&this.protocol==='blob:'){qa.filename=this.download;return;}
    return click.call(this);
  };
}

async function exercise(browser,width,language){
  const context=await browser.newContext({locale:'en-GB',viewport:{width,height:844},serviceWorkers:'block'});
  const errors=[];
  try{
    await context.addInitScript(fixtures,language);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      const asset=url.origin===origin&&url.pathname==='/vendor/facefinder.bin';
      if(url.pathname.startsWith('/vendor/interviewer/'))errors.push('Avatar resources must not be requested');
      if(req.method()!=='GET'||(['fetch','xhr'].includes(req.resourceType())&&!asset))errors.push('Unexpected '+req.method()+' to '+url.hostname);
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
    const start=p.locator('#hi-start'),consent=p.locator('#hi-consent'),send=p.locator('#hi-send');
    const question=p.locator('#hi-question'),answer=p.locator('#hi-answer'),report=p.locator('#hi-report');
    const role='Embedded robotics engineer',advert='Build reliable sensor interfaces for mobile robots. Test under real conditions.';
    const turns=[
      {question:'Which interface did you build?',answer:'I built a temperature sensor interface in C++ and added recovery after a timeout.'},
      {question:'How did you simulate failures?',answer:'I disconnected the sensor on a test rig and logged the errors until recovery.'},
      {question:'What did you change after testing?',answer:'I increased the delay between retries to avoid flooding the bus during recovery.'}
    ];
    const summary={strengths:'Your examples show ownership.',improvements:'Explain how you chose each test.',practice:'Rehearse one trade-off in a minute.'};
    const reply=(value,hold=false)=>p.evaluate(({value,hold})=>{qa.reply=value;qa.hold=hold;},{value,hold});
    const calls=()=>p.evaluate(()=>qa.calls);
    const expected=n=>({name:'career-coach',body:{task:'mock',lang:'en',role,advert,turns:turns.slice(0,n),consent:true}});
    const fits=async stage=>{
      const gap=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(gap<=1,stage+' overflow '+gap+'px at '+width+' '+language);
    };
    const checkEmpty=async()=>{
      await p.locator('#hi-setup').waitFor();
      assert.equal(await p.locator('#hi-person,#hi-silence,[data-hi=warm-up]').count(),0);
      assert.doesNotMatch(await p.innerText('#hi-page'),/Eleanor/);
      await p.click('[data-hi=mode-text]');
      assert.equal(await p.inputValue('#hi-role'),'');
      assert.equal(await p.inputValue('#hi-advert'),'');
      assert.equal(await consent.count(),0);
      assert(!await report.isVisible());
      assert(!await question.isVisible());
    };
    const switchTo=async id=>{
      await p.evaluate(id=>qa.switchTo(id),id);
      await p.waitForFunction(id=>(me?.id||null)===id,id);
      await p.locator('#hi-setup').waitFor();
    };
    await p.goto(origin+(language==='zh'?'/#agent':'/#interview'));
    await p.waitForFunction(code=>me?.id==='alpha'&&lang===code&&db.loaded&&!db.failed,language);
    if(language==='zh'){
      await p.click('#hp-work-nav summary');
      const link=p.locator('#hp-work-nav a[href="#interview"]');
      assert.match(await link.innerText(),/面试/);
      await link.click();
      await p.waitForURL(origin+'/#interview');
    }
    assert.equal(await p.inputValue('#hi-format'),'live');
    await checkEmpty();
    const bar=width<600?'#hp-bottom':'#nav';
    assert(await p.locator(bar+' a[href="#agent"][aria-current="page"]').isVisible());
    await fits('setup');
    await p.fill('#hi-role',role);
    await p.fill('#hi-advert',advert);
    await p.locator('#hi-setup').evaluate(form=>form.requestSubmit());
    assert.deepEqual(await calls(),[],'Implicit form submission must not start an interview');
    await p.fill('#hi-role','Software engineer');
    assert(await start.isEnabled(),'Editing the role should not require a separate checkbox');
    await p.fill('#hi-role',role);
    assert.deepEqual(await calls(),[],'Editing details should not start the interview');
    await reply({data:{ok:true,question:turns[0].question,feedback:'',report:null}});
    await start.click();
    await question.filter({hasText:turns[0].question}).waitFor();
    assert.deepEqual(await calls(),[expected(0)]);
    assert.equal(await question.getAttribute('lang'),'en-GB');
    assert.equal(await p.evaluate(()=>qa.spoken),undefined,'The question should stay silent until Read aloud is clicked');
    await p.click('[data-hi=speak]');
    assert.deepEqual(await p.evaluate(()=>qa.spoken),{local:true,lang:'en-GB',text:turns[0].question});
    await p.click('[data-hi=speak]');
    assert(await p.evaluate(()=>qa.stopped));
    await fits('first question');

    // A failed request must not consume a turn or clear the answer before retry.
    await answer.fill(turns[0].answer);
    await reply({error:{context:{status:429}}});
    await send.click();
    await p.locator('#hi-error').filter({hasText:language==='zh'?/额度/:/limit/i}).waitFor();
    assert.equal(await answer.inputValue(),turns[0].answer);
    assert(await send.isEnabled());
    assert.deepEqual(await calls(),[expected(0),expected(1)]);
    await fits('retry');
    for(let i=0;i<turns.length;i++){
      if(i)await answer.fill(turns[i].answer);
      const feedback='Review the evidence for step '+(i+1)+'.';
      const last=i===turns.length-1;
      await reply({data:{ok:true,feedback,question:last?'':turns[i+1].question,report:last?summary:null}});
      await send.click();
      if(!last){
        await question.filter({hasText:turns[i+1].question}).waitFor();
        await p.locator('.hi-feedback').filter({hasText:feedback}).first().waitFor();
        assert.equal(await answer.inputValue(),'');
        assert(!await report.isVisible());
      }else{
        await report.waitFor();
        const text=await report.innerText();
        for(const value of Object.values(summary))assert(text.includes(value),value);
        assert(!await send.isVisible());
      }
      await fits('after answer '+(i+1));
    }
    assert.deepEqual(await calls(),[0,1,1,2,3].map(expected));
    const stored=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    for(const text of [role,advert,turns[0].answer,summary.strengths])assert(!stored.includes(text),'Private interview leaked to storage');
    await p.click('[data-hi=download]');
    assert.equal(await p.evaluate(()=>qa.filename),'HerTech-interview.txt');
    const review=await p.evaluate(()=>qa.blob.text());
    for(const value of [...Object.values(summary),...turns.flatMap(t=>[t.question,t.answer])])assert(review.includes(value),value);
    assert.match(review,/nationalcareers\.service\.gov\.uk/);
    await p.selectOption('#hi-which','1');
    const training=p.locator('#hi-training');
    assert.equal(await training.locator('.vi-steps li').count(),3);
    assert((await training.innerText()).includes(turns[1].question));
    assert((await training.innerText()).includes('Review the evidence for step 2.'));
    await p.selectOption('#hi-goal',{label:language==='zh'?'解释方案取舍':'Explain a trade-off'});
    assert.match(await training.locator('a').getAttribute('rel'),/noreferrer/);
    await training.locator('[data-hi=pin-practice]').click();
    assert.equal(await p.evaluate(()=>HTPath.practiceRecords().some(r=>r.key==='@talk-reason')),true);
    assert.equal(await p.evaluate(()=>HTPath.practiceSaved()),false);
    await p.click('[data-hi=target]');
    await question.waitFor();
    assert.equal(await question.innerText(),turns[1].question);
    assert.match(await p.innerText('.vi-goal'),/trade-off|方案取舍/);
    await p.click('[data-hi=type-drill]');
    assert.equal(await p.locator('#hi-clock').isVisible(),false);
    const improved='I chose a test rig because the production device was in use.';
    await p.fill('#hi-correction',improved);
    await p.click('[data-hi=send-typed]');
    await p.locator('#hi-summary').waitFor();
    assert.equal(await p.innerText('.vi-next q'),improved);
    assert.match(await p.innerText('.vi-next'),/New wording|新增/);
    assert.deepEqual(await p.locator('.vi-answer').allInnerTexts(),[improved,turns[1].answer]);
    await fits('targeted practice');
    await p.click('[data-hi=end-drill]');
    assert.equal(await p.inputValue('#hi-which'),'1');
    assert.deepEqual(await calls(),[0,1,1,2,3].map(expected));

    const clear=p.locator('[data-hi="clear"]').first();
    p.once('dialog',dialog=>dialog.dismiss());
    await clear.click();
    assert(await report.isVisible());
    p.once('dialog',dialog=>dialog.accept());
    await clear.click();
    await checkEmpty();

    // Return an old account's in-flight request after the new account starts editing.
    await p.fill('#hi-role',role);
    await reply({data:{ok:true,question:'Private delayed question?',feedback:'',report:null}},true);
    await start.click();
    await p.waitForFunction(()=>!!qa.release);
    assert(await start.isDisabled());
    await switchTo('beta');
    await checkEmpty();
    await p.fill('#hi-role','Product designer');
    await p.evaluate(()=>{qa.release();return new Promise(resolve=>requestAnimationFrame(()=>resolve()));});
    assert.equal(await p.inputValue('#hi-role'),'Product designer');
    assert.doesNotMatch(await p.innerText('#app'),/Private delayed question|Embedded robotics|sensor interfaces/);
    assert.equal(await consent.count(),0);
    await switchTo(null);
    assert(await p.locator('#hi-setup [data-action="login"]').isVisible());
    assert(!await start.isVisible());
    assert.equal(await p.locator('[data-hi=warm-up],[data-hi=drill],[data-hi=start-answer]').count(),0);
    await p.fill('#hi-company','Fenwick Robotics');
    await p.fill('#hi-role',role);await p.fill('#hi-advert',advert);
    await p.locator('#hi-setup').evaluate(form=>form.requestSubmit());
    assert.equal((await calls()).length,6);
    await fits('guest');
    await p.evaluate(()=>HTInterview.rehearse({role:'Engineer',skill:'Python'}));
    await question.waitFor();
    assert.match(await question.innerText(),/Python/);
    assert.equal(await p.innerText('#hi-clock'),'02:00');
    assert.match(await p.innerText('.vi-goal'),/Python/);
    assert.equal(await p.evaluate(()=>qa.calls.length),6);
    await p.click('[data-hi=type-drill]');
    await p.fill('#hi-correction','I wrote a Python script to compare the two tables.');
    await p.click('[data-hi=send-typed]');
    await p.locator('#hi-summary').waitFor();
    assert.match(await p.innerText('.vi-next q'),/Python/);
    await p.click('.vi-next summary');
    assert.equal(await p.locator('.vi-next a').getAttribute('href'),'https://docs.python.org/3/tutorial/');
    assert.match(await p.innerText('.vi-next details'),/90 min|90 分钟/);
    assert.match(await p.innerText('.vi-next details'),/CSV/);
    await p.click('[data-hi=again]');
    assert.equal(await p.innerText('#hi-clock'),'02:00');
    await p.click('[data-hi=type-drill]');
    await p.fill('#hi-correction','I compared two tables.');
    await p.click('[data-hi=send-typed]');
    await p.locator('#hi-summary').waitFor();
    assert.equal(await p.locator('.vi-next q').count(),0);
    assert.equal(await p.evaluate(()=>qa.calls.length),6);
    assert(!await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('I wrote a Python script')));
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'one-click interview start, three questions, retry, report, clear, account isolation and guest gate');
  }finally{await context.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    for(const width of [1366,390])for(const lang of ['en','zh'])await exercise(browser,width,lang);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
