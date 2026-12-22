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

async function exercise(browser,width,language){
  const context=await browser.newContext({locale:'en-GB',viewport:{width,height:844},serviceWorkers:'block'});
  const errors=[];
  try{
    await context.addInitScript(fixtures,language);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      const localModel=url.origin===origin&&url.pathname==='/vendor/facefinder.bin';
      if(url.pathname.startsWith('/vendor/interviewer/'))errors.push('Avatar resources must not be requested');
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
    const format=p.locator('#hi-format');
    const open=async(mode='timed')=>{
      // A hash-only navigation would keep the previous mock permission state.
      await p.goto(origin+'/?run='+(++pageNo)+'#interview');
      await p.waitForFunction(code=>me?.id==='alpha'&&lang===code&&db.loaded&&!db.failed,language);
      await camera.waitFor();
      assert.deepEqual(await p.evaluate(()=>[qa.requests.length,qa.recognisers.length,qa.calls.length,qa.spoken.length]),[0,0,0,0]);
      assert.equal(await p.locator('#hi-person,#hi-silence,[data-hi=warm-up]').count(),0);
      assert.equal(await format.inputValue(),'live','The first visit should offer conversation mode');
      if(mode==='timed')await format.selectOption(mode);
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
      assert.equal(await p.locator('#hi-person,#hi-silence,.hi-id').count(),0);
      assert.doesNotMatch(await p.innerText('#hi-page'),/Eleanor/);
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
      {question:'How did you check the sensor?',answer:"I checked the readings against a ruler. That's my answer."},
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
    const clock=p.locator('#hi-clock'),start=p.locator('#hi-start'),consent=p.locator('#hi-consent');
    const action=k=>p.locator('#hi-live [data-hi="'+k+'"]');
    const phase=name=>p.locator('#hi-live[data-phase="'+name+'"]').waitFor();
    const length=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
    const seconds=language==='zh'?(width===390?60:90):(width===390?180:120);
    const ready=async (i,budget=seconds)=>{
      await question.filter({hasText:turns[i].question}).waitFor();
      await phase('prepare');
      assert.equal(await question.getAttribute('lang'),'en-GB');
      assert.equal(await clock.innerText(),length(budget));
      assert(await action('start-answer').isEnabled());
      const before=await p.evaluate(()=>[qa.recognisers.length,qa.spoken.length,qa.requests.length,qa.calls.length]);
      await jump((budget+1)*1000);
      await phase('prepare');
      assert.equal(await clock.innerText(),length(budget),'Reading the question must not consume answer time');
      assert(!await p.evaluate(()=>!!qa.active));
      assert.deepEqual(await p.evaluate(()=>[qa.recognisers.length,qa.spoken.length,qa.requests.length,qa.calls.length]),
        before,'No automatic media, greeting or submission while waiting to start');
    };
    const countIn=async (retry=false)=>{
      await action(retry?'retry-turn':'start-answer').click();
      await phase('countdown');
      await p.locator('#hi-countdown').waitFor();
      assert.equal(await p.evaluate(()=>!!qa.active),false);
      await jump(1150);
      assert.equal(await p.evaluate(()=>!!qa.active),false,'The mic must wait for all three seconds');
      await jump(2100);
      await waitForMic();await phase('answer');
    };
    const readQuestion=async i=>{
      await p.evaluate(text=>{qa.waitForQuestion=text;delete qa.completeQuestion;},turns[i].question);
      await action('read-question').click();
      await p.waitForFunction(()=>!!qa.completeQuestion);
      assert.equal(await p.evaluate(()=>qa.spoken.at(-1).text),turns[i].question);
      assert(!await p.evaluate(()=>!!qa.active));
      await p.evaluate(()=>qa.completeQuestion());
      await phase('prepare');
      assert(!await p.evaluate(()=>!!qa.active),'Read aloud never starts an answer');
    };
    const reviewAndRehearse=async i=>{
      const result=p.locator('#hi-report');
      await result.waitFor();
      const history=await result.textContent();
      for(const value of Object.values(report))assert((await result.innerText()).includes(value),value);
      for(const turn of turns)assert(history.includes(turn.answer)&&history.includes(turn.question));
      assert.equal(await result.locator('[data-hi=drill]').count(),turns.length);
      const before=await calls();
      await result.locator('.hi-log summary').nth(i).click();
      await result.locator('[data-hi=drill]').nth(i).click();
      await question.waitFor();
      assert.equal(await question.innerText(),turns[i].question);
      await countIn();
      const retry='I changed one setting because the sensor drifted. The noise dropped.';
      await p.evaluate(text=>qa.active.result(text,true),retry);
      await action('finish-answer').click();
      await p.locator('#hi-summary').waitFor();
      assert.deepEqual(await p.locator('.vi-answer').allInnerTexts(),[retry,turns[i].answer]);
      await p.locator('[data-hi=end-drill]').click();
      await result.waitFor();
      assert.equal(await result.textContent(),history,'Rehearsal must preserve the original report');
      assert.deepEqual(await calls(),before,'Rehearsal must not spend another AI request');
    };

    const duration=p.locator('#hi-duration');
    assert.equal(await duration.inputValue(),'120');
    assert.deepEqual(await duration.locator('option').evaluateAll(list=>list.map(o=>o.value)),['60','90','120','180']);
    await p.fill('#hi-role',role);await p.fill('#hi-advert',advert);
    assert.equal(await consent.count(),0);
    await start.click();
    assert.deepEqual(await calls(),[],'Company is required before starting video practice');
    await p.fill('#hi-company',company);
    assert(await start.isEnabled());
    await p.locator('#hi-setup').evaluate(form=>form.requestSubmit());
    assert.deepEqual(await calls(),[],'A form event cannot start a session');
    for(const [field,value] of [['#hi-role',role],['#hi-company',company],['#hi-advert',advert]]){
      await p.fill(field,value+' updated');
      assert.equal(await consent.count(),0);
      assert(await start.isEnabled());
      await p.fill(field,value);
    }
    for(const mode of ['live','timed']){
      await format.selectOption(mode);
      assert.equal(await consent.count(),0);
      assert(await start.isEnabled());
    }
    await duration.selectOption('90');
    assert.equal(await consent.count(),0);
    assert(await start.isEnabled());
    await duration.selectOption(String(seconds));
    await camera.click();await live();await capture('setup');
    await reply({question:turns[0].question,feedback:'',report:null});
    await p.evaluate(()=>{qa.denyMic=true;});
    await p.click('[data-hi=check-mic]');
    await p.waitForFunction(()=>qa.requests.some(r=>r.audio));
    assert.deepEqual(await calls(),[],'A failed microphone test must not spend quota');
    assert.equal(await p.inputValue('#hi-company'),company);
    await p.evaluate(()=>{qa.denyMic=false;});
    const preflight=await p.evaluate(()=>qa.requests.length);
    await start.click();
    await ready(0);await live();
    assert.deepEqual(await calls(),[expected(0)]);
    assert.equal(await p.locator('[data-hi=listen], #hi-answer, #hi-send').count(),0);
    assert.deepEqual(await p.evaluate(()=>[qa.recognisers.length,qa.spoken.length,qa.requests.length]),[0,0,preflight]);
    await capture('question');
    await readQuestion(0);
    await countIn();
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
        const cases=width===1366&&language==='en'?['denied','empty','network','privacy']:['denied'];
        for(const kind of cases){
          if(kind==='denied')await p.evaluate(()=>qa.active.deny());
          if(kind==='network')await p.evaluate(()=>qa.active.emit('error',{error:'network'}));
          if(kind==='privacy')await p.evaluate(()=>qa.active.result('My name is Example.',true));
          await jump((seconds+5)*1000);
          await phase('problem');
          assert(!await p.evaluate(()=>!!qa.active));
          assert.deepEqual(await calls(),[expected(0),expected(1)],kind+' must not submit');
          const correction=p.locator('#hi-correction');
          if(kind==='privacy')assert.equal(await correction.inputValue(),'My name is Example.');
          await correction.fill('');
          await countIn(true);
        }
      }
      await reply({question:turns[i+1]?.question||'',feedback:i===0?'Explain how you used Python to check the readings.':'Describe how you measured the outcome.',report:i===2?report:null});
      if(i===1){
        await p.evaluate(text=>qa.active.result(text,true),turns[i].answer);
        await jump(6500);await p.waitForTimeout(400);
        assert.deepEqual(await calls(),[expected(0),expected(1)],'Neither silence nor a phrase should finish a VI answer');
        await action('finish-answer').click();
      }else if(i===2){
        await p.evaluate(text=>qa.active.result(text,true),turns[i].answer);
        await jump((seconds-10)*1000);
        assert.deepEqual(await calls(),[0,1,2].map(expected));
        await jump(11500);
      }else await jump((seconds+1)*1000);
      if(i<2){
        await ready(i+1);await live();
        assert.equal(await p.evaluate(()=>qa.spoken.length),i+1);
        assert.deepEqual(await calls(),Array.from({length:i+2},(_,n)=>expected(n)));
        await readQuestion(i+1);await countIn();
      }else{
        await p.locator('#hi-report').waitFor();await stopped();await capture('review');
        assert.equal(await p.locator('#hi-goal option:checked').innerText(),'Python');
        assert.equal(await p.locator('#hi-training a').getAttribute('href'),'https://docs.python.org/3/tutorial/');
        assert.match(await p.innerText('#hi-training'),/90 min|90 分钟/);
        assert((await p.innerText('[data-hi=target]')).includes(String(seconds)));
        await p.click('[data-hi=target]');
        await phase('prepare');
        await jump((seconds+5)*1000);
        assert.equal(await clock.innerText(),length(seconds),'Project time must not change the speaking clock');
        assert.doesNotMatch(await p.innerText('.vi-goal'),/duplicate|重复的岗位|CSV/i);
        assert(!await p.evaluate(()=>!!qa.active));
        await countIn();
        await p.evaluate(()=>qa.active.result('I used Python to check the readings against our baseline.',true));
        await jump((seconds+2)*1000);
        await p.locator('#hi-summary').waitFor();
        assert.match(await p.innerText('.vi-next q'),/Python/);
        await p.click('[data-hi=again]');
        await phase('prepare');
        assert.equal(await clock.innerText(),length(seconds));
        await action('end-drill').click();
        await reviewAndRehearse(0);
      }
    }
    await jump((seconds+10)*1000);
    assert.deepEqual(await calls(),[0,1,2,3].map(expected),'Exactly one call per question and one review');
    const storage=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    for(const text of [company,advert,role,preview,...turns.map(t=>t.answer)])assert(!storage.includes(text));
    assert.deepEqual(await p.evaluate(()=>qa.spoken),turns.map(turn=>({local:true,locale:'en-GB',lang:'en-GB',text:turn.question})),
      'Only explicitly requested UK questions should be spoken');
    assert(!await p.evaluate(()=>!!qa.overlap),'Playback and recognition must not overlap');

    if(width===1366&&language==='en'){
      // No camera or mic permission should be needed merely to see a question.
      // Failed model requests can be re-sent only by explicit action.
      const startDefault=async (withMic=true)=>{
        await open();
        await p.fill('#hi-role',role);await p.fill('#hi-company',company);await p.fill('#hi-advert',advert);
        await reply({question:turns[0].question,feedback:'',report:null});
        await start.click();await ready(0,120);
        assert.deepEqual(await p.evaluate(()=>[qa.requests.length,qa.spoken.length,qa.recognisers.length]),[0,0,0]);
        if(withMic)await countIn();
      };
      await startDefault();
      await jump(6400);
      assert.deepEqual(await calls(),[expected(0)],'Waiting before speaking must not send an empty answer');
      await p.evaluate(answer=>{
        qa.active.result(answer,true);
        qa.reply={ok:false,error:'unavailable'};
      },turns[0].answer);
      await action('finish-answer').click();await phase('failed');
      assert.equal(await p.inputValue('#hi-correction'),turns[0].answer);
      await jump(124000);
      assert.deepEqual(await calls(),[expected(0),expected(1)]);
      assert(!await p.evaluate(()=>!!qa.active));
      await reply({question:turns[1].question,feedback:'Describe a measurement.',report:null});
      await action('retry-connection').click();await ready(1,120);
      assert.deepEqual(await calls(),[expected(0),expected(1),expected(1)]);
      await countIn();
      await leave();await p.waitForFunction(()=>!qa.active&&qa.tracks.every(t=>t.readyState==='ended'));
      await jump(124000);
      assert.equal((await calls()).length,3,'Leaving an active turn must stop the deadline');
      await startDefault();
      await p.evaluate(answer=>{
        qa.active.result(answer,true);
        qa.active.emit('error',{error:'network'});
      },turns[0].answer);
      await phase('problem');
      assert.equal(await p.inputValue('#hi-correction'),turns[0].answer);
      await action('mode-text').click();
      await p.locator('#hi-answer').waitFor();
      assert.equal(await p.inputValue('#hi-answer'),turns[0].answer);
      assert.deepEqual(await calls(),[expected(0)]);
      assert(!await p.evaluate(()=>!!qa.active));

      // A browser without speech recognition must retain a usable typing path
      // on the same question, with the same privacy guard and no device requests.
      await startDefault(false);
      await p.evaluate(()=>{delete window.SpeechRecognition;delete window.webkitSpeechRecognition;});
      await action('start-answer').click();await phase('problem');
      assert(await action('retry-turn').isHidden());
      assert(await action('send-typed').isDisabled());
      await p.fill('#hi-correction','My name is Example.');
      await action('send-typed').click();
      await phase('problem');
      assert.deepEqual(await calls(),[expected(0)]);
      await p.fill('#hi-correction',turns[0].answer);
      await reply({question:turns[1].question,feedback:'Check your measurements.',report:null});
      await action('send-typed').click();await ready(1,120);
      assert.deepEqual(await calls(),[expected(0),expected(1)]);
      assert.deepEqual(await p.evaluate(()=>[qa.requests.length,qa.spoken.length,qa.recognisers.length]),[0,0,0]);
    }
    console.log('PASS',language,width,'manual UK VI, mic recovery, pause, timer',seconds,'early finish, explicit start, text fallback and privacy');

    const spokenCall=n=>{
      const call=expected(n);
      call.body.voice=true;
      return call;
    };
    const firstClip=Buffer.from('synthetic interview audio').toString('base64');
    const first={question:turns[0].question,feedback:'',report:null};
    const beginLive=async({audio=firstClip,block=false,preview=false}={})=>{
      await open('live');
      assert.deepEqual(await duration.locator('option').evaluateAll(list=>list.map(o=>o.value)),['60','90','120']);
      await p.fill('#hi-role',role);await p.fill('#hi-company',company);await p.fill('#hi-advert',advert);
      await duration.selectOption('60');
      if(preview){await camera.click();await live();}
      await reply({...first,audio});
      await p.evaluate(block=>{qa.blockAudio=block;},block);
      assert.equal(await consent.count(),0);
      assert(await start.isEnabled());
      assert.match(await start.innerText(),/mic|开麦/i);
      assert.equal(await p.locator('#hi-setup a[href="#privacy"]').count(),1);
      assert.equal(await p.evaluate(()=>qa.recognisers.length),0);
      assert.deepEqual(await calls(),[]);
      await start.click();
      await question.filter({hasText:turns[0].question}).waitFor();
      assert.deepEqual(await calls(),[spokenCall(0)]);
      assert.equal(await question.getAttribute('lang'),'en-GB');
      assert.equal(await p.locator('[data-hi=drill]').count(),0,'No rehearsals until the final review');
    };
    const afterPlayback=async()=>{
      await phase('countdown');
      assert(!await p.evaluate(()=>!!qa.active));
      await jump(3150);
      await waitForMic();await phase('answer');
    };
    const silence=p.locator('#hi-silence-countdown');
    const say=(text,final=true)=>p.evaluate(([text,final])=>qa.active.result(text,final),[text,final]);
    const assertClipReleased=async()=>{
      assert(await p.evaluate(()=>qa.clips.length===1&&qa.clips[0].released));
    };
    await beginLive({preview:true});
    await phase('asking');
    await p.waitForFunction(()=>!!qa.endClip);
    assert.deepEqual(await p.evaluate(()=>[qa.clips[0].url===qa.clipURL,qa.clips[0].size,qa.spoken.length]),
      [true,Buffer.from(firstClip,'base64').length,0],'Play returned audio once, without simultaneous browser synthesis');
    await capture('live-question');
    await jump(6500);
    assert(!await p.evaluate(()=>!!qa.active),'Do not record the interviewer');
    await p.evaluate(()=>qa.endClip());
    await afterPlayback();await assertClipReleased();
    await jump(8000);
    assert.deepEqual(await calls(),[spokenCall(0)],'Silence before the answer cannot advance');
    await say('I tested a lidar');
    await jump(8100);
    assert(!await silence.isVisible(),'A short fragment should not trigger submission');
    await say('I tested a lidar sensor');
    await silence.waitFor();
    await jump(3600);
    await say(turns[0].answer,false);
    await silence.waitFor({state:'hidden'});
    await jump(8000);
    assert.deepEqual(await calls(),[spokenCall(0)],'New interim speech suspends the silence deadline');
    await say(turns[0].answer);
    await silence.waitFor();
    await jump(5300);
    assert.deepEqual(await calls(),[spokenCall(0)],'The seven-second pause must not fire early');
    const secondSpeech='Thank you. '+turns[1].question;
    await p.evaluate(text=>{qa.holdReply=true;qa.waitForQuestion=text;},secondSpeech);
    await reply({question:turns[1].question,feedback:'Explain the comparison.',report:null});
    await jump(2100);
    await p.waitForFunction(()=>!!qa.resumeReply);
    assert(!await p.evaluate(()=>!!qa.active));
    await jump(65000);
    assert.deepEqual(await calls(),[0,1].map(spokenCall),'A pending reply cannot trigger a second send');
    await p.evaluate(()=>qa.resumeReply());
    await phase('asking');
    await p.waitForFunction(()=>!!qa.completeQuestion);
    assert.deepEqual(await p.evaluate(()=>qa.spoken),[{local:true,locale:'en-GB',lang:'en-GB',text:secondSpeech}]);
    await p.evaluate(()=>qa.completeQuestion());await afterPlayback();
    await say(turns[1].answer);
    await silence.waitFor();
    await pause.click();await p.waitForFunction(()=>!qa.active);
    const remaining=await clock.innerText();
    await jump(65000);
    assert.equal(await clock.innerText(),remaining);
    assert.deepEqual(await calls(),[0,1].map(spokenCall),'Pause must also suspend silence detection');
    await pause.click();await waitForMic();
    await transcript.filter({hasText:turns[1].answer}).waitFor();
    await reply({question:turns[2].question,feedback:'Explain the change.',report:null});
    await action('finish-answer').click();
    await question.filter({hasText:turns[2].question}).waitFor();
    await afterPlayback();
    assert.equal(await p.evaluate(()=>qa.spoken.at(-1).text),'Thank you. '+turns[2].question);
    assert.deepEqual(await calls(),[0,1,2].map(spokenCall));
    await say(turns[2].answer);await silence.waitFor();
    await reply({question:'',feedback:'Repeatable test.',report});
    await jump(65000); // Both deadlines expire in the same tick.
    await p.locator('#hi-report').waitFor();await stopped();
    await reviewAndRehearse(1);
    assert.deepEqual(await calls(),[0,1,2,3].map(spokenCall),'Each turn should be sent just once');
    assert(!await p.evaluate(()=>!!qa.overlap));
    const stored=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    for(const text of [firstClip,...turns.map(t=>t.answer),...Object.values(report)])assert(!stored.includes(text));

    if(width===1366&&language==='en'){
      // Cancelling playback, including a late ended event, must leave the mic off.
      await beginLive();
      await phase('asking');await p.waitForFunction(()=>!!qa.endClip);
      await action('read-question').click();
      await phase('prepare');await assertClipReleased();
      await p.evaluate(()=>qa.endClip());await jump(65000);
      await phase('prepare');
      assert.deepEqual(await p.evaluate(()=>[qa.recognisers.length,qa.spoken.length]),[0,0]);
      assert.deepEqual(await calls(),[spokenCall(0)]);
      await beginLive({block:true});
      await phase('prepare');await assertClipReleased();
      await jump(65000);
      assert.deepEqual(await p.evaluate(()=>[qa.recognisers.length,qa.spoken.length]),[0,0]);
      await countIn();
      await say(turns[0].answer);
      await p.evaluate(()=>qa.active.emit('error',{error:'network'}));
      await phase('problem');await jump(65000);
      assert.deepEqual(await calls(),[spokenCall(0)],'Recognition failure must never submit an answer');
      await action('mode-text').click();
      assert.equal(await p.inputValue('#hi-answer'),turns[0].answer);
      await reply({question:turns[1].question,feedback:'Explain the comparison.',report:null});
      await p.click('#hi-send');
      await question.filter({hasText:turns[1].question}).waitFor();
      assert.deepEqual(await calls(),[spokenCall(0),expected(1)],'Switching to text must stop requesting audio');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'live audio, UK voice fallback, automatic turn-taking, explicit start, pause, review and rehearsal');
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
