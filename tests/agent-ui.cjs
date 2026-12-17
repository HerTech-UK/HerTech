'use strict';
// Real application, CV reader, local matcher and Greenhouse client. Authentication,
// account data and all job feeds are simulated. No request leaves this browser.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const site=path.resolve(__dirname,'..');
const origin='https://hertech.test';
const profileKey='hertech-career-v1.';
const cv='PrivateAlphaRecord\nI used Python and SQL to clean survey data. I built dashboards in Power BI.';
const conditional='Visa sponsorship may be available for eligible candidates.';
const refusal='We cannot offer visa sponsorship for this position.';
const offer='We offer visa sponsorship.';
const rows=[refusal,conditional,offer,'Applicants must have the right to work in the UK.'].map((words,i)=>({
  id:1001+i,title:'Graduate Data Analyst '+(i+1),location:{name:'London, UK'},
  content:'<p>Use SQL and Python for data analysis. Excel is desirable.</p><p>'+words+'</p>'
}));
rows.push({...rows[2],id:1005,title:'Graduate Data Analyst expired',application_deadline:'2020-01-01'});

function fakeSession(){
  const users=['alpha','beta'].map(id=>({id,name:'Fixture '+id,bio:'QA',email_confirmed_at:'2025-01-01',created_at:'2024-01-01'}));
  let user=users[0],notify;
  const qa=window.qa={calls:[],delay:false,
    switchTo(id){
      user=users.find(u=>u.id===id);
      notify(user?'SIGNED_IN':'SIGNED_OUT',user?{user}:null);
    }
  };
  const client={
    auth:{
      async getSession(){return {data:{session:{user}}};},
      onAuthStateChange(callback){notify=callback;}
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},
    removeChannel(){},async rpc(){return {data:[]};},
    from(table){
      const data=table==='profiles'?users:[];
      return {
        select(){return this;},order(){return this;},limit(){return this;},eq(){return this;},
        neq(){return this;},gt(){return this;},maybeSingle(){return Promise.resolve({data:null});},
        single(){return this.maybeSingle();},then(resolve,reject){return Promise.resolve({data}).then(resolve,reject);}
      };
    },
    functions:{async invoke(name,{body}){
      if(name==='notify')return {data:null};
      qa.calls.push({name,body});
      if(qa.delay)await new Promise(resolve=>{qa.release=()=>{delete qa.release;qa.delay=false;resolve();};});
      return {data:{jobs:[{
        title:'PrivateAlphaOpening',company:'Sample Ltd',url:'https://example.test/role',
        location:'London',ad:'SQL essential. Visa sponsorship available.'
      }],checkedAt:new Date().toISOString()}};
    }}
  };
  window.supabase={createClient:()=>client};
}

(async()=>{
  const b=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try{
    const errors=[],lists=[];
    const context=await b.newContext({locale:'en-GB',viewport:{width:390,height:844},serviceWorkers:'block'});
    await context.addInitScript(fakeSession);
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin===origin){
        const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      if(url.hostname==='boards-api.greenhouse.io'){
        const parts=url.pathname.match(/^\/v1\/boards\/([a-z0-9_-]+)\/jobs(?:\/(\d+))?$/i);
        if(!parts||url.search||request.method()!=='GET'||request.postData()||request.headers().referer){
          errors.push('Unexpected employer request '+request.url());
          return route.abort();
        }
        const [,token,id]=parts;
        if(!id)lists.push(token);
        const listings=token===lists[0]?rows.map(v=>({...v,absolute_url:'https://job-boards.greenhouse.io/'+token+'/jobs/'+v.id})):[];
        const json=id?listings.find(item=>String(item.id)===id):{jobs:listings};
        return route.fulfill({status:json?200:404,headers:{'access-control-allow-origin':'*'},json:json||{}});
      }
      if(request.method()!=='GET'||/supabase|anthropic|reed\.co\.uk/i.test(url.hostname)||/PrivateAlpha/i.test(url.href))
        errors.push('Unexpected external request '+url.href);
      return route.fulfill({status:200,contentType:request.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    const p=await context.newPage();
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',d=>d.accept());
    p.setDefaultTimeout(4500);
    const control=name=>p.locator('[data-ha="'+name+'"]').first();
    const input=name=>p.locator('#ha-setup [name="'+name+'"]');
    const saved=(id='alpha')=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),profileKey+id);
    const go=async hash=>{
      await p.evaluate(h=>{location.hash=h;},'#'+hash);
      await p.waitForURL(origin+'/#'+hash);
    };
    const submit=async()=>{
      await p.click('#ha-setup [type=submit]');
      await p.locator('.ha-plan').waitFor();
    };
    const switchTo=async id=>{
      await p.evaluate(next=>qa.switchTo(next),id);
      await p.waitForFunction(next=>(me?.id||null)===next&&db.loaded,id);
    };
    // 22:55 UTC is still 18 June in London, ten minutes later the local day changes.
    await p.clock.setFixedTime(new Date('2027-06-18T22:55:00Z'));
    await p.goto(origin+'/#agent');
    await p.waitForFunction(()=>me?.id==='alpha'&&db.loaded);
    await p.locator('#ha-cv').waitFor();
    assert(!await input('remember').isChecked());
    await input('auto').uncheck();
    await p.fill('#ha-cv',cv);
    await submit();
    assert.equal(await saved(),null);
    assert.equal(lists.length,0);
    assert.match(await p.innerText('.ha-profile'),/Data Analyst/);
    await p.reload();
    await p.locator('#ha-cv').waitFor();
    assert.equal(await p.inputValue('#ha-cv'),'');

    await p.setInputFiles('#ha-file',{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from(cv)});
    await p.waitForFunction(()=>document.querySelector('#ha-cv')?.value.includes('PrivateAlphaRecord'));
    await input('level').selectOption('graduate');
    await input('city').fill('London');
    await input('permit').selectOption('now');
    await input('remember').check();
    await input('auto').check();
    await submit();
    await p.waitForFunction(()=>document.querySelectorAll('.ha-job').length===4);
    const batchSize=await p.evaluate(()=>HTBoards.employers.length);
    assert.equal(lists.length,batchSize);
    assert.equal(await p.inputValue('#ha-query'),'Graduate Data Analyst');
    const ads=await p.locator('.ha-job').allInnerTexts();
    assert(ads[0].includes(offer));
    assert(ads[1].includes(conditional)&&ads[1].includes('Conditional sponsorship'));
    assert(ads.at(-1).includes(refusal));
    assert.equal((await saved()).profile.cv,cv);
    assert.deepEqual(await p.evaluate(()=>qa.calls),[]);
    await control('save').click();
    await p.check('[data-ha-task="0"]');
    assert.equal((await saved()).saved.length,1);
    await control('shortlist').click();
    assert.equal(await p.locator('.ha-job').count(),1);
    await go('home');
    await p.reload();
    await p.locator('.ha-job').first().waitFor();
    assert.equal(await p.inputValue('#ha-query'),'Graduate Data Analyst');
    assert(await p.isChecked('[data-ha-task="0"]'));
    assert.equal(lists.length,batchSize);
    assert.equal((await saved()).saved.length,1);
    assert.equal((await saved()).batch.day,'2027-06-18');
    await p.clock.setFixedTime(new Date('2027-06-18T23:05:00Z'));
    await p.evaluate(()=>{for(let i=0;i<3;i++)window.dispatchEvent(new Event('focus'));});
    await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.batch.day==='2027-06-19',profileKey+'alpha');
    assert.equal(lists.length,batchSize*2);
    assert(!await p.isChecked('[data-ha-task="0"]'));
    assert.equal((await saved()).saved.length,1);
    await go('agent');
    await p.locator('.ha-job').first().waitFor();
    assert.equal(lists.length,batchSize*2);

    await control('prepare').click();
    await p.waitForURL(origin+'/#studio');
    assert.equal(await p.inputValue('[data-hv=evidence]'),cv);
    assert(!await p.isChecked('[data-hv=checked]'));
    await p.click('[data-ht=edit]');
    assert.equal(await p.inputValue('[data-hv=role]'),'Graduate Data Analyst 3');
    assert((await p.inputValue('[data-hv=ad]')).includes(offer));
    assert.match(await p.inputValue('[data-hv=url]'),/\/jobs\/1003$/);
    await go('agent');
    await p.locator('.ha-job').first().waitFor();
    const searchReed=async keywords=>{
      await p.fill('#ha-query',keywords);
      await p.evaluate(()=>{qa.delay=true;});
      await p.click('.ha-meta summary');
      await control('reed').click();
      await p.waitForFunction(()=>!!qa.release);
      assert.deepEqual(await p.evaluate(()=>qa.calls.at(-1)),{name:'job-recommend',body:{
        action:'opportunities',keywords,location:'London',level:'graduate'
      }});
    };
    const release=()=>p.evaluate(()=>{qa.release();return new Promise(resolve=>requestAnimationFrame(()=>resolve()));});
    // A delayed response completing while the profile editor is open must
    // never replace results or permanently disable the search after Back.
    await searchReed('Graduate Data Analyst');
    await p.click('.ha-profile [href="#agent-profile"]');
    await control('erase').waitFor();
    await release();
    await p.goBack();
    await p.locator('.ha-job').first().waitFor();
    assert(!await p.locator('#ha-search [type=submit]').isDisabled());
    assert.doesNotMatch(await p.innerText('#ha-list'),/PrivateAlphaOpening/);
    await searchReed('Data Analyst');
    await switchTo('beta');
    await p.locator('#ha-cv').waitFor();
    assert.equal(await p.inputValue('#ha-cv'),'');
    await input('auto').uncheck();
    await input('remember').check();
    await p.fill('#ha-cv','Beta-only project. I tested an interaction prototype in Figma.');
    await submit();
    await release();
    assert.doesNotMatch(await p.innerText('#app'),/PrivateAlpha|Graduate Data Analyst/);
    assert.equal((await saved('beta')).batch,null);
    assert.equal((await saved('beta')).saved.length,0);
    assert.equal((await saved()).saved.length,1);
    await switchTo('alpha');
    await p.locator('.ha-job').first().waitFor();
    assert.doesNotMatch(await p.innerText('#app'),/PrivateAlphaOpening|Beta-only/);
    await p.click('.ha-profile [href="#agent-profile"]');
    assert.equal(await p.inputValue('#ha-cv'),cv);
    await control('erase').click();
    await p.waitForURL(origin+'/#agent');
    await control('example').waitFor();
    assert.equal(await p.inputValue('#ha-cv'),'');
    assert.equal(await saved(),null);
    assert((await saved('beta')).profile.cv.includes('Beta-only'));
    await switchTo('beta');
    await p.locator('.ha-profile').waitFor();
    await p.click('.ha-profile [href="#agent-profile"]');
    await input('remember').uncheck();
    await submit();
    assert.equal(await saved('beta'),null);
    await switchTo(null);
    await p.locator('#ha-cv').waitFor();
    assert.equal(await p.inputValue('#ha-cv'),'');
    const directions={
      software:'Frontend Developer',robotics:'Robotics Engineer',design:'UX Designer',
      product:'Product Manager',creative:'Creative Technologist',security:'Cyber Security Analyst',
      ml:'Machine Learning Engineer',data:'Data Analyst',services:'IT Support Engineer'
    };
    const before=lists.length;
    for(const [sample,title] of Object.entries(directions)){
      await control('example').click();
      await p.click('[data-sample="'+sample+'"]');
      await input('auto').uncheck();
      assert.equal(await input('target').inputValue(),'');
      await submit();
      assert.equal(await p.inputValue('#ha-query'),title);
      assert.equal(await p.locator('.ha-title h1').innerText(),title);
      assert.equal(await p.locator('.ha-profile [aria-pressed=true]').innerText(),title);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
      await p.reload();
      await p.locator('#ha-cv').waitFor();
    }
    assert.equal(lists.length,before);
    await input('auto').uncheck();
    await p.fill('#ha-cv',cv);
    await input('target').fill('Quantum Photonics Engineer');
    await submit();
    assert.equal(await p.inputValue('#ha-query'),'Quantum Photonics Engineer');
    assert.equal(await p.locator('.ha-profile [aria-pressed=true]').count(),0);
    assert.doesNotMatch(await p.innerText('.ha-profile'),/Common skills to check/);
    await p.fill('#ha-query','机器人');
    await p.click('#ha-search [type=submit]');
    await p.waitForFunction(()=>!document.querySelector('#ha-search [type=submit]').disabled);
    assert.equal(await p.inputValue('#ha-query'),'Robotics Engineer');
    assert.equal(await p.locator('.ha-job').count(),0);
    await control('explore').click();
    await p.locator('.ha-job').first().waitFor();
    assert.equal(await p.inputValue('#ha-query'),'Tech jobs');
    await control('proof').click();
    await p.locator('#pr-ad').waitFor();
    assert.match(await p.inputValue('#pr-evidence'),/PrivateAlphaRecord/);
    assert.match(await p.inputValue('#pr-ad'),/SQL|sponsorship/i);
    assert.deepEqual(errors,[]);
    console.log('PASS nine different backgrounds, custom target, translated title, broad search and project handoff');
    console.log('PASS Career Agent: TXT, opt-in, dashboard return, UK midnight refresh, sponsorship, shortlist, application, private search and user isolation');
  }finally{await b.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
