(() => {
  'use strict';
  const rules=globalThis.HTApplyRules;
  const form=globalThis.HTApplicationForm;
  const submit=globalThis.HTApplicationSubmit;
  if(window!==top||!rules.receipt(location.href))return;
  const port=chrome.runtime.connect({name:'ht-destination'});
  let job,timer,done=false,touched=false,clicked=false,proposal=null,watching=false;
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
  function review(result,button){
    let reasons=[];
    if(!button){
      try{reasons=submit.reasons(form.find(),result);}catch{reasons=['review'];}
    }
    port.postMessage({type:'result',...result,eligible:!!button,reasons});
  }
  port.onMessage.addListener(async packet=>{
    if(done)return;
    if(packet.type==='receipt'){
      job=packet.job;
      watchReceipt();
    }else if(packet.type==='watch'&&!watching){
      clearTimeout(timer);
      proposal=null;
      watching=true;
      // Handoff never counts as an employer acknowledgement. Only a newly
      // observed confirmation on the same job can complete it.
      if(job&&rules.sameReceipt(job,location.href)&&!submit.confirmed())watchReceipt();
    }else if(packet.type==='inspect'){
      job=packet.job;
      const until=Date.now()+13000;
      let firstMatch=0;
      function poll(){
        if(!stillHere()){stop();port.disconnect();return;}
        if(Date.now()>until){
          port.postMessage({type:'result',fields:[],uploaded:false,eligible:false,complete:false,reasons:['form']});
          return;
        }
        const fields=form.find();
        if(!fields)firstMatch=0;
        else{
          if(!firstMatch)firstMatch=Date.now();
          if(Date.now()-firstMatch>(fields.get('resume')?350:2500)){
            if(!touched)(fields.get('email')?.form||fields.get('email'))?.scrollIntoView({block:'start',behavior:'instant'});
            port.postMessage({type:'ready'});
            return;
          }
        }
        timer=setTimeout(poll,260);
      }
      poll();
    }else if(packet.type==='fill'){
      const canFill=()=>stillHere()&&!touched&&!watching&&!submit.confirmed();
      let result={fields:[],uploaded:false,complete:false};
      const profile=packet.profile;
      try{
        const fields=canFill()&&form.find();
        if(fields){
          await form.selectDial(fields,profile,canFill);
          const current=canFill()&&form.find();
          if(current)result=form.fill(current,profile,packet.pdf,canFill);
        }
      }catch{/* hand off */}
      if(done||watching)return;
      if(!packet.submit||!result.uploaded)return review(result,null);
      // Leave time for dynamic validation. Check the same button again after
      // the background worker reserves this vacancy for a single attempt.
      timer=setTimeout(()=>{
        if(done||watching)return;
        let button;
        try{
          result.uploaded=form.attached(form.find()?.get('resume'));
          button=eligible(result,profile);
        }catch{/* no click */}
        if(button)proposal={button,result,profile};
        review(result,button);
      },1800);
    }else if(packet.type==='go'&&!clicked&&proposal){
      const {button,result,profile}=proposal;
      proposal=null;
      if(eligible(result,profile)!==button){
        return port.postMessage({type:'blocked'});
      }
      clicked=true;
      port.postMessage({type:'clicked'});
      button.click();
      watchReceipt();
    }
  });
})();
