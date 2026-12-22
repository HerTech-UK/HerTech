'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const {target,jobKey,profile,matches,sameReceipt}=require('../extension/target.js');
const {advertLink}=require('../apply.js');
const manifest=require('../extension/manifest.json');
const job='https://boards.greenhouse.io/Example/jobs/12345';
const canonical='https://job-boards.greenhouse.io/Example/jobs/12345';
const id='9beae6ce-a590-4342-b113-1b108e791122';
const lever='https://jobs.lever.co/demo/'+id;
const ashby='https://jobs.ashbyhq.com/demo/'+id;

test('extension destinations bind the designated board and job, not an arbitrary redirect',()=>{
  assert.equal(target(lever+'?lever-source=ht').url,lever+'/apply?lever-source=ht');
  assert.equal(target(ashby).url,ashby+'/application');
  assert.equal(target(job+'?redirect=example#something').url,job+'#app');
  assert.ok(matches(target(job),canonical));
  for(const url of [job+'?gh_jid=1',job+'/extra',lever+'/application',ashby+'/apply',
    job.replace('https:','http:'),job.replace('io/','io.example/'),job.replace('io/','io:444/'),
    job.replace('https://','https://user@'),job.replace('Example','Example%2fother'),
    'https://linkedin.com/jobs/12345','https://jobs.lever.co/example/not-a-uuid'])
    assert.equal(target(url),null,url);
  assert.ok(!matches(target(lever),lever));
  assert.ok(!matches(target(lever),ashby+'/application'));
  assert.ok(!matches(target(job),job+'6'));
  assert.ok(!matches(target(job),job.replace('Example','Other')));
  assert.deepEqual(manifest.permissions,['storage']);
  const hosts=['boards.greenhouse.io','job-boards.greenhouse.io','job-boards.eu.greenhouse.io',
    'jobs.lever.co','jobs.ashbyhq.com'].map(host=>'https://'+host+'/*');
  assert.deepEqual(manifest.host_permissions,hosts);
  assert.deepEqual(manifest.content_scripts.map(script=>script.matches),[['https://hertech.uk/*'],hosts]);
  assert.ok(!manifest.externally_connectable);
});

test('EU Greenhouse keeps the advertised region for both form delivery and receipts',()=>{
  const eu='https://job-boards.eu.greenhouse.io/dexory/jobs/5041632101';
  const us=eu.replace('job-boards.eu.','job-boards.');
  const old=us.replace('job-boards.','boards.');
  const parsed=target(eu);
  assert.equal(advertLink('Robotics Manufacturing Software Engineer · '+eu+'.'),eu);
  assert.equal(advertLink(eu+' '+us),'');
  assert.equal(parsed.url,eu+'#app');
  assert.equal(target(eu+'?gh_jid=5041632101&gh_src=test&redirect='+us).url,eu+'?gh_src=test#app');
  assert.ok(matches(parsed,eu+'#app'));
  assert.ok(sameReceipt(parsed,eu+'/confirmation'));
  assert.equal(jobKey(target(us)),jobKey(target(old+'?gh_src=ref')));
  assert.notEqual(jobKey(parsed),jobKey(target(us)));
  for(const other of [us,old,eu+'1',eu.replace('/dexory/','/example/')]){
    assert.ok(!matches(parsed,other));
    assert.ok(!matches(target(other),eu));
    assert.ok(!sameReceipt(parsed,other+'/thank-you'));
    assert.ok(!sameReceipt(target(other),eu+'/thank-you'));
  }
  for(const url of [eu+'?gh_jid=123',eu.replace('.io/','.io.invalid/'),eu.replace('job-boards.eu.','boards.eu.'),
    eu.replace('eu.','another-region.'),eu.replace('https:','http:'),eu.replace('https://','https://someone@')]){
    assert.equal(target(url),null);
    assert.equal(advertLink(url),'');
  }
});

test('extension strips every field except basic identity and contact data',()=>{
  assert.deepEqual(profile({firstName:' Casey ',lastName:'Test',phone:'bad',race:'x',email:'not-an-email',answers:['x']}),{firstName:'Casey',lastName:'Test'});
});

function event(){
  const listeners=[];
  return {addListener:fn=>listeners.push(fn),emit:(...args)=>listeners.forEach(fn=>fn(...args))};
}
function port(name,url,id){
  const messages=[];
  return {name,sender:{frameId:0,url,origin:new URL(url).origin,id:'ht',tab:{id}},
    onMessage:event(),onDisconnect:event(),disconnect(){this.closed=true;},postMessage(m){messages.push(m);},messages};
}
const js=name=>fs.readFileSync(path.join(__dirname,'../extension',name+'.js'),'utf8');
const tick=()=>new Promise(res=>setImmediate(res));
test('website bridge requires the active HerTech main window and sends only approved contact fields',()=>{
  const callbacks={},replies=[];
  const window={addEventListener:(k,fn)=>{callbacks[k]=fn;},postMessage:(data,origin)=>replies.push({data,origin})};
  const origin='https://hertech.uk', userActivation={isActive:false};
  const source=port('ht-source',origin,1);
  const env=vm.createContext({URL,window,top:window,location:{origin},navigator:{userActivation},
    chrome:{runtime:{connect:()=>source}},Uint8Array,btoa});
  vm.runInContext(js('target'),env);
  vm.runInContext(js('bridge'),env);
  const event={isTrusted:true,source:window,origin,data:{type:'HERTECH_APPLY_PING',id}};
  callbacks.message({...event,source:{}});
  callbacks.message({...event,origin:'https://elsewhere.test'});
  assert.equal(replies.length,0);
  callbacks.message(event);
  assert.equal(replies[0].data.status,'ready');
  const pdf=new Uint8Array(Buffer.from('%PDF-1.4 demo'));
  event.data={type:'HERTECH_APPLY_V1',id,url:job,pdf,profile:{firstName:'Casey',transcript:'private'}};
  callbacks.message(event);
  assert.equal(replies.at(-1).data.status,'error');
  assert.equal(source.messages.length,0);
  userActivation.isActive=true;
  callbacks.message(event);
  callbacks.message(event);
  assert.equal(source.messages.length,1);
  assert.equal(source.messages[0].pdf,Buffer.from(pdf).toString('base64'));
  assert.deepEqual(Object.keys(source.messages[0].profile),['firstName']);
  source.onMessage.emit({status:'opened'});
  source.onMessage.emit({status:'partial',fields:['firstName'],uploaded:true});
  assert.equal(replies.at(-1).data.count,1);
  assert.equal(replies.at(-1).data.uploaded,true);
  assert.equal(replies.at(-1).origin,origin);
  assert.equal(replies.at(-1).data.pdf,undefined);
  assert.ok(source.closed);
});
async function scenario(submit=false){
  const runtime={id:'ht',onConnect:event()};
  const tabs={onRemoved:event(),create:async({url})=>{
      assert.equal(url,target(job).url);
      tabs.url=url;
      return {id:17};
    },
    get:async()=>({url:tabs.url,pendingUrl:tabs.pendingUrl,active:true})};
  const marks={};
  const session={get:async()=>marks,set:async entry=>Object.assign(marks,entry)};
  const env=vm.createContext({URL,chrome:{runtime,tabs,storage:{session}},importScripts(){},setTimeout:()=>1,clearTimeout(){}});
  vm.runInContext(js('target'),env);
  vm.runInContext(js('worker'),env);
  const origin=port('ht-source','https://hertech.uk/#studio',6);
  runtime.onConnect.emit(origin);
  const packet={url:job,profile:{firstName:'Casey',answers:['none']},pdf:Buffer.from('%PDF-1.4').toString('base64'),submit};
  origin.onMessage.emit(packet);
  await tick();
  assert.equal(origin.messages[0].status,'opened');
  return {runtime,tabs,origin,packet,marks};
}
test('extension submits at most once, only accepts a matched positive receipt and deduplicates in session',async()=>{
  for(const outcome of ['confirmed','navigation','unconfirmed','unrelated','blocked']){
    const {runtime,origin,tabs,marks,packet}=await scenario(true);
    let form=port('ht-destination',job,17);
    runtime.onConnect.emit(form);
    form.onMessage.emit({type:'ready'});
    await tick();
    assert.equal(form.messages[1].submit,true);
    const result={type:'result',fields:['firstName','lastName','email'],uploaded:true,eligible:true};
    form.onMessage.emit(result);
    form.onMessage.emit(result);
    await tick();
    assert.equal(form.messages.filter(m=>m.type==='go').length,1);
    assert.equal(origin.messages.at(-1).status,'submitting');
    form.onMessage.emit({type:'confirmed'});
    await tick();
    assert.equal(origin.messages.at(-1).status,'submitting','premature receipt ignored');
    if(outcome==='blocked'){
      form.onMessage.emit({type:'blocked'});
      assert.equal(origin.messages.at(-1).status,'partial');
      continue;
    }
    form.onMessage.emit({type:'clicked'});
    if(outcome==='navigation'){
      form.onDisconnect.emit();
      tabs.url=canonical+'/thank-you';
      form=port('ht-destination',tabs.url,17);
      runtime.onConnect.emit(form);
      assert.equal(form.messages[0].type,'receipt');
    }
    if(outcome==='unrelated')tabs.url=canonical+'6/thank-you';
    if(outcome!=='unconfirmed')form.onMessage.emit({type:'confirmed'});
    await tick();
    tabs.onRemoved.emit(17);
    assert.equal(origin.messages.at(-1).status,['confirmed','navigation'].includes(outcome)?'submitted':'unconfirmed');
    assert.deepEqual(Object.values(marks),[true]);
    const retry=port('ht-source','https://hertech.uk',1);
    runtime.onConnect.emit(retry);
    retry.onMessage.emit(packet);
    await tick();
    assert.equal(retry.messages[0].duplicate,true);
    assert.equal(retry.messages[0].status,'partial');
  }
});
test('extension background checks destination tab identity before transmitting the one-off PDF',async()=>{
  const {runtime,origin}=await scenario();
  for(const outsider of [port('ht-destination',canonical,18),port('ht-destination',canonical+'1',17)]){
    runtime.onConnect.emit(outsider);
    assert.ok(outsider.closed);
    assert.deepEqual(outsider.messages,[]);
  }
  const form=port('ht-destination',canonical,17);
  runtime.onConnect.emit(form);
  assert.equal(form.messages[0].type,'inspect');
  assert.equal(form.messages[0].pdf,undefined);
  form.onMessage.emit({type:'ready'});
  form.onMessage.emit({type:'ready'});
  await tick();
  assert.equal(form.messages.length,2);
  assert.equal(form.messages[1].type,'fill');
  assert.deepEqual(Object.keys(form.messages[1].profile),['firstName']);
  form.onMessage.emit({type:'result',fields:['firstName'],uploaded:true,complete:false});
  assert.equal(origin.messages[1].status,'partial');
  assert.ok(form.closed);
  assert.ok(!origin.messages[1].pdf);
});
test('extension drops the packet after navigation, pending redirects or leaving the origin',async()=>{
  for(const mode of ['navigate','pending','closed']){
    const {tabs,runtime,origin}=await scenario();
    const form=port('ht-destination',canonical,17);
    runtime.onConnect.emit(form);
    if(mode==='closed')origin.onDisconnect.emit();
    if(mode==='navigate')tabs.url=canonical+'7';
    if(mode==='pending')tabs.pendingUrl='https://elsewhere.test/';
    form.onMessage.emit({type:'ready'});
    await tick();
    assert.equal(origin.messages[1].status,'error');
    assert.equal(form.messages.length,1);
  }
});
