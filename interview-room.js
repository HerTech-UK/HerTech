// Camera frames and microphone test data stay on the device.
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
  let camera=null,camSerial=0,opening=false,unbind=null,mounted=null,camMessage='';
  let check=null,micSerial=0,checkTimer=0,meterFrame=0;
  let cameraChoice=null,avatar=null,modelRoot=null,animating='',sequence=0;
  const stopTracks=s=>s?.getTracks().forEach(track=>track.stop());
  const active=()=>!!el('room')&&route().path==='interview'&&!document.hidden;
  function tabs(video){
    return `<div class="hi-tabs" role="group" aria-label="${t('Practice mode','练习方式')}">
      <button type="button" data-hi="mode-video" aria-pressed="${video}">${icon('camera')}${t('Video','视频面试')}</button>
      <button type="button" data-hi="mode-text" aria-pressed="${!video}">${icon('keys')}${t('Text','文字练习')}</button></div>`;
  }
  function panel(practice){
    return `<section id="hi-room" aria-label="${t('Interview room','面试间')}">
      <div class="hi-set">
        <div id="hi-person" aria-hidden="true"></div>
        <span class="hi-air"><i></i>${practice?t('Interview','面试中'):t('Preview','设备预览')}</span>
        <div class="hi-stage" id="hi-stage">
          <video id="hi-video" muted autoplay playsinline disablepictureinpicture aria-label="${t('Your mirrored preview','你的镜像预览')}"></video>
          <div class="hi-off">${icon('camera')}</div><span id="hi-camera-label"></span>
        </div>
        <div class="hi-id"><b>Eleanor</b><span>${t('AI interviewer','AI 面试官')}</span><em><i></i><i></i><i></i><i></i><i></i></em></div>
        <span id="hi-frame-hint"></span>
      </div>
      <div id="hi-cam-error" class="hi-device-note" role="status" hidden></div>
      <div class="hi-checks">
        <button type="button" data-hi="camera"></button>
        ${practice?`<button type="button" data-hi="pause" disabled></button>
          <button type="button" data-hi="clear" class="hi-leave"><svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 14q10-9 20 0l-3 4-5-3v-3m-4 0v3l-5 3-3-4Z"/></svg>${t('Leave','退出面试')}</button>`:
        `<button type="button" data-hi="check-mic">${icon('mic')} ${t('Test mic','测试麦克风')}</button>
        <span class="hi-meter" aria-hidden="true">${'<i></i>'.repeat(8)}</span>
        <button type="button" data-hi="check-voice">${icon('sound')}${t('Sound check','测试声音')}</button>`}
      </div>
      ${practice?'':`<div id="hi-check-message" class="hi-device-note" role="status" hidden></div>
        ${window.HTVoice?.supported()?'':`<div class="hi-device-note">${t('Open in a browser with speech recognition or use text practice.','请使用支持语音识别的浏览器，或切换到文字练习。')}</div>`}
        <div class="hi-room-note">${icon('lock')}<span>${t('Your video stays on this device. Position and lighting checks are private.','取景和光线检测在本机完成，视频不会上传。')}</span></div>`}
    </section>`;
  }
  function forgetHost(){
    sequence++;avatar?.dispose();avatar=null;modelRoot=null;animating='';
  }
  async function host(){
    const node=el('person');
    if(!node||modelRoot===node)return;
    if(modelRoot&&avatar){
      node.replaceWith(modelRoot);
      return;
    }
    modelRoot=node;
    const current=++sequence;
    try{
      const api=await import('./vendor/interviewer/avatar.js?v=1');
      if(current!==sequence||!node.isConnected)return;
      const instance=await api.mount(node);
      if(current!==sequence||!node.isConnected){instance?.dispose();return;}
      avatar=instance;
      if(animating)avatar?.speak(animating);
    }catch{ /* Static portrait is available even when WebGL is disabled. */ }
  }
  function talking(text){
    animating=text||'';
    el('room')?.classList.toggle('is-speaking',!!text);
    if(text)avatar?.speak(text);else avatar?.stop();
  }
  function note(id,text){
    const e=el(id);if(e){e.hidden=!text;e.textContent=text;}
  }
  function renderCamera(){
    if(!el('room'))return;
    el('stage').classList.toggle('is-live',!!camera);
    el('camera-label').textContent=camera?t('You','我'):t('Camera off','镜头已关');
    const b=btn('camera');
    b.setAttribute('aria-pressed',String(!!camera));
    b.innerHTML=icon('camera')+(camera?t('Camera off','关闭摄像头'):opening?t('Cancel','取消开启'):t('Camera on','开启摄像头'));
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
    renderCamera();host();
    const video=el('video');
    if(camera&&mounted!==video){
      detach();mounted=video;video.muted=true;video.srcObject=camera;
      video.play()?.catch(()=>{if(mounted===video)closeCamera(t('Unable to play the preview. Try again.','无法显示预览，请再试一次。'));});
      unbind=window.HTFraming?.start(video,frameHint);
    }
    talking(animating);
    if(check)paintCheck(true);
  }
  function closeCamera(error=''){
    camSerial++;opening=false;detach();
    const stream=camera;camera=null;stopTracks(stream);
    camMessage=error;renderCamera();
    if(el('frame-hint'))el('frame-hint').textContent='';
  }
  async function toggleCamera(){
    cameraChoice=!(camera||opening);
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
  // A single analyser serves both the sound check and the live input meter.
  // It never records, routes to the speakers, or sends the audio to HerTech.
  async function testMic(onLevel){
    if(check)return stopTest();
    if(!active())return;
    const n=++micSerial;
    check={};paintCheck(true);
    try{
      const ctx=check.ctx=new (window.AudioContext||window.webkitAudioContext)();
      const ready=ctx.resume().catch(()=>{});
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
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
      if(!onLevel)note('check-message',t('Speak for a few seconds. This test stays on your device.','请说几句话。此测试仅在本机进行。'));
      function measure(){
        if(n!==micSerial)return;
        analyser.getByteTimeDomainData(data);
        const level=Math.sqrt(data.reduce((s,v)=>s+(v-128)**2,0)/data.length);
        peak=Math.max(peak,level);
        if(onLevel)onLevel(level);
        else document.querySelectorAll('#hi-room .hi-meter i').forEach((bar,i)=>bar.classList.toggle('on',i<Math.round(level*1.7)));
        meterFrame=requestAnimationFrame(measure);
      }
      measure();
      if(!onLevel)checkTimer=setTimeout(()=>stopTest(peak>1.1?t('Sound detected. Your mic is working.','检测到声音，麦克风正常。'):t('No sound detected. Check your input device.','没有检测到声音，请检查输入设备。')),6000);
    }catch{if(n===micSerial)stopTest(t('Microphone unavailable. Check site permissions or type your answers.','无法使用麦克风，请检查网站权限或使用文字作答。'));}
  }
  function release(){forgetHost();closeCamera();stopTest();}
  function reset(){cameraChoice=null;release();}
  function joinCamera(){if(cameraChoice!==false&&!camera&&!opening&&active())toggleCamera();}
  window.HTRoom=Object.freeze({tabs,panel,mount,toggleCamera,joinCamera,testMic,stopTest,release,reset,talking,
    soundNote:message=>note('check-message',message),boundary:index=>avatar?.boundary(index)});
})();
