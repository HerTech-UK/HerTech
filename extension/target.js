// Shared by the isolated scripts and extension service worker.
(() => {
  'use strict';
  const site='https://hertech.uk';
  const providers=new Map([
    ['boards.greenhouse.io','greenhouse'],['job-boards.greenhouse.io','greenhouse'],
    ['jobs.lever.co','lever'],['jobs.ashbyhq.com','ashby']
  ]);
  const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  const vendorPath={lever:'apply',ashby:'application'};
  function target(value){
    if(typeof value!=='string'||value.length>4096||/[\s\\]/.test(value))return null;
    let url;
    try{url=new URL(value);}catch{return null;}
    const provider=providers.get(url.hostname);
    if(url.protocol!=='https:'||url.port||url.username||url.password||!provider)return null;
    const [,company,part,tail,...extra]=url.pathname.replace(/\/$/,'').split('/');
    if(!company||!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(company)||extra.length)return null;
    const green=provider==='greenhouse';
    if(green?part!=='jobs'||!/^\d{1,20}$/.test(tail):!uuid.test(part)||(tail!==undefined&&tail!==vendorPath[provider]))return null;
    const job=green?tail:part;
    // Only the path identifies a vacancy. Never carry redirect or job overrides.
    for(const [name,val] of url.searchParams){
      if(/^(?:job|job_id|jobid|gh_jid|ashby_jid)$/i.test(name)&&val!==job)return null;
    }
    const canonical=new URL('/'+company+'/'+(green?'jobs/'+job:job+'/'+vendorPath[provider]),url.origin);
    for(const key of ['gh_src','lever-source','source','ashby-source','utm_source']){
      const value=url.searchParams.get(key);
      if(value&&/^[\w .-]{1,100}$/.test(value))canonical.searchParams.set(key,value);
    }
    if(green)canonical.hash='app';
    return {provider,company,job,url:canonical.href,form:green||tail===vendorPath[provider]};
  }
  function matches(expected,value){
    const actual=target(value);
    return !!(expected&&actual&&actual.form&&actual.provider===expected.provider&&
      actual.company===expected.company&&actual.job===expected.job);
  }
  // Tracking parameters and the two Greenhouse hostnames do not identify
  // different vacancies. Share this identity with both submission paths.
  const jobKey=job=>job?[job.provider,job.company,job.job].join(':').toLowerCase():'';
  function profile(data){
    const out={};
    for(const name of ['firstName','lastName','email','phone']){
      const value=typeof data?.[name]==='string'?data[name].trim():'';
      if(!value||value.length>254||/[\u0000-\u001f\u007f]/.test(value))continue;
      if(name==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))continue;
      if(name==='phone'&&!/^[\d+(). -]{5,35}$/.test(value))continue;
      if(name.endsWith('Name')&&(value.length>100||value.includes('@')))continue;
      out[name]=value;
    }
    return out;
  }
  function receipt(value){
    let url;
    try{url=new URL(value);}catch{return null;}
    url.pathname=url.pathname.replace(/\/(?:thanks|thank-you|confirmation|submitted|success)\/?$/i,'');
    return target(url.href);
  }
  function sameReceipt(expected,value){
    const actual=receipt(value);
    return !!(expected&&actual&&actual.provider===expected.provider&&actual.company===expected.company&&actual.job===expected.job);
  }
  const api=Object.freeze({site,target,jobKey,matches,receipt,sameReceipt,profile,limit:5*1024*1024,batchLimit:10});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else globalThis.HTApplyRules=api;
})();
