// No page-injected scripts or content shared with other sites.
(() => {
  'use strict';
  const rules=globalThis.HTApplyRules;
  if(window!==top||location.origin!==rules.site)return;
  const validId=id=>typeof id==='string'&&/^[\w.:-]{1,128}$/.test(id);
  function send(id,status,details={},batchId){
    const {fields=[],uploaded=false,duplicate=false}=details;
    window.postMessage({type:'HERTECH_APPLY_REPLY',v:3,id,status,count:fields.length,
      fields,uploaded,duplicate,...(batchId?{batchId}:{}),...(status==='ready'?{batch:true}:{})},rules.site);
  }
  let pending=null;
  const usedBatches=new Set();

  // Snapshot the entire user-approved list before opening any tab. Retain
  // no references to the message, and never accept additions to a run.
  function snapshot(data,batch){
    const items=batch?data.items:[data];
    if(!Array.isArray(items)||!items.length||items.length>rules.batchLimit)return;
    const jobs=new Set(),ids=new Set(batch?[data.id]:[]),queue=[];
    for(const item of items){
      if(!validId(item?.id)||ids.has(item.id))return;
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
    let attempting=false;
    function finish(status,details,disconnected=false){
      if(run.port!==port)return;
      run.port=null;
      run.lost=null;
      send(id,status,details,run.batchId);
      if(disconnected)run.queue.length=0;
      else port.disconnect();
      next(run);
    }
    run.lost=()=>finish(attempting?'unconfirmed':'error',{},true);
    port.onDisconnect.addListener(run.lost);
    port.onMessage.addListener(m=>{
      if(run.port!==port)return;
      if(m.status==='submitting')attempting=true;
      if(m.status==='opened'||m.status==='submitting')send(id,m.status,m,run.batchId);
      else finish(m.status,m);
    });
    // Chromium extension messaging converts typed arrays to JSON objects.
    const {pdf,url,profile,submit}=item;
    let binary='';
    for(let i=0;i<pdf.length;i+=16384)binary+=String.fromCharCode(...pdf.subarray(i,i+16384));
    try{port.postMessage({url,profile,pdf:btoa(binary),submit});}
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
  window.addEventListener('message',event=>{
    if(event.source!==window||!event.isTrusted||event.origin!==rules.site)return;
    const data=event.data;
    if(!validId(data?.id))return;
    const {id,type}=data;
    if(type==='HERTECH_APPLY_PING')return send(id,'ready');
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
  window.addEventListener('pagehide',()=>{
    if(!pending)return;
    pending.queue.length=0;
    const port=pending.port;
    pending.port=null;
    pending=null;
    port?.disconnect();
  });
})();
