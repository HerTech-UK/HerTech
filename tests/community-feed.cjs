'use strict';
// Run with node tests/community-feed.cjs. Uses a synthetic Supabase client before the real page loads.
// Every browser request is intercepted. No HTTP request is forwarded.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const site = path.resolve(__dirname, '..');
const origin = 'https://hertech.test';
function fakeClient() {
  const profile = id=>({id, name:'Demo '+id, email_confirmed_at:'2026-01-02',created_at:'2025-01-01',bio:'QA'});
  const users=['alpha','beta'].map(profile);
  const cv=id=>'PRIVATE_CV_'+id+'\nGraduate Data Analyst\nUsed SQL to prepare extracts and Python to check data quality.\n'+
      'Built analytical dashboards and tested new reporting logic with project teammates.\n'+
      'University coursework. Designed user interviews and analysed feedback for a student design project.';
  const wait=new Map(), list={alpha:[],beta:[]};
  let who='alpha',onAuth;
  const m=window.qa={calls:[],pending:{},list,cv,allow:3,fail:false,
    auth(id) {who=id;onAuth(id?'SIGNED_IN':'SIGNED_OUT',id?{user:profile(id)}:null)},
    hold(name){ let release;const promise=new Promise(resolve=>release=resolve);wait.set(name,{release,promise}) },
    release(name){ wait.get(name).release();wait.delete(name) }
  };
  async function record(key, payload, id=who) {
    m.calls.push({key,id,payload});
    if(wait.has(key)) {
      m.pending[key]=true;
      await wait.get(key).promise;
      delete m.pending[key];
    }
  }
  const questions=[{id:'old',author_id:'beta',created_at:'2026-11-01',topic:'UK Tech Jobs',title:'Share your interview experience?',body:'ordinary question'}];
  const swaps=[{id:'one',author_id:'beta',created_at:'2026-11-01',status:'open',type:'Skill Swap',title:'Startup testing',offer:'testing',place:'London'},{id:'two',author_id:'beta',created_at:'2026-11-01',status:'open',type:'Item Swap',title:'Startup items',offer:'books',place:'London'}];
  const client={
    storage:{from(bucket){return {upload:async (path,blob)=>{qa.image=blob.size;return {error:null}},
    getPublicUrl(path){return {data:{publicUrl:STORAGE_PUBLIC + bucket+'/'+path}}}}}},
    auth:{
      async getSession(){return {data:{session:{user:profile(who)}}}},
      onAuthStateChange(fn){onAuth=fn},
      async signOut() {m.auth(null);return {error:null}},
      async signInWithPassword(){m.auth('alpha');return {data:{user:profile('alpha')}}}
    },
    channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
    rpc:async (name,payload)=>{
      await record(name,payload);
      if(name==='cv_allowance')return {data:{fast_limit:3,fast_used:3-m.allow,deep_limit:1,deep_used:0,fast_days:30}};
      return {data:[]};
    },
    functions:{async invoke(key,{body}) {
      const id=who;
      await record(key,body,id);
      if(key==='billing')return {data:{url:'https://checkout.stripe.com/c/pay/cs_live_invalid_example'}};
      if (key==='job-from-url')return {data:{ok:true,job:{role:'Data Analyst',company:'Example '+id,url:body.url,ad:'Build weekly SQL dashboards. Explain your results to stakeholders.'}}};
      if(key==='cv-review'){
        if(m.fail)return {error:{message:'mock failure'}};
        m.allow-=1;
        return {data:{ok:true,id:'review-'+id,target:body.target,result:{rewritten_cv:'## Tailored for '+id+'\n'+body.cv}}};
      }
      throw Error('Unexpected function '+key);
    }},
    from(table){
      let id=who,insert,fields,change,selectId;
      const q={select(cols){fields=cols;return this},insert(v){insert=v;return this},order(){return this},limit(){return this},
        eq(name,value){if(name==='id') selectId=value;return this},update(v){change=v;return this},gt(){return this},maybeSingle(){return run(true)},single(){return run(true)},then(resolve,reject){return run(false).then(resolve,reject)}};
      async function run(single){
        await record((insert?'insert:':'read:')+table,insert||fields,id);
        if(table==='questions'){
          if(insert){const row={...insert,id:'new'+questions.length,created_at:new Date().toISOString(),author_id:who};questions.unshift(row);return {data:row};}
          if(change){Object.assign(questions.find(q=>q.id===selectId),change);return {data:null}}
          return {data:questions};
        }
        if(table==='swaps')return {data:single?{images:[]}:swaps};
        if(table==='profiles')return {data:single?{email_notifications:false}:users};
        if(table==='career_profiles')return {data:{cv_text:cv(id),updated_at:'2026-12-17'}};
        if(table==='applications'){
          if(insert){
            const row={...insert,id:id+'-application',created_at:'2026-12-17'};
            list[id].push(row);return {data:row};
          }
          return {data:list[id].slice()};
        }
        return {data:single?null:[]};
      }
      return q;
    }
  };
  window.supabase={createClient:()=>client};
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  const findings=[],errors=[];
  try {
    const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin){
        const fn=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(fn.startsWith(site+path.sep)&&fs.existsSync(fn)&&fs.statSync(fn).isFile())return route.fulfill({path:fn});
        return route.fulfill({status:404,body:''});
      }
      if(url.hostname.includes('supabase.co')&&url.pathname.includes('/post-images/'))return route.fulfill({path:path.resolve(site,'icon-192.png')});
      if(url.hostname.includes('supabase.co'))errors.push('Unexpected direct Supabase request');
      return route.fulfill({status:200,contentType:route.request().resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    await context.addInitScript(fakeClient);
    const p=await context.newPage();p.setDefaultTimeout(5000);
    p.on('pageerror',err=>errors.push(err.message));
    p.on('console',msg=>{if(msg.type()==='error'&&!/Failed to load resource/.test(msg.text()))errors.push(msg.text().slice(0,120))});
    let allowConfirm=true;
    p.on('dialog',d=>allowConfirm?d.accept():d.dismiss());
    const act=key=>p.locator('[data-action="'+key+'"]').first();
    const check=async (loc,str)=>{await p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[loc,str]);};
    const filter=kind=>p.locator('[data-action="feed-kind"][data-topic="'+kind+'"]').click();
    const submit=()=>p.locator('#dialog button[type=submit]').click();
    const go=hash=>p.evaluate(h=>location.hash=h,hash);
    const close=()=>p.locator('#dialog button[data-action="cancel"]').click();
    const load=async hash=>{await go(hash);await p.waitForFunction(h=>location.hash===h,hash);await p.waitForTimeout(120)};
    await p.goto(origin+'/#feed');
    await act('share-post').waitFor();
    await check('#app','Share an experience');
    await load('#community');
    for(let i=0;i<4;i++){
      await p.click('[data-hc-mode="'+i+'"]');
      await p.fill('[data-hc-field="0"]','Offer '+i);
      await p.fill('[data-hc-field="1"]','Looking for '+i);
      await p.click('#hc-draft .primary');
      await p.click('[data-hc-continue]');
      assert.equal(await p.inputValue(i===3?'#ask-title':'#s-offer'),'Offer '+i);
      assert.equal(await p.inputValue(i===3?'#ask-body':'#s-want'),'Looking for '+i);
      await close();
    }
    await load('#feed');
    await act('ask').click();await check('#dialogTitle','Ask a question');await close();
    await act('new-swap').click();await check('#dialogTitle','Post a swap listing');await close();
    await filter('share');assert.equal(await p.locator('.feed-card').count(),0);
    await filter('question');assert.equal(await p.locator('.feed-card').count(),1);
    await act('share-post').click();await check('#dialogTitle','Share an experience');await check('#dialog','[Share]');
    assert.equal(await p.locator('#ask-title').getAttribute('maxlength'),'112');
    await p.locator('#ask-title').fill('My first interview');
    await p.locator('#ask-body').fill('An example with <b>markup</b> and a quoted phrase.');
    await p.locator('#ask-topic').selectOption('Interviews');
    await p.locator('#ask-photo').setInputFiles(path.resolve(site,'icon-192.png'));
    await p.locator('#ask-preview img').waitFor();await submit();
    await check('#app h1','My first interview');
    assert.equal(await p.locator('#app h1').innerText(),'My first interview');
    assert.equal(await p.locator('#app .q-image').count(),1);
    assert.equal(await p.locator('#app .summary b').count(),0);
    assert.equal(await p.locator('#app .hc-context[href="#studio"]').count(),1);
    assert((await p.evaluate(()=>qa.image))>0);
    assert.equal(await p.evaluate(()=>db.questions[0].title),'[Share] My first interview');
    assert.equal(await p.locator('[data-action="comment"]').count(),1);
    await act('answer').click();await check('#dialogTitle','Share your take');await close();
    await act('edit-question').click();
    assert.equal(await p.locator('#ask-title').inputValue(),'My first interview');
    await p.locator('#ask-title').fill('How I found a co-founder');
    await submit();await check('#app h1','How I found a co-founder');
    assert.equal(await p.evaluate(()=>db.questions[0].title),'[Share] How I found a co-founder');
    assert.equal(await p.locator('#app .hc-context[href="#founder"]').count(),1);
    await load('#feed');await filter('all');
    assert.equal(await p.locator('.feed-card').count(),4);
    await filter('share');assert.equal(await p.locator('.feed-card').count(),1);
    await check('#app .feed-kind','Member story');assert.equal(await p.locator('.feed-card img').count(),1);
    await p.selectOption('#langSelect','zh');await check('#app','分享经验');await check('#app .feed-kind','经验分享');
    await act('share-post').click();await check('#dialogTitle','分享经验');await check('#dialog','保存时标题');
    await p.locator('#ask-title').fill('第一次面试');await p.locator('#ask-body').fill('提前准备了三个项目案例。');await submit();
    await check('#app h1','第一次面试');await check('#app','分享你的看法');
    await load('#questions');assert((await p.locator('#app').innerText()).includes('Share your interview experience?'));
    assert(!(await p.locator('#app').innerText()).includes('第一次面试'));
    await load('#feed');await filter('question');assert.equal(await p.locator('.feed-card').count(),1);
    await act('ask').click();await p.locator('#ask-title').fill('[Share] fake story');await p.locator('#ask-body').fill('Check reserved marker');await submit();
    await check('#dialog','请去掉标题');await p.locator('#ask-title').fill('怎么练习面试？');await submit();await check('#app h1','怎么练习面试？');
    assert.equal(await p.evaluate(()=>db.questions[0].title),'怎么练习面试？');
    await load('#swap-one');assert.equal(await p.locator('#app .hc-context[href="#founder"]').count(),1);
    await load('#swap-two');assert.equal(await p.locator('#app .hc-context').count(),0);
    await load('#membership');
    assert.equal(await p.locator('[data-action="buy-plan"]').count(),0);
    await p.evaluate(()=>{db.profiles.get(me.id).is_admin=true;render()});
    await p.locator('.ht-sandbox summary').click();
    assert.equal(await p.locator('[data-action="buy-plan"]').count(),4);
    await act('buy-plan').click();
    await check('#notice','未获取有效的 Stripe 测试链接');
    assert.equal(await p.evaluate(()=>qa.calls.filter(c=>c.key==='billing').length),1);
    assert.equal(p.url(),origin+'/#membership');
    await p.evaluate(()=>{db.profiles.get(me.id).is_admin=false;render()});
    await load('#feed');await p.evaluate(()=>qa.auth(null));await p.waitForFunction(()=>me===null);
    await act('share-post').click();await p.locator('#dialog #email').waitFor();await p.fill('#dialog #email','qa@example.test');await p.fill('#dialog #password','mock-account');await submit();
    await check('#dialogTitle','分享经验');
    assert.deepEqual(errors,[]);console.log('PASS chromium guest login resume, EN/ZH composer, jpg upload mock, edit, reserved title, filter, answers, comments, question isolation, studio/founder CTAs.');
  } catch(err){console.error('Browser errors',errors);throw err} finally {await browser.close()}
})().catch(e=>{console.error(e.stack?.slice(0,990));process.exitCode=1});
