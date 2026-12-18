'use strict';
// node tests/interview-video.cjs. Optional HT_VIDEO_SHOTS=<directory> for screenshots.
// All streams, voices, recognition results, users and API replies are simulated.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const site=path.resolve(__dirname,'..');
const origin='https://hertech.test';
const shots=process.env.HT_VIDEO_SHOTS;

function fixtures(language){
  localStorage.setItem('hertech-lang',language);
  const users=['alpha','beta'].map(id=>({id,name:id,bio:'QA',created_at:'2025-01-01',email_confirmed_at:'2025-01-02'}));
  let current=users[0],notify;
  const qa=window.qa={
    calls:[],requests:[],tracks:[],recognisers:[],spoken:[],
    switchTo(id){current=users.find(u=>u.id===id);notify('SIGNED_IN',{user:current});}
  };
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
        select(){return this;},order(){return this;},limit(){return this;},eq(){return this;},
        gt(){return this;},neq(){return this;},async maybeSingle(){return {data:null};},
        then(ok,fail){return Promise.resolve({data}).then(ok,fail);}
      };
    },
    functions:{async invoke(name,{body}){
      if(name==='notify')return {data:null};
      qa.calls.push({name,body:structuredClone(body)});
      return {data:qa.reply};
    }}
  })};

  // Real MediaStream tracks from a synthetic canvas: assigning srcObject, playing
  // the preview and checking readyState all exercise Chromium's own video element.
  const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async options=>{
    qa.requests.push(structuredClone(options));
    if(qa.virtual){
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
  const locale=language==='zh'?'zh-CN':'en-GB';
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text;}}});
  let speaking;
  Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[false,true].map(localService=>({localService,lang:locale})),
    speak(msg){
      qa.spoken.push({local:msg.voice?.localService,text:msg.text});
      speaking=msg;msg.onstart?.({type:'start'});
      setTimeout(()=>{if(speaking===msg){speaking=null;msg.onend?.({type:'end'});}},30);
    },
    cancel(){speaking=null;}
  }});
  class Recognition extends EventTarget{
    emit(type,params={}){
      const event=Object.assign(new Event(type),params);
      this.dispatchEvent(event);this['on'+type]?.(event);
    }
    start(){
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

async function exercise(browser,width,language){
  const context=await browser.newContext({locale:'en-GB',viewport:{width,height:844},serviceWorkers:'block'});
  const errors=[];
  try{
    await context.addInitScript(fixtures,language);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      const localModel=url.origin===origin&&url.pathname==='/vendor/facefinder.bin'&&!url.search;
      if(req.method()!=='GET'||(['fetch','xhr'].includes(req.resourceType())&&!localModel))errors.push('Unexpected '+req.method()+' to '+url.hostname);
      if(url.origin!==origin)return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
      const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const p=await context.newPage();
    p.setDefaultTimeout(5500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',dialog=>dialog.accept());
    const camera=p.locator('[data-hi=camera]'),listen=p.locator('[data-hi=listen]');
    const answer=p.locator('#hi-answer'),question=p.locator('#hi-question');
    let pageNo=0;
    const open=async()=>{
      // A hash-only navigation would keep the previous mock permission state.
      await p.goto(origin+'/?run='+(++pageNo)+'#interview');
      await p.waitForFunction(code=>me?.id==='alpha'&&lang===code&&db.loaded&&!db.failed,language);
      await camera.waitFor();
      assert.deepEqual(await p.evaluate(()=>[qa.requests.length,qa.recognisers.length,qa.calls.length]),[0,0,0]);
    };
    const live=()=>p.waitForFunction(()=>{
      const video=document.querySelector('#hi-video');
      return video?.srcObject?.active&&video.muted&&video.videoWidth>0;
    });
    const stopped=()=>p.waitForFunction(()=>qa.tracks.length>0&&qa.tracks.every(t=>t.readyState==='ended')&&!qa.active);
    const leave=async()=>{
      await p.evaluate(()=>{location.hash='#writing';});
      await p.locator('#hi-page').waitFor({state:'detached'});
    };
    const capture=async stage=>{
      const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert(overflow<=1,stage+' overflow '+overflow+'px at '+width+' '+language);
      if(shots)await p.screenshot({path:path.join(shots,language+'-'+width+'-'+stage+'.png'),fullPage:true,animations:'disabled'});
    };
    await open();
    if(width===1366&&language==='en'){
      // Chromium is explicitly launched with generated camera and mic input.
      await p.evaluate(()=>{qa.virtual=true;});
      await camera.click();await live();
      await p.click('[data-hi=check-mic]');
      await p.waitForFunction(()=>qa.tracks.some(t=>t.kind==='audio'&&t.readyState==='live'));
      await p.waitForFunction(()=>document.querySelector('.hi-meter .on')!==null);
      await p.waitForFunction(()=>qa.tracks.some(t=>t.kind==='audio'&&t.readyState==='ended'),null,{timeout:9000});
      await live();
      await p.click('[data-hi=check-mic]');
      await p.waitForFunction(()=>qa.tracks.some(t=>t.kind==='audio'&&t.readyState==='live'));
      await leave();await stopped();
      console.log('PASS Chromium virtual devices, mic level, timed release and navigation cleanup');
      await open();
    }
    await capture('welcome');
    await camera.click();await live();
    assert.equal(await p.evaluate(()=>!!qa.requests[0].audio),false,'Camera preview must not open the microphone');
    await camera.click();await stopped();
    await camera.click();await live();
    await p.evaluate(()=>{
      const track=qa.tracks.at(-1);
      track.stop();track.dispatchEvent(new Event('ended'));
    });
    await p.waitForFunction(()=>!document.querySelector('#hi-video')?.srcObject);
    await camera.click();await live();
    await p.click('[data-hi=mode-text]');await stopped();

    await open();
    await p.evaluate(()=>{qa.denyCamera=true;});
    await camera.click();
    await p.waitForFunction(()=>qa.requests.length===1);
    await p.click('[data-hi=mode-text]');
    assert(await p.locator('#hi-role').isEditable(),'A denied camera must leave text practice available');
    assert.deepEqual(await p.evaluate(()=>[qa.requests.length,qa.tracks.length,qa.calls.length]),[1,0,0]);

    // Stop a live track on navigation, then simulate a late browser permission grant.
    await open();
    await camera.click();await live();await leave();await stopped();
    await open();
    await p.evaluate(()=>{qa.hold=true;});
    await camera.click();await p.waitForFunction(()=>!!qa.release);
    await leave();await p.evaluate(()=>qa.release());await stopped();

    await open();
    await camera.click();await live();
    await p.evaluate(()=>qa.switchTo('beta'));await stopped();

    // Full interview. The camera must survive DOM replacements, but must be
    // released immediately when the review appears. Only reviewed text is sent.
    await open();
    const role='Embedded robotics engineer',advert='Test sensor interfaces.';
    const turns=[
      {question:'Which sensor did you test?',answer:'I tested a lidar sensor in a robotics project.'},
      {question:'How did you check the sensor?',answer:'I checked the readings against a ruler.'},
      {question:'What did you change?',answer:'I corrected the offset and repeated the test.'}
    ];
    const report={strengths:'A clear example.',improvements:'Explain the impact.',practice:'Rehearse a comparison.'};
    const expected=n=>({name:'career-coach',body:{task:'mock',role,advert,turns:turns.slice(0,n),lang:language,consent:true}});
    const reply=data=>p.evaluate(data=>{qa.reply={ok:true,...data};},data);
    const calls=()=>p.evaluate(()=>qa.calls);
    await p.fill('#hi-role',role);await p.fill('#hi-advert',advert);
    await camera.click();await live();await capture('setup');
    await p.check('#hi-consent');
    await reply({question:turns[0].question,feedback:'',report:null});
    assert.deepEqual(await calls(),[]);
    await p.click('#hi-start');
    await question.filter({hasText:turns[0].question}).waitFor();await live();
    await p.waitForFunction(text=>qa.spoken.some(msg=>msg.local&&msg.text===text),turns[0].question);
    assert.equal(await p.evaluate(()=>qa.recognisers.length),0,'No automatic dictation');
    await listen.click();await p.waitForFunction(()=>!!qa.active);
    assert.equal(await p.evaluate(()=>qa.active.lang.slice(0,2)),language);
    const preview='I tested a light';
    await p.evaluate(text=>qa.active.result(text,false),preview);
    await p.waitForFunction(text=>document.querySelector('#hi-answer').value.includes(text)||document.querySelector('#hi-page').innerText.includes(text),preview);
    await capture('speaking');
    const final='I tested a lidar sensor.';
    await p.evaluate(text=>qa.active.result(text,true),final);
    await listen.click();await p.waitForFunction(()=>!qa.active);
    await p.waitForFunction(text=>document.querySelector('#hi-answer').value.trim()===text,final);
    assert(await answer.isEditable());
    assert.deepEqual(await calls(),[expected(0)],'No auto-submit of a transcript');

    for(let i=0;i<3;i++){
      if(i===1){
        await listen.click();await p.waitForFunction(()=>!!qa.active);
        await p.evaluate(()=>qa.active.deny());await p.waitForFunction(()=>!qa.active);
        assert(await answer.isEditable(),'Microphone denial must leave a text fallback');
        assert.deepEqual(await calls(),[expected(0),expected(1)]);
      }
      await answer.fill(turns[i].answer);
      await reply({question:turns[i+1]?.question||'',feedback:'Describe how you measured the outcome.',report:i===2?report:null});
      await p.click('#hi-send');
      if(i<2){
        await question.filter({hasText:turns[i+1].question}).waitFor();await live();
        assert.equal(await answer.inputValue(),'');
      }else{
        await p.locator('#hi-report').waitFor();await stopped();await capture('review');
        const history=await p.locator('#hi-report').textContent();
        for(const turn of turns)assert(history.includes(turn.answer));
      }
    }
    assert.deepEqual(await calls(),[0,1,2,3].map(expected));
    const storage=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    for(const text of [role,preview,final,...turns.map(t=>t.answer)])assert(!storage.includes(text));
    assert(await p.evaluate(()=>qa.spoken.every(s=>s.local)),'No remote voice');
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'video, delayed permission, track shutdown, microphone denial, transcript, private three-turn history');
  }finally{await context.close();}
}

(async()=>{
  if(shots)fs.mkdirSync(shots,{recursive:true});
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking',
    '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try{
    for(const width of [1366,390])for(const language of ['en','zh'])await exercise(browser,width,language);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
