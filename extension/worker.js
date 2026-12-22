'use strict';
importScripts('target.js');
const rules=globalThis.HTApplyRules;
const openTabs=new Map(),busyJobs=new Set();
const send=(port,msg)=>{try{port.postMessage(msg);}catch{/* closed */}};

function finish(flow,status,duplicate=false){
  if(flow.closed)return;
  flow.closed=true;
  clearTimeout(flow.timer);
  openTabs.delete(flow.tab);
  if(flow.key)busyJobs.delete(flow.key);
  flow.packet=null;
  if(flow.attempting&&!['submitted','partial'].includes(status))status='unconfirmed';
  send(flow.origin,{status,fields:flow.fields||[],uploaded:!!flow.uploaded,duplicate});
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
async function bound(flow,port,receipt=false){
  const tab=await chrome.tabs.get(flow.tab);
  const match=receipt?rules.sameReceipt:rules.matches;
  return !flow.closed&&flow.destination===port&&match(flow.job,tab.url)&&
    (!tab.pendingUrl||match(flow.job,tab.pendingUrl))&&(receipt||!flow.submit||tab.active);
}
async function respond(flow,port,m){
  if(flow.closed||flow.destination!==port)return;
  try{
    if(m?.type==='ready'&&flow.packet&&!flow.delivering){
      flow.delivering=true;
      if(!await bound(flow,port))return finish(flow,'error');
      // This port belongs to the requesting document, not a generic tab.
      port.postMessage({type:'fill',...flow.packet,submit:flow.submit});
      flow.packet=null;
    }else if(m?.type==='result'&&!flow.packet&&!flow.reviewed){
      flow.reviewed=true;
      flow.fields=Array.isArray(m.fields)?m.fields.filter(k=>['firstName','lastName','email','phone'].includes(k)):[];
      flow.uploaded=m.uploaded===true;
      if(!flow.submit)return finish(flow,m.complete&&m.uploaded?'filled':'partial');
      if(!m.eligible||!flow.uploaded||!await bound(flow,port))return finish(flow,'partial');
      await chrome.storage.session.set({[flow.key]:true});
      if(!await bound(flow,port))return finish(flow,'partial');
      flow.attempting=true;
      send(flow.origin,{status:'submitting',fields:flow.fields,uploaded:flow.uploaded});
      port.postMessage({type:'go'});
    }else if(flow.attempting&&m?.type==='blocked'&&!flow.clicked){
      return finish(flow,'partial');
    }else if(flow.attempting&&m?.type==='clicked'){
      flow.clicked=true;
    }else if(flow.clicked&&m?.type==='confirmed'&&await bound(flow,port,true)){
      finish(flow,'submitted');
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
  const match=flow?.clicked?rules.sameReceipt:rules.matches;
  if(port.name!=='ht-destination'||!flow||flow.destination||!match(flow.job,sender.url)||
     sender.origin!==new URL(sender.url).origin)return port.disconnect();
  flow.destination=port;
  port.onDisconnect.addListener(()=>{
    if(flow.destination!==port)return;
    flow.destination=null;
    if(!flow.clicked)finish(flow,'error');
  });
  port.onMessage.addListener(m=>respond(flow,port,m));
  send(port,{type:flow.clicked?'receipt':'inspect',job:flow.job});
});
chrome.tabs.onRemoved.addListener(id=>{
  const flow=openTabs.get(id);
  if(flow)finish(flow,'error');
});
