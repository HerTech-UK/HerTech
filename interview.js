// Interview drafts live only in this tab. Nothing is sent by start(), page() or speech playback.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const $=id=>document.getElementById('hi-'+id);
  const here=()=>route().path==='interview';
  const online=()=>typeof sb?.functions?.invoke==='function';
  const cap=(text,n)=>typeof text==='string'?text.slice(0,n):'';
  const contact=/@|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\./i;
  const room=window.HTRoom,live=window.HTLive,voice=window.HTVoice;
  const blank=()=>({owner:null,video:!!(room&&live&&voice),role:'',company:'',advert:'',consent:false,conversation:true,audio:null,duration:120,deliverySeconds:null,drill:null,hold:false,delivery:'',question:'',answer:'',history:[],report:null,error:'',busy:false});
  let session=blank(),request=null,utterance=null,original=null;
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
    original=null;live?.reset();room?.reset();
    request?.abort();request=null;
    session=blank();
    $('page')?.replaceChildren();
  }
  // Clean the interview copy only. Keep the reviewed application in the
  // workspace. A ticket is an opaque, tab-local reference, never an API field.
  const cleanBrief=value=>String(value||'').normalize('NFKC')
    .replace(/\r\n?/g,'\n')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'')
    .replace(/(?:https?:\/\/|www\.)[^\s]+|[^\s@]*@[^\s@]*|(?:\+?\d[ \t().-]*){10,}/gi,' ')
    .replace(/\b[a-z]{2}[ \t]*(?:\d[ \t]*){6}[a-d]\b|\b[a-z]{1,2}\d[a-z\d]?[ \t]*\d[a-z]{2}\b/gi,' ')
    .replace(/[ \t]+\n/g,'\n').trim();
  function start({role,advert,company,studioTicket}={}){
    if(studioTicket&&window.HTCareer?.analyse?.(advert||'','',lang)?.policy?.restricted)return tell(problem('restricted'));
    if((session.question||session.busy)&&!confirm(t('Clear your current practice and start a new interview?','清除当前练习，开始一场新的面试吗？')))return;
    reset();
    session.owner=me?.id||null;
    if(studioTicket){
      session.studioTicket=studioTicket;
      const cleaned=cleanBrief(advert);
      session.briefEdited=cleaned!==String(advert||'').replace(/\r\n?/g,'\n').trim()||cleaned.length>3500;
      advert=cleaned;
    }
    session.role=cap(role,160);session.company=cap(company,120);
    session.advert=cap(advert,3500);
    go('#interview');
  }
  function studioNote(){
    if(session.disconnected)return t('You changed the interview brief. Return to the workspace to check the role before applying.','面试岗位信息已修改，已解除原申请关联。请回工作台核对岗位后再投递。');
    if(session.report)return '';
    return session.briefEdited?t('Review the edited job excerpt before joining. Your workspace keeps the full advert.','已整理岗位摘要，请在进入面试前核对。工作台保留完整招聘原文。'):
      t('Check the details below. Your CV stays in the workspace.','请核对下方岗位信息。简历保留在工作台。');
  }
  function disconnect(){
    if(!session.studioTicket)return;
    session.studioTicket=null;
    session.disconnected=true;
    if($('studio-note'))$('studio-note').textContent=studioNote();
  }
  function problem(code){
    const messages={
      privacy:t('Remove contact details and links before sending.','请先移除联系方式和链接，再发送。'),
      input:t('Check the text for private details or links, then try again.','请检查内容中是否包含隐私信息或链接，修改后再试。'),
      restricted:t('This advert restricts AI assistance. Use the offline practice in your application workspace.','该岗位对使用 AI 有限制。可以使用申请工作台的本地练习。'),
      limit:t('Daily limit reached. Retry after 00:00 UTC. Keep this tab open to retain your draft.','今日额度已用完，UTC 零点后可重试。请保留此标签页，以免草稿丢失。'),
      login:t('Sign in again to continue.','请重新登录后继续。'),
      offline:t('The online interview is unavailable here. You can still practise in the application workspace.','当前无法使用在线面试。你仍可在申请工作台进行本地练习。'),
      retry:t('We couldn’t load the next step. Your text is still here. Please try again.','本轮请求未完成，已保留回答，请重试。')
    };
    if(code.startsWith('mic-'))return live.issue(code.slice(4));
    return messages[code]||messages.retry;
  }
  const alert=()=>`<div id="hi-error" role="alert"${session.error?'':' hidden'}>${session.error?problem(session.error):''}
    ${session.error==='login'?`<button type="button" data-action="login">${t('Log in','登录')}</button>`:''}</div>`;
  const clear=()=>`<button type="button" class="hi-link" data-hi="clear">${t('Clear session','清除本次练习')}</button>`;
  function setup(){
    const s=session;
    const workspace=!!(s.studioTicket||s.disconnected);
    const startLabel=s.video&&s.conversation
      ? t('Join with automatic mic','进入面试并自动开麦')
      : s.video?t('Join timed interview','进入限时面试'):t('Start practice','开始练习');
    const steps=[
      [t('Set the scene','确定面试方向'),t('Enter a job title. Add the key responsibilities for more specific questions.','填写目标岗位，补充主要职责可以让提问更贴近实际工作。')],
      [t('Answer three questions','回答三道题'),t('Use a real project. Each reply shapes the next question.','用真实经历作答。下一题会结合你的回答和岗位要求。')],
      [t('Review your answers','复盘面试'),t('See what came across clearly and choose one thing to practise next.','看看哪些细节讲得清楚，下一次可以重点练习什么。')]
    ];
    return `<div class="hi-grid${s.video?' hi-visual':''}${workspace?' hi-workspace':''}">
      ${s.video&&workspace?room.panel(false):''}
      <form id="hi-setup" class="hi-card" autocomplete="off" aria-busy="${s.busy}">
        <div class="hi-setup-row"><strong lang="en-GB"><span>${t('Language','语言')}</span>English (UK)</strong>
          ${s.video?`<label for="hi-duration">${t('Per answer','每题时长')} <select id="hi-duration" ${s.busy?'disabled':''}>${(s.conversation?[60,90,120]:[60,90,120,180]).map(n=>`<option value="${n}" ${n===s.duration?'selected':''}>${n} ${t('sec','秒')}</option>`).join('')}</select></label>`:`<small>${t('Three rounds','三轮对话')}</small>`}
        </div>
        ${s.video?`<div class="hi-format"><label for="hi-format">${t('Interview format','面试方式')}</label><select id="hi-format" ${s.busy?'disabled':''}>
          <option value="live" ${s.conversation?'selected':''}>${t('Live conversation','实时对话')}</option>
          <option value="timed" ${!s.conversation?'selected':''}>${t('Timed video','限时视频面试')}</option>
        </select></div>`:''}
        <div class="hi-job-pair">
          <label>${t('Company','目标公司')}${s.video?'':` <small>${t('Optional','选填')}</small>`}
            <input id="hi-company" name="company" ${s.video?'required':''} maxlength="120" placeholder="${t('Company name','输入公司名称')}" value="${esc(s.company)}" ${s.busy?'readonly':''}></label>
          <label>${t('Target role','目标岗位')}
            <input id="hi-role" name="role" required maxlength="160" placeholder="${t('Job title','输入职位名称')}" value="${esc(s.role)}" ${s.busy?'readonly':''}></label>
        </div>
        <label for="hi-advert" class="hi-row"><span>${t('Job requirements','岗位要求')}${s.video?'':` <small>${t('Optional','选填')}</small>`}</span><small id="hi-count">${s.advert.length} / 3500</small></label>
        <textarea id="hi-advert" name="advert" ${s.video?'required':''} maxlength="3500" rows="4" placeholder="${t('Paste the responsibilities and skills from the job advert. Remove names, contact details and links.','粘贴招聘信息中的职责和技能要求，请移除姓名、联系方式和链接。')}" ${s.busy?'readonly':''}>${esc(s.advert)}</textarea>
        ${!online()?`<p class="hi-notice">${problem('offline')}</p>`:!me?
          `<button type="button" class="primary" data-action="login">${t('Log in to join the interview','登录后进入面试')} ${icon('next')}</button>`:
          `${alert()}
           <button type="button" class="primary" id="hi-start" data-hi="join" ${s.busy?'disabled':''}>${s.busy?t('Preparing your interview…','正在准备面试…'):startLabel} ${icon('next')}</button>`}
        <small class="hi-quota">${quota()} <a href="#privacy">${t('Interview privacy','面试隐私说明')}</a></small>
      </form>
      ${s.video?(workspace?'':room.panel(false)):`<aside class="hi-card hi-guide">
        <h2>${t('How it works','练习流程')}</h2>
        <ol>${steps.map(([title,detail],i)=>`<li><span aria-hidden="true">${i+1}</span><div><h3>${title}</h3><p>${detail}</p></div></li>`).join('')}</ol>
        <div class="hi-private">${icon('lock')} <small>${t('HerTech keeps this practice in this tab only. Refreshing or closing it clears your work.','HerTech 仅在本标签页保留本次练习，刷新或关闭页面即清除。')}</small></div>
      </aside>`}
    </div>`;
  }
  const number=i=>t(`Round ${i}`,`第 ${i} 轮`);
  const speakLabel=()=>utterance?icon('stop')+t('Stop','停止'):icon('speaker')+t('Read aloud','朗读题目');
  const progress=n=>`<div class="hi-progress" aria-hidden="true">${[1,2,3].map(i=>`<i class="${i<=n?'hi-filled':''}"></i>`).join('')}</div>`;
  function history(){
    return `<div class="hi-log">${session.history.map(({question,answer,feedback},i)=>`<details>
      <summary>${icon('check')} ${number(i+1)}</summary>
      <h3>${esc(question)}</h3><p>${esc(answer)}</p>
      ${session.history[i].delivery?`<small>${esc(session.history[i].delivery)}</small>`:''}
      <strong>${t('Feedback','点评')}</strong><p>${esc(feedback)}</p>
      ${session.report&&room?evidence(session.history[i],i):''}
    </details>`).join('')}</div>`;
  }
  function practice(){
    const s=session,n=s.history.length+1,last=s.history[n-2];
    if(s.video)return live.render(s);
    return `<div class="hi-grid">
      <form id="hi-reply" class="hi-card" autocomplete="off" aria-busy="${s.busy}">
        <div class="hi-row"><strong>${t(`Question ${n} of 3`,`第 ${n} 题，共 3 题`)}</strong>
          ${window.speechSynthesis&&window.SpeechSynthesisUtterance?`<button type="button" data-hi="speak" class="hi-link">${speakLabel()}</button>`:''}</div>
        ${progress(n)}
        <h2 id="hi-question" lang="en-GB" tabindex="-1">${esc(s.question)}</h2>
        <label for="hi-answer" class="hi-row"><span>${t('Your answer','你的回答')}</span><small id="hi-count">${s.answer.length} / 2500</small></label>
        <textarea id="hi-answer" name="answer" maxlength="2500" required rows="6" aria-describedby="hi-question" placeholder="${t('Type your answer here. Leave out confidential or personal details.','输入你的回答，请勿填写个人隐私或保密信息。')}" ${s.busy?'readonly':''}>${esc(s.answer)}</textarea>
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
    [t('Strengths','本次面试的优点'),session.report.strengths],
    [t('Gaps in your answers','不足与遗漏'),session.report.improvements],
    [t('How to improve','具体改进建议'),session.report.practice]
  ];
  function plans(turn){
    return HTVI.targets(turn,session.report.improvements+' '+session.report.practice,lang);
  }
  function steps(g){
    const names=g.answerTip?[t('Learn','学习'),t('Build a project','完成小项目'),t('Check your work','验证成果')]:
      [t('Prepare','准备'),t('Find evidence','准备证据'),t('Rehearse and check','重练并核对')];
    const total=g.minutes.reduce((sum,n)=>sum+n,0);
    return `${g.answerTip?`<small>${t(
      `Optional project before practice · about ${total} min`,`可选的练习项目 · 预计 ${total} 分钟`)}</small>`:''}
      <ol class="vi-steps">${[g.learn,g.project,g.check].map((step,i)=>`<li>
      <b>${names[i]} · ${g.minutes[i]}${t(' min',' 分钟')}</b><p>${esc(step)}</p></li>`).join('')}</ol>
      <a href="${esc(g.url)}" rel="noopener noreferrer" target="_blank">${esc(g.title)} ↗</a>
      ${window.HTRoadmap?`<button type="button" class="small" data-hi="pin-practice" data-goal="${esc(g.key)}">${t('Add to my plan','加入我的计划')}</button>`:''}`;
  }
  function training(index=0,choice=0){
    const turn=session.history[index],options=plans(turn),g=options[choice];
    return `<section class="vi-training" id="hi-training">
      <h3>${t('Practise one improvement','针对薄弱点练习')}</h3>
      <div class="vi-choices">
        <label>${t('Question','题目')}<select id="hi-which">${session.history.map((_,i)=>`<option value="${i}" ${i===index?'selected':''}>${number(i+1)}</option>`).join('')}</select></label>
        <label>${t('Focus','练习重点')}<select id="hi-goal">${options.map((it,i)=>`<option value="${i}" ${i===choice?'selected':''}>${esc(it.label)}</option>`).join('')}</select></label>
      </div>
      <p lang="en-GB"><b>${esc(turn.question)}</b></p>
      <p class="vi-note">${esc(turn.feedback)}</p>
      ${g.answerTip?`<p>${esc(g.answerTip)}</p>`:''}
      ${steps(g)}
      <small>${t('Use only work you have done. Describe a new exercise as practice.','只讲真实完成的工作。新做的练习请说明是练习项目。')}</small>
      <button type="button" class="primary" data-hi="target" data-turn="${index}" data-choice="${choice}">${t('Practise this question','重练这一题')} · ${session.duration}${t('s',' 秒')} ${icon('next')}</button>
      <small>${t('No extra AI credits. Compare the two answers in this tab.','本页对照两次回答，不额外使用 AI 额度。')}</small>
    </section>`;
  }
  function report(){
    const application=session.studioTicket&&window.HTApply?.panel(session.studioTicket,lang,'interview');
    return `<div class="hi-grid" id="hi-report" tabindex="-1">
      ${application?`<div class="hi-report-apply">${application}</div>`:''}
      <section class="hi-card">
        <div class="hi-row"><strong>${t('Interview complete','面试已结束')}</strong>${icon('check')}</div>
        ${progress(3)}
        <h2>${esc([session.role,session.company].filter(Boolean).join(' · '))}</h2>
        ${reportItems().map(([title,text],i)=>`<div class="hi-section${i===2?' hi-practice':''}"><h3>${title}</h3><p>${esc(text)}</p></div>`).join('')}
        ${room&&live?training(session.focusTurn,session.focusChoice):''}
        ${session.history.some(turn=>turn.delivery)?`<div class="hi-delivery"><h3>${t('Speaking time','口述回顾')}</h3>${session.history.map((turn,i)=>turn.delivery?`<p>${number(i+1)} · ${esc(turn.delivery)}</p>`:'').join('')}<small>${t('Estimates include pauses during dictation.','按转写内容估算，用时包含口述期间的停顿。')}</small></div>`:''}
        <div class="hi-actions"><button type="button" class="primary" data-hi="download">${icon('download')} ${t('Download review','下载复盘')}</button>${clear()}</div>
        <small class="hi-quota">${t('The file includes your answers. AI feedback can be mistaken.','文件包含你的回答。AI 点评可能有误，请结合实际情况判断。')}</small>
      </section>
      <aside class="hi-card hi-guide">
        <h2>${t('Interview transcript','面试记录')}</h2>
        <p class="hi-notice">${t('Expand a round to read the conversation and feedback. Rehearsing it again uses no additional AI requests.','展开每轮对话，查看原话和点评。重练这段对话不额外消耗 AI 额度。')}</p>
        ${history()}
      </aside>
    </div>`;
  }
  // Single-question practice and repeat attempts stay out of the paid interview history.
  const backButton=()=>`<button type="button" class="hi-link" data-hi="end-drill">${original?.report?t('Back to review','返回面试复盘'):t('Back to setup','返回面试设置')}</button>`;
  function startDrill(button){
    const s=session;
    if(!live||!room||s.drill||s.busy||!s.report)return;
    const index=Number(button.dataset.turn),turn=s.history[index];
    if(!turn)return;
    const goal=plans(turn)[Number(button.dataset.choice)||0];
    if(!goal)return;
    original=s;
    stopVoice();live.reset();room.stopTest();
    session={...blank(),owner:me?.id||null,role:s.role,company:s.company,advert:s.advert,video:true,
      conversation:false,duration:s.duration,question:turn.question,
      drill:{previous:turn,result:false,key:goal.key}};
    redraw('question');
  }
  // The CV hand-off is tab-local. Only the role and selected skill are needed.
  function rehearse({role,company,advert,skill,question,focus}={}){
    const name=cap(skill,50).trim();
    if(!live||!room||!name||contact.test(name))return false;
    if((session.question||session.busy)&&!confirm(t('Clear this session and practise a new question?','清除本次练习，开始练习新问题吗？')))return false;
    reset();
    original={...blank(),owner:me?.id||null,role:cap(role,160),company:cap(company,120),advert:cap(advert,3500)};
    session={...original,video:true,conversation:false,drill:{previous:null,result:false,key:focus||'skill:'+name},
      question:cap(question,500).trim()||`Tell me about a project where you used ${name}. What did you do, and how did you check the result?`};
    go('#interview');
    return true;
  }
  function endDrill(){
    if(!session.drill||!original)return;
    live.reset();room.release();stopVoice();session=original;original=null;
    redraw(session.report?'report':'role');
  }
  function completeDrill(s){
    if(!here()||s.drill.result||!s.answer.trim()||s.owner!==(me?.id||null))return;
    live.reset();room.release();s.drill.result=true;redraw('summary');
  }
  function repeatDrill(){
    const s=session;
    if(!s.drill?.result||!original)return;
    s.drill.previous={answer:s.answer,question:s.question,delivery:s.delivery};
    s.answer='';s.delivery='';s.deliverySeconds=null;s.drill.result=false;s.error='';s.hold=false;
    redraw('question');
  }
  function evidence(turn,index){
    const {checks,mentioned}=HTVI.review(turn,session.advert,lang);
    return `<section class="vi-evidence">
      <h3>${t('Evidence in the transcript','回答中的证据')}</h3>
      <small>${t('Local text cues for you to check. They cannot predict a hiring outcome.','根据文字整理的线索，供自行核对，无法预测是否通过面试。')}</small>
      <dl>${checks.map(x=>`<div><dt>${x.label}</dt><dd>${x.quote?`<q lang="en-GB">${esc(x.quote)}</q>`:`<span>${t('Check this point','建议核对')} · ${x.hint}</span>`}</dd></div>`).join('')}</dl>
      ${mentioned.length?`<p class="vi-skill">${t('Also in the job description','与岗位要求重合的词')} · ${esc(mentioned.join(' · '))}</p>`:''}
      ${Number.isInteger(index)?`<button type="button" class="vi-secondary" data-hi="drill" data-turn="${index}">${t('Rehearse this round','重练这段对话')} ${icon('next')}</button>`:''}
    </section>`;
  }
  function drillReview(s){
    const prev=s.drill.previous;
    const now=HTVI.review(s,s.advert,lang);
    const excerpt=turn=>`<p class="vi-answer" lang="en-GB">${esc(turn.answer)}</p>`;
    const metrics=(turn,r)=>`<div class="vi-time">${turn.delivery?esc(turn.delivery):t('Typed answer','文字回答')}${r.words?' · '+r.words+t(' words',' 词'):''}</div>`;
    const before=prev&&HTVI.review(prev,s.advert,lang);
    const added=prev?now.checks.filter((x,i)=>x.quote&&!before.checks[i].quote).map(x=>x.label):[];
    const goal=HTVI.guide(s.drill.key,lang);
    const cue=HTVI.marker(goal.key,s),prior=HTVI.marker(goal.key,prev);
    const message=goal.key==='focus'&&before?t(`Previous answer · ${before.words} words. This answer · ${now.words} words.`,`上一次 ${before.words} 词，本次 ${now.words} 词。`):
      cue?(prev&&!prior?t('New wording to check','本次新增的表述'):t('Wording to check','可核对的表述')):
      t('Review this point in the transcript. A phrase check can miss relevant examples.','请对照下方回答检查这一点。文字匹配可能漏掉相关例子。');
    return `<section id="hi-page" data-no-translate>
      <div class="hi-heading"><div><h1>${t('Practice review','单题复盘')}</h1>
      <p>${t('Checked on this device. No AI credits used.','在本机完成文字检查，未消耗 AI 额度。')}</p></div>${backButton()}</div>
      <div class="hi-grid vi-summary" id="hi-summary" tabindex="-1">
        <section class="hi-card"><h2 lang="en-GB">${esc(s.question)}</h2>
          <div class="vi-next"><strong>${t('Practice focus','练习重点')} · ${esc(goal.label)}</strong><p>${esc(goal.answerTip||goal.check)}</p>
            <p>${message}</p>${cue?`<q lang="en-GB">${esc(cue)}</q>`:''}
            <details><summary>${t('See the practice plan','查看练习计划')}</summary>${steps(goal)}</details>
          </div>
          <p class="vi-note">${esc(now.tip)}</p>
          ${added.length?`<p class="vi-delta">${t('New cues in this take','这次新找到的表述')} · ${esc(added.join(' · '))}</p>`:''}
          <div class="vi-buttons">
            <button class="primary" type="button" data-hi="again">${t('Try again','再练一次')} ${icon('next')}</button>
          </div>
          ${evidence(s)}
        </section>
        <aside class="hi-card">
          <h2>${prev?t('Compare your answers','对照两次回答'):t('Your answer','你的回答')}</h2>
          ${prev?`<h3>${t('This attempt','这一次')}</h3>`:''}
          ${metrics(s,now)}${excerpt(s)}
          ${prev?`<h3>${t('Previous answer','上一次')}</h3>${metrics(prev,before)}${excerpt(prev)}${prev.feedback?`<div class="hi-feedback"><strong>${t('Original AI feedback','原题 AI 点评')}</strong><p>${esc(prev.feedback)}</p></div>`:''}`:''}
          <small class="hi-quota">${t('Speech recognition can miss words. Check the transcript before using the feedback.','语音识别可能有误，请结合实际回答复盘。')}</small>
        </aside>
      </div></section>`;
  }

  function page(){
    if((session.owner||session.drill)&&session.owner!==(me?.id||null))reset();
    session.owner=me?.id||null;
    if(session.drill?.result)return drillReview(session);
    const workspace=!!(session.studioTicket||session.disconnected);
    const title=session.report?t('Your interview review','面试复盘'):
      workspace&&session.video?t('Video interview','视频面试'):t('Mock interview','模拟面试');
    const call=session.video&&!!session.question&&!session.report;
    const current=session;
    if(!session.report&&session.video)queueMicrotask(()=>{
      if(!here()||!$('page')||session!==current||!current.video||current.report)return;
      room.mount();
      if(call)live.mount(current,submit,current.error?problem(current.error):'');
    });
    return `<section id="hi-page" data-no-translate>
      ${call?`<div class="hi-call-top"><h1>${esc(session.role||t('Video interview','模拟视频面试'))}</h1><span>${esc(session.company)}</span><small lang="en-GB">${session.conversation&&!session.drill?'Live · AI voice · ':''}English (UK)</small></div>`:
      `<div class="hi-heading"><div>
        ${workspace?`<div class="hi-studio-step">${t('Application workspace · Step 4','申请工作台 · 第 4 步')}</div>`:''}
        <h1>${title}</h1>
        ${session.question?'':`<p>${session.video?session.conversation?t('Speak with an AI interviewer about the role. Get a personal review when you finish.','与 AI 面试官用英语交流，围绕岗位和你的经历追问。结束后获得完整复盘。'):t('Read each question first and start your timed answer when ready.','先看英文题目，准备好再开始限时作答。'):t('Practise your answers in British English.','根据岗位要求练习英语面试。')}</p>`}</div>
        ${!session.report&&!session.question&&room?room.tabs(session.video):''}
      </div>`}
      ${workspace&&(!session.question||session.report)?`<div class="hi-studio-bar">
        <a href="#studio">← ${t('Back to application','返回申请工作台')}</a>
        <span id="hi-studio-note" role="status">${studioNote()}</span>
      </div>`:''}
      ${session.report?report():session.question?practice():setup()}
      ${call?'':`<div class="hi-links">${workspace?'':`<a href="#studio">${t('Application workspace','申请工作台')}</a>`}<a href="#agent">${t('My career dashboard','我的求职首页')}</a></div>`}
    </section>`;
  }
  function redraw(focus){
    if(!here()||!$('page'))return;
    $('page').outerHTML=page();
    if(focus&&$(focus)){
      $(focus).focus({preventScroll:true});
      // Keep the workspace step and return link visible above the application.
      if(focus==='report'&&$('studio-note'))window.scrollTo({top:0,behavior:'instant'});
      else $(focus).closest('.hi-grid')?.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  function stopVoice(){
    utterance=null;voice?.stopRead();room?.talking('');
    const b=$('page')?.querySelector('[data-hi=speak]');if(b)b.innerHTML=speakLabel();
  }
  async function readAloud(button,testing=false){
    if(utterance)return stopVoice();
    const text=testing?'This is a sound check. Can you hear this question clearly?':session.question;
    if(!text)return;
    const id=utterance={};
    if(testing)room.talking(text);
    if(button)button.innerHTML=speakLabel();
    const outcome=await voice.read(text,{allowRemote:testing});
    if(id!==utterance)return;
    stopVoice();
    if(outcome==='captions'){
      const copy=t('No UK voice is available. Enable British English speech on your device or follow the captions.','未检测到英式语音，请在设备上启用英国英语语音或阅读英文字幕。');
      if(testing)room.soundNote(copy);else tell(copy);
    }
  }
  function download(){
    const lines=[[session.role,session.company].filter(Boolean).join(' · '),...reportItems().flat(),...session.history.flatMap((turn,i)=>[
      number(i+1),turn.question,t('Your answer','你的回答'),turn.answer,...(turn.delivery?[turn.delivery]:[]),t('Feedback','点评'),turn.feedback,HTVI.review(turn,session.advert,lang).tip,
      ...plans(turn).map(g=>[g.label,...[g.learn,g.project,g.check].map((line,n)=>g.minutes[n]+t(' min · ',' 分钟 · ')+line),g.title+' · '+g.url].join('\n'))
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
  async function submit(joinButton){
    const s=session;
    if(s.drill)return completeDrill(s);
    if(s.busy||s.report||s.owner!==me?.id||!online()||!me||!here())return;
    const first=!s.question;
    if(first){
      // Only an explicit action on the visible join button starts a session.
      if(!joinButton||joinButton!==$('start')||!joinButton.form?.reportValidity())return;
      if(['company','role','advert'].some(key=>$(key).value!==s[key]))disconnect();
      s.role=$('role').value.trim();s.advert=$('advert').value.trim();
      s.company=$('company').value.trim();
      if(s.video){s.conversation=$('format').value==='live';s.duration=Number($('duration').value);}
    }else if(!s.video)s.answer=$('answer').value;
    if(!first&&!s.consent)return;
    const invalid=!validText(s.role,160)?'role':s.company.length>120||(s.video&&!s.company)?'company':
      s.advert.length>3500||(s.video&&!s.advert)?'advert':!first&&!validText(s.answer,2500)?'answer':null;
    if(invalid){
      if($(invalid)){
        $(invalid).setCustomValidity(t('Please complete this field.','请填写此项。'));$(invalid).reportValidity();
      }else{s.error='input';redraw();}
      return;
    }
    if([s.company,s.role,s.advert,s.answer].some(value=>contact.test(value.normalize('NFKC')))){
      s.error='privacy';redraw();return;
    }

    if(session!==s||s.owner!==me?.id||!here())return;
    if(first)s.consent=true;
    const turns=s.history.map(({question,answer})=>({question,answer}));
    if(!first)turns.push({question:s.question,answer:s.answer.trim()});
    const spoken=s.video&&s.conversation;
    const body={task:'mock',...(spoken?{voice:true}:{}),lang:'en',role:s.role,...(s.company?{company:s.company}:{}),advert:s.advert,turns,consent:s.consent};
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
      if(!current())return;
      if(!first)s.history.push({...turns[turns.length-1],feedback:data.feedback,delivery:s.delivery,deliverySeconds:s.deliverySeconds});
      s.delivery='';s.deliverySeconds=null;
      s.answer='';
      if(final){s.audio=null;s.report=data.report;live.reset();room?.release();}
      else {
        s.question=data.question;
        s.audio=spoken&&typeof data.audio==='string'&&data.audio.length<=1100000?data.audio:null;
      }
    }catch{if(current())s.error='retry';}
    finally{
      clearTimeout(timer);
      if(current()){
        request=null;s.busy=false;
        if(first&&!s.question)s.consent=false;
        redraw(s.error?'':s.report?'report':'question');
      }
    }
  }
  document.addEventListener('submit',event=>{
    if(!event.target.matches('#hi-setup,#hi-reply'))return;
    event.preventDefault();
    if(event.target.id==='hi-reply'&&here()&&$('page')?.contains(event.target))submit();
  });
  document.addEventListener('input',event=>{
    const field=event.target;
    if(!field.closest('#hi-page')||!here()||session.busy)return;
    if(['hi-company','hi-role','hi-advert','hi-answer'].includes(field.id)){
      field.setCustomValidity('');
      if(field.id!=='hi-answer'&&field.value!==session[field.name])disconnect();
      session[field.name]=field.value;
      if(['hi-advert','hi-answer'].includes(field.id))$('count').textContent=field.value.length+' / '+field.maxLength;
      if(session.error==='privacy')$('error').hidden=true;
    }
  });
  document.addEventListener('change',event=>{
    if(here()&&session.report&&['hi-which','hi-goal'].includes(event.target.id)){
      session.focusTurn=Number($('which').value);
      session.focusChoice=event.target.id==='hi-goal'?Number($('goal').value):0;
      $('training').outerHTML=training(session.focusTurn,session.focusChoice);
      document.getElementById(event.target.id).focus({preventScroll:true});return;
    }
    if(event.target.id==='hi-format'&&here()&&!session.question&&!session.busy){
      session.conversation=event.target.value==='live';
      if(session.conversation)session.duration=Math.min(session.duration,120);
      stopVoice();room.stopTest();redraw('format');return;
    }
    if(event.target.id==='hi-duration'&&here()&&!session.question&&!session.busy){
      session.duration=Number($('duration').value);
    }
  });
  document.addEventListener('click',event=>{
    const button=event.target.closest('#hi-page [data-hi]');
    if(!button||!here())return;
    switch(button.dataset.hi){
      case 'join': if(!session.question) return submit(button);break;
      case 'mode-video':case 'mode-text':{
        const enable=button.dataset.hi==='mode-video';
        if(session.drill||session.video===enable||session.report||session.busy||enable&&session.question)break;
        stopVoice();live.reset();room.reset();session.video=enable;session.error='';
        redraw();break;
      }
      case 'pin-practice':
        if(window.HTRoadmap?.saveInterview(button.dataset.goal)){
          button.textContent=HTPath.practiceSaved()?t('Added to my plan','已加入我的计划'):t('Added for this session','已加入本次计划');
          button.disabled=true;
        }
        break;
      case 'target':case 'drill':startDrill(button);break;
      case 'end-drill':endDrill();break;
      case 'again':repeatDrill();break;
      case 'camera':room.toggleCamera();break;
      case 'check-mic':stopVoice();room.testMic();break;
      case 'check-voice':room.stopTest();return readAloud(null,true);
      case 'start-answer':case 'finish-answer':case 'read-question':case 'send-typed':
      case 'type-drill':
      case 'pause':case 'retry-turn':case 'retry-connection':live.handle(button.dataset.hi);break;
      case 'clear':
        if(session.drill){endDrill();break;}
        if(confirm(t('Clear this interview and all your answers from this tab?','清除本标签页中的面试记录和全部回答吗？'))){
          reset();redraw('role');
        }
        break;
      case 'speak':readAloud(button);break;
      case 'download':if(session.report)download();break;
    }
  });
  function leave(){
    if(!session.video)return stopVoice();
    if(session.busy)session.hold=true;
    stopVoice();live.suspend();room.release();
  }
  window.addEventListener('hashchange',()=>{if(!here())leave();});
  window.addEventListener('pagehide',leave);
  window.addEventListener('pageshow',e=>{if(e.persisted&&here())redraw();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)leave();
    else if(here()&&session.video&&!session.report)redraw();
  });
  window.speechSynthesis?.getVoices?.();
  window.HTInterview=Object.freeze({page,start,rehearse,reset});
})();
