// British English interview audio. The caller controls consent, turn length and submission.
(() => {
  'use strict';
  const locale='en-GB';
  const recogniser=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
  const supported=()=>typeof recogniser()==='function';
  let cancelReader,abortListener;
  const stopRead=()=>cancelReader?.();
  function read(text,{audio,allowRemote=false,onstart,onboundary}={}){
    stopRead();
    // Never start an interviewer voice over an active answer.
    if(abortListener)return Promise.resolve('cancelled');
    const synth=window.speechSynthesis,Utterance=window.SpeechSynthesisUtterance;
    return new Promise(resolve=>{
      let current,player,url,timer,done=false,started=false;
      function releaseAudio(){
        const file=player;player=null;
        if(file){
          file.onended=file.onerror=file.onplaying=file.onpause=file.onabort=null;
          try{file.pause();file.removeAttribute('src');file.load();}catch{}
        }
        if(url){URL.revokeObjectURL(url);url=null;}
      }
      function finish(result){
        if(done)return;
        done=true;clearTimeout(timer);cancelReader=null;
        synth?.removeEventListener?.('voiceschanged',choose);
        releaseAudio();
        if(current){
          current.onend=current.onstart=current.onerror=current.onboundary=null;
          if(result!=='done')try{synth.cancel();}catch{}
        }
        resolve(result);
      }
      cancelReader=()=>finish('cancelled');
      function playing(){
        if(done||started)return;
        started=true;
        clearTimeout(timer);
        timer=setTimeout(()=>finish('captions'),Math.min(120000,Math.max(18000,text.length*160)));
        onstart?.();
      }
      function choose(){
        if(done||current)return;
        try{
          const british=synth.getVoices().filter(v=>/^en[-_]GB(?:[-_]|$)/i.test(v.lang));
          const rank=v=>(/natural|neural/i.test(v.name)?60:0)+(/premium|enhanced/i.test(v.name)?40:0)+
            (v.localService?8:0);
          const voice=british.filter(v=>v.localService===true||allowRemote===true).sort((a,b)=>rank(b)-rank(a))[0];
          if(!voice)return;
          clearTimeout(timer);
          synth.removeEventListener?.('voiceschanged',choose);
          const u=current=new Utterance(text);
          u.lang=locale;u.voice=voice;u.rate=0.97;u.pitch=1;
          u.onstart=playing;
          u.onboundary=e=>{
            if(!done&&Number.isInteger(e.charIndex)&&e.charIndex>=0&&e.charIndex<text.length)onboundary?.(e.charIndex);
          };
          u.onend=()=>finish(started?'done':'captions');
          u.onerror=()=>finish('captions');
          timer=setTimeout(()=>finish('captions'),4500);
          synth.speak(u);
        }catch{finish('captions');}
      }
      function fallback(){
        clearTimeout(timer);
        releaseAudio();
        if(done||started||!synth||!Utterance||!text)return finish('captions');
        // Voice discovery may be asynchronous. Some browsers never signal it.
        synth.addEventListener?.('voiceschanged',choose);
        timer=setTimeout(()=>{choose();if(!current)finish('captions');},1500);
        choose();
      }
      if(typeof audio!=='string'||!audio||audio.length>4*1024*1024||!window.Audio)return fallback();
      try{
        // The Edge response contains only base64, never a third-party URL.
        const binary=atob(audio);
        if(!binary.length)return fallback();
        const bytes=new Uint8Array(binary.length);
        for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
        url=URL.createObjectURL(new Blob([bytes],{type:'audio/mpeg'}));
        const file=player=new Audio(url);
        const failed=error=>{
          if(done||player!==file)return;
          // A blocked or interrupted player must not be followed by another
          // automatic attempt (or a microphone start).
          if(started||['NotAllowedError','SecurityError','AbortError'].includes(error?.name))finish('captions');
          else fallback();
        };
        file.onplaying=playing;
        file.onended=()=>finish(started?'done':'captions');
        file.onerror=()=>failed(file.error);
        file.onpause=()=>{if(!file.ended)finish('captions');};
        file.onabort=()=>finish('captions');
        timer=setTimeout(()=>finish('captions'),6000);
        try{
          file.play()?.then(()=>{if(player===file)playing();},failed);
        }catch(error){failed(error);}
      }catch{fallback();}
    });
  }

  function classify(reason){
    switch(reason){
      case 'not-allowed':case 'service-not-allowed':case 'NotAllowedError':case 'SecurityError':return 'denied';
      case 'network':case 'NetworkError':return 'network';
      case 'language-not-supported':case 'NotSupportedError':return 'unsupported';
      case 'audio-capture':case 'NotFoundError':case 'NotReadableError':return 'audio';
      default:return 'other';
    }
  }
  function merge(before,after){
    if(!before||!after)return before||after;
    // A recogniser may repeat its final phrase when restarting or return a cumulative result.
    const a=before.toLowerCase(),b=after.toLowerCase();
    if(a===b||a.endsWith(' '+b))return before;
    if(b.startsWith(a+' '))return after;
    return before+' '+after;
  }
  function listen({onstart,ontext,onerror,onactivity,conversation=false}={}){
    stopRead();
    abortListener?.();
    const Engine=recogniser();
    let active=null,restartTimer,flushTimer,closed=false,finishing=false;
    let rapidEnds=0,started=false,text='',confirmed='',resolveText;
    const result=new Promise(resolve=>{resolveText=resolve;});
    function detach(abort){
      const r=active;active=null;
      if(!r)return;
      r.onresult=r.onstart=r.onend=r.onerror=r.onspeechstart=null;
      if(abort)try{r.abort();}catch{}
    }
    function close(reason,abort=true){
      if(closed)return;
      closed=true;abortListener=null;
      clearTimeout(restartTimer);clearTimeout(flushTimer);detach(abort);
      resolveText(reason?'':text);
      if(reason&&reason!=='cancelled')onerror?.(reason);
    }
    function finish(){
      if(!closed&&!finishing){
        finishing=true;clearTimeout(restartTimer);
        if(!active)close();
        else{
          // stop() can deliver one last corrected sentence after the clock reaches zero.
          flushTimer=setTimeout(()=>close(),1000);
          try{active.stop();}catch{close(conversation?'audio':undefined);}
        }
      }
      return result;
    }
    function begin(){
      if(closed||finishing)return;
      if(!Engine){close('unsupported');return;}
      const before=text,prior=confirmed,opened=Date.now();
      try{
        const r=active=new Engine();
        r.lang=locale;r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
        r.onstart=()=>{
          if(active!==r||finishing||started)return;
          started=true;onstart?.();
        };
        r.onspeechstart=()=>{if(active===r&&!finishing)onactivity?.();};
        r.onresult=event=>{
          if(active!==r)return;
          // Each results list replaces its previous interim hypotheses. Append only to prior sessions.
          let segment='',finals='',interim=false;
          for(const item of Array.from(event.results)){
            const part=item[0]?.transcript?.trim();
            if(!part)continue;
            segment=merge(segment,part);
            if(item.isFinal===true)finals=merge(finals,part);
            else interim=true;
          }
          if(!segment){onactivity?.();return;}
          const next=merge(before,segment);
          confirmed=merge(prior,finals);
          if(next===text&&!conversation)return;
          // An interim phrase may be finalised without a change to the text.
          text=next;ontext?.(text,{final:!interim&&!!finals&&confirmed===text});
          if(text.length>2500)close('length');
        };
        function restart(interrupted){
          if(active!==r)return;
          detach(interrupted);
          if(finishing){close();return;}
          // Ordinary pauses must not cut the answer short. Back off on repeated immediate closures.
          rapidEnds=text===before&&Date.now()-opened<1600?rapidEnds+1:0;
          if(rapidEnds>=5){close('audio');return;}
          restartTimer=setTimeout(begin,250*2**rapidEnds);
        }
        r.onend=()=>restart(false);
        r.onerror=e=>{
          if(active!==r)return;
          if(!conversation&&e.error==='no-speech'){restart(true);return;}
          if(!conversation&&finishing&&e.error==='aborted'){close();return;}
          if(e.error==='no-speech'){close('empty');return;}
          close(classify(e.error));
        };
        r.start();
      }catch(e){close(classify(e?.name));}
    }
    const abort=()=>close('cancelled');
    abortListener=abort;
    // Return the controller before a missing API or synchronous permission error can fire.
    queueMicrotask(begin);
    return {finish,abort};
  }
  window.HTVoice=Object.freeze({read,stopRead,supported,listen});
})();
