'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const origin='https://hertech.uk';
const vacancy='https://job-boards.eu.greenhouse.io/Example/jobs/123';
const script=name=>fs.readFileSync(path.join(__dirname,'../extension/'+name+'.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const item=id=>({id,url:vacancy+id,submit:true,pdf:new Uint8Array(Buffer.from('%PDF-1.4 sample')),
  profile:{firstName:'Example',lastName:'Candidate',email:'sample@example.test'}});
function event(){
  let listener;
  return {addListener:fn=>{listener=fn;},emit:value=>listener(value)};
}
function port(name,url,id=1){
  return {name,sender:{frameId:0,url,origin:new URL(url).origin,id:'ht',tab:{id,windowId:8}},
    onMessage:event(),onDisconnect:event(),disconnect(){this.closed=true;},postMessage(m){this.out.push(m);},out:[]};
}
async function setup({batch=false,ready=true}={}){
  const runtime={id:'ht',onConnect:event()};
  const src={id:1,active:false,windowId:8},job={id:2,url:vacancy,active:true,windowId:8};
  const updates=[],timers=new Map(),marks={};
  const tabs={onRemoved:event(),create:async()=>job,get:async id=>id===1?src:job,
    update:async(id,options)=>updates.push([id,options.active])};
  const session={get:async()=>marks,set:async data=>Object.assign(marks,data)};
  const env=vm.createContext({URL,chrome:{runtime,tabs,storage:{session}},importScripts(){},
    setTimeout(fn,ms){timers.set(ms,fn);return ms;},clearTimeout:ms=>timers.delete(ms)});
  vm.runInContext(script('target'),env);
  vm.runInContext(script('worker'),env);
  const source=port('ht-source',origin),form=port('ht-destination',job.url,2);
  runtime.onConnect.emit(source);
  source.onMessage.emit({...item(''),batch,pdf:Buffer.from(item('').pdf).toString('base64')});
  await tick();
  runtime.onConnect.emit(form);
  if(ready){
    form.onMessage.emit({type:'ready'});
    await tick();
  }
  return {source,form,src,job,runtime,updates,timers,marks,env,tabs};
}
test('handoff strips user data, accepts only a receipt and never issues another fill or click',async()=>{
  const {source,form,job,src,runtime,updates,marks,env,timers}=await setup();
  const fields=['firstName','lastName','email','phone','linkedin','website'];
  const reasons=['verification','questions','consent','phone','attachment','review','validation'];
  src.active=true;
  job.active=false;
  form.onMessage.emit({type:'result',eligible:false,fields:[...fields,'private','phone'],uploaded:true,
    reasons:[...reasons,'verification','private']});
  await tick();
  const msg=source.out.at(-1);
  assert.equal(msg.status,'partial');
  assert.equal(msg.canFocus,true);
  assert.equal(msg.uploaded,true);
  assert.deepEqual(Array.from(msg.fields),fields);
  assert.deepEqual(Array.from(msg.reasons),reasons);
  assert.equal(vm.runInContext('openTabs.get(2).packet',env),null);
  assert.deepEqual(Object.keys(form.out.at(-1).job),['provider','company','job']);
  assert.equal(timers.size,1);
  assert.ok(timers.has(300000));
  source.onMessage.emit({type:'focus'});
  form.onMessage.emit({type:'ready'});
  form.onMessage.emit({type:'result',eligible:true,uploaded:true});
  await tick();
  assert.deepEqual(updates,[[2,true]]);
  assert.equal(source.out.at(-1).status,'focused');
  assert.deepEqual(form.out.map(m=>m.type),['inspect','fill','watch']);
  assert.deepEqual(marks,{});
  form.onDisconnect.emit();
  const other=port('ht-destination',job.url+'4/confirmation',2);
  runtime.onConnect.emit(other);
  assert.ok(other.closed);
  job.url+='/confirmation';
  const receipt=port('ht-destination',job.url,2);
  runtime.onConnect.emit(receipt);
  assert.equal(receipt.out[0].type,'receipt');
  form.onMessage.emit({type:'confirmed'});
  await tick();
  assert.deepEqual(marks,{});
  receipt.onMessage.emit({type:'confirmed'});
  await tick();
  assert.equal(source.out.at(-1).status,'receipt');
  assert.deepEqual(marks,{'once:greenhouse-eu:example:123':true});
  assert.doesNotMatch(JSON.stringify(source.out),/sample|private|@example|pdf/i);
  assert.equal(timers.size,0);
  assert.deepEqual(updates,[[2,true]]);
});
test('no-form handoffs release cleanly on expiry, navigation, tab closure or source disconnect',async()=>{
  for(const cause of ['timeout','pending','changed','removed','disconnect']){
    const {source,form,job,timers,tabs,updates,marks}=await setup({ready:false});
    form.onMessage.emit({type:'result',eligible:false,uploaded:false,reasons:['form']});
    await tick();
    assert.equal(source.out.at(-1).canFocus,true);
    assert.deepEqual(Array.from(source.out.at(-1).reasons),['form']);
    assert.deepEqual(form.out.map(m=>m.type),['inspect','watch']);
    if(cause==='timeout')timers.get(300000)();
    if(cause==='pending')job.pendingUrl=vacancy+'7';
    if(cause==='changed')job.url=vacancy.replace('eu.','');
    if(cause==='removed')tabs.onRemoved.emit(2);
    if(cause==='disconnect')source.onDisconnect.emit();
    source.onMessage.emit({type:'focus'});
    await tick();
    assert.equal(source.out.at(-1).status,'closed',cause);
    assert.ok(form.closed);
    form.onMessage.emit({type:'confirmed'});
    await tick();
    assert.deepEqual(updates,[]);
    assert.deepEqual(marks,{});
    assert.equal(timers.size,0);
  }
});
test('switching tabs or a final validation failure hands control back without an automatic retry',async()=>{
  for(const mode of ['before-fill','before-submit','blocked']){
    const {source,form,job}=await setup({ready:mode!=='before-fill'});
    if(mode!=='blocked')job.active=false;
    if(mode==='before-fill')form.onMessage.emit({type:'ready'});
    else form.onMessage.emit({type:'result',eligible:true,uploaded:true});
    await tick();
    if(mode==='blocked')form.onMessage.emit({type:'blocked'});
    const last=source.out.at(-1);
    assert.equal(last.status,'partial');
    assert.equal(last.canFocus,true);
    assert.equal(last.reasons[0],mode==='blocked'?'validation':'review');
    form.onMessage.emit({type:'result',eligible:true,uploaded:true});
    await tick();
    assert.equal(form.out.at(-1).type,'watch');
    assert.equal(form.out.filter(m=>m.type==='go').length,mode==='blocked'?1:0);
    assert.equal(form.out.filter(m=>m.type==='fill').length,mode==='before-fill'?0:1);
  }
});
test('a verified single automatic submission returns to HerTech only while the job remains active',async()=>{
  for(const mode of ['active','batch','inactive','otherWindow']){
    const {source,form,job,updates}=await setup({batch:mode==='batch'});
    form.onMessage.emit({type:'result',eligible:true,uploaded:true});
    await tick();
    assert.equal(form.out.at(-1).type,'go');
    assert.deepEqual(updates,[]);
    if(mode==='inactive')job.active=false;
    if(mode==='otherWindow')job.windowId++;
    form.onMessage.emit({type:'clicked'});
    form.onMessage.emit({type:'confirmed'});
    await tick();
    assert.equal(source.out.at(-1).status,'submitted');
    assert.deepEqual(updates,mode==='active'?[[1,true]]:[]);
  }
});
test('an unresolved batch item advances the queue and stays focusable only from its live source',()=>{
  for(const end of ['receipt','clear','pagehide','disconnect']){
    const callbacks={},ports=[],replies=[],timers=new Set(),userActivation={isActive:true};
    const window={addEventListener:(k,fn)=>{callbacks[k]=fn;},postMessage:(data,site)=>{
      assert.equal(site,origin);
      replies.push(data);
    }};
    const runtime={connect:({name})=>{
      const p=port(name,origin);
      ports.push(p);
      return p;
    }};
    const env=vm.createContext({URL,window,top:window,location:{origin},navigator:{userActivation},
      chrome:{runtime},Uint8Array,btoa,setInterval(fn){timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn)});
    vm.runInContext(script('target'),env);
    vm.runInContext(script('bridge'),env);
    const post=(data,extra)=>callbacks.message({source:window,isTrusted:true,origin,data,...extra});
    post({type:'HERTECH_APPLY_PING',id:'ping'});
    const ready=replies[0];
    assert.deepEqual([ready.status,ready.v,ready.batch,ready.version],['ready',3,true,'0.5.0']);
    post({type:'HERTECH_APPLY_BATCH',id:'batch',items:[item('1'),item('2')]});
    const first=ports[0];
    assert.equal(first.out[0].batch,true);
    first.onMessage.emit({status:'partial',canFocus:true,fields:['website'],reasons:['consent'],uploaded:true});
    assert.equal(ports.length,2);
    assert.equal(timers.size,1);
    const partial=replies.at(-1);
    assert.deepEqual([partial.id,partial.batchId,partial.status,partial.canFocus,partial.count,partial.uploaded],
      ['1','batch','partial',true,1,true]);
    assert.deepEqual(partial.reasons,['consent']);
    assert.deepEqual(partial.fields,['website']);
    ports[1].onMessage.emit({status:'submitted'});
    assert.equal(replies.at(-1).status,'done');
    const focus={type:'HERTECH_APPLY_FOCUS',id:'1'};
    for(const extra of [{source:{}},{origin:'https://example.test'},{isTrusted:false}])post(focus,extra);
    userActivation.isActive=false;
    post(focus);
    assert.equal(first.out.length,1);
    userActivation.isActive=true;
    post(focus);
    assert.equal(first.out.at(-1).type,'focus');
    first.onMessage.emit({status:'focused'});
    assert.equal(replies.at(-1).status,'focused');
    if(end==='clear')post({type:'HERTECH_APPLY_CLEAR'});
    if(end==='pagehide')callbacks.pagehide();
    if(end==='disconnect')first.onDisconnect.emit();
    if(end==='receipt')first.onMessage.emit({status:'receipt'});
    assert.ok(first.closed);
    assert.equal(timers.size,0);
    const last=replies.at(-1);
    assert.equal(last.id,'1');
    assert.equal(last.batchId,'batch');
    assert.equal(last.status,end==='receipt'?'receipt':end==='disconnect'?'closed':'focused');
    first.onMessage.emit({status:'receipt'});
    assert.equal(replies.at(-1),last);
    assert.doesNotMatch(JSON.stringify(replies),/sample|@example|pdf/i);
  }
});
