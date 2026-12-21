// Run node tests/transfer-member-ui.cjs with Playwright and Chromium available.
// All account details, authenticated sessions, RPCs and clipboard writes are synthetic.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const style = (read('index.html').match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('\n');
const html = '<!doctype html><meta charset="utf-8">' + style +
  '<style>' + read('transfer-member.css') + '</style>' +
  '<main class="wrap ht-pricing"><div id="ht-bank-member" data-no-translate></div></main>';

function mock(language) {
  window.lang = language;
  window.me = null;
  window.accountEpoch = 0;
  window.route = () => ({path:location.hash.slice(1)});
  window.esc = value => {
    const node = document.createElement('span');
    node.textContent = String(value);
    return node.innerHTML.replaceAll('"','&quot;').replaceAll("'","&#39;");
  };
  const row = {
    id:'00000000-0000-4000-8000-000000000001', reference:'HT001122334455',
    plan:'Membership <img src=x> & support', amount_pence:1234, status:'open',
    starts_on:'2099-01-04', ends_on:'2099-02-03', created_at:'2099-01-02'
  };
  const fixture = window.fixture = {
    row, rows:[], calls:[], clipboard:[], consent:false,
    details:{holder:'Mock <b>Member</b>',sort_code:'000000',account_number:'00000000',
      account_type:'personal',amount_pence:row.amount_pence,reference:row.reference}
  };
  Object.defineProperty(navigator,'clipboard',{value:{
    async writeText(value){ fixture.clipboard.push(value); }
  }});
  window.confirm = msg => { fixture.prompt = msg; return fixture.consent; };
  window.sb = {async rpc(name,params){
    fixture.calls.push([name,params]);
    if(name===fixture.hold) await new Promise(resolve=>fixture.release=resolve);
    if(name===fixture.error) return {error:{code:'42501',message:'Private error payload'}};
    if(name==='ht_my_transfers') return {data:structuredClone(fixture.rows)};
    if(params?.p_id !== row.id) throw Error('Expected the open transfer ID');
    if(name==='ht_transfer_details') return {data:structuredClone(fixture.details)};
    if(name==='ht_mark_transfer_sent'){
      row.status='sent';
      return {data:null};
    }
    throw Error('Unexpected RPC');
  }};
}

async function exercise(browser,width,language) {
  const ctx = await browser.newContext({viewport:{width,height:850},serviceWorkers:'block'});
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', error => errors.push(error.message));
  p.setDefaultTimeout(5000);
  await ctx.route('**/*',r => r.request().resourceType()==='document'
    ? r.fulfill({contentType:'text/html',body:html}) : r.abort());
  try {
    await p.goto('https://member.test/#membership');
    await p.evaluate(mock,language);
    await p.addScriptTag({content:read('transfer-member.js')});
    const root = p.locator('#ht-bank-member');
    const action = name => root.locator('[data-ht-transfer="'+name+'"]');
    const fields = root.locator('.htb-details bdi');
    const mount = () => p.evaluate(()=>HTTransfers.mount());
    const blank = async() => assert.equal(await root.innerHTML(),'');
    const fits = async() => assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await mount(); await blank();
    assert.equal(await p.evaluate(()=>fixture.calls.length),0);
    await p.evaluate(()=>{ me={id:'alpha'}; accountEpoch++; });
    await mount(); await blank();
    await p.evaluate(()=>{
      fixture.rows=[fixture.row,...['paid','cancelled'].map((status,i)=>({
        ...fixture.row,id:'closed-'+i,status,reference:'HTAAAAAAAAAAA'+i
      }))];
    });
    await mount();
    assert.equal(await action('details').count(),1);
    assert.equal(await action('sent').count(),1);
    assert.equal(await fields.count(),0);
    assert(await p.evaluate(()=>fixture.calls.every(([n])=>n==='ht_my_transfers')));
    await action('details').click();
    await fields.first().waitFor();
    await fits();
    assert.equal(await root.locator('img,.htb-details b').count(),0);
    const detail = await root.locator('.htb-details').textContent();
    assert(detail.includes(language==='zh'?'个人收款账户':'personal payee'));
    assert(detail.includes(language==='zh'?'名称不匹配':'name does not match'));
    assert(detail.includes('00-00-00') && detail.includes('£12.34'));
    for(const button of await action('copy').all()) await button.click();
    assert.deepEqual(await p.evaluate(()=>fixture.clipboard),
      ['Mock <b>Member</b>','000000','00000000','12.34','HT001122334455']);
    await action('details').click();
    assert.equal(await fields.count(),0);
    await p.evaluate(()=>fixture.details.amount_pence++);
    await action('details').click();
    await root.locator('[role=status]:not(:empty)').waitFor();
    assert.equal(await fields.count(),0,'Mismatched amount exposed bank details');
    await p.evaluate(()=>{fixture.details.amount_pence--;fixture.error='ht_transfer_details';});
    await action('details').click();
    await root.locator('[role=status]:not(:empty)').waitFor();
    assert.equal(await fields.count(),0,'A withdrawn request must not show bank details');
    assert(!(await root.textContent()).includes('Private error payload'));
    await p.evaluate(()=>{ fixture.error=''; fixture.hold='ht_transfer_details'; });
    await action('details').click();
    await p.waitForFunction(()=>!!fixture.release);
    await p.evaluate(()=>{
      accountEpoch++; me={id:'beta'}; fixture.rows=[]; fixture.hold=''; fixture.release();
    });
    assert.equal(await fields.count(),0,'Late response exposed the previous member’s details');
    await mount(); await blank();
    await p.evaluate(()=>{ accountEpoch++;me={id:'alpha'};fixture.rows=[fixture.row]; });
    await mount();
    await action('details').click(); await fields.first().waitFor();
    await p.evaluate(()=>{
      Object.defineProperty(document,'hidden',{value:true,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await blank();
    await p.evaluate(()=>{ delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await action('details').waitFor();
    assert.equal(await fields.count(),0);
    await action('details').click(); await fields.first().waitFor();
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})));
    await blank();
    await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
    await action('details').waitFor();
    assert.equal(await fields.count(),0);
    await action('sent').click();
    assert(await p.evaluate(()=>fixture.prompt.includes(fixture.row.reference)&&fixture.prompt.includes('£12.34')));
    assert.equal(await p.evaluate(()=>fixture.calls.some(([n])=>n==='ht_mark_transfer_sent')),false);
    await p.evaluate(()=>{fixture.consent=true;fixture.error='ht_mark_transfer_sent';});
    await action('sent').click();
    await root.locator('[role=alert]').waitFor();
    assert.equal(await fields.count(),0);
    assert.equal(await action('sent').count(),0);
    await p.evaluate(()=>fixture.error='');
    await action('refresh').click();
    await action('sent').click();
    await root.locator('[data-state=sent]').waitFor();
    assert.equal(await action('details').count()+await action('sent').count(),0);
    assert.deepEqual(await p.evaluate(()=>fixture.calls.slice(-2).map(([n])=>n)),['ht_mark_transfer_sent','ht_my_transfers']);
    assert(await p.evaluate(()=>!localStorage.length&&!sessionStorage.length));
    await p.evaluate(()=>{location.hash='#home';});
    await root.locator('article').waitFor({state:'detached'});
    await blank();
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'guest, disclosure, copy, payment checks, account switch, visibility, bfcache and confirmation');
  } finally { await ctx.close(); }
}
(async()=>{
  const browser = await chromium.launch({headless:true,args:['--disable-background-networking']});
  try {
    for(const width of [1280,320]) for(const language of ['en','zh']) await exercise(browser,width,language);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
