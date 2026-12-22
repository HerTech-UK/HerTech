// No page-injected scripts or content shared with other sites.
(() => {
  'use strict';
  const rules=globalThis.HTApplyRules;
  if(window!==top||location.origin!==rules.site)return;
  const send=(id,status,fields=[],uploaded=false,duplicate=false)=>window.postMessage({
    type:'HERTECH_APPLY_REPLY',v:3,id,status,count:fields.length,fields,uploaded,duplicate
  },rules.site);
  let pending=null;
  window.addEventListener('message',event=>{
    if(event.source!==window||!event.isTrusted||event.origin!==rules.site)return;
    const data=event.data;
    if(!data||typeof data.id!=='string'||!/^[\w.:-]{1,128}$/.test(data.id))return;
    const {id,type,pdf}=data;
    if(type==='HERTECH_APPLY_PING')return send(id,'ready');
    if(type!=='HERTECH_APPLY_V1')return;
    if(pending?.id===id)return;
    if(pending||!navigator.userActivation.isActive||!rules.target(data.url)||
       !(pdf instanceof Uint8Array)||pdf.length>rules.limit||String.fromCharCode(...pdf.subarray(0,5))!=='%PDF-'){
      return send(id,'error');
    }
    let port;
    try{port=chrome.runtime.connect({name:'ht-source'});}catch{return send(id,'error');}
    pending={id,port,attempting:false};
    const finish=()=>{
      pending=null;
      port.disconnect();
    };
    port.onDisconnect.addListener(()=>{
      if(pending?.port!==port)return;
      const status=pending.attempting?'unconfirmed':'error';
      pending=null;
      send(id,status);
    });
    port.onMessage.addListener(m=>{
      if(pending?.port!==port)return;
      if(m.status==='submitting')pending.attempting=true;
      send(id,m.status,m.fields,m.uploaded,m.duplicate);
      if(m.status!=='opened'&&m.status!=='submitting')finish();
    });
    // Chromium extension messaging converts typed arrays to JSON objects.
    let binary='';
    for(let i=0;i<pdf.length;i+=16384)binary+=String.fromCharCode(...pdf.subarray(i,i+16384));
    try{port.postMessage({url:data.url,profile:rules.profile(data.profile),pdf:btoa(binary),submit:data.submit===true});}
    catch{finish();send(id,'error');}
  });
  window.addEventListener('pagehide',()=>{
    pending?.port.disconnect();
    pending=null;
  });
})();
