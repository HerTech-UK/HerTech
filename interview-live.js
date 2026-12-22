// Live questions are spoken once per turn. Timed practice and single-question
// drills always wait for an explicit start. All modes share one mic controller.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const el=id=>document.getElementById('hi-'+id);
  const control=k=>el('live')?.querySelector('[data-hi="'+k+'"]');
  const voice=window.HTVoice,room=window.HTRoom;
  const clock=seconds=>[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  const conversation=data=>data.conversation===true&&!data.drill;
  const duration=data=>Math.min(conversation(data)?120:180,
    Number.isInteger(data.duration)&&data.duration>0?data.duration:120);
  let state=null;
  function visible(s){
    return s===state&&!document.hidden&&route().path==='interview'&&!!el('live')&&(me?.id||null)===s.data.owner;
  }
  function clearWork(s){
    ++s.token;
    clearInterval(s.timer);clearTimeout(s.guard);
    s.listener?.abort();s.listener=null;
    s.reading=false;s.quietAt=0;
    room.stopTest();voice.stopRead();
  }
  function reset(){
    if(state)clearWork(state);
    state=null;
  }
  function render(data){
    const n=data.history.length+1,total=data.drill?1:3;
    const live=conversation(data);
    const focus=data.drill&&window.HTVI.guide(data.drill.key,lang);
    const title=data.drill?t('Rehearsal','重练对话'):live?t('Interview · '+n+' / '+total,'面试对话 · 第 '+n+' 轮'):t('Question '+n+' of '+total,'第 '+n+' 题，共 '+total+' 题');
    return `<div id="hi-live" class="hi-grid${live?' hi-conversation-live':''}" tabindex="-1">
      <section class="hi-brief" aria-labelledby="hi-question">
        <div class="hi-live-row">
          <div><b>${title}</b>
            <div class="hi-dots" aria-hidden="true">${Array.from({length:total},(_,i)=>`<i class="${i<n?'filled':''}"></i>`).join('')}</div>
          </div>
          <div class="hi-time"><span id="hi-dial"></span><time id="hi-clock" role="timer">${clock(duration(data))}</time></div>
        </div>
        ${live?'<div class="hi-voice-state"><span aria-hidden="true" class="hi-voice-signal">'+
          '<i></i>'.repeat(7)+'</span>':''}<div id="hi-phase" role="status"></div>${live?'</div>':''}
        <h2 lang="en-GB" tabindex="-1" id="hi-question">${esc(data.question)}</h2>
        ${focus?`<div class="vi-goal"><b>${t('Focus','练习重点')} · ${esc(focus.label)}</b><p>${esc(focus.answerTip||focus.check)}</p>
          <small>${t('No AI credits. Your browser may use an online speech service.','不消耗 AI 额度。浏览器可能联网转写语音。')}</small></div>`:''}
        <div id="hi-countdown" aria-hidden="true" hidden></div>
        <div class="hi-caption" hidden>
          <div><span class="hi-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>${t('Live transcript','实时转写')}</div>
          <p id="hi-transcript" lang="en-GB"></p>
        </div>
        ${live?'<p id="hi-silence-countdown" role="timer" hidden></p>':''}
        <p class="hi-round-note" id="hi-note"></p>
        <div class="hi-round-actions">
          <button type="button" data-hi="start-answer" class="primary" hidden>${t('Start answer','开始作答')}</button>
          ${focus?`<button type="button" data-hi="type-drill" class="hi-link" hidden>${t('Practise by typing','改用文字练习')}</button>`:''}
          <button type="button" data-hi="read-question" class="hi-link" hidden></button>
          <button type="button" data-hi="finish-answer" class="primary" hidden>${t('Finish early','提前结束')}</button>
        </div>
        <div id="hi-live-error" role="alert" hidden></div>
        <div id="hi-correction-wrap" hidden>
          <label for="hi-correction" class="hi-row">${t('Your answer','你的回答')}<small id="hi-correction-count"></small></label>
          <textarea id="hi-correction" lang="en-GB" rows="4" maxlength="2500" autocomplete="off" aria-describedby="hi-live-error hi-question"
            placeholder="${t('Type or edit your answer in English.','用英语输入或修改回答。')}"></textarea>
        </div>
        <div class="hi-recover">
          <button type="button" data-hi="send-typed" class="primary" hidden>${t('Continue with text','使用文字继续')}</button>
          <button type="button" data-hi="retry-turn" hidden>${t('Try the microphone again','重试麦克风')}</button>
          <button type="button" data-hi="retry-connection" class="primary" hidden>${t('Try again','重试')}</button>
          <button type="button" data-hi="mode-text" class="hi-link" hidden>${t('Switch to text practice','切换为文字练习')}</button>
          ${data.drill?`<button type="button" data-hi="end-drill" class="hi-link">${t('Back','返回')}</button>`:''}
        </div>
      </section>
      ${room.panel(true)}
    </div>`;
  }
  function issue(reason){
    const messages={
      denied:t('Microphone access is blocked. Type your answer or allow access in your browser.','麦克风权限已关闭。可以直接输入回答，或在浏览器设置中允许访问。'),
      network:t('The speech service lost its connection. Check the text below before continuing.','语音识别连接中断。请核对下方文字后继续。'),
      unsupported:t('Speech recognition is unavailable here. You can type your answer below.','当前浏览器不支持语音识别，可以在下方输入回答。'),
      audio:t('Check that your microphone is connected or type your answer below.','请检查麦克风连接，或在下方输入回答。'),
      length:t('Shorten your answer to 2,500 characters or fewer.','请将回答缩短至 2500 个字符以内。'),
      empty:t('No speech was transcribed. Type your answer or try the microphone again.','没有识别到语音。可以输入回答，或重试麦克风。'),
      privacy:t('Remove personal details, contact information and links before continuing.','请先删除个人信息、联系方式和链接。')
    };
    return messages[reason]||t('Recording stopped. Check the text below before continuing.','语音已中断，请核对下方文字后继续。');
  }
  function paintClock(s){
    const remaining=Math.ceil(s.left/1000);
    el('clock').textContent=clock(remaining);
    el('dial').style.setProperty('--remaining',Math.max(0,s.left/s.limit)*100+'%');
    el('clock').parentNode.classList.toggle('urgent',remaining<=10&&s.phase==='answer');
    paintSilence(s);
  }
  function paintSilence(s){
    const node=el('silence-countdown');
    if(!node)return;
    const seconds=s.phase==='answer'&&s.quietAt?Math.ceil((s.quietAt-performance.now())/1000):0;
    node.hidden=seconds<=0;
    const status=seconds>0?t('Moving on in '+seconds+'s. Keep speaking to continue.',
      seconds+' 秒后结束本题，继续说话即可取消倒计时。'):'';
    if(node.textContent!==status)node.textContent=status;
  }
  function captions(s){
    const text=el('transcript');if(!text)return;
    text.textContent=s.data.answer;
    text.scrollTop=text.scrollHeight;
  }
  function checkDraft(s){
    const n=s.data.answer.length;
    el('correction-count').textContent=n+' / 2500';
    const disabled=n>2500||!s.data.answer.trim();
    control('send-typed').disabled=control('retry-connection').disabled=disabled;
  }
  function paint(s){
    if(!el('live')||s!==state)return;
    const p=s.phase,problem=p==='problem',failed=p==='failed',paused=p==='paused';
    const editing=problem||failed;
    const steps={
      prepare:s.live?t('Ready when you are','准备好后开始作答'):t('Preparation · No time limit','准备时间不限'),
      asking:t('Interviewer speaking','面试官正在提问'),
      countdown:t('Get ready','准备作答')+' · '+s.count,
      opening:t('Connecting microphone…','正在连接麦克风…'),
      answer:s.live?t('Listening','正在聆听'):t('Answering · Microphone on','作答中 · 麦克风已开启'),
      paused:t('Paused','已暂停'),
      stopping:t('Finishing transcript…','正在完成转写…'),
      sending:t('Reviewing your answer…','正在分析回答…'),
      finishing:t('Preparing your review…','正在生成复盘…'),
      problem:s.typing?t('Typed practice · No time limit','文字练习 · 不限时'):t('Microphone off','麦克风已关闭'),
      failed:t('Your answer is saved in this tab','回答已保留在当前标签页')
    };
    el('live').dataset.phase=p;
    el('clock').parentElement.hidden=!!s.typing;
    el('phase').textContent=steps[p];
    el('countdown').hidden=p!=='countdown';
    el('countdown').textContent=p==='countdown'?String(s.count):'';
    const pauseButton=control('pause');
    if(pauseButton){
      pauseButton.textContent=paused?t('Resume','继续'):t('Pause','暂停');
      pauseButton.disabled=!['countdown','opening','answer','paused'].includes(p);
    }
    const asking=p==='asking',start=control('start-answer');
    start.hidden=!asking&&p!=='prepare';
    if(s.data.drill)control('type-drill').hidden=p!=='prepare';
    start.textContent=asking?t('Answer now','现在作答'):t('Start answer','开始作答');
    const read=control('read-question');
    read.hidden=!asking&&(p!=='prepare'||(!s.data.audio&&(!window.speechSynthesis||!window.SpeechSynthesisUtterance)));
    read.textContent=asking?t('Stop audio','停止播放'):s.reading?t('Stop reading','停止朗读'):t('Read aloud','朗读题目');
    read.setAttribute('aria-pressed',String(s.reading));
    control('finish-answer').hidden=p!=='answer';
    control('retry-turn').hidden=!problem||!voice.supported()||s.typing;
    control('retry-connection').hidden=!failed;
    control('send-typed').hidden=!problem;
    control('mode-text').hidden=s.data.drill||(!editing&&!paused);
    el('correction-wrap').hidden=!editing;
    if(editing){
      const draft=el('correction');
      if(draft.value!==s.data.answer)draft.value=s.data.answer;
      checkDraft(s);
    }
    el('live').querySelector('.hi-caption').hidden=editing||!(p==='answer'||p==='stopping'||s.data.answer);
    el('live-error').hidden=!editing||!s.message;
    el('live-error').textContent=editing?s.message:'';
    el('note').textContent=asking?t('The microphone will open after the question and a three-second countdown.','题目播放完毕后倒数 3 秒，再开启麦克风。'):
      s.live&&p==='prepare'?t('Read the question above and start when you’re ready.','请阅读上方题目，准备好后开始作答。'):
      p==='prepare'?
      (s.noVoice?t('A British English voice is unavailable. Read the question above.','未检测到英式英语语音，请阅读上方题目。'):
      t('Take your time. When you start, there’s a three-second countdown.','先读题，准备好再开始。按下后有 3 秒倒计时。')):
      p==='opening'?t('Your timer starts when the microphone is ready.','麦克风就绪后才开始计时。'):
      paused?t('Your timer is paused and the microphone is off.','计时已暂停，麦克风已关闭。'):
      p==='answer'&&s.live?t('After a complete phrase, a seven-second pause ends your answer.','完成一句话后，停顿 7 秒会自动结束作答。'):
      p==='answer'?t('Your answer ends automatically when time runs out.','时间到后自动结束作答。'):'';
    paintClock(s);captions(s);
  }
  function fail(s,reason){
    if(s!==state)return;
    s.data.deliverySeconds=null;s.data.delivery='';
    clearWork(s);s.phase='problem';s.message=issue(reason);paint(s);
  }
  function pause(){
    const s=state;
    if(!s)return;
    if(s.phase==='prepare'||s.phase==='asking'){clearWork(s);s.phase='prepare';paint(s);return;}
    if(!['countdown','opening','answer','stopping'].includes(s.phase))return;
    if(s.phase==='answer')s.left=Math.max(0,s.until-performance.now());
    s.resumeFrom=s.phase;
    clearWork(s);s.phase='paused';paint(s);
  }
  function validate(text){
    if(!text)return 'empty';
    if(text.length>2500)return 'length';
    if(/@|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\.|\b(?:my name is|passport|national insurance number|home address|date of birth)\b/i.test(text.normalize('NFKC')))return 'privacy';
    return '';
  }
  function advance(s,typed=false){
    if(!visible(s)||s.data.busy)return;
    s.data.answer=s.data.answer.trim();
    const reason=validate(s.data.answer);
    if(reason)return fail(s,reason);
    if(typed){s.data.deliverySeconds=null;s.data.delivery='';}
    clearWork(s);
    s.phase=s.index===2||s.data.drill?'finishing':'sending';s.message='';
    paint(s);s.send();
  }
  async function finish(s){
    if(!visible(s)||s.phase!=='answer')return;
    const tag=s.token;
    clearInterval(s.timer);
    s.left=Math.max(0,s.until-performance.now());
    s.phase='stopping';paint(s);
    let last;
    try{last=await s.listener.finish();}
    catch{if(s===state&&s.token===tag)fail(s,'audio');return;}
    if(s!==state||s.token!==tag)return;
    if(!visible(s))return pause();
    s.listener=null;
    // A retry can retain an earlier draft. Never submit that draft just
    // because a new, silent microphone attempt ran out of time.
    if(!s.heard&&!last.trim())return fail(s,'empty');
    s.data.answer=[s.prefix,last].filter(Boolean).join(' ').trim();
    const text=s.data.answer;
    const time=Math.max(1,Math.round((s.limit-s.left)/1000));
    const speed=time>=10?Math.round(text.split(/\s+/).length*60/time):0;
    const fillers=(text.match(/\b(?:um+|uh+|erm+|er)\b/gi)||[]).length;
    s.data.deliverySeconds=time;
    s.data.delivery=t('Speaking time ','作答用时 ')+clock(time)+(speed?' · '+speed+t(' words/min',' 词/分钟'):'')+
      (fillers?' · '+t('Hesitations ','语气词 ')+fillers:'');
    advance(s);
  }
  function openMic(s){
    if(!visible(s))return pause();
    clearWork(s);
    const tag=s.token;
    s.phase='opening';s.prefix=s.data.answer.trim();paint(s);
    const current=()=>visible(s)&&tag===s.token;
    s.guard=setTimeout(()=>{if(current())fail(s,'audio');},12000);
    s.listener=voice.listen({
      conversation:s.live,
      onstart(){
        if(!current())return;
        clearTimeout(s.guard);
        s.phase='answer';s.until=performance.now()+s.left;paint(s);
        s.timer=setInterval(()=>{
          if(s!==state||tag!==s.token)return;
          if(!visible(s))return pause();
          s.left=Math.max(0,s.until-performance.now());paintClock(s);
          if(!s.left||(s.quietAt&&performance.now()>=s.quietAt))finish(s);
        },100);
      },
      onactivity(){
        if(!current()||s.phase!=='answer')return;
        s.quietAt=0;paintSilence(s);
      },
      ontext(text,{final=false}={}){
        if(!current()||!['answer','opening','stopping'].includes(s.phase))return;
        if(text.trim())s.heard=true;
        s.data.answer=[s.prefix,text].filter(Boolean).join(' ');
        captions(s);
        if(s.live&&s.phase==='answer'){
          const words=text.match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/gi);
          s.quietAt=final&&words?.length>=5?performance.now()+7000:0;
          paintSilence(s);
        }
        if(s.data.answer.length>2500)fail(s,'length');
      },
      onerror(reason){if(current())fail(s,reason);}
    });
  }
  function countIn(s){
    if(!visible(s))return;
    clearWork(s);
    if(!voice.supported())return fail(s,'unsupported');
    const tag=s.token,until=performance.now()+3000;
    s.phase='countdown';s.count=3;s.message='';s.heard=false;paint(s);
    s.timer=setInterval(()=>{
      if(s!==state||tag!==s.token)return;
      if(!visible(s))return pause();
      const n=Math.max(0,Math.ceil((until-performance.now())/1000));
      if(n===0)return openMic(s);
      if(n!==s.count){s.count=n;paint(s);}
    },100);
  }
  async function readQuestion(s,automatic=false){
    if(s.reading){clearWork(s);s.phase='prepare';paint(s);return;}
    const tag=++s.token;
    if(s.live)s.phase='asking';
    s.reading=true;s.noVoice=false;paint(s);
    const intro=s.live?(s.index?'Thank you. ':'Thanks for joining me today. '):'';
    const result=await voice.read(intro+s.data.question,{
      audio:s.live?s.data.audio:null,allowRemote:!s.data.drill&&s.data.consent===true
    }).catch(()=>'captions');
    if(s!==state||s.token!==tag)return;
    s.reading=false;s.noVoice=result==='captions';s.phase='prepare';
    if(automatic&&result==='done'&&visible(s)&&!s.data.busy)return countIn(s);
    paint(s);
  }
  function mount(data,send,message){
    if(!el('live'))return;
    let automatic=false;
    if(!state||state.data!==data||state.index!==data.history.length||state.question!==data.question){
      reset();
      const limit=duration(data)*1000;
      state={data,send,index:data.history.length,question:data.question,token:0,phase:'prepare',
        count:0,limit,left:limit,reading:false,message:'',live:conversation(data),quietAt:0};
      automatic=state.live&&!data.hold&&visible(state);
      data.hold=false;data.deliverySeconds=null;
    }
    const s=state;
    s.send=send;
    if(message){clearWork(s);s.phase='failed';s.message=message;}
    else if(data.busy){s.phase=s.index===2||data.drill?'finishing':'sending';s.message='';}
    else if(automatic){void readQuestion(s,true);return;}
    paint(s);
  }
  function handle(name){
    const s=state;
    if(!s||!visible(s)||s.data.busy)return;
    const ready=s.phase==='prepare'||s.phase==='asking';
    if(name==='read-question'&&ready)return readQuestion(s);
    if(name==='type-drill'&&s.data.drill&&s.phase==='prepare'){
      clearWork(s);s.typing=true;s.phase='problem';s.message='';paint(s);
      el('correction').focus();return;
    }
    if(name==='start-answer'&&ready)return countIn(s);
    if(name==='finish-answer'&&s.phase==='answer')return finish(s);
    if(name==='pause'){
      if(s.phase!=='paused')return pause();
      if(s.resumeFrom==='stopping'||!s.left)return fail(s,'other');
      if(s.resumeFrom==='countdown')return countIn(s);
      return openMic(s);
    }
    if(name==='retry-turn'&&s.phase==='problem'){
      s.left=s.limit;s.data.delivery='';s.data.deliverySeconds=null;
      return countIn(s);
    }
    if(name==='send-typed'&&s.phase==='problem')return advance(s,true);
    if(name==='retry-connection'&&s.phase==='failed')return advance(s);
  }
  document.addEventListener('input',event=>{
    const s=state;
    if(!s||!visible(s)||s.data.busy||event.target!==el('correction')||!['failed','problem'].includes(s.phase))return;
    s.data.answer=event.target.value;
    s.data.delivery='';s.data.deliverySeconds=null;
    checkDraft(s);
  });
  window.HTLive=Object.freeze({render,mount,handle,suspend:pause,reset,issue,acknowledge:()=>null});
})();
