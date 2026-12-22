(() => {
  'use strict';
  const rules=globalThis.HTApplyRules;
  const form=globalThis.HTApplicationForm;
  const submit=globalThis.HTApplicationSubmit;
  if(window!==top||!rules.receipt(location.href))return;
  const port=chrome.runtime.connect({name:'ht-destination'});
  let job,timer,done=false,touched=false,clicked=false,proposal=null;
  const stillHere=()=>!done&&rules.matches(job,location.href);
  function stop(){
    done=true;
    clearTimeout(timer);
    proposal=null;
    for(const name of events)removeEventListener(name,intervene,true);
  }
  const events=['input','change','pointerdown','keydown','submit'];
  function intervene(event){if(event.isTrusted)touched=true;}
  for(const name of events)addEventListener(name,intervene,true);
  port.onDisconnect.addListener(stop);
  window.addEventListener('pagehide',()=>{stop();port.disconnect();},{once:true});
  function watchReceipt(){
    if(done||!rules.sameReceipt(job,location.href))return;
    if(submit.confirmed()){
      port.postMessage({type:'confirmed'});
      stop();
    }else timer=setTimeout(watchReceipt,400);
  }
  function eligible(result,profile){
    return !touched&&stillHere()&&submit.button(form.find(),result,profile);
  }
  port.onMessage.addListener(packet=>{
    if(done)return;
    if(packet.type==='receipt'){
      job=packet.job;
      watchReceipt();
    }else if(packet.type==='inspect'){
      job=packet.job;
      const until=Date.now()+13000;
      let firstMatch=0;
      function poll(){
        if(!stillHere()||Date.now()>until){stop();port.disconnect();return;}
        const fields=form.find();
        if(!fields)firstMatch=0;
        else{
          if(!firstMatch)firstMatch=Date.now();
          if(Date.now()-firstMatch>(fields.get('resume')?350:2500)){
            port.postMessage({type:'ready'});
            return;
          }
        }
        timer=setTimeout(poll,260);
      }
      poll();
    }else if(packet.type==='fill'){
      const fields=stillHere()&&form.find();
      let result={fields:[],uploaded:false,complete:false};
      try{if(fields)result=form.fill(fields,packet.profile,packet.pdf,stillHere);}catch{/* hand off */}
      const profile=packet.profile;
      if(!packet.submit||!result.uploaded){
        stop();
        port.postMessage({type:'result',...result});
        return;
      }
      // Leave time for dynamic validation. Check the same button again after
      // the background worker reserves this vacancy for a single attempt.
      timer=setTimeout(()=>{
        if(done)return;
        let button;
        try{button=eligible(result,profile);}catch{/* no click */}
        if(button)proposal={button,result,profile};
        port.postMessage({type:'result',...result,eligible:!!button});
      },1800);
    }else if(packet.type==='go'&&!clicked&&proposal){
      const {button,result,profile}=proposal;
      proposal=null;
      if(eligible(result,profile)!==button){
        stop();
        return port.postMessage({type:'blocked'});
      }
      clicked=true;
      port.postMessage({type:'clicked'});
      button.click();
      watchReceipt();
    }
  });
})();
