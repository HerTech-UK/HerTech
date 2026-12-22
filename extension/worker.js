'use strict';
importScripts('target.js');
const rules=globalThis.HTApplyRules;
const openTabs=new Map(),busyJobs=new Set();
const send=(port,msg)=>{try{port.postMessage(msg);}catch{/* closed */}};
const fieldNames=new Set(['firstName','lastName','email','phone','linkedin','website']);
const reasonCodes=new Set(['verification','questions','consent','phone','attachment','review','form','validation']);
const filter=(values,allowed)=>Array.isArray(values)?[...new Set(values.filter(x=>allowed.has(x)))]:[];

function finish(flow,status,duplicate=false){
  if(flow.closed)return;
  flow.closed=true;
  clearTimeout(flow.timer);
  openTabs.delete(flow.tab);
  if(flow.key)busyJobs.delete(flow.key);
  flow.packet=null;
  if(flow.watching)status=status==='receipt'?'receipt':'closed';
  else if(flow.attempting&&!['submitted','partial'].includes(status))status='unconfirmed';
  send(flow.origin,{status,fields:flow.fields||[],uploaded:!!flow.uploaded,reasons:flow.reasons||[],duplicate});
  flow.destination?.disconnect();
}
async function open(flow,body){
  const job=rules.target(body?.url);
  if(!job||typeof body.pdf!=='string'||!body.pdf.startsWith('JVBERi0')||
     body.pdf.length>Math.ceil(rules.limit/3)*4)return finish(flow,'error');
  const key='once:'+rules.jobKey(job);
  if(busyJobs.has(key))return finish(flow,'partial',true);
  busyJobs.add(key);
  flow.key=key;
  flow.job=job;
  flow.submit=body.submit===true;
  flow.batch=body.batch===true;
  flow.packet={profile:rules.profile(body.profile),pdf:body.pdf};
  try{
    // A browser-session marker survives service worker suspension. It contains
    // the vacancy identity only. Never retain a name, contact or CV.
    if(flow.submit&&(await chrome.storage.session.get(key))[key])return finish(flow,'partial',true);
    if(flow.closed)return;
    // Open the canonical vacancy directly. Racing a second navigation against a
    // new blank tab can strand the isolated content script on the wrong page.
    const tab=await chrome.tabs.create({url:job.url});
    if(flow.closed)return;
    flow.tab=tab.id;
    openTabs.set(tab.id,flow);
    if(!flow.closed)send(flow.origin,{status:'opened'});
  }catch{finish(flow,'error');}
}
async function boundTab(flow,port){
  const tab=await chrome.tabs.get(flow.tab);
  if(!flow.closed&&flow.destination===port&&rules.matches(flow.job,tab.url)&&
     (!tab.pendingUrl||rules.matches(flow.job,tab.pendingUrl)))return tab;
}
function handoff(flow,port){
  if(flow.closed||flow.watching||flow.destination!==port)return;
  // From this point the destination port can report a receipt only. It can
  // never request additional data, receive a CV or be told to submit again.
  flow.packet=null;
  flow.watching=true;
  flow.until=Date.now()+300000;
  const {provider,company,job}=flow.job;
  flow.job={provider,company,job};
  clearTimeout(flow.timer);
  flow.timer=setTimeout(()=>finish(flow,'closed'),300000);
  send(port,{type:'watch',job:flow.job});
  send(flow.origin,{status:'partial',canFocus:true,fields:flow.fields||[],
    uploaded:!!flow.uploaded,reasons:flow.reasons?.length?flow.reasons:['review']});
}
async function checkWatch(flow,focus){
  try{
    const source=focus&&await chrome.tabs.get(flow.origin.sender.tab.id);
    const tab=await chrome.tabs.get(flow.tab);
    if(flow.closed)return;
    if(Date.now()>=flow.until||!rules.sameReceipt(flow.job,tab.url)||
       tab.pendingUrl&&!rules.sameReceipt(flow.job,tab.pendingUrl))return finish(flow,'closed');
    if(focus){
      if(source.windowId!==tab.windowId)return finish(flow,'closed');
      if(!source.active)return;
      await chrome.tabs.update(flow.tab,{active:true});
      if(!flow.closed)send(flow.origin,{status:'focused'});
    }
  }catch{finish(flow,'closed');}
}
async function receive(flow,port){
  const tab=await chrome.tabs.get(flow.tab);
  if(flow.closed||flow.destination!==port||!rules.sameReceipt(flow.job,tab.url)||
     tab.pendingUrl&&!rules.sameReceipt(flow.job,tab.pendingUrl))return;
  if(flow.watching){
    if(Date.now()>=flow.until)return finish(flow,'closed');
    // Mark confirmed manual submissions as well as automatic clicks.
    try{await chrome.storage.session.set({[flow.key]:true});}catch{/* still report the receipt */}
    return finish(flow,'receipt');
  }
  const source=flow.origin.sender.tab;
  if(!flow.batch&&tab.active&&tab.windowId===source.windowId&&chrome.tabs.update){
    try{await chrome.tabs.update(source.id,{active:true});}catch{/* the receipt still counts */}
  }
  finish(flow,'submitted');
}
async function respond(flow,port,m){
  if(flow.closed||flow.destination!==port)return;
  try{
    if((flow.watching||flow.clicked)&&m?.type==='confirmed')return await receive(flow,port);
    if(flow.watching)return;
    if(m?.type==='ready'&&flow.packet&&!flow.delivering){
      flow.delivering=true;
      const tab=await boundTab(flow,port);
      if(!tab)return finish(flow,'error');
      if(flow.submit&&!tab.active)return handoff(flow,port);
      // This port belongs to the requesting document, not a generic tab.
      port.postMessage({type:'fill',...flow.packet,submit:flow.submit});
      flow.packet=null;
    }else if(m?.type==='result'&&!flow.reviewed){
      const emptyForm=!!flow.packet;
      if(emptyForm&&(flow.delivering||!m.reasons?.includes('form')||m.uploaded||m.eligible))return;
      flow.reviewed=true;
      flow.packet=null;
      flow.fields=emptyForm?[]:filter(m.fields,fieldNames);
      flow.uploaded=!emptyForm&&m.uploaded===true;
      flow.reasons=filter(m.reasons,reasonCodes);
      if(!flow.submit)return finish(flow,m.complete&&m.uploaded?'filled':'partial');
      const tab=await boundTab(flow,port);
      if(!tab)return finish(flow,'partial');
      if(!tab.active||m.eligible!==true||!flow.uploaded||flow.reasons.length)return handoff(flow,port);
      await chrome.storage.session.set({[flow.key]:true});
      const current=await boundTab(flow,port);
      if(!current)return finish(flow,'partial');
      if(!current.active)return handoff(flow,port);
      flow.attempting=true;
      send(flow.origin,{status:'submitting',fields:flow.fields,uploaded:flow.uploaded});
      port.postMessage({type:'go'});
    }else if(flow.attempting&&m?.type==='blocked'&&!flow.clicked){
      flow.reasons=['validation'];
      return handoff(flow,port);
    }else if(flow.attempting&&m?.type==='clicked'){
      flow.clicked=true;
    }
  }catch{finish(flow,'error');}
}

chrome.runtime.onConnect.addListener(port=>{
  const sender=port.sender;
  if(sender?.id!==chrome.runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id))return port.disconnect();
  if(port.name==='ht-source'&&sender.origin===rules.site&&new URL(sender.url).origin===rules.site){
    const flow={origin:port};
    flow.timer=setTimeout(()=>finish(flow,flow.attempting?'unconfirmed':flow.tab?'partial':'error'),35000);
    port.onDisconnect.addListener(()=>finish(flow,'error'));
    port.onMessage.addListener(body=>{
      if(flow.closed)return;
      if(flow.watching){
        if(body?.type==='focus'||body?.type==='check')checkWatch(flow,body.type==='focus');
        return;
      }
      if(body?.type==='stop'){
        // The submit command may already be on its way. Keep watching for
        // a receipt in that case rather than reporting a false cancellation.
        if(!flow.attempting)finish(flow,'partial');
        return;
      }
      if(!flow.job)open(flow,body);
    });
    return;
  }
  const flow=openTabs.get(sender.tab.id);
  const receipt=flow?.clicked||flow?.watching;
  const match=receipt?rules.sameReceipt:rules.matches;
  if(port.name!=='ht-destination'||!flow||flow.destination||!match(flow.job,sender.url)||
     sender.origin!==new URL(sender.url).origin)return port.disconnect();
  flow.destination=port;
  port.onDisconnect.addListener(()=>{
    if(flow.destination!==port)return;
    flow.destination=null;
    if(!flow.clicked&&!flow.watching)finish(flow,'error');
  });
  port.onMessage.addListener(m=>respond(flow,port,m));
  send(port,{type:receipt?'receipt':'inspect',job:flow.job});
});
chrome.tabs.onRemoved.addListener(id=>{
  const flow=openTabs.get(id);
  if(flow)finish(flow,'error');
});
