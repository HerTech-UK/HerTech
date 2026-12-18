// Interview drafts live only in this tab. Nothing is sent by start(), page() or speech playback.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const $=id=>document.getElementById('hi-'+id);
  const here=()=>route().path==='interview';
  const online=()=>typeof sb?.functions?.invoke==='function';
  const cap=(text,n)=>typeof text==='string'?text.slice(0,n):'';
  const contact=/@|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\./i;
  const room=window.HTRoom;
  const blank=()=>({owner:null,video:!!room,role:'',advert:'',consent:false,language:'',question:'',answer:'',history:[],report:null,error:'',busy:false});
  const language=()=>session.language||(lang==='zh'?'zh':'en');
  let session=blank(),request=null,utterance=null;
  const icons={
    next:'M4 12h16m-6-6 6 6-6 6',
    speaker:'M4 9h4l5-4v14l-5-4H4zM16 8q4 4 0 8M19 5q7 7 0 14',
    stop:'M5 5h14v14H5z',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
    check:'M5 12l5 5L20 7',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
  };
  const icon=name=>`<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${icons[name]}"/></svg>`;
  const quota=()=>t('One interview uses 4 of 6 daily requests shared with writing tools. Failed attempts may count. Resets at 00:00 UTC.','完整面试需 4 次请求，与写作工具共用每天 6 次额度，UTC 零点重置。失败的请求也可能计次。');
  function reset(){
    stopVoice();
    room?.reset();
    request?.abort();request=null;
    session=blank();
    $('page')?.replaceChildren();
  }
  function start({role,advert}={}){
    if((session.question||session.busy)&&!confirm(t('Clear your current practice and start a new interview?','清除当前练习，开始一场新的面试吗？')))return;
    reset();
    session.owner=me?.id||null;
    session.role=cap(role,160);
    session.advert=cap(advert,3500);
    go('#interview');
  }
  function problem(code){
    const messages={
      privacy:t('Remove contact details and links before sending.','请先移除联系方式和链接，再发送。'),
      input:t('Check the text for private details or links, then try again.','请检查内容中是否包含隐私信息或链接，修改后再试。'),
      restricted:t('This advert restricts AI assistance. Use the offline practice in your application workspace.','该岗位对使用 AI 有限制。可以使用申请工作台的本地练习。'),
      limit:t('Daily limit reached. Retry after 00:00 UTC. Keep this tab open to retain your draft.','今日额度已用完，UTC 零点后可重试。请保留此标签页，以免草稿丢失。'),
      login:t('Sign in again to continue.','请重新登录后继续。'),
      offline:t('The online interview is unavailable here. You can still practise in the application workspace.','当前无法使用在线面试。你仍可在申请工作台进行本地练习。'),
      retry:t('The interviewer couldn’t respond. Your text is still here. Please try again.','面试官暂时无法回复，输入内容已保留，请重试。')
    };
    return messages[code]||messages.retry;
  }
  const alert=()=>`<div id="hi-error" role="alert"${session.error?'':' hidden'}>${session.error?problem(session.error):''}
    ${session.error==='login'?`<button type="button" data-action="login">${t('Log in','登录')}</button>`:''}</div>`;
  const clear=()=>`<button type="button" class="hi-link" data-hi="clear">${t('Clear session','清除本次练习')}</button>`;
  function setup(){
    const s=session;
    const steps=[
      [t('Set the scene','确定面试方向'),t('Enter a job title. Add the key responsibilities for more specific questions.','填写目标岗位，补充主要职责可以让提问更贴近实际工作。')],
      [t('Answer three questions','回答三道题'),t('Use a real project. Each reply shapes the next question.','用一段真实经历作答，面试官会结合你的回答继续追问。')],
      [t('Review your answers','复盘面试'),t('See what came across clearly and choose one thing to practise next.','看看哪些细节讲得清楚，下一次可以重点练习什么。')]
    ];
    return `<div class="hi-grid${s.video?' hi-visual':''}">
      ${s.video?room.panel(false):''}
      <form id="hi-setup" class="hi-card" autocomplete="off" aria-busy="${s.busy}">
        <div class="hi-setup-row"><label for="hi-locale">${t('Interview language','面试语言')}</label>
        <select id="hi-locale" ${s.busy?'disabled':''}><option value="en" ${language()==='en'?'selected':''}>${t('English (UK)','英语（英国）')}</option><option value="zh" ${language()==='zh'?'selected':''}>${t('Mandarin','普通话')}</option></select></div>
        <label for="hi-role">${t('Target role','目标岗位')}</label>
        <input id="hi-role" name="role" required maxlength="160" placeholder="${t('e.g. Robotics engineer or UX researcher','例如机器人工程师、用户研究员')}" value="${esc(s.role)}" ${s.busy?'readonly':''}>
        <label for="hi-advert" class="hi-row"><span>${t('Job description','岗位描述')} <small>${t('Optional','选填')}</small></span><small id="hi-count">${s.advert.length} / 3500</small></label>
        <textarea id="hi-advert" name="advert" maxlength="3500" rows="5" placeholder="${t('Paste the main responsibilities and skills. Leave out names, contact details and links.','粘贴主要职责和技能要求，移除姓名、联系方式和链接。')}" ${s.busy?'readonly':''}>${esc(s.advert)}</textarea>
        ${!online()?`<p class="hi-notice">${problem('offline')}</p>`:!me?
          `<button type="button" class="primary" data-action="login">${t('Log in to practise','登录后开始练习')} ${icon('next')}</button>`:
          `<label class="hi-check"><input id="hi-consent" type="checkbox" required ${s.consent?'checked':''} ${s.busy?'disabled':''}>
            <span>${t('I agree to share my role, job description, language and interview so far with Anthropic via HerTech when I start and submit each answer.','我同意在开始面试和每次提交回答时，由 HerTech 将岗位、岗位描述、语言和截至当时的问答内容发送给 Anthropic。')}</span></label>
           ${alert()}
           <button type="submit" class="primary" id="hi-start" ${!s.consent||s.busy?'disabled':''}>${s.busy?t('Preparing your first question…','正在准备第一题…'):s.error?t('Try again','重试'):t('Start interview','开始面试')} ${icon('next')}</button>`}
        <small class="hi-quota">${quota()}</small>
      </form>
      ${s.video?'':`<aside class="hi-card hi-guide">
        <h2>${t('How it works','练习流程')}</h2>
        <ol>${steps.map(([title,detail],i)=>`<li><span aria-hidden="true">${i+1}</span><div><h3>${title}</h3><p>${detail}</p></div></li>`).join('')}</ol>
        <div class="hi-private">${icon('lock')} <small>${t('HerTech keeps this practice in this tab only. Refreshing or closing it clears your work.','HerTech 仅在本标签页保留本次练习，刷新或关闭页面即清除。')}</small></div>
      </aside>`}
    </div>`;
  }
  const number=i=>t(`Question ${i}`,`第 ${i} 题`);
  const speakLabel=()=>utterance?icon('stop')+t('Stop','停止'):icon('speaker')+t('Read aloud','朗读题目');
  const progress=n=>`<div class="hi-progress" aria-hidden="true">${[1,2,3].map(i=>`<i class="${i<=n?'hi-filled':''}"></i>`).join('')}</div>`;
  function history(){
    return `<div class="hi-log">${session.history.map(({question,answer,feedback},i)=>`<details>
      <summary>${icon('check')} ${number(i+1)}</summary>
      <h3>${esc(question)}</h3><p>${esc(answer)}</p>
      ${session.history[i].delivery?`<small>${esc(session.history[i].delivery)}</small>`:''}
      <strong>${t('Feedback','点评')}</strong><p>${esc(feedback)}</p>
    </details>`).join('')}</div>`;
  }
  function practice(){
    const s=session,n=s.history.length+1,last=s.history[n-2];
    return `<div class="hi-grid${s.video?' hi-visual hi-in-call':''}">
      ${s.video?room.panel(true):''}
      <form id="hi-reply" class="hi-card" autocomplete="off" aria-busy="${s.busy}">
        <div class="hi-row"><strong>${t(`Question ${n} of 3`,`第 ${n} 题，共 3 题`)}</strong>
          ${window.speechSynthesis&&window.SpeechSynthesisUtterance?`<button type="button" data-hi="speak" class="hi-link">${speakLabel()}</button>`:''}</div>
        ${progress(n)}
        ${s.video?`<div class="hi-host"><i aria-hidden="true">✦</i> ${t('HerTech interviewer','HerTech 面试官')}</div>`:''}
        <h2 id="hi-question" tabindex="-1">${esc(s.question)}</h2>
        ${s.video?room.voiceControls(s.busy):''}
        <label for="hi-answer" class="hi-row"><span>${t('Your answer','你的回答')}</span><small id="hi-count">${s.answer.length} / 2500</small></label>
        <textarea id="hi-answer" name="answer" maxlength="2500" required rows="${s.video?3:6}" aria-describedby="hi-question" placeholder="${s.video?t('Your words appear here. You can also type.','口述内容会显示在这里，也可以直接输入。'):t('Type your answer here. Leave out confidential or personal details.','输入你的回答，请勿填写个人隐私或保密信息。')}" ${s.busy?'readonly':''}>${esc(s.answer)}</textarea>
        ${alert()}
        <button type="submit" class="primary" id="hi-send" ${s.busy?'disabled':''}>${s.busy?t('Reviewing your answer…','正在分析回答…'):s.error?t('Try again','重试'):n===3?t('Get my interview review','提交并查看复盘'):t('Send answer','提交回答')} ${icon('next')}</button>
        <small class="hi-quota">${t('Sends the interview so far to Anthropic. Keep your answers anonymous.','本次问答将发送给 Anthropic，请隐去个人信息。')}</small>
      </form>
      <aside class="hi-card hi-guide hi-conversation">
        <h2>${t('Your interview','本次面试')}</h2>
        <p>${esc(s.role)}</p>
        ${last?`<div class="hi-feedback"><strong>${t('On your last answer','上一题点评')}</strong><p>${esc(last.feedback)}</p></div>`:''}
        ${s.history.length?history():`<p class="hi-notice">${t('Start with one specific situation. Explain what you did and how you checked the result.','从一个具体场景开始，讲讲你做了什么，又如何验证结果。')}</p>`}
        <small class="hi-quota">${quota()}</small>
        ${clear()}
      </aside>
    </div>`;
  }
  const reportItems=()=>[
    [t('What worked','表现亮点'),session.report.strengths],
    [t('What to improve','可以改进的地方'),session.report.improvements],
    [t('Your next exercise','下一次练习'),session.report.practice]
  ];
  function report(){
    return `<div class="hi-grid" id="hi-report" tabindex="-1">
      <section class="hi-card">
        <div class="hi-row"><strong>${t('3 of 3 answered','已完成全部 3 题')}</strong>${icon('check')}</div>
        ${progress(3)}
        <h2>${esc(session.role)}</h2>
        ${session.history.some(turn=>turn.delivery)?`<div class="hi-delivery"><h3>${t('Speaking time','口述回顾')}</h3>${session.history.map((turn,i)=>turn.delivery?`<p>${number(i+1)} · ${esc(turn.delivery)}</p>`:'').join('')}<small>${t('Estimates include pauses during dictation.','按转写内容估算，用时包含口述期间的停顿。')}</small></div>`:''}
        ${reportItems().map(([title,text],i)=>`<div class="hi-section${i===2?' hi-practice':''}"><h3>${title}</h3><p>${esc(text)}</p></div>`).join('')}
        <div class="hi-actions"><button type="button" class="primary" data-hi="download">${icon('download')} ${t('Download review','下载复盘')}</button>${clear()}</div>
        <small class="hi-quota">${t('The file includes your answers. AI feedback can be mistaken.','文件包含你的回答。AI 点评可能有误，请结合实际情况判断。')}</small>
      </section>
      <aside class="hi-card hi-guide">
        <h2>${t('Your answers','作答记录')}</h2>
        <div class="hi-feedback"><strong>${t('Final question feedback','最后一题点评')}</strong><p>${esc(session.history[2].feedback)}</p></div>
        ${history()}
      </aside>
    </div>`;
  }
  function page(){
    if(session.owner&&session.owner!==me?.id)reset();
    session.owner=me?.id||null;
    const title=session.report?t('Your interview review','面试复盘'):t('Mock interview','模拟面试');
    if(!session.report&&session.video)queueMicrotask(room.mount);
    return `<section id="hi-page" data-no-translate>
      <div class="hi-heading"><div><h1>${title}</h1>
        ${session.question?'':`<p>${session.video?t('Hear the question, answer out loud and get feedback across three rounds.','听面试官提问，开口作答。三轮问答后，查看你的面试复盘。'):t('Practise for your next role with an AI interviewer. Get feedback after each answer.','和 AI 面试官练习目标岗位的面试，每次作答后获得具体反馈。')}</p>`}</div>
        ${!session.report&&room?room.tabs(session.video):''}
      </div>
      ${session.report?report():session.question?practice():setup()}
      <div class="hi-links"><a href="#studio">${t('Application workspace','申请工作台')}</a><a href="#agent">${t('My career dashboard','我的求职首页')}</a></div>
    </section>`;
  }
  function redraw(focus){
    if(!here()||!$('page'))return;
    $('page').outerHTML=page();
    if(focus&&$(focus)){
      $(focus).focus({preventScroll:true});
      $(focus).closest('.hi-grid')?.scrollIntoView({block:'start'});
    }
  }
  function stopVoice(){
    if(!utterance)return;
    utterance=null;
    window.speechSynthesis?.cancel();
    const button=$('page')?.querySelector('[data-hi=speak]');
    if(button)button.innerHTML=speakLabel();
  }
  function readAloud(button,testing=false){
    if(utterance)return stopVoice();
    const synth=window.speechSynthesis;
    if(!synth||(!testing&&!session.question))return tell(t('Speech playback is unavailable.','当前设备不支持朗读。'));
    // Do not pass questions to an additional, remote speech provider.
    const unavailable=()=>tell(t('No local voice is available for this language.','当前设备没有可用的本地语音。'));
    try{
      const locale=language()==='zh'?'zh-CN':'en-GB';
      const voices=synth.getVoices().filter(v=>v.localService&&v.lang.startsWith(language()));
      const voice=voices.find(v=>v.lang===locale)||voices[0];
      if(!voice)return unavailable();
      const current=new SpeechSynthesisUtterance(testing?(language()==='zh'?'欢迎来到 HerTech。你能听到我的声音吗？':'Welcome to HerTech. Can you hear me clearly?'):session.question);
      current.voice=voice;current.lang=voice.lang;
      current.onend=current.onerror=e=>{
        if(utterance!==current)return;
        utterance=null;
        const button=$('page')?.querySelector('[data-hi=speak]');
        if(button)button.innerHTML=speakLabel();
        if(e.type==='error')unavailable();
      };
      utterance=current;if(button)button.innerHTML=speakLabel();
      synth.speak(current);
    }catch{stopVoice();unavailable();}
  }
  function download(){
    const lines=[session.role,...reportItems().flat(),...session.history.flatMap((turn,i)=>[
      number(i+1),turn.question,t('Your answer','你的回答'),turn.answer,...(turn.delivery?[turn.delivery]:[]),t('Feedback','点评'),turn.feedback
    ])];
    const url=URL.createObjectURL(new Blob([lines.join('\n\n')],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download='HerTech-interview.txt';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const validText=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
  function status(error,data){
    const code=error?.context?.status;
    if(code===429||data?.error==='limit')return 'limit';
    if(code===401||data?.error==='login')return 'login';
    if(code===403||data?.error==='restricted')return 'restricted';
    if(code===400||data?.error==='input')return 'input';
    return 'retry';
  }
  async function submit(){
    const s=session;
    if(s.busy||s.report||s.owner!==me?.id||!online()||!me||room?.isListening())return;
    const first=!s.question;
    if(first){
      s.role=$('role').value.trim();s.advert=$('advert').value.trim();s.consent=$('consent').checked;
      s.language=$('locale').value;
    }else s.answer=$('answer').value;
    if(!s.consent)return;
    if(!validText(s.role,160)||s.advert.length>3500||(!first&&!validText(s.answer,2500))){
      const field=first?$('role'):$('answer');
      field.setCustomValidity(first?t('Enter a role.','请填写岗位。'):t('Enter your answer.','请填写回答。'));
      field.reportValidity();return;
    }
    if([s.role,s.advert,s.answer].some(value=>contact.test(value.normalize('NFKC')))){
      s.error='privacy';redraw();return;
    }
    const turns=s.history.map(({question,answer})=>({question,answer}));
    if(!first)turns.push({question:s.question,answer:s.answer.trim()});
    const body={task:'mock',lang:s.language,role:s.role,advert:s.advert,turns,consent:true};
    stopVoice();room?.stopTest();
    const controller=new AbortController();
    request=controller;
    const current=()=>s===session&&s.owner===me?.id&&request===controller;
    const timer=setTimeout(()=>controller.abort(),45000);
    s.busy=true;s.error='';redraw();
    try{
      const {data,error}=await sb.functions.invoke('career-coach',{body,signal:controller.signal});
      if(!current())return;
      if(error||data?.ok!==true){s.error=status(error,data);return;}
      const final=turns.length===3;
      if((first?data.feedback!=='':!validText(data.feedback,600))||
        (final?data.question!==''||!['strengths','improvements','practice'].every(key=>validText(data.report?.[key],700))
          :data.report!=null||!validText(data.question,500))){
        s.error='retry';return;
      }
      if(!first)s.history.push({...turns[turns.length-1],feedback:data.feedback,delivery:room?.delivery(s.language)});
      room?.next();
      s.answer='';
      if(final){s.report=data.report;room?.release();}
      else s.question=data.question;
    }catch{if(current())s.error='retry';}
    finally{
      clearTimeout(timer);
      if(current()){
        request=null;s.busy=false;
        redraw(s.error?'':s.report?'report':'question');
        if(!s.report&&!s.error&&s.video&&room.hasCamera()&&here()&&!document.hidden){
          readAloud($('page')?.querySelector('[data-hi=speak]'));
        }
      }
    }
  }
  document.addEventListener('submit',event=>{
    if(!event.target.matches('#hi-setup,#hi-reply'))return;
    event.preventDefault();
    if(here()&&$('page')?.contains(event.target))submit();
  });
  document.addEventListener('input',event=>{
    const field=event.target;
    if(!field.closest('#hi-page')||!here()||session.busy)return;
    if(['hi-role','hi-advert','hi-answer'].includes(field.id)){
      field.setCustomValidity('');
      session[field.name]=field.value;
      if(field.id!=='hi-role')$('count').textContent=field.value.length+' / '+field.maxLength;
      if(field.id!=='hi-answer'&&$('consent')){
        session.consent=false;$('consent').checked=false;$('start').disabled=true;
      }
      if(session.error==='privacy')$('error').hidden=true;
    }
  });
  document.addEventListener('change',event=>{
    if(event.target.id==='hi-locale'&&here()&&!session.question&&!session.busy){
      stopVoice();session.language=event.target.value;
      if($('consent')){session.consent=false;$('consent').checked=false;$('start').disabled=true;}
      return;
    }
    if(event.target.id!=='hi-consent'||!here()||session.busy)return;
    session.consent=event.target.checked;
    $('start').disabled=!session.consent;
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('#hi-page [data-hi]');
    if(!button||!here())return;
    switch(button.dataset.hi){
      case 'mode-video':case 'mode-text':{
        const enable=button.dataset.hi==='mode-video';
        if(session.video===enable||session.report)break;
        stopVoice();room.release();session.video=enable;redraw();break;
      }
      case 'camera':room.toggleCamera();break;
      case 'check-mic':stopVoice();room.testMic();break;
      case 'check-voice':stopVoice();room.stopTest();readAloud(null,true);break;
      case 'listen':if(!session.busy){stopVoice();room.listen(language());}break;
      case 'clear':
        if(confirm(t('Clear this interview and all your answers from this tab?','清除本标签页中的面试记录和全部回答吗？'))){
          reset();redraw('role');
        }
        break;
      case 'speak':readAloud(button);break;
      case 'download':if(session.report)download();break;
    }
  });
  function leave(){stopVoice();room?.release();}
  window.addEventListener('hashchange',()=>{if(!here())leave();});
  window.addEventListener('pagehide',leave);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
  window.speechSynthesis?.getVoices?.();
  window.HTInterview=Object.freeze({page,start,reset});
})();
