// No page-injected scripts or content shared with other sites.
(() => {
  'use strict';
  const rules=globalThis.HTApplyRules;
  if(window!==top||location.origin!==rules.site)return;
  const validId=id=>typeof id==='string'&&/^[\w.:-]{1,128}$/.test(id);
  function send(id,status,details={},batchId){
    const {fields=[],uploaded=false,duplicate=false,reasons=[],canFocus=false}=details;
    window.postMessage({type:'HERTECH_APPLY_REPLY',v:3,id,status,count:fields.length,
      fields,uploaded,duplicate,reasons,canFocus,...(batchId?{batchId}:{}),
      ...(status==='ready'?{batch:true,version:'0.5.0'}:{})},rules.site);
  }
  let pending=null;
  const usedBatches=new Set();
  // An outstanding handoff knows only its item ID, batch ID and live source
  // port. In particular, no watch retains a queue, PDF or contact profile.
  const watching=new Map();
  function release(id,status){
    const watch=watching.get(id);
    if(!watch)return;
    watching.delete(id);
    clearInterval(watch.timer);
    watch.port.disconnect();
    if(status)send(id,status,{},watch.batchId);
  }
  function watch(id,port,batchId){
    const until=Date.now()+300000;
    const timer=setInterval(()=>{
      if(Date.now()>=until)return release(id,'closed');
      // Revalidate the target while waiting for an in-person check.
      try{port.postMessage({type:'check'});}catch{release(id,'closed');}
    },22000);
    watching.set(id,{port,batchId,timer});
  }

  // Snapshot the entire user-approved list before opening any tab. Retain
  // no references to the message, and never accept additions to a run.
  function snapshot(data,batch){
    const items=batch?data.items:[data];
    if(!Array.isArray(items)||!items.length||items.length>rules.batchLimit)return;
    const jobs=new Set(),ids=new Set(batch?[data.id]:[]),queue=[];
    for(const item of items){
      if(!validId(item?.id)||ids.has(item.id)||watching.has(item.id))return;
      const {id,url,pdf,submit}=item,job=rules.target(url),key=rules.jobKey(job);
      if(!job||jobs.has(key)||!(pdf instanceof Uint8Array)||pdf.length>rules.limit||
         String.fromCharCode(...pdf.subarray(0,5))!=='%PDF-')return;
      const profile=rules.profile(item.profile);
      if(batch&&(submit!==true||!profile.firstName||!profile.lastName||!profile.email||
          (item.profile.phone&&!profile.phone)))return;
      jobs.add(key);ids.add(id);
      queue.push({id,url,profile,pdf:new Uint8Array(pdf),submit:submit===true});
    }
    return queue;
  }
  function listen(id,port,batchId){
    let attempting=false;
    function finish(status,details,disconnected=false){
      const run=pending;
      if(run?.port!==port)return;
      run.port=null;
      run.lost=null;
      send(id,status,details,batchId);
      if(disconnected)run.queue.length=0;
      else if(status==='partial'&&details?.canFocus)watch(id,port,batchId);
      else port.disconnect();
      next(run);
    }
    pending.lost=()=>finish(attempting?'unconfirmed':'error',{},true);
    port.onDisconnect.addListener(()=>{
      if(watching.get(id)?.port===port)release(id,'closed');
      else if(pending?.port===port)pending.lost();
    });
    port.onMessage.addListener(m=>{
      if(watching.get(id)?.port===port){
        if(m.status==='receipt'||m.status==='closed')release(id,m.status);
        else if(m.status==='focused')send(id,m.status,{},batchId);
        return;
      }
      if(pending?.port!==port)return;
      if(m.status==='submitting')attempting=true;
      if(m.status==='opened'||m.status==='submitting')send(id,m.status,m,batchId);
      else finish(m.status,m);
    });
    return finish;
  }
  function next(run){
    const item=run.queue.shift();
    if(!item){
      pending=null;
      if(run.batchId)send(run.batchId,'done');
      return;
    }
    const {id}=item;
    let port;
    try{port=chrome.runtime.connect({name:'ht-source'});}
    catch{
      send(id,'error',{},run.batchId);
      run.queue.length=0;
      return next(run);
    }
    run.port=port;
    const finish=listen(id,port,run.batchId);
    // Chromium extension messaging converts typed arrays to JSON objects.
    const {pdf,url,profile,submit}=item;
    let binary='';
    for(let i=0;i<pdf.length;i+=16384)binary+=String.fromCharCode(...pdf.subarray(i,i+16384));
    try{port.postMessage({url,profile,pdf:btoa(binary),submit,batch:!!run.batchId});}
    catch{run.queue.length=0;finish('error');}
  }
  function stop(){
    const run=pending;
    if(!run?.batchId||run.stopping)return;
    run.stopping=true;
    run.queue.length=0;
    try{run.port.postMessage({type:'stop'});}
    catch{run.lost?.();}
  }
  function clear(){
    for(const id of watching.keys())release(id);
    if(!pending)return;
    pending.queue.length=0;
    const port=pending.port;
    pending.port=null;
    pending=null;
    port?.disconnect();
  }
  window.addEventListener('message',event=>{
    if(event.source!==window||!event.isTrusted||event.origin!==rules.site)return;
    const data=event.data;
    if(data?.type==='HERTECH_APPLY_CLEAR')return clear();
    if(!validId(data?.id))return;
    const {id,type}=data;
    if(type==='HERTECH_APPLY_PING')return send(id,'ready');
    if(type==='HERTECH_APPLY_FOCUS'){
      if(!navigator.userActivation.isActive)return;
      const item=watching.get(id);
      if(!item)return send(id,'closed');
      try{item.port.postMessage({type:'focus'});}catch{release(id,'closed');}
      return;
    }
    if(type==='HERTECH_APPLY_STOP'){
      if(id===pending?.batchId)stop();
      return;
    }
    const batch=type==='HERTECH_APPLY_BATCH';
    if(!batch&&type!=='HERTECH_APPLY_V1')return;
    if(pending?.id===id)return;
    if(pending||!navigator.userActivation.isActive||batch&&usedBatches.has(id))return send(id,'error');
    const queue=snapshot(data,batch);
    if(!queue)return send(id,'error');
    if(batch)usedBatches.add(id);
    pending={id,batchId:batch?id:null,queue};
    next(pending);
  });
  window.addEventListener('hashchange',stop);
  window.addEventListener('pagehide',clear);
})();
