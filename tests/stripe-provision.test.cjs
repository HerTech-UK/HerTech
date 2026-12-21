'use strict';
// Synthetic Stripe v1 responses. No account, API credentials, or network access.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {provision}=require('../supabase/functions/_shared/stripe-provision.ts');

const receiver='https://lpnfipdrxmdolqlsvkos.supabase.co/functions/v1/checkout-events';
const prices='/v1/prices', hooks='/v1/webhook_endpoints', portals='/v1/billing_portal/configurations',
  domains='/v1/payment_method_domains', configs='/v1/payment_method_configurations';
const version='2026-12-16.endive';
function fixture(live=true,embedded=true){
  const account={object:'account',id:'acct_Example',country:'GB',charges_enabled:live,payouts_enabled:live,
    capabilities:{card_payments:live?'active':'inactive',pay_by_bank_payments:'active'}};
  const config={livemode:live,id:'pmc_example',active:true,is_default:true,application:null,parent:null,
    pay_by_bank:{available:true,display_preference:{value:'on'}}};
  const rows={[prices]:[],[portals]:[],[hooks]:[],[domains]:[],[configs]:[config]};
  const gets=[],posts=[],receipts=new Map();
  const opts={url:receiver,live,embedded,async get(url){
    gets.push(url);
    if(url==='/v1/account') return account;
    const [path,query]=url.split('?');
    const args=new URLSearchParams(query);
    assert.equal(args.get('limit'),'100');
    if(path===prices){
      assert.equal(args.get('expand[0]'),'data.product');
      assert.equal(args.get('lookup_keys[0]'),'hertech_uk_pro_gbp_1999_30days_v1');
      assert.equal(args.get('lookup_keys[1]'),'hertech_uk_pro_gbp_1999_monthly_v1');
    }
    if(path===domains) assert.equal(args.get('domain_name'),'hertech.uk');
    assert.ok(rows[path],path);
    return {object:'list',data:structuredClone(rows[path]),has_more:false};
  },async post(path,fields,key){
    posts.push({path,fields,key});
    assert.ok(key.length<=255);
    if(receipts.has(key)){
      const original=receipts.get(key);
      assert.equal(original.path,path);
      assert.deepEqual(original.fields,fields,'idempotency parameters must remain stable');
      return structuredClone(original.response);
    }
    const metadata={hertech_owner:fields['metadata[hertech_owner]']};
    let row={livemode:live,metadata};
    switch(path){
      case prices: {
        const month=fields['recurring[interval]'];
        assert.equal(fields['expand[0]'],'product');
        assert.ok(fields['product_data[name]'].includes(month?'monthly':'30 days'));
        Object.assign(row,{object:'price',id:month?'price_month':'price_once',active:true,
          product:{object:'product',active:true,livemode:live,
            metadata:{hertech_owner:fields['product_data[metadata][hertech_owner]']}},
          lookup_key:fields.lookup_key,currency:fields.currency,unit_amount:Number(fields.unit_amount),
          billing_scheme:'per_unit',type:month?'recurring':'one_time',recurring:month?{
            interval:month,interval_count:Number(fields['recurring[interval_count]']),usage_type:fields['recurring[usage_type]']
          }:null});
        break;
      }
      case portals: {
        const features={};
        for(const name of ['invoice_history','subscription_cancel','payment_method_update','customer_update','subscription_update']){
          features[name]={enabled:fields['features['+name+'][enabled]']==='true'};
        }
        features.subscription_cancel.mode=fields['features[subscription_cancel][mode]'];
        Object.assign(row,{object:'billing_portal.configuration',id:'bpc_pro',active:true,
          default_return_url:fields.default_return_url,features});
        break;
      }
      case domains:
        assert.deepEqual(fields,{domain_name:'hertech.uk'});
        Object.assign(row,{object:'payment_method_domain',id:'pmd_site',enabled:true,domain_name:fields.domain_name});
        break;
      case hooks:
        assert.equal(fields.connect,'false');
        Object.assign(row,{object:'webhook_endpoint',id:'we_checkout',url:fields.url,api_version:fields.api_version,
          status:'enabled',created:Math.floor(Date.now()/1000),enabled_events:
            Object.entries(fields).filter(([key])=>key.startsWith('enabled_events[')).map(([,name])=>name)});
        break;
      default:assert.fail('Unexpected write to '+path);
    }
    rows[path].push(row);
    const response=structuredClone(row);
    if(path===hooks) response.secret='whsec_'+'fixture_response';
    receipts.set(key,{path,fields:structuredClone(fields),response});
    return structuredClone(response);
  }};
  return {account,config,opts,gets,posts,rows};
}

test('provisions two GBP offers, self-service portal, domain and all supported Endive snapshot events',async()=>{
  const f=fixture();
  const result=await provision(f.opts);
  assert.deepEqual(result,{accountId:f.account.id,oncePrice:'price_once',monthlyPrice:'price_month',portalId:'bpc_pro',
    hookId:'we_checkout',signingSecret:'whsec_'+'fixture_response',domain:true,bank:true});
  assert.deepEqual(f.posts.map(p=>p.path),[prices,prices,portals,domains,hooks]);
  assert.equal(new Set(f.posts.map(p=>p.key)).size,f.posts.length);
  const [pass,subscription]=f.rows[prices];
  for(const row of [pass,subscription]){
    assert.equal(row.currency,'gbp');
    assert.equal(row.unit_amount,1999);
    assert.ok(row.metadata.hertech_owner);
  }
  assert.equal(pass.recurring,null);
  assert.equal(subscription.recurring.interval,'month');
  const {features}=f.rows[portals][0];
  assert.equal(features.subscription_cancel.mode,'at_period_end');
  assert.equal(features.invoice_history.enabled,true);
  assert.equal(features.payment_method_update.enabled,true);
  const hook=f.rows[hooks][0];
  assert.equal(hook.api_version,version);
  assert.equal(hook.url,receiver);
  const source=fs.readFileSync(require.resolve('../supabase/functions/_shared/stripe-events.ts'),'utf8');
  const handled=[...source.matchAll(/case '([a-z_.]+)':/g)].map(m=>m[1]);
  assert.deepEqual([...hook.enabled_events].sort(),handled.sort());
  assert.doesNotMatch(JSON.stringify(f.posts),/payment_method_types|transfer_lookup_key/);
});

test('reuses owned resources and replays only the last request if the first webhook response was lost',async()=>{
  const f=fixture();
  const post=f.opts.post;
  f.opts.post=async(...args)=>{
    const response=await post(...args);
    if(args[0]===hooks)throw Error('connection_lost');
    return response;
  };
  await assert.rejects(provision(f.opts),/connection_lost/);
  f.opts.post=post;
  const again=await provision(f.opts);
  assert.ok(again.signingSecret.startsWith('whsec_'));
  assert.deepEqual(f.posts.at(-1),f.posts.at(-2));
  assert.equal(f.posts.length,6);
  assert.equal(f.rows[hooks].length,1);
  assert.deepEqual(await provision({...f.opts,embedded:false}),{...again,domain:false});
});

test('live UK readiness is mandatory, sandbox accepts incomplete onboarding and keeps separate keys',async()=>{
  for(const change of [{charges_enabled:false},{payouts_enabled:false},{country:'US'},{capabilities:{card_payments:'pending'}}]){
    const f=fixture();
    Object.assign(f.account,change);
    await assert.rejects(provision(f.opts),/uk_account_required|account_not_ready/);
    assert.equal(f.posts.length,0);
  }
  const prod=fixture(),sandbox=fixture(false,false);
  await provision(prod.opts);
  const result=await provision(sandbox.opts);
  assert.equal(result.domain,false);
  assert.equal(sandbox.gets.some(s=>s.startsWith(domains)),false);
  assert.ok(prod.posts.every(p=>!sandbox.posts.some(s=>s.key===p.key)));
  sandbox.account.country='US';
  await assert.rejects(provision(sandbox.opts),/uk_account_required/);
});

test('bank capability, availability and default display settings are all required, without affecting cards',async()=>{
  for(const change of [
    f=>{f.account.capabilities.pay_by_bank_payments='pending';},
    f=>{f.config.pay_by_bank.available=false;},
    f=>{f.config.pay_by_bank.display_preference.value='off';},
    f=>{f.config.is_default=false;},
    f=>{f.config.parent='pmc_external';},
    f=>{const get=f.opts.get;f.opts.get=async path=>{if(path.startsWith(configs))throw Error('forbidden');return get(path);};},
  ]){
    const f=fixture();
    change(f);
    const result=await provision(f.opts);
    assert.equal(result.bank,false);
    assert.equal(result.oncePrice,'price_once');
  }
});

test('rejects unapproved endpoints before any requests and fails closed on bad pages or wrong modes',async()=>{
  for(const url of [receiver+'/',receiver+'?site=other',receiver.replace('https','http'),'https://example.org/']){
    const f=fixture();
    await assert.rejects(provision({...f.opts,url}),/invalid_setup_target/);
    assert.equal(f.gets.length,0);
  }
  const f=fixture();
  f.rows[portals].push({livemode:false});
  await assert.rejects(provision(f.opts),/stripe_mode_mismatch/);
  const get=f.opts.get;
  f.opts.get=async path=>path.startsWith(prices)?{data:[]}:get(path);
  await assert.rejects(provision(f.opts),/invalid_stripe_list/);
  assert.equal(f.posts.length,0);
});

test('never overwrites foreign, unsafe or stale resources or creates another destination on conflict',async()=>{
  for(const [mutate,failure] of [
    [rows=>{rows[prices][0].metadata=null;},/price_conflict/],
    [rows=>{rows[prices][1].unit_amount=1;},/price_conflict/],
    [rows=>{rows[prices][1].unit_amount_decimal='1999.01';},/price_conflict/],
    [rows=>{rows[prices][1].recurring.interval='year';},/price_conflict/],
    [rows=>{rows[prices][1].product.active=false;},/price_conflict/],
    [rows=>{rows[portals][0].features.subscription_cancel.mode='immediately';},/portal_conflict/],
    [rows=>{rows[hooks][0].metadata=null;},/webhook_conflict/],
    [rows=>{rows[hooks][0].enabled_events=['*'];},/webhook_conflict/],
    [rows=>{rows[hooks][0].created-=24*3600;},/webhook_secret_required/],
    [rows=>{rows[hooks].push(rows[hooks][0]);},/ambiguous_stripe_resource/],
  ]){
    const f=fixture();
    await provision(f.opts);
    mutate(f.rows);
    f.posts.length=0;
    await assert.rejects(provision(f.opts),failure);
    assert.equal(f.posts.length,0);
  }
});

test('paginates past unrelated records, never changes disabled domains and rejects missing signing secrets',async()=>{
  const f=fixture();
  await provision(f.opts);
  const get=f.opts.get,post=f.opts.post;
  f.rows[domains][0].enabled=false;
  f.opts.get=async path=>{
    if(path.startsWith(hooks)&&!path.includes('&starting_after=we_external')){
      return {object:'list',data:[{livemode:true,id:'we_external',url:'https://example.org'}],has_more:true};
    }
    return get(path);
  };
  f.posts.length=0;
  assert.equal((await provision(f.opts)).domain,false);
  assert.deepEqual(f.posts.map(p=>p.path),[hooks]);
  f.opts.post=async(...args)=>{const r=await post(...args);delete r.secret;return r;};
  await assert.rejects(provision(f.opts),/webhook_secret_required/);
});
