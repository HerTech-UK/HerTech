// One interview turn owns a single microphone controller and a monotonic deadline.
// Speech is never submitted on an ordinary browser "end" event, pause or tab switch.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const el=id=>document.getElementById('hi-'+id);
  const control=k=>el('live')?.querySelector('[data-hi="'+k+'"]');
  const voice=window.HTVoice,room=window.HTRoom;
  const clock=seconds=>[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  const signOff=/(?:^|\s)that(?:['’]s| is|s) my answer[.!?…]*\s*$/i;
  let state=null;
  function visible(s){
    return s===state&&!document.hidden&&route().path==='interview'&&!!el('live')&&me?.id===s.data.owner;
  }
  function clearWork(s){
    ++s.token;
    clearInterval(s.timer);clearTimeout(s.cut);clearTimeout(s.guard);
    s.listener?.abort();s.listener=null;
    room.stopTest();voice.stopRead();room.talking('');
  }
  function reset(){
    if(state)clearWork(state);
    state=null;
  }
  function render(data){
    const n=data.history.length+1;
    return `<div id="hi-live" class="hi-grid" tabindex="-1">
      ${room.panel(true)}
      <aside class="hi-brief">
        <div class="hi-live-row"><div><b>${t('Question','第')} ${n} ${t('of','/')} 3${t('',' 题')}</b>
          <div class="hi-dots" aria-hidden="true">${[1,2,3].map(i=>`<i class="${i<=n?'filled':''}"></i>`).join('')}</div></div>
          <div class="hi-time"><span id="hi-dial"></span><time id="hi-clock" role="timer">${clock(data.duration)}</time></div>
        </div>
        <div id="hi-phase" role="status"></div>
        <h2 lang="en-GB" tabindex="-1" id="hi-question">${esc(data.question)}</h2>
        <div class="hi-caption"><div><span class="hi-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>${t('Your live captions','实时字幕')}</div>
          <p id="hi-transcript" lang="en-GB"></p>
        </div>
        <p class="hi-round-note" id="hi-note"></p>
        <div id="hi-live-error" role="alert" hidden></div>
        <div class="hi-recover">
          <button type="button" data-hi="retry-turn" hidden>${t('Restart question','重答本题')}</button>
          <button type="button" data-hi="retry-connection" hidden>${t('Reconnect','重新连接')}</button>
          <button type="button" data-hi="mode-text" class="hi-link" hidden>${t('Switch to typing','切换为文字练习')}</button>
        </div>
      </aside>
    </div>`;
  }
  function issue(reason){
    const messages={
      denied:t('Microphone access is blocked. Allow it in your site settings to try again.','网站没有麦克风权限。请在浏览器设置中允许访问。'),
      network:t('The speech service lost its connection. No answer was sent.','语音识别服务连接中断，本次回答未发送。'),
      unsupported:t('Speech recognition is unavailable. Try a supported browser or use text practice.','浏览器不支持英语语音识别，请更换浏览器或使用文字练习。'),
      audio:t('Check that your microphone is connected and available.','请检查麦克风是否已连接或被其他应用占用。'),
      length:t('This answer exceeded 2,500 characters. Nothing was sent. Try a shorter answer.','转写超过 2500 字符，未发送。请缩短回答。'),
      empty:t('No speech was detected. Check your microphone and try this question again.','没有听到回答。请检查麦克风后重答本题。'),
      privacy:t('Personal or contact details detected. Please answer again without them.','检测到隐私信息，请隐去相关内容后重新回答。')
    };
    return messages[reason]||t('Speech recognition stopped. Try again or switch to typing.','语音识别已中断，请重试或切换为文字练习。');
  }
  function paintClock(s){
    const remaining=Math.ceil(s.left/1000);
    el('clock').textContent=clock(remaining);
    el('dial').style.setProperty('--remaining',Math.max(0,s.left/(s.data.duration*1000))*100+'%');
    el('clock').parentNode.classList.toggle('urgent',remaining<=10);
  }
  function captions(s){
    const text=el('transcript');if(!text)return;
    text.textContent=s.data.answer;
    text.scrollTop=text.scrollHeight;
  }
  function paint(s){
    if(!el('live')||s!==state)return;
    const steps={
      asking:t('Eleanor is speaking','面试官正在提问'),
      prepare:t('Get ready','准备作答')+' · '+s.count,
      opening:t('Connecting microphone…','正在连接麦克风…'),
      answer:t('Your time · mic on','作答中 · 麦克风已开启'),
      paused:t('Interview paused','面试已暂停'),
      sending:t('Thinking…','面试官正在思考…'),
      finishing:t('Completing your review…','正在生成面试复盘…'),
      problem:t('Microphone off','麦克风已关闭'),
      failed:t('Interview on hold','面试暂时中断')
    };
    el('live').dataset.phase=s.phase;
    el('phase').textContent=steps[s.phase];
    control('pause').textContent=s.phase==='paused'?t('Resume','继续面试'):t('Pause','暂停面试');
    control('pause').disabled=!['asking','prepare','opening','answer','paused'].includes(s.phase);
    const failed=s.phase==='failed',problem=s.phase==='problem';
    control('retry-turn').hidden=!problem;
    control('retry-connection').hidden=!failed;
    control('mode-text').hidden=!(problem||failed||s.phase==='paused');
    el('live-error').hidden=!failed&&!problem;
    el('live-error').textContent=s.message||'';
    const note=el('note');
    note.textContent=s.phase==='paused'?t('Your timer is paused and your microphone is off.','计时已暂停，麦克风已关闭。'):
      s.phase==='answer'&&s.data.silence?t('We move on after a 5-second pause or when time runs out.','作答中停顿 5 秒或倒计时结束后自动进入下一步。'):
      s.phase==='answer'?t('We move on when time runs out. To finish early, say “That’s my answer.”','倒计时结束自动进入下一步。想提前结束，说 “That’s my answer.”'):
      s.phase==='asking'||s.phase==='prepare'?(s.captionsOnly?t('British voice unavailable. Read the question. Your mic will open automatically.','设备无可用英式语音。请阅读问题，稍后会自动开麦。'):t('Your mic will open after the question and countdown.','提问和准备倒计时结束后自动开麦。')):'';
    paintClock(s);captions(s);
  }
  function fail(s,reason){
    if(s!==state)return;
    clearWork(s);s.phase='problem';s.message=issue(reason);paint(s);
  }
  function pause(){
    const s=state;
    if(!s||!['asking','prepare','opening','answer'].includes(s.phase))return;
    if(s.phase==='answer')s.left=Math.max(0,s.until-performance.now());
    s.resumeFrom=s.phase;
    clearWork(s);s.phase='paused';paint(s);
  }
  function pausedAtRender(s){
    return !visible(s)||s.hold;
  }
  async function finish(s){
    if(!visible(s)||s.phase!=='answer')return;
    const tag=s.token;
    clearInterval(s.timer);clearTimeout(s.cut);
    s.phase=s.data.history.length===2?'finishing':'sending';paint(s);
    room.stopTest();
    const last=await s.listener.finish();
    if(s!==state||s.token!==tag||!visible(s))return;
    s.listener=null;
    const text=[s.prefix,last].filter(Boolean).join(' ').replace(signOff,'').trim();
    s.data.answer=text;
    if(!text)return fail(s,'empty');
    if(text.length>2500)return fail(s,'length');
    if(/@|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\.|\b(?:my name is|passport|national insurance number|home address|date of birth)\b/i.test(text))return fail(s,'privacy');
    const time=Math.max(1,Math.round(s.data.duration-s.left/1000));
    const speed=time>=10?Math.round(text.split(/\s+/).length*60/time):0;
    const fillers=(text.match(/\b(?:um+|uh+|erm+|er)\b/gi)||[]).length;
    s.data.delivery=t('Speaking time ','作答用时 ')+clock(time)+(speed?' · '+speed+t(' words/min',' 词/分钟'):'')+
      (fillers?' · '+t('Hesitations ','语气词 ')+fillers:'');
    captions(s);
    s.send();
  }
  function openMic(s){
    if(!visible(s))return pause();
    clearWork(s);
    const tag=s.token;
    s.phase='opening';s.prefix=s.data.answer.trim();paint(s);
    const current=()=>visible(s)&&tag===s.token;
    s.guard=setTimeout(()=>{if(current())fail(s,'audio');},12000);
    s.listener=voice.listen({
      onstart(){
        if(!current())return;
        clearTimeout(s.guard);
        s.phase='answer';s.until=performance.now()+s.left;s.lastHeard=null;paint(s);
        room.testMic(level=>{
          if(!current()||s.phase!=='answer')return;
          if(level>6&&s.lastHeard!==null)s.lastHeard=performance.now();
          const bars=el('live').querySelectorAll('.hi-bars i');
          bars.forEach((bar,i)=>bar.style.height=Math.min(18,4+level*(1.6-Math.abs(i-2)*.45))+'px');
        });
        s.timer=setInterval(()=>{
          if(!current())return pause();
          s.left=Math.max(0,s.until-performance.now());paintClock(s);
          const silence=s.data.silence&&s.lastHeard!==null&&performance.now()-s.lastHeard>=5000;
          if(!s.left||silence)finish(s);
        },150);
      },
      ontext(text){
        if(!current()||!['answer','opening'].includes(s.phase))return;
        s.lastHeard=performance.now();
        s.data.answer=[s.prefix,text].filter(Boolean).join(' ');
        captions(s);
        if(s.data.answer.length>2500)return fail(s,'length');
        clearTimeout(s.cut);
        if(signOff.test(text))s.cut=setTimeout(()=>{if(current())finish(s);},550);
      },
      onerror(reason){if(current())fail(s,reason);}
    });
  }
  function countIn(s){
    if(!visible(s))return pause();
    s.phase='prepare';s.count=s.captionsOnly?Math.max(5,Math.ceil(s.data.question.split(/\s+/).length/3)):3;paint(s);
    const until=performance.now()+s.count*1000;
    s.timer=setInterval(()=>{
      if(!visible(s))return pause();
      const n=Math.max(0,Math.ceil((until-performance.now())/1000));
      if(n===0)return openMic(s);
      if(n!==s.count){s.count=n;paint(s);}
    },150);
  }
  async function speak(s,words){
    const tag=s.token;
    const result=await voice.read(words,{
      allowRemote:true,
      onstart:()=>{if(visible(s)&&s.token===tag)room.talking(words);},
      onboundary:index=>{if(visible(s)&&s.token===tag)room.boundary(index);}
    });
    if(s!==state||s.token!==tag||result==='cancelled')return 'cancelled';
    room.talking('');
    return result;
  }
  function acknowledge(){
    const s=state;
    if(!s||!visible(s)||s.captionsOnly||s.thanked)return;
    s.thanked=true;
    return speak(s,['Thank you.','Thanks for that.','Thank you for your time. That’s the end of the interview.'][s.index]);
  }
  async function ask(s){
    if(s!==state)return;
    clearWork(s);const tag=s.token;
    s.phase='asking';s.message='';s.captionsOnly=false;paint(s);
    if(pausedAtRender(s)){s.hold=false;pause();return;}
    let result='done';
    if(!s.index&&!s.welcomed){
      s.welcomed=true;
      result=await speak(s,'Hello, I’m Eleanor. I’ll be interviewing you today. Let’s get started.');
      if(!visible(s)||tag!==s.token||result==='cancelled')return;
    }
    if(result==='done')result=await speak(s,s.data.question);
    if(s!==state||tag!==s.token||result==='cancelled')return;
    s.captionsOnly=result==='captions';
    countIn(s);
  }
  function mount(data,send,message){
    if(!el('live'))return;
    if(!state||state.data!==data||state.index!==data.history.length){
      reset();
      state={data,send,index:data.history.length,token:0,phase:'asking',count:0,left:data.duration*1000,hold:data.hold};
      data.hold=false;
      if(!data.busy&&!message){ask(state);return;}
    }
    const s=state;
    if(message){
      clearWork(s);s.phase='failed';s.message=message;
    }else if(data.busy){s.phase=s.index===2?'finishing':'sending';s.message='';}
    paint(s);
  }
  function handle(name){
    const s=state;
    if(!s||!visible(s)||s.data.busy)return;
    if(name==='pause'){
      if(s.phase!=='paused')pause();
      else if(['answer','opening'].includes(s.resumeFrom)&&s.left>0)openMic(s);
      else ask(s);
    }
    if(name==='retry-turn'&&s.phase==='problem'){
      s.left=s.data.duration*1000;s.data.answer='';s.data.delivery='';s.message='';
      openMic(s);
    }
    if(name==='retry-connection'&&s.phase==='failed'){
      s.phase=s.index===2?'finishing':'sending';s.message='';paint(s);s.send();
    }
  }
  function suspend(){
    if(!state)return;
    if(state.listener&&['finishing','sending'].includes(state.phase)){
      clearWork(state);state.phase='problem';state.message=issue('other');
    }else pause();
  }
  window.HTLive=Object.freeze({render,mount,handle,suspend,reset,issue,acknowledge});
})();
