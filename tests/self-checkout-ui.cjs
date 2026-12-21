// Offline browser tests. Both the Checkout SDK and the server are fixtures.
// Run with Playwright and Chromium: node tests/self-checkout-ui.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'),path = require('node:path');
const {chromium} = require('playwright');
const read = name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8');
const index=read('index.html');
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${(index.match(/<style[^>]*>[\s\S]*?<\/style>/gi)||[]).join('\n')}
<style>${read('self-checkout.css')}</style>
<div class="bg-orb"><div></div></div><div class="bg-orb two"><div></div></div>
<div class="wrap"><main id="app"><section class="home ht-pricing">
  <div id="ht-self-checkout" data-no-translate></div>
  <div id="ht-proposed-plans">Proposals</div>
</section></main></div>`;
function environment(language){
  window.lang=language;
  window.me=null;
  window.accountEpoch=0;
  window.route=()=>({path:location.hash.slice(1).split('?')[0],params:new URLSearchParams(location.hash.split('?')[1])});
  window.esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  window.isAdmin=()=>qa.admin;
  window.tell=msg=>{qa.message=msg;};
  window.afterMembershipRender=async()=>{qa.allowances++;};
  window.confirm=()=>qa.confirm;
  const features={en:['Practice based on your own job advert','See your usage in your account'],zh:['按岗位要求准备面试','在账号中查看使用额度']};
  const qa=window.qa={calls:[],mode:'off',admin:false,checked:0,allowances:0,mounted:0,destroyed:0,
    sid:'cs_live_mockSessionA',plans:[
      {id:'pro_30d',tier:'pro',mode:'payment',amount:1999,days:30,features},
      {id:'pro_monthly',tier:'pro',mode:'subscription',amount:1999,interval:'month',intervalCount:1,features}
    ]};
  window.sb={functions:{async invoke(name,{body}){
    if(name!=='self-checkout')throw Error('Wrong endpoint');
    const {action}=body;
    qa.calls.push(body);
    if(qa.wait===action)await new Promise(resolve=>qa.resolve=resolve);
    if(qa.fail===action)return {error:{context:{json:async()=>({error:'unavailable'})}}};
    if(action==='catalog')return {data:{ok:true,mode:qa.mode,active:qa.active,plans:qa.setup?[]:qa.plans,
      bank:qa.bank,setup:qa.setup,blocked:qa.blocked,sandboxSetup:qa.sandbox,
      portal:qa.portal,pendingSessionId:qa.pending,pendingPlan:'pro_30d',activeUntil:qa.active?'2030-07-25T17:30:00Z':null}};
    if(action==='provision'){qa.setup=false;return {data:{ok:true}};}
    if(action==='status'){
      qa.checked++;
      if(qa.status==='active')qa.active=true;
      return {data:{ok:true,status:qa.status,plan:'pro_30d'}};
    }
    if(action==='expire'){qa.pending=null;return {data:{ok:true}};}
    if(action==='portal')return {data:{ok:true,url:qa.portalUrl}};
    if(action!=='start')throw Error('Unexpected action');
    if(qa.busy)return {data:{ok:false,error:'busy',sessionId:qa.sid}};
    const data={ok:true,mode:qa.mode,sessionId:qa.sid};
    return {data:qa.url?{...data,url:qa.url}:{...data,publishableKey:'pk_'+qa.mode+'_example',clientSecret:qa.sid+'_secret_example'}};
  }}};
}
function fakeStripe(){
  window.Stripe=(pk,{locale})=>{
    if(locale!==(lang==='zh'?'zh':'en-GB')||pk!=='pk_'+qa.mode+'_example')throw Error('Invalid SDK options');
    async function initialise({fetchClientSecret,onComplete}){
      const secret=await fetchClientSecret();
      if(secret!==qa.sid+'_secret_example')throw Error('Invalid checkout');
      if(qa.wait==='sdk')await new Promise(resolve=>qa.resolve=resolve);
      qa.complete=onComplete;
      return {
        mount(node){
          const frame=document.createElement('iframe');
          frame.title='Synthetic Checkout';
          frame.width='100%';
          node.append(frame);
          qa.mounted++;
        },
        destroy(){qa.destroyed++;}
      };
    }
    return qa.oldSDK?{initEmbeddedCheckout:initialise}:{createEmbeddedCheckoutPage:initialise};
  };
}
async function run(browser,width,language){
  const context=await browser.newContext({viewport:{width,height:870},serviceWorkers:'block'});
  const page=await context.newPage(),errors=[],redirects=[];
  let loads=0;
  page.setDefaultTimeout(5000);
  page.on('pageerror',err=>errors.push(err.message));
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin==='https://unit.test')return route.fulfill({contentType:'text/html',body:html});
    if(url.href==='https://js.stripe.com/endive/stripe.js'){
      loads++;
      return route.fulfill({contentType:'application/javascript',body:`(${fakeStripe.toString()})()`});
    }
    if(route.request().isNavigationRequest()){
      redirects.push(url.origin+url.pathname);
      return route.fulfill({contentType:'text/html',body:'Hosted fixture'});
    }
    errors.push(url.origin);
    return route.abort();
  });
  const root=page.locator('#ht-self-checkout');
  const action=a=>page.locator('[data-sc="'+a+'"]');
  const state=k=>root.locator('[data-sc-state="'+k+'"]').waitFor();
  const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow: '+width);
  const count=kind=>page.evaluate(k=>qa.calls.filter(x=>x.action===k).length,kind);
  const mount=()=>page.evaluate(()=>HTCheckout.mount());
  const set=opts=>page.evaluate(o=>Object.assign(qa,o)&&true,opts);
  const init=async()=>{
    await page.goto('https://unit.test/#membership');
    await page.evaluate(environment,language);
    await page.addScriptTag({content:read('self-checkout.js')});
    await page.evaluate(()=>{me={id:'abc'};});
  };
  try{
    await init();
    await page.evaluate(()=>{me=null;});
    await mount();
    assert.equal(await count('catalog'),0);
    await page.evaluate(()=>{me={id:'abc'};accountEpoch++;});
    await mount();
    assert.equal(await root.innerHTML(),'');
    await set({mode:'test'});await mount();
    assert.equal(await root.innerHTML(),'');
    await set({admin:true,sandbox:true});await mount();
    assert(await root.locator('.sc-test').isVisible());
    assert(await root.locator('.sc-test small').isVisible());
    assert.equal(await action('provision').count(),0);
    await set({admin:false,setup:true,mode:'live'});await mount();
    assert.equal(await action('provision').count(),0);
    await set({admin:true});await mount();await state('setup');await fits();
    assert.equal(await count('provision'),0,'Opening the page must not enable live payments');
    await action('provision').click();
    assert.equal(await count('provision'),0,'Dismissing confirmation must not change Stripe');
    await set({confirm:true,fail:'provision'});await action('provision').click();
    await root.locator('[role=alert]').waitFor();
    assert.equal(await count('provision'),1);
    assert.equal(await action('start').count(),0);
    await set({fail:null});await action('reload').click();await state('setup');
    await action('provision').evaluate(b=>{b.click();b.click();});
    await state('plans');
    assert.equal(await count('provision'),2,'Exactly one request per confirmed setup attempt');
    assert.equal(await count('start'),0);
    await set({admin:false,blocked:true,portal:true,confirm:false});await mount();await state('blocked');
    assert.equal(await action('start').count(),0);
    await action('portal').waitFor();
    await set({pending:'cs_live_mockSessionA',status:'pending'});await mount();await state('pending');
    await set({pending:null,status:'expired'});await action('check').click();await state('expired');
    await set({blocked:false,portal:false});
    await set({admin:false,mode:'live',oldSDK:language==='zh'});await mount();await state('plans');
    assert.equal(loads,0);
    assert(await page.locator('#ht-proposed-plans').isHidden());
    assert((await root.innerText()).includes('£19.99'));
    assert(!(await root.innerText()).includes('Pay by Bank'));
    await set({bank:true});await mount();await state('plans');
    assert((await root.innerText()).includes('Pay by Bank'));
    await fits();
    await action('subscription').click();
    assert(!(await root.innerText()).includes('Pay by Bank'));
    assert.equal(await action('start').getAttribute('data-plan'),'pro_monthly');
    await set({status:'pending'});
    await action('start').evaluate(b=>{b.click();b.click();});
    await page.locator('#ht-payment-stage iframe').waitFor();
    assert.equal(loads,1);
    assert.equal(await count('start'),1);
    assert.equal(await page.locator('input').count(),0);
    assert.equal(await page.evaluate(()=>qa.calls.find(c=>c.action==='start').plan),'pro_monthly');
    await fits();
    await page.evaluate(async()=>{
      const app=document.querySelector('#app');
      app.innerHTML=app.innerHTML;
      await HTCheckout.mount();
    });
    assert.equal(await page.locator('#ht-payment-stage iframe').count(),1);
    await page.evaluate(()=>qa.complete());
    await state('pending');
    assert.equal(await page.evaluate(()=>qa.allowances),0);
    assert.equal(await page.locator('#ht-payment-stage').count(),0);
    assert.equal(await action('start').count(),0);
    assert(!await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,location.href,document.body.innerText]).includes('_secret_')));
    await mount();await state('pending');
    assert.equal(await count('start'),1);
    await set({status:'active',portal:true});
    await action('check').click();await state('active');
    await action('portal').waitFor();
    assert((await root.innerText()).includes('2030'));
    assert.equal(await page.evaluate(()=>qa.allowances),1);
    await set({portalUrl:'https://billing.stripe.com.example.test/p/session/bad'});
    await action('portal').click();
    await page.waitForFunction(()=>!!qa.message);
    assert.equal(redirects.length,0);
    await fits();
    await set({active:false,portal:false,status:'open',pending:'cs_live_mockSessionA'});await mount();await state('open');
    await action('expire').click();
    assert.equal(await count('expire'),0);
    await set({confirm:true});await action('expire').click();await state('plans');
    assert.equal(await count('expire'),1);
    await set({busy:true});await action('start').click();await state('open');
    await set({busy:false});await action('resume').click();
    await page.locator('#ht-payment-stage iframe').waitFor();
    await action('back').click();await state('open');
    await set({status:'failed'});
    await mount();await state('failed');
    await action('reload').click();await state('plans');
    await page.evaluate(()=>{history.replaceState(null,'','#membership?checkout='+qa.sid);qa.status='expired';});
    await mount();await state('expired');
    assert.equal(new URL(page.url()).hash,'#membership');
    assert.equal(await page.evaluate(()=>qa.allowances),1);
    await page.evaluate(()=>{
      history.replaceState(null,'','#membership?checkout=cs_live_unknownCheckout');
      qa.fail='status';
    });
    await mount();await state('unverified');
    assert(!await page.evaluate(()=>JSON.stringify(sessionStorage).includes('unknownCheckout')));
    await action('account').click();await state('plans');
    await set({fail:'status',pending:'cs_live_mockSessionA'});
    await mount();await state('unverified');
    assert.equal(await action('start').count(),0);
    await set({fail:null,pending:null});await action('check').click();await state('expired');
    await action('reload').click();await state('plans');
    await set({wait:'start'});await action('start').click();
    await page.waitForFunction(()=>!!qa.resolve);
    await page.evaluate(()=>{HTCheckout.reset();accountEpoch++;me={id:'other'};qa.resolve();qa.wait='';});
    await mount();await state('plans');
    assert.equal(await page.locator('#ht-payment-stage').count(),0);
    assert.equal(await page.evaluate(()=>qa.mounted),2);
    await page.evaluate(()=>{qa.resolve=null;qa.wait='sdk';});
    await action('start').click();await page.waitForFunction(()=>!!qa.resolve);
    await page.evaluate(()=>{HTCheckout.reset();accountEpoch++;me={id:'abc'};qa.resolve();qa.wait='';});
    await page.waitForFunction(()=>qa.destroyed===3);
    await mount();await state('plans');
    assert.equal(await root.locator('iframe').count(),0);
    for(const url of ['https://user@checkout.stripe.com/c/pay/cs_live_mockSessionA',
      'https://checkout.stripe.com/c/pay/cs_live_anotherSession','http://checkout.stripe.com/c/pay/cs_live_mockSessionA',
      'https://checkout.stripe.com.evil.test/c/pay/cs_live_mockSessionA']){
      await set({url});await action('start').click();await state('unavailable');
      assert.equal(redirects.length,0);
      await action('reload').click();await state('plans');
    }
    const target='https://checkout.stripe.com/'+(language==='zh'?'g':'c')+'/pay/cs_live_mockSessionA';
    await set({url:target+'#signed'});await action('start').click();
    await page.waitForURL(target+'#signed');
    assert.deepEqual(redirects,[target]);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,language,'admin setup, blocked accounts, plans, checkout, recovery, pending/paid, portal, retries, cancellation, account isolation, safe redirects');
  }finally{await context.close();}
}
// The real application shell must retain a Stripe return until the member has
// signed in. No third-party requests are allowed out of this browser context.
async function integration(browser,width,language){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
  const origin='https://hertech.test',errors=[],redirects=[];
  const base=path.resolve(__dirname,'..');
  await context.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin===origin){
      const file=path.resolve(base,'.'+(u.pathname==='/'?'/index.html':u.pathname));
      if(file.startsWith(base+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});
      return r.fulfill({status:404,body:''});
    }
    if(req.isNavigationRequest()){
      redirects.push(u.href);
      return r.fulfill({contentType:'text/html',body:'Hosted fixture'});
    }
    if(u.hostname.includes('supabase.co')||u.hostname.includes('stripe.com'))errors.push(u.origin);
    return r.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
  });
  await context.addInitScript(language=>{
    localStorage.setItem('hertech-lang',language);
    const member={id:'alice',name:'Offline user',email:'member@example.test',email_confirmed_at:'2024-01-01',created_at:'2024-01-01'};
    localStorage.setItem('hertech-welcome-'+member.id,'1');
    let onAuth,paid=false;
    window.actions=[];
    window.takeRole=login=>onAuth(login?'SIGNED_IN':'SIGNED_OUT',login?{user:member}:null);
    window.supabase={createClient:()=>({
      auth:{async getSession(){return {data:{session:null}}},onAuthStateChange(fn){onAuth=fn}},
      channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
      functions:{async invoke(name,{body}){
        actions.push([name,body.action,body.sessionId]);
        if(body.action==='portal')return {data:{ok:true,url:window.portalTarget}};
        if(body.action==='catalog')return {data:{ok:true,mode:'live',plans:[],active:paid,portal:true,activeUntil:paid?'2030-07-25T17:30:00Z':null}};
        if(body.action==='status'&&body.sessionId==='cs_live_mockReturn'){
          paid=true;return {data:{ok:true,status:'active',portal:true}};
        }
        return {error:true};
      }},
      async rpc(name){
        if(name==='cv_allowance'){
          const data={fast_limit:paid?50:3,deep_limit:paid?40:1,fast_used:0,deep_used:0,fast_days:paid?1:30,deep_days:30,has_billing:true};
          if(!paid)await new Promise(resolve=>{window.releaseOldUsage=resolve});
          return {data};
        }
        return {data:[]};
      },
      from(table){
        return {select(){return this},order(){return this},eq(){return this},neq(){return this},gt(){return this},limit(){return this},
          async maybeSingle(){return {data:table==='profiles'?{email_notifications:false}:null}},
          then(ok,err){return Promise.resolve({data:table==='profiles'?[member]:[]}).then(ok,err)}};
      }
    })};
  },language);
  const p=await context.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));
  try{
    for(const selector of ['[data-sc="portal"]','[data-action="billing-portal"]']){
      await p.goto(origin+'/#membership?checkout=cs_live_mockReturn');
      await p.waitForFunction(()=>db.loaded&&document.getElementById('ht-self-checkout'));
      assert.deepEqual(await p.evaluate(()=>actions),[]);
      assert(!/£(9|14)\.99/.test(await p.locator('#app').innerText()));
      await p.evaluate(()=>takeRole(true));
      await p.waitForSelector('[data-sc-state="active"]');
      await p.waitForFunction(()=>document.getElementById('memberStatus').innerText.includes('/ 50'));
      await p.evaluate(()=>window.releaseOldUsage());
      assert((await p.locator('#memberStatus').innerText()).includes('/ 50'));
      assert.equal(new URL(p.url()).hash,'#membership');
      assert.deepEqual(await p.evaluate(()=>actions.filter(a=>a[1]==='status')),[['self-checkout','status','cs_live_mockReturn']]);
      assert.equal(await p.locator('#ht-bank-member').count(),1);
      assert.equal(await p.locator('[data-sc="start"]').count(),0);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
      for(const target of ['https://billing.stripe.com/p/session?secret=','https://name@billing.stripe.com/p/session?secret=mock']){
        await p.evaluate(url=>{window.portalTarget=url},target);
        await p.click(selector);
        assert.equal(new URL(p.url()).origin,origin);
      }
      const target='https://billing.stripe.com/p/session'+(language==='zh'?'/mock':'?secret=mock');
      await p.evaluate(url=>{window.portalTarget=url},target);
      await p.click(selector);
      await p.waitForURL(target);
      assert.equal(redirects.pop(),target);
      assert.equal(redirects.length,0);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',width,language,'full app guest return, sign-in, allowance refresh, portal validation and legacy links');
  }finally{await context.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    await integration(browser,1280,'en');
    await integration(browser,320,'zh');
    for(const width of [1280,320])for(const language of ['en','zh'])await run(browser,width,language);
  }
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
