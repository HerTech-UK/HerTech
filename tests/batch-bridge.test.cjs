'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const origin='https://hertech.uk';
const script=name=>fs.readFileSync(path.join(__dirname,'../extension/'+name+'.js'),'utf8');
const bridgeSource=script('bridge'),rules=script('target');
const batch=(n=2,id='b')=>({type:'HERTECH_APPLY_BATCH',id,items:Array.from({length:n},(_,i)=>({
  id:'job'+i,url:'https://boards.greenhouse.io/Example/jobs/12'+i,submit:true,
  profile:{firstName:'Casey',lastName:'Sample',email:'test'+i+'@example.test',privateAnswer:'PRIVATE'},
  pdf:new Uint8Array(Buffer.from('%PDF-1.4 sample '+i))
}))});
function event(){
  let listener;
  return {addListener:fn=>{listener=fn;},emit:value=>listener(value)};
}
function port(name,url,id=1){
  return {name,sender:{frameId:0,url,origin:new URL(url).origin,id:'ht',tab:{id}},
    onMessage:event(),onDisconnect:event(),disconnect(){this.closed=true;},postMessage(m){this.out.push(m);},out:[]};
}
function setup(){
  const callbacks={},ports=[],replies=[];
  const window={addEventListener:(k,fn)=>{callbacks[k]=fn;},postMessage:(data,site)=>{
    assert.equal(site,origin);
    replies.push(data);
  }};
  const runtime={connect:({name})=>{
    assert.equal(name,'ht-source');
    const p=port(name,origin);
    ports.push(p);
    return p;
  }};
  const userActivation={isActive:true};
  const env=vm.createContext({URL,window,top:window,location:{origin},navigator:{userActivation},
    chrome:{runtime},Uint8Array,btoa});
  vm.runInContext(rules,env);
  vm.runInContext(bridgeSource,env);
  const post=(data,extra)=>callbacks.message({source:window,isTrusted:true,origin,data,...extra});
  return {replies,ports,post,callbacks,runtime,userActivation};
}
test('only the active HerTech top-level caller can launch a new batch',()=>{
  const {post,replies,ports,userActivation}=setup();
  const data=batch();
  for(const extra of [{source:{}},{origin:'https://other.test'},{isTrusted:false}])post(data,extra);
  assert.equal(replies.length,0);
  post({type:'HERTECH_APPLY_PING',id:'hi'});
  assert.deepEqual([replies[0].status,replies[0].v,replies[0].batch],['ready',3,true]);
  userActivation.isActive=false;
  post(data);
  assert.equal(replies.at(-1).status,'error');
  assert.equal(ports.length,0);
});
test('preflight rejects the whole list before contacting the first vacancy',()=>{
  for(const change of [
    d=>d.items=[], d=>d.items=batch(11).items, d=>d.items[1]=null, d=>d.items[1].submit=false,
    d=>d.items[1].url='https://other.test/not-supported',
    d=>d.items[1].url=d.items[0].url.replace('boards.','job-boards.')+'?source=duplicate',
    d=>d.items[1].id=d.items[0].id, d=>d.items[1].id=d.id, d=>d.items[1].id='bad id',
    d=>d.items[1].pdf=new Uint8Array([1]), d=>d.items[1].pdf=new Uint8Array(5*1024*1024+1),
    d=>d.items[1].profile.email='bad', d=>d.items[1].profile.firstName=' ',
    d=>d.items[1].profile.phone='abc', d=>d.items[1].profile=null
  ]){
    const {post,replies,ports}=setup();
    const data=batch();
    change(data);
    post(data);
    assert.equal(ports.length,0,change.toString());
    assert.deepEqual(replies.map(r=>[r.id,r.status]),[['b','error']]);
  }
});
test('one click freezes distinct CVs and contacts and opens one item per terminal response',()=>{
  const {post,replies,ports,userActivation}=setup();
  const data=batch(10);
  post(data);
  post(data);
  post(batch(1,'other'));
  assert.equal(ports.length,1);
  assert.deepEqual(replies.map(r=>[r.id,r.status]),[['other','error']]);
  data.items[1].pdf.fill(0);
  data.items[1].profile.email='tampered@example.test';
  data.items.push(batch(1).items[0]);
  userActivation.isActive=false;
  for(let i=0;i<10;i++){
    const source=ports[i],body=source.out[0];
    assert.equal(body.profile.email,'test'+i+'@example.test');
    assert.equal(body.profile.privateAnswer,undefined);
    assert.equal(body.submit,true);
    assert.equal(Buffer.from(body.pdf,'base64').toString(),'%PDF-1.4 sample '+i);
    source.onMessage.emit({status:'opened'});
    if(i!==1)source.onMessage.emit({status:'submitting'});
    assert.equal(ports.length,i+1);
    const status=['submitted','partial','unconfirmed'][i%3];
    source.onMessage.emit({status,duplicate:i===1,fields:['firstName'],uploaded:true});
    assert.ok(source.closed);
    source.onDisconnect.emit();
    source.onMessage.emit({status:'unconfirmed'});
    const reply=replies.find(r=>r.id==='job'+i&&r.status===status);
    assert.ok(reply&&reply.batchId==='b'&&reply.count===1&&reply.duplicate===(i===1));
  }
  assert.equal(ports.length,10);
  assert.equal(replies.at(-1).status,'done');
  assert.equal(replies.at(-1).id,'b');
  assert.doesNotMatch(JSON.stringify(replies),/privateAnswer|@example|pdf/i);
  userActivation.isActive=true;
  post(batch(2));
  assert.equal(replies.at(-1).status,'error');
  assert.equal(ports.length,10);
});
test('stop drops waiting items but does not cancel a receipt already in flight',()=>{
  for(const trigger of ['stop','hashchange','pagehide','disconnect']){
    const {post,replies,ports,callbacks,userActivation}=setup();
    post(batch());
    const active=ports[0];
    active.onMessage.emit({status:'submitting'});
    userActivation.isActive=false;
    post({type:'HERTECH_APPLY_STOP',id:'other'});
    assert.equal(active.out.length,1);
    if(trigger==='stop')post({type:'HERTECH_APPLY_STOP',id:'b'});
    else if(trigger==='disconnect')active.onDisconnect.emit();
    else callbacks[trigger]();
    if(trigger==='stop'||trigger==='hashchange')assert.equal(active.out[1].type,'stop');
    active.onMessage.emit({status:'submitted'});
    assert.equal(ports.length,1);
    if(trigger==='pagehide'){
      assert.ok(active.closed);
      assert.equal(replies.length,1);
    }else{
      assert.equal(replies.at(-2).status,trigger==='disconnect'?'unconfirmed':'submitted');
      assert.equal(replies.at(-1).status,'done');
    }
  }
});
test('worker honours stop before the submit command, otherwise awaits the real receipt',async()=>{
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  for(const attempted of [false,true]){
    const runtime={id:'ht',onConnect:event()};
    const url=batch().items[0].url;
    const tabs={onRemoved:event(),create:async()=>({id:2}),get:async()=>({active:true,url})};
    const session={get:async()=>({}),set:async()=>{}};
    const env=vm.createContext({URL,chrome:{runtime,tabs,storage:{session}},importScripts(){},setTimeout:()=>1,clearTimeout(){}});
    vm.runInContext(rules,env);
    vm.runInContext(script('worker'),env);
    const source=port('ht-source',origin),form=port('ht-destination',url,2);
    runtime.onConnect.emit(source);
    const packet=batch().items[0];
    source.onMessage.emit({...packet,pdf:Buffer.from(packet.pdf).toString('base64')});
    await tick();
    runtime.onConnect.emit(form);
    form.onMessage.emit({type:'ready'});
    await tick();
    form.onMessage.emit({type:'result',uploaded:true,eligible:true});
    if(attempted)await tick();
    source.onMessage.emit({type:'stop'});
    await tick();
    assert.equal(form.out.some(m=>m.type==='go'),attempted);
    form.onMessage.emit({type:'clicked'});
    form.onMessage.emit({type:'confirmed'});
    await tick();
    assert.equal(source.out.at(-1).status,attempted?'submitted':'partial');
  }
});
