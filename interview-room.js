// Camera frames stay on-device. Only #hi-answer, after review and submit, enters the interview API.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const el=id=>document.getElementById('hi-'+id);
  const btn=name=>document.querySelector('#hi-page [data-hi="'+name+'"]');
  const paths={
    camera:'M3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm13 5 6-4v12l-6-4',
    mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Zm-4 6v1a7 7 0 0 0 14 0v-1m-7 8v3m-3 0h6',
    keys:'M2 5h20v14H2zM6 9h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1M6 12h.1m3 0h.1m3 0h.1m3 0h.1m3 0h.1M8 15h8',
    sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',
    stop:'M6 6h12v12H6z',lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3'
  };
  const icon=k=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true"><path d="${paths[k]}"/></svg>`;
  const recognition=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
  let camera=null,camSerial=0,opening=false,unbind=null,mounted=null,camMessage='';
  let check=null,micSerial=0,checkTimer=0,meterFrame=0;
  let dict=null,ticker=0,stopTimer=0,elapsed=0,spoken='',listeningSince=0;
  const active=()=>!!el('room')&&route().path==='interview'&&!document.hidden;
  const stopTracks=s=>s?.getTracks().forEach(track=>track.stop());
  // Hands-free answers: the microphone stays open until time runs out or the candidate
  // stops talking for a few seconds. Only the browser's speech service hears the audio;
  // the level meter is measured on this device.
  let live=null;
  function stopLive(reason='done'){
    if(!live)return;
    const s=live;live=null;
    clearInterval(s.timer);cancelAnimationFrame(s.frame);
    if(s.rec){s.rec.onend=s.rec.onresult=s.rec.onerror=null;try{s.rec.stop();}catch{}}
    stopTracks(s.stream);s.ctx?.close().catch(()=>{});
    const text=[...s.finals,s.interim].join(' ').replace(/\s+/g,' ').trim();
    const seconds=Math.max(0,Math.round((performance.now()-(s.firstWord||s.started))/1000));
    if(reason!=='cancel')s.done?.({text,seconds,reason});
  }
  async function autoListen({seconds=120,silence=5,onTick,onLevel,onBlocked,done}={}){
    stopLive('cancel');
    const SR=recognition();
    const s=live={finals:[],interim:'',started:performance.now(),firstWord:0,lastHeard:0,heard:false,done,timer:0,frame:0,rec:null,stream:null,ctx:null,blocked:false};
    const begin=()=>{
      if(live!==s||!SR)return;
      try{
        const r=s.rec=new SR();
        r.lang='en-GB';r.interimResults=true;r.continuous=true;
        r.onresult=e=>{
          if(live!==s)return;
          let interim='';
          for(let i=e.resultIndex;i<e.results.length;i++){
            const words=(e.results[i][0]?.transcript||'').trim();
            if(!words)continue;
            if(e.results[i].isFinal)s.finals.push(words);else interim+=(interim?' ':'')+words;
          }
          s.interim=interim;
          if(!s.heard){s.heard=true;s.firstWord=performance.now();}
          s.lastHeard=performance.now();
        };
        r.onerror=e=>{
          if(live!==s)return;
          if(e.error==='not-allowed'||e.error==='service-not-allowed'){s.blocked=true;onBlocked?.();stopLive('blocked');}
        };
        // Browsers end recognition after long pauses; keep it open until the answer is over.
        r.onend=()=>{
          if(live!==s)return;
          if(s.interim){s.finals.push(s.interim);s.interim='';}
          if(!s.blocked)setTimeout(begin,120);
        };
        r.start();
      }catch{}
    };
    begin();
    try{
      const ctx=s.ctx=new (window.AudioContext||window.webkitAudioContext)();
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
      if(live!==s){stopTracks(stream);ctx.close().catch(()=>{});return;}
      s.stream=stream;await ctx.resume().catch(()=>{});
      const analyser=ctx.createAnalyser();analyser.fftSize=512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data=new Uint8Array(analyser.fftSize);
      const loop=()=>{
        if(live!==s)return;
        analyser.getByteTimeDomainData(data);
        const level=Math.sqrt(data.reduce((sum,v)=>sum+(v-128)**2,0)/data.length);
        if(level>6&&s.heard)s.lastHeard=performance.now();
        onLevel?.(level);
        s.frame=requestAnimationFrame(loop);
      };
      loop();
    }catch{}
    const end=s.started+seconds*1000;
    onTick?.(seconds);
    s.timer=setInterval(()=>{
      if(live!==s)return;
      const now=performance.now(),left=Math.max(0,Math.ceil((end-now)/1000));
      onTick?.(left);
      if(left<=0)return stopLive('time');
      if(s.heard&&now-s.lastHeard>silence*1000)stopLive('silence');
    },250);
  }
  // Ask for the microphone once, on the click that starts the interview, so the
  // permission prompt doesn't interrupt the first answer.
  async function prime(){
    try{const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});stopTracks(stream);return true;}
    catch{return false;}
  }
  const fmt=seconds=>[Math.floor(seconds/60),seconds%60].map(i=>String(i).padStart(2,'0')).join(':');
  function tabs(video){
    return `<div class="hi-tabs" role="group" aria-label="${t('Practice mode','练习方式')}">
      <button type="button" data-hi="mode-video" aria-pressed="${video}">${icon('camera')}${t('Video','视频面试')}</button>
      <button type="button" data-hi="mode-text" aria-pressed="${!video}">${icon('keys')}${t('Text','文字练习')}</button></div>`;
  }
  function panel(practice){
    return `<section id="hi-room" aria-label="${t('Interview room','面试间')}">
      <div class="hi-stage" id="hi-stage">
        <video id="hi-video" muted autoplay playsinline disablepictureinpicture aria-label="${t('Your mirrored preview','你的镜像预览')}"></video>
        <div class="hi-camera-top"><span><i></i><b id="hi-camera-label"></b></span><span>${icon('lock')}${t('Only you','仅自己可见')}</span></div>
        <div class="hi-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="hi-off">
          <div class="hi-lens" aria-hidden="true">${icon('camera')}</div>
          <h2>${t('Check your camera','调整你的镜头')}</h2>
          <p>${t('Centre your face and sit facing the light.','面向光源，让脸部位于画面中央。')}</p>
        </div>
        <div class="hi-camera-bottom"><button type="button" data-hi="camera"></button><span id="hi-frame-hint"></span></div>
      </div>
      <div id="hi-cam-error" class="hi-device-note" role="status" hidden></div>
      ${!practice?`<div class="hi-checks"><button type="button" data-hi="check-mic">${icon('mic')} ${t('Test mic','测试麦克风')}</button>
        <span class="hi-meter" aria-hidden="true">${'<i></i>'.repeat(10)}</span>
        <button type="button" data-hi="check-voice">${icon('sound')}${t('Test speaker','测试扬声器')}</button></div>
        <div id="hi-check-message" class="hi-device-note" role="status" hidden></div>
        ${recognition()?'':`<div class="hi-device-note">${t('This browser does not support speech recognition. Open in Chrome for voice input or use keyboard dictation.','此浏览器不支持语音转写。请用 Chrome 打开，或通过键盘听写作答。')}</div>`}`:''}
      <div class="hi-room-note">${icon('lock')}<span>${t('Framing and lighting are checked on this device. HerTech never records or uploads video.','仅在本机检查取景和光线，HerTech 不录制或上传视频。')}</span></div>
    </section>`;
  }
  function voiceControls(busy){
    return recognition()?`<div class="hi-talk"><button type="button" data-hi="listen" aria-pressed="false" ${busy?'disabled':''}>${icon('mic')}${t('Speak your answer','开口回答')}</button>
      <span id="hi-clock">${fmt(Math.floor(elapsed/1000))}</span></div>
      <p class="hi-voice-note">${t('Your browser may send audio to its speech service. Check the transcript before sending.','浏览器可能会将声音发给其语音识别服务。请核对转写后再提交。')}</p>
      <div id="hi-dict-note" role="status" class="hi-device-note" hidden></div>`:
      `<p class="hi-voice-note">${t('Voice input is unavailable here. Try Chrome or use keyboard dictation below.','当前浏览器不支持语音转写。可在 Chrome 打开，或用键盘听写作答。')}</p>`;
  }
  function note(id,text){
    const e=el(id);if(e){e.hidden=!text;e.textContent=text;}
  }
  function renderCamera(){
    if(!el('room'))return;
    el('stage').classList.toggle('is-live',!!camera);
    el('camera-label').textContent=camera?t('You','你的画面'):t('Camera off','摄像头已关闭');
    const b=btn('camera');
    b.setAttribute('aria-pressed',String(!!camera));
    b.innerHTML=icon('camera')+(camera?t('Turn off','关闭摄像头'):opening?t('Cancel','取消开启'):t('Turn on camera','开启摄像头'));
    note('cam-error',camMessage);
  }
  function detach(){
    unbind?.();unbind=null;
    if(mounted)mounted.srcObject=null;
    mounted=null;
  }
  function frameHint({status}){
    const labels={
      ok:t('In frame','取景合适'),dark:t('Add light in front','请增加正面光线'),bright:t('Reduce glare','光线过亮'),
      offcenter:t('Move to the centre','请靠近画面中央'),far:t('Move closer','请靠近镜头'),close:t('Move back','请稍向后坐'),
      multiple:t('More than one face','画面中有多人'),missing:t('Look towards the camera','请面向镜头'),guide:t('Look at the lens','请看向镜头')
    };
    if(el('frame-hint')&&camera)el('frame-hint').textContent=labels[status]||'';
  }
  function mount(){
    if(!active()){release();return;}
    renderCamera();
    const video=el('video');
    if(camera&&mounted!==video){
      detach();mounted=video;video.muted=true;video.srcObject=camera;
      video.play()?.catch(()=>{if(mounted===video)closeCamera(t('Unable to play the preview. Try again.','无法显示预览，请再试一次。'));});
      unbind=window.HTFraming?.start(video,frameHint);
    }
    if(dict)paintDict();
    if(check)paintCheck(true);
  }
  function closeCamera(error=''){
    camSerial++;opening=false;detach();
    const stream=camera;camera=null;stopTracks(stream);
    camMessage=error;renderCamera();
    if(el('frame-hint'))el('frame-hint').textContent='';
  }
  async function toggleCamera(){
    if(camera||opening)return closeCamera();
    if(!active())return;
    const id=++camSerial;
    opening=true;camMessage='';renderCamera();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({
        audio:false,video:{facingMode:'user',width:{ideal:960},height:{ideal:600},frameRate:{ideal:24}}
      });
      if(!active()||id!==camSerial){stopTracks(stream);return;}
      camera=stream;opening=false;
      stream.getVideoTracks()[0].addEventListener('ended',()=>{if(stream===camera)closeCamera(t('Camera disconnected.','摄像头已断开。'));},{once:true});
      mount();
    }catch(e){
      if(id===camSerial)closeCamera(e.name==='NotAllowedError'?t('Allow camera access in site settings, or continue without video.','请在网站设置中允许摄像头，或关闭视频继续。'):t('Check that your camera is connected and available. You can continue with voice or text.','请检查摄像头是否连接或被占用。也可直接用语音或文字。'));
    }
  }
  function paintCheck(live){
    const b=btn('check-mic');
    if(b)b.innerHTML=icon(live?'stop':'mic')+(live?t('Stop test','停止测试'):t('Test mic','测试麦克风'));
  }
  function stopTest(message=''){
    micSerial++;clearTimeout(checkTimer);cancelAnimationFrame(meterFrame);
    if(check){
      stopTracks(check.stream);
      check.ctx?.close().catch(()=>{});check=null;
    }
    document.querySelectorAll('#hi-room .hi-meter i').forEach(i=>i.classList.remove('on'));
    note('check-message',message);paintCheck(false);
  }
  async function testMic(){
    if(check)return stopTest();
    if(!active())return;
    const n=++micSerial;
    check={};paintCheck(true);
    try{
      const ctx=check.ctx=new (window.AudioContext||window.webkitAudioContext)();
      const ready=ctx.resume().catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(!active()||n!==micSerial){stopTracks(stream);return;}
      check.stream=stream;
      checkTimer=setTimeout(()=>stopTest(t('Mic test timed out. Try again.','麦克风测试超时，请重试。')),10000);
      await ready;
      if(n!==micSerial)return;
      clearTimeout(checkTimer);
      const analyser=ctx.createAnalyser();analyser.fftSize=512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data=new Uint8Array(analyser.fftSize);
      let peak=0;
      note('check-message',t('Speak for a few seconds. This test stays on your device.','请说几句话。此测试仅在本机进行。'));
      function measure(){
        if(n!==micSerial)return;
        analyser.getByteTimeDomainData(data);
        const level=Math.sqrt(data.reduce((s,v)=>s+(v-128)**2,0)/data.length);
        peak=Math.max(peak,level);
        document.querySelectorAll('#hi-room .hi-meter i').forEach((bar,i)=>bar.classList.toggle('on',i<Math.round(level*1.7)));
        meterFrame=requestAnimationFrame(measure);
      }
      measure();
      checkTimer=setTimeout(()=>stopTest(peak>1.1?t('Sound detected. Your mic is working.','检测到声音，麦克风正常。'):t('No sound detected. Check your input device.','没有检测到声音，请检查输入设备。')),6000);
    }catch{if(n===micSerial)stopTest(t('Microphone unavailable. Check site permissions or type your answers.','无法使用麦克风，请检查网站权限或使用文字作答。'));}
  }
  function paintDict(){
    const b=btn('listen'),field=el('answer');
    if(!b||!field)return;
    const live=!!dict;
    b.setAttribute('aria-pressed',String(live));
    b.innerHTML=icon(live?'stop':'mic')+(live?t('Stop speaking','结束回答'):t('Speak your answer','开口回答'));
    field.readOnly=live;
    el('send').disabled=live;
    const read=btn('speak');if(read)read.disabled=live;
    if(live)b.classList.add('listening');else b.classList.remove('listening');
  }
  function tick(){
    if(el('clock'))el('clock').textContent=fmt(Math.floor((elapsed+(listeningSince?performance.now()-listeningSince:0))/1000));
  }
  function finishDict(reason='',cancel=false){
    if(!dict)return;
    const current=dict;dict=null;
    clearTimeout(stopTimer);clearInterval(ticker);
    if(listeningSince)elapsed+=Math.max(0,performance.now()-listeningSince);
    listeningSince=0;
    current.onend=current.onstart=current.onerror=current.onresult=null;
    if(cancel)try{current.abort();}catch{}
    paintDict();tick();
    note('dict-note',reason);
  }
  function listen(locale){
    if(dict){
      const current=dict;
      clearTimeout(stopTimer);
      stopTimer=setTimeout(()=>{if(current===dict)finishDict('',true);},1600);
      try{current.stop();}catch{finishDict('',true);}
      return;
    }
    const SR=recognition();
    if(!SR||!active()||!el('answer')||el('answer').readOnly)return;
    const previous=el('answer').value.trim(),priorSpeech=spoken;
    const join=locale==='zh'?'':' ';
    note('dict-note','');
    try{
      const r=dict=new SR();
      r.lang=locale==='zh'?'zh-CN':'en-GB';r.interimResults=true;r.continuous=true;
      paintDict();
      r.onstart=()=>{
        if(dict!==r)return;
        listeningSince=performance.now();ticker=setInterval(tick,300);
        note('dict-note',t('Listening… Stop to review your answer.','正在听你说话，结束后可以修改文字。'));
      };
      r.onresult=e=>{
        if(dict!==r||!active()||!el('answer'))return;
        const text=Array.from(e.results,item=>item[0]?.transcript?.trim()||'').filter(Boolean).join(join);
        if(!text)return;
        const full=[previous,text].filter(Boolean).join(join);
        const field=el('answer');field.value=full.slice(0,2500);
        spoken=[priorSpeech,text].filter(Boolean).join(join);
        field.dispatchEvent(new Event('input',{bubbles:true}));field.scrollTop=field.scrollHeight;
        if(full.length>2500)finishDict(t('Reached 2,500 characters. Check the end before submitting.','已达 2500 字符上限，请检查结尾后再提交。'),true);
      };
      r.onerror=e=>{
        if(dict!==r)return;
        const errors={
          'not-allowed':t('Allow microphone access in site settings, or type below.','请在网站设置中允许麦克风，或在下方输入文字。'),
          'no-speech':t('No speech detected. Try again or type below.','没有听到声音，请再试一次或输入文字。'),
          'network':t('Speech recognition is offline. Use keyboard dictation or type below.','语音识别服务连接失败，可用键盘听写或输入文字。')
        };
        finishDict(errors[e.error]||t('Voice input stopped. You can still edit your answer.','语音输入已停止，仍可编辑回答。'),true);
      };
      r.onend=()=>{if(dict===r)finishDict();};
      r.start();
    }catch{finishDict('',true);note('dict-note',t('Voice input unavailable. Type your answer below.','无法使用语音输入，请改用文字。'));}
  }
  function delivery(locale){
    if(!spoken||elapsed<1000)return '';
    const n=(locale==='zh'?spoken.match(/[\u3400-\u9fff]|[A-Za-z0-9]+/g):spoken.match(/\S+/g))?.length||0;
    const pace=elapsed>=10000&&n?Math.round(n*60000/elapsed):0;
    return t('Voice input ','口述用时 ')+fmt(Math.floor(elapsed/1000))+(pace?' · '+t('about ','约 ')+pace+(locale==='zh'?t(' characters/min',' 字/分钟'):t(' words/min',' 词/分钟')):'');
  }
  function next(){finishDict('',true);elapsed=0;spoken='';}
  function release(){closeCamera();stopTest();finishDict('',true);stopLive('cancel');}
  function reset(){release();next();}
  window.HTRoom=Object.freeze({tabs,panel,voiceControls,mount,toggleCamera,testMic,stopTest,listen,release,reset,next,delivery,
    autoListen,stopLive,prime,isLive:()=>!!live,canListen:()=>!!recognition(),
    isListening:()=>!!dict,hasCamera:()=>!!camera});
})();
