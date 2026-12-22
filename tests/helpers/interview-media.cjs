'use strict';
// Shared by studio and direct interview tests. Runs inside the isolated browser context.
function fixtures(language){
  localStorage.setItem('hertech-lang',language);
  const users=['alpha','beta'].map(id=>({id,name:id,bio:'QA',created_at:'2025-01-01',email_confirmed_at:'2025-01-02'}));
  let current=users[0],notify;
  const qa=window.qa={
    calls:[],requests:[],tracks:[],recognisers:[],spoken:[],clips:[],offset:0,
    switchTo(id){current=users.find(u=>u.id===id);notify('SIGNED_IN',{user:current});}
  };
  // Move the application's monotonic clock without disabling animation frames,
  // real media cleanup, or the timer callbacks which observe elapsed time.
  const now=performance.now.bind(performance);
  Object.defineProperty(performance,'now',{value:()=>now()+qa.offset});
  window.supabase={createClient:()=>({
    auth:{
      async getSession(){return {data:{session:{user:current}}};},
      onAuthStateChange(fn){notify=fn;}
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    async rpc(){return {data:[]};},
    from(table){
      const data=table==='profiles'?users:[];
      return {
        insert(row){
          if(table!=='applications')throw new Error('Unexpected write');
          (qa.applications??=[]).push(row);
          this.row={...row,id:'qa-job'};
          return this;
        },
        async single(){return {data:this.row};},
        select(){return this;},order(){return this;},limit(){return this;},eq(){return this;},
        gt(){return this;},neq(){return this;},async maybeSingle(){return {data:null};},
        then(ok,fail){return Promise.resolve({data}).then(ok,fail);}
      };
    },
    functions:{async invoke(name,{body}){
      if(name==='notify')return {data:null};
      qa.calls.push({name,body:structuredClone(body)});
      const data=qa.reply;
      if(qa.holdReply)await new Promise(resolve=>{qa.resumeReply=()=>{qa.holdReply=false;resolve();};});
      return {data};
    }}
  })};

  // Real MediaStream tracks from a synthetic canvas: assigning srcObject, playing
  // the preview and checking readyState all exercise Chromium's own video element.
  const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async options=>{
    qa.requests.push(structuredClone(options));
    if(options.audio&&qa.denyMic)throw new DOMException('Microphone denied','NotAllowedError');
    if(qa.virtual||options.audio){
      const stream=await capture(options);
      qa.tracks.push(...stream.getTracks());
      return stream;
    }
    if(qa.hold)await new Promise(resolve=>{qa.release=resolve;});
    if(qa.denyCamera||!options.video)throw new DOMException('Denied by user','NotAllowedError');
    const canvas=document.createElement('canvas');
    canvas.width=640;canvas.height=480;
    const ctx=canvas.getContext('2d'),gradient=ctx.createLinearGradient(0,0,640,480);
    gradient.addColorStop(0,'#35487f');gradient.addColorStop(1,'#9992bd');
    const stream=canvas.captureStream(5);
    const track=stream.getVideoTracks()[0];
    qa.tracks.push(track);
    function paint(){
      if(track.readyState==='ended')return;
      ctx.fillStyle=gradient;ctx.fillRect(0,0,640,480);
      requestAnimationFrame(paint);
    }
    paint();
    return stream;
  }});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text;}}});
  let speaking;
  // Model the built-in player separately from browser speech synthesis. Only a
  // local object URL is acceptable, even when the question has an audio reply.
  const makeURL=URL.createObjectURL.bind(URL),releaseURL=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=blob=>{
    const url=makeURL(blob);
    if(blob.type==='audio/mpeg')qa.clips.push({url,size:blob.size,released:false});
    return url;
  };
  URL.revokeObjectURL=url=>{
    const clip=qa.clips.find(clip=>clip.url===url);
    if(clip)clip.released=true;
    releaseURL(url);
  };
  window.Audio=class{
    constructor(url){this.src=url;}
    async play(){
      if(qa.active||speaking)qa.overlap=true;
      qa.clipURL=this.src;
      if(qa.blockAudio)throw new DOMException('Autoplay blocked','NotAllowedError');
      speaking=this;
      this.onplaying?.();
      const ended=this.onended;
      qa.endClip=()=>{if(speaking===this)speaking=null;ended?.();};
    }
    pause(){if(speaking===this)speaking=null;}
    removeAttribute(){this.src='';}
    load(){}
  };
  Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{localService:true,lang:'zh-CN'},{localService:true,lang:'en-US'},
      ...[false,true].map(localService=>({localService,lang:'en-GB'}))],
    speak(msg){
      if(qa.active||speaking)qa.overlap=true;
      qa.spoken.push({local:msg.voice?.localService,locale:msg.voice?.lang,lang:msg.lang,text:msg.text});
      speaking=msg;msg.onstart?.({type:'start'});
      const end=()=>{if(speaking===msg){speaking=null;msg.onend?.({type:'end'});}};
      if(qa.waitForQuestion===msg.text)qa.completeQuestion=end;
      else setTimeout(end,30);
    },
    cancel(){speaking=null;}
  }});
  class Recognition extends EventTarget{
    emit(type,params={}){
      const event=Object.assign(new Event(type),params);
      this.dispatchEvent(event);this['on'+type]?.(event);
    }
    start(){
      if(qa.active||speaking)qa.overlap=true;
      qa.recognisers.push(this);qa.active=this;
      queueMicrotask(()=>{if(qa.active===this)this.emit('start');});
    }
    result(transcript,isFinal){
      const result=Object.assign([{transcript,confidence:0.93}],{isFinal});
      this.emit('result',{resultIndex:0,results:[result]});
    }
    deny(){this.emit('error',{error:'not-allowed'});this.stop();}
    stop(){
      if(qa.active!==this)return;
      qa.active=null;queueMicrotask(()=>this.emit('end'));
    }
    abort(){this.stop();}
  }
  for(const name of ['SpeechRecognition','webkitSpeechRecognition']){
    Object.defineProperty(window,name,{value:Recognition,configurable:true});
  }
}

module.exports=fixtures;
