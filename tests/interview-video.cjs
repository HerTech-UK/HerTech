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
    calls:[],requests:[],tracks:[],recognisers:[],spoken:[],offset:0,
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
  Object.defineProperty(window,'speechSynthesis',{value:{
    getVoices:()=>[{localService:true,lang:'zh-CN'},{localService:true,lang:'en-US'},
      ...[false,true].map(localService=>({localService,lang:'en-GB'}))],
    speak(msg){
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

async function exercise(browser,width,language){
  const context=await browser.newContext({locale:'en-GB',viewport:{width,height:844},serviceWorkers:'block'});
  const errors=[];
  try{
    await context.addInitScript(fixtures,language);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      const localModel=url.origin===origin&&(url.pathname==='/vendor/facefinder.bin'||url.pathname.startsWith('/vendor/interviewer/'));
      if(req.method()!=='GET'||(['fetch','xhr'].includes(req.resourceType())&&!localModel))errors.push('Unexpected '+req.method()+' to '+url.hostname);
      if(url.origin!==origin)return route.fulfill({contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
      const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
      return route.fulfill({status:404,body:''});
    });
    const p=await context.newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',dialog=>dialog.accept());
    const camera=p.locator('[data-hi=camera]'),pause=p.locator('[data-hi=pause]');
    const question=p.locator('#hi-question'),transcript=p.locator('#hi-transcript');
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
      if(stage!=='review'){
        await p.waitForFunction(()=>{
          const host=document.querySelector('#hi-person'),poster=host?.querySelector('img');
          return host?.clientWidth>0&&host.clientHeight>0&&
            (host.querySelector('canvas:not([hidden])')||(!poster?.hidden&&poster?.naturalWidth>0));
        });
      }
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
    // released when the review appears. Only the job context and spoken text are sent.
    await open();
    const role='Embedded robotics engineer',company='Fenwick Robotics';
    const advert='Calibrate lidar sensors for warehouse robots. Explain how you validate an interface and reduce measurement error.';
    const turns=[
      {question:'Which sensor did you test on the robot?',answer:'I tested a lidar sensor in a robotics project.'},
      {question:'How did you check the sensor?',answer:'I checked the readings against a ruler.'},
      {question:'What did you change?',answer:'I corrected the offset and repeated the test.'}
    ];
    const report={strengths:'A clear example.',improvements:'Explain the impact.',practice:'Rehearse a comparison.'};
    const expected=n=>({name:'career-coach',body:{task:'mock',role,company,advert,turns:turns.slice(0,n),lang:'en',consent:true}});
    const reply=data=>p.evaluate(data=>{qa.reply={ok:true,...data};},data);
    const calls=()=>p.evaluate(()=>qa.calls);
    const jump=async ms=>{
      await p.evaluate(ms=>{qa.offset+=ms;},ms);
      await p.waitForTimeout(310); // Let the interval observe the new monotonic time.
    };
    const waitForMic=async()=>{
      await p.waitForFunction(()=>!!qa.active);
      assert.equal(await p.evaluate(()=>qa.active.lang),'en-GB');
    };
    const countIn=async()=>{
      await p.locator('#hi-live[data-phase=prepare]').waitFor();
      assert(!await p.evaluate(()=>!!qa.active),'Recognition must wait for the preparation countdown');
      await jump(3300);
      await waitForMic();
    };
    const clock=p.locator('#hi-clock');
    const duration=p.locator('#hi-duration');
    assert.equal(await duration.inputValue(),'90');
    const seconds=language==='zh'?(width===390?60:120):(width===390?180:90);
    assert.deepEqual(await duration.locator('option').evaluateAll(list=>list.map(o=>o.value)),['60','90','120','180']);
    assert.equal(await p.isChecked('#hi-silence'),false);
    await duration.selectOption(String(seconds));
    await p.fill('#hi-role',role);await p.fill('#hi-advert',advert);
    await p.check('#hi-consent');
    await p.locator('#hi-setup').evaluate(form=>form.requestSubmit());
    assert.deepEqual(await calls(),[],'Company is required before starting video practice');
    await p.fill('#hi-company',company);
    await camera.click();await live();await capture('setup');
    await p.check('#hi-consent');
    await reply({question:turns[0].question,feedback:'',report:null});
    assert.deepEqual(await calls(),[]);
    await p.evaluate(()=>{qa.denyMic=true;});
    await p.click('#hi-start');
    await p.locator('#hi-error').waitFor();
    assert.deepEqual(await calls(),[],'Microphone denial must not spend quota');
    assert.equal(await p.inputValue('#hi-company'),company);
    await p.evaluate(()=>{qa.denyMic=false;});
    if(!await p.evaluate(()=>document.querySelector('#hi-video')?.srcObject?.active)){
      await camera.click();await live();
    }
    await p.check('#hi-consent');
    await p.evaluate(text=>{qa.waitForQuestion=text;},turns[0].question);
    await p.click('#hi-start');
    await p.locator('#hi-live').waitFor();
    await question.filter({hasText:turns[0].question}).waitFor();await live();
    await p.waitForFunction(()=>!!qa.completeQuestion);
    assert.deepEqual(await calls(),[expected(0)]);
    assert.equal(await p.locator('[data-hi=listen], #hi-answer, #hi-send').count(),0);
    assert.equal(await p.evaluate(()=>qa.recognisers.length),0,'The interviewer must finish before recognition begins');
    assert(await p.evaluate(()=>qa.requests.some(r=>r.audio)),'Missing microphone permission preflight');
    await capture('interviewer');
    await p.evaluate(()=>qa.completeQuestion());
    assert.equal(await p.evaluate(()=>qa.recognisers.length),0,'Allow time for preparation');
    await countIn();
    await clock.waitFor();
    const preview='I tested a light';
    await p.evaluate(text=>qa.active.result(text,false),preview);
    await transcript.filter({hasText:preview}).waitFor();
    await p.evaluate(text=>qa.active.result(text,true),turns[0].answer);
    await transcript.filter({hasText:turns[0].answer}).waitFor();
    await capture('speaking');
    assert.deepEqual(await calls(),[expected(0)],'Speech alone must not send before the time limit');

    // A paused clock stays frozen even when more than a full answer window elapses.
    await jump(4000);
    await pause.click();await p.waitForFunction(()=>!qa.active);
    const frozen=await clock.innerText();
    await jump((seconds+5)*1000);
    assert.equal(await clock.innerText(),frozen);
    assert.deepEqual(await calls(),[expected(0)]);
    await pause.click();await waitForMic();
    await transcript.filter({hasText:turns[0].answer}).waitFor();
    for(let i=0;i<3;i++){
      if(i===1){
        await p.evaluate(()=>qa.active.deny());await p.waitForFunction(()=>!qa.active);
        await p.locator('[data-hi=retry-turn]').waitFor();
        await jump((seconds+5)*1000);
        assert.deepEqual(await calls(),[expected(0),expected(1)],'Permission denial must not submit an answer');
        await p.click('[data-hi=retry-turn]');await waitForMic();
        if(width===1366&&language==='en'){
          for(const exercise of ['empty','network','privacy']){
            if(exercise==='network')await p.evaluate(()=>qa.active.emit('error',{error:'network'}));
            if(exercise==='privacy')await p.evaluate(()=>qa.active.result('My name is Example.',true));
            await jump((seconds+1)*1000);
            await p.locator('[data-hi=retry-turn]').waitFor();
            assert.deepEqual(await calls(),[expected(0),expected(1)],exercise+' must not submit');
            await p.click('[data-hi=retry-turn]');await waitForMic();
          }
        }
      }
      await reply({question:turns[i+1]?.question||'',feedback:'Describe how you measured the outcome.',report:i===2?report:null});
      if(i===1){
        await p.evaluate(text=>qa.active.result(text+" That's my answer.",true),turns[i].answer);
      }else{
        if(i===2){
          await p.evaluate(text=>qa.active.result(text,true),turns[i].answer);
          // Distinguish the 60, 90, 120 and 180 second settings from a fixed clock.
          await jump((seconds-10)*1000);
          assert.deepEqual(await calls(),[0,1,2].map(expected));
          await jump(11500);
        }else await jump((seconds+1)*1000);
      }
      if(i<2){
        await question.filter({hasText:turns[i+1].question}).waitFor();await live();
        await countIn();
        assert.deepEqual(await calls(),Array.from({length:i+2},(_,n)=>expected(n)));
      }else{
        await p.locator('#hi-report').waitFor();await stopped();await capture('review');
        const history=await p.locator('#hi-report').textContent();
        for(const turn of turns)assert(history.includes(turn.answer));
      }
    }
    await jump((seconds+10)*1000);
    assert.deepEqual(await calls(),[0,1,2,3].map(expected),'Exactly one call per question and one review');
    const storage=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    for(const text of [company,advert,role,preview,...turns.map(t=>t.answer)])assert(!storage.includes(text));
    assert(await p.evaluate(()=>qa.spoken.every(s=>s.local&&s.lang==='en-GB'&&s.locale==='en-GB')),'Only the local UK voice should be selected');
    assert.deepEqual(await p.evaluate(()=>!!qa.overlap),false,'Playback and recognition must not overlap');
    assert(await p.evaluate(()=>qa.spoken.some(s=>s.text.includes('I’m Eleanor'))));
    assert(await p.evaluate(()=>qa.spoken.some(s=>s.text.includes('end of the interview'))));
    for(const turn of turns)assert(await p.evaluate(text=>qa.spoken.some(s=>s.text===text),turn.question));
    if(width===1366&&language==='en'){
      // A failed model request must not create an automatic retry loop.
      // An explicit reconnect reuses the same transcript and advances one round.
      await open();
      await p.fill('#hi-role',role);await p.fill('#hi-company',company);await p.fill('#hi-advert',advert);
      // Silence is opt-in. The virtual mic otherwise emits a tone.
      await p.evaluate(()=>{AnalyserNode.prototype.getByteTimeDomainData=buffer=>buffer.fill(128);});
      await p.check('#hi-silence');
      await p.check('#hi-consent');
      await reply({question:turns[0].question,feedback:'',report:null});
      await p.click('#hi-start');await countIn();
      await jump(6400);
      assert.deepEqual(await calls(),[expected(0)],'Waiting before speaking must not send an empty answer');
      await p.evaluate(answer=>{
        qa.active.result(answer,true);
        qa.reply={ok:false,error:'unavailable'};
      },turns[0].answer);
      await jump(5400);
      const reconnect=p.locator('[data-hi=retry-connection]');
      await reconnect.waitFor();
      await transcript.filter({hasText:turns[0].answer}).waitFor();
      await jump(94000);
      assert.deepEqual(await calls(),[expected(0),expected(1)]);
      assert(!await p.evaluate(()=>!!qa.active));
      await reply({question:turns[1].question,feedback:'Describe a measurement.',report:null});
      await reconnect.click();await countIn();
      assert.deepEqual(await calls(),[expected(0),expected(1),expected(1)]);
      await leave();await stopped();
      await jump(94000);
      assert.equal((await calls()).length,3,'Leaving an active turn must stop the deadline');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'British speech, mic recovery, pause, timer',seconds,'early finish, one call per turn, cleanup and privacy');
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
