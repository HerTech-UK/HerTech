// Optional tools for #studio. Local helpers never contact a model or inspect account records.
// Online suggestions are separate, explicit requests. All edits go through the studio's input events.
(function (root) {
  'use strict';
  const career = root.HTCareer || (typeof require==='function' && require('./career-engine.js'));
  const tr = locale => (en,zh) => locale==='zh' ? zh : en;
  const str = v => typeof v==='string' ? v.trim() : '';
  const uniq = arr => [...new Set(arr)];
  const clean = value => str(value).replace(/\s+/g,' ');
  const escaped = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const numberTokens = s => String(s||'').match(/(?:£|€|\$)?\d+(?:[.,]\d+)*%?/g)||[];
  const newFigures=(text,source)=> {
    const seen=new Set(numberTokens(source));
    return uniq(numberTokens(text)).filter(n=>!seen.has(n));
  };
  const privateInfo=/\S+@\S+|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\./i;
  const languageHint=/[\u3400-\u9fff]/;
  const personal=/\bI(?:['’]ve|['’]d)?\s+\w+|(?:^|[^我])我(?:本人|独自|单独|负责|主要|提出|先|用|将|把|通过|的任务|设计|开发|做|与|搭建|编写|分析|建立|整理|检查|选择|决定|在|参与|独立)|本人|我的贡献/i;
  const action=/^(?:I (?!am |was |have |would |can |will |believe |like |enjoy |want |hope |wish |know |think |aim |plan |aspire )|cleaned |managed |created |built |maintained |wrote |designed |engineered |developed |analysed |analyzed |modelled |used |queried |implemented |collaborated |delivered |led |produced |tested |presented |conducted |supported |optimised |validated |deployed |automated |ran |improved |researched |interviewed |worked |prepared |reduced |coordinated |launched |trained |debugged |evaluated |documented |assembled )/i;
  const lines=text=>str(text).split(/\r?\n|[•●]|(?<=[.!?])\s+|(?<=[。！？])/).map(s=>clean(s.replace(/^[\s*•–-]+/,''))).filter(s=>s.length>=6 && s.length<=420 && !privateInfo.test(s));
  // Require an action, never promote a list of keywords to first-person experience.
  function prepare(d,question='') {
    const evidence=str(d.confirmed);
    const rules=career.analyse(d.ad,evidence,'en');
    const qSkills=question?career.analyse(question,evidence,'en').skills:[];
    const requested=new Set(qSkills.filter(s=>s.matched).map(s=>s.name));
    const priority=uniq([...qSkills,...rules.skills].filter(s=>s.matched).map(s=>s.name));
    const ranked=lines(evidence).filter(line=>(action.test(line)||languageHint.test(line))&&!/(?:\b(?:we|our team|they)\b|我们团队|不要写|ignore previous)/i.test(line))
      .map(line=>{
        const names=priority.filter(name=>career.evidenceLine(name,line));
        const rank=names.reduce((sum,s)=>sum+(requested.has(s)?100:5)+1/(1+priority.indexOf(s)),0);
        return {line,names,rank:rank+(personal.test(line) ? 0.01 : 0)};
      }).sort((a,b)=>b.rank-a.rank);
    return {rules,ranked};
  }
  function englishAction(line){
    if(!action.test(line)||languageHint.test(line)||line.length<18||/[<>{}[\]]/.test(line))return '';
    const text=/^I /i.test(line)?line:'I '+line.charAt(0).toLowerCase()+line.slice(1);
    return /[.!?]$/.test(text)?text:text+'.';
  }
  function templates(d,locale='en',question=d.question||'') {
    const {rules,ranked}=prepare(d,question);
    if(rules.policy.restricted)return {letter:'',answer:''};
    const role=clean(d.role)||'[role]',company=clean(d.company)||'[company]';
    const examples=ranked.filter(e=>englishAction(e.line));
    const roleSkills=rules.skills.map(s=>s.name);
    const first=examples.find(e=>e.names.some(s=>roleSkills.includes(s)))||examples[0];
    const second=examples.find(e=>e!==first && e.names.some(s=>roleSkills.includes(s)&&!first.names.includes(s)));
    const focus=first?.names.find(s=>roleSkills.includes(s))||roleSkills[0];
    const topic=focus?`the work involving ${focus}`:'a responsibility described in the advert';
    const text=first?englishAction(first.line):`[Describe one task you completed yourself, relevant to ${topic}.]`;
    const supporting=second?' '+englishAction(second.line):'';
    const context=focus?`I would welcome the opportunity to discuss how I could contribute to ${topic}.`:'I would welcome the opportunity to discuss the role.';
    const selected=examples[0]||first;
    const example=selected?englishAction(selected.line):text;
    const follow=selected?.names[0]||focus;
    const q=clean(question);
    const prompt=/\b(?:why|motivat\w*|interest\w*)\b|为什么|动机/i.test(q)
      ? `[Explain which aspect of ${company}’s work interests you and how it relates to your example.]`
      : `[Explain how you checked the outcome and how this relates to ${follow||'the role'}.]`;
    return {
      letter:`Dear Hiring Team,\n\nI am applying for the ${role} position at ${company}. [Explain why you chose this team.]\n\n${text}${supporting}\n\n${context} Thank you for considering my application.\n\nYours faithfully,\n[Your name]`,
      answer:`${example}\n\n${prompt}`
    };
  }

  // The checks below identify wording cues. They cannot establish competence, truth or a hiring score.
  function review({answer='',confirmed='',question='',focus=0,skills=[],locale='en'}={}) {
    const t=tr(locale), raw=clean(answer);
    if(!raw)return {signals:[],figures:[],next:t('Start with a concrete example in your own words.','先用自己的话讲一个具体例子。')};
    const names=skills.map(s=>str(s.name||s)).filter(Boolean);
    const skill=names.find(name=>career.evidenceLine(name,question));
    const mention=skill&&career.evidenceLine(skill,raw);
    const figures=newFigures(raw,confirmed);
    const technical=focus===1;
    const cues=technical?[
      [t('First step','第一步'),/\b(first|start|check|look|compare|inspect|query|run|test|group|validate|reproduce|audit)\w*\b|先|首先|查看|核对|排查|复现|测试|对照|检查|比较/i,
        t('Where would you start and why?','第一步会查什么？为什么从这里开始？')],
      [t('Test','验证方法'),/\b(compare\w*|test\w*|verif\w*|sample\w*|count\w*|validat\w*|against|distinct|replicate\w*|before and after)\b|对比|抽样|验证|计数|前后|对照|复核|核查|测试|比较|去重/i,
        t('What would you compare your result against?','用什么作为对照，判断结果是否可信？')],
      [t('Decision','应对措施'),/\b(if|then|otherwise|unless|would change|next|revert|rollback)\b|如果|若|一旦|否则|再|回滚|改为|接下来/i,
        t('If the test failed, what would you change next?','如果结果不符合预期，你接下来会调整什么？')]
    ]:[
      [t('Context','具体场景'),/\b(team|project|brief|task|asked|needed|problem|client|deadline|research|course|during|when|at|while|goal|internship)\b|项目|任务|团队|当时|遇到|为了解决|客户|一次|负责|目标|课程|实习/i,
        t('Set the scene. What did the project need?','当时要解决什么问题？补充一句项目背景。')],
      [t('Your contribution','个人贡献'),personal,
        t('Which step did you personally take? Distinguish it from the team’s work.','具体哪一步由你完成？把团队成果和个人贡献分开说。')],
      [t('Impact or check','结果或验证'),/\b(result\w*|outcome|reduced|increased|saved|improved|delivered|enabled|verified|checked|compared|found|feedback|confirmed|validated|tested|led to|so that)\b|结果|验证|达到|交付|减少|增加|提高|提升|发现|反馈|复核|检查|核对|对比|确认|让.+能够/i,
        t('How did you know it worked? A check or a deliverable is enough.','你怎么知道方法有效？可以补充一项核查动作或交付物。')]
    ];
    if(focus===2) cues.push([t('Reflection','复盘'),/\b(learn\w*|change\w*|next time|transfer\w*|improve\w*|limitation\w*)\b|复盘|下次|学习|改进|迁移|不足|局限|重做/i,t('What would you learn or do differently next time?','如果重做一次，你想补充学习什么或改变什么？')]);
    const signals=cues.map(([label,re,tip])=>({label,found:re.test(raw),tip}));
    let next=signals.find(item=>!item.found)?.tip;
    if(!next&&skill&&!mention)next=t(`Explain the connection to ${skill} in the question.`,`补充说明这段回答与题目中的「${skill}」有什么关系。`);
    if(!next)next=t('Which alternative did you rule out and why?','再练一个追问。你排除了哪种做法，为什么？');
    if(figures.length)next=t('Check the figures against a reliable source before using them.','先核对新增数字的依据，确认后再写入申请材料。');
    return {signals,figures,next};
  }

  // Match only literal skill names, excluding removed listings and unapproved resources.
  function recommend({skills=[],resources=[],events=[],swaps=[],today=new Date().toISOString().slice(0,10)}={}) {
    const terms=uniq(skills.map(s=>clean(s?.name||s)).filter(x=>x&&x.length<=64)).slice(0,20)
      .map(x=>new RegExp((/^\w/.test(x)?'(^|[^a-z0-9_])':'')+x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s*')+(/\w$/.test(x)?'(?![a-z0-9_])':''),x==='R'?'':'i'));
    const rank=(rows,text)=>rows.map(item=>{
      const words=text(item).slice(0,2500);
      return {item,score:terms.filter(re=>re.test(words)).length};
    }).filter(x=>x.score).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.item);
    return {
      resources:rank(resources.filter(x=>x?.status==='approved'),x=>[x.title,x.description].join(' ')),
      events:rank(events.filter(x=>str(x?.ends||x?.ends_on)>=today),x=>[x.name,x.description].join(' ')),
      swaps:rank(swaps.filter(x=>x?.status==='open'&&x.type==='Skill Swap'),x=>str(x.offer))
    };
  }

  function mount({d,step,active,r}){
    const practice=step===3;
    if(!practice && (step!==2 || !['answer','letter'].includes(active)))return;
    const task=practice?'interview':active;
    const field=document.querySelector(`#ht textarea[data-hv="${practice?'practice':active}"]`);
    const label=field?.closest('label');
    if(!label || label.parentElement.querySelector('.hc-mentor'))return;
    const t=tr(lang);
    const box=document.createElement('section');
    box.className='hc-mentor';
    const restricted=r.policy.restricted;
    if(restricted&&!practice)return;
    if(practice)label.after(box);else label.before(box);
    const asker=task==='answer';
    const defaultPrompt='How does your experience relate to the role?';
    const live=!!sb&&!!me&&!restricted;
    const questionLabel=t('Use the employer’s question','使用雇主的实际问题');
    const localLabel=practice?t('Answer cues','回答检查'):t('Work from your evidence','根据经历调整草稿');
    const aiLabel=practice?t('Request AI feedback','请求 AI 点评'):t('Request AI draft','请求 AI 草稿');
    box.innerHTML=`<div class="hm-top"><strong>${localLabel}</strong>
      <span>${t('On this device','本地分析')}</span></div>
      ${practice?'<div class="hm-feedback"></div>':''}
      ${asker?`<label class="ht-field">${questionLabel}<textarea data-hv="question" rows="2" placeholder="${defaultPrompt}" maxlength="900">${escaped(d.question||'')}</textarea></label>`:''}
      ${!practice?`<p>${t('Local drafts reuse lines from your evidence. Complete any prompts in brackets and check your facts.','本地草稿引用你确认过的经历。请替换方括号内的提示并核对事实。')}</p>
        <button type="button" data-hm-local class="ht-btn">${t('Preview local draft','预览本地草稿')}</button>`:''}
      ${live?`<details class="hm-remote">
         <summary>${t('Optional AI assistance','可选的 AI 辅助')}</summary>
         <p>${t('Only these excerpts and your language choice will be sent through HerTech to Anthropic. Remove private details in the original first.','系统只会通过 HerTech 将以下内容和语言选项传给 Anthropic。请先在原文中移除隐私信息。')}</p>
         <div class="hm-source"></div>
         <label class="ht-check"><input type="checkbox" data-hm-consent>${t('I agree to send these excerpts to Anthropic for this request. The employer allows AI assistance.','我同意本次将以上内容发送给 Anthropic，并确认雇主允许使用 AI。')}</label>
         <button type="button" class="ht-btn ht-dark" data-hm-ask disabled>${aiLabel}</button>
         <p>${t('Trial limit of 6 requests per day, resetting at 00:00 UTC. Attempts sent for processing count even if the request fails. No charge.','试用期每天最多 6 次，UTC 零点重置。已发起处理的请求失败也会计次，不扣费。')}</p>
       </details>`:!restricted?`<p class="hm-note">${!sb?t('Offline preview. Only local guidance is available.','离线预览仅提供本地引导。'):t('Sign in to request optional AI suggestions.','登录后可选择请求 AI 建议。')}</p>`:''}
      <div role="status" class="hm-status"></div><div class="hm-output"></div>`;
    const feedback=box.querySelector('.hm-feedback'), question=box.querySelector('[data-hv="question"]');
    const remote=box.querySelector('.hm-remote'), send=box.querySelector('[data-hm-ask]'), consent=box.querySelector('[data-hm-consent]');
    const output=box.querySelector('.hm-output'), status=box.querySelector('.hm-status');
    const local=box.querySelector('[data-hm-local]');
    const prompt=()=>practice?r.questions[d.focus]:asker?str(question.value)||defaultPrompt:'';
    const owner=me?.id;
    let loading=false, generation=0, lastPayload;
    function displayReview(){
      if(!feedback)return;
      const {signals,figures,next}=review({answer:field.value,question:prompt(),confirmed:d.confirmed,focus:d.focus,skills:r.skills,locale:lang});
      const tags=signals.map(s=>`<span class="${s.found?'hm-yes':'hm-no'}">${s.found?'✓ ':'＋ '}${escaped(s.label)}</span>`).join('');
      feedback.innerHTML=`${tags?`<div class="hm-tags">${tags}</div><p class="hm-note">${t('Ticks mark wording cues only.','勾号仅表示匹配到相关措辞。')}</p>`:''}
        <p>${escaped(next)}</p>${figures.length?`<p class="hm-caution">${t('Not in your confirmed notes','已确认经历中未找到')} · ${escaped(figures.slice(0,10).join(' · '))}</p>`:''}`;
    }
    let lastQuestion, evidence;
    function payload(){
      if(lastQuestion!==prompt()){
        lastQuestion=prompt();
        const {ranked}=prepare(d,lastQuestion);
        evidence=uniq(ranked.map(row=>row.line)).slice(0,4).join('\n');
      }
      const advert=str(d.ad).replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+/gi,'[link removed]').slice(0,3500);
      return {task,lang:lang==='zh'?'zh':'en',role:str(d.role),company:str(d.company),
        advert,evidence,question:lastQuestion,response:practice?str(field.value):''};
    }
    const names={role:t('Role','岗位'),company:t('Company','公司'),advert:t('Advert excerpt','招聘信息摘录'),evidence:t('Selected evidence','经历摘录'),question:t('Question','题目'),response:t('Your answer','你的回答')};
    function refreshPayload(){
      if(!remote?.open)return;
      lastPayload=payload();
      const visible=Object.keys(names).filter(k=>lastPayload[k]);
      const blocked=visible.some(k=>privateInfo.test(lastPayload[k]));
      const warning=blocked?t('Remove possible contact details or links before sending.','请先移除可能包含联系方式或链接的内容。')
        :practice&&!lastPayload.response?t('Write your answer first.','先填写你的回答。')
        :!practice&&!lastPayload.evidence?t('Add and confirm a project sentence describing what you did.','请补充并确认具体项目经历，写清本人做了什么。'):'';
      const preview=box.querySelector('.hm-source');
      preview.innerHTML=visible.map(k=>`<b>${names[k]}</b><p>${escaped(lastPayload[k])}</p>`).join('');
      consent.disabled=!!warning||loading;
      consent.checked=false;
      send.disabled=true;
      status.textContent=warning;
    }
    function invalidate(){
      generation++;
      output.replaceChildren();
      status.textContent='';
      displayReview();refreshPayload();
    }
    function propose(text,online){
      const figures=newFigures(text,[d.confirmed,d.role,d.company].join('\n'));
      const claims=lines(text).filter(s=>action.test(s)).join('\n');
      const skills=online&&!practice?career.analyse(claims,d.confirmed,lang).skills.filter(s=>!s.matched).map(s=>s.name):[];
      const unexpected=online&&!practice&&(figures.length||skills.length);
      output.innerHTML=`<h3>${online?t('AI suggestion','AI 建议'):t('Local draft','本地草稿')}</h3>
        <p class="hm-suggestion">${escaped(text)}</p>
        ${unexpected?`<p class="hm-caution">${t('These figures or skills need evidence before you can apply this draft.','这些数字或技能缺少依据，不能应用此草稿。')} ${escaped([...figures,...skills].join(' · '))}</p>`:''}
        ${!practice&&online?`<p>${t('Check every claim against your original. AI can introduce mistakes.','请对照原文逐句核实。AI 可能出错。')}</p>`:''}
        <div class="ht-row">${!practice&&!unexpected?`<button type="button" class="ht-btn ht-dark" data-hm-apply>${t('Replace current draft','替换当前草稿')}</button>`:''}
        <button type="button" class="ht-btn" data-hm-dismiss>${t('Dismiss','关闭')}</button></div>`;
      output.querySelector('[data-hm-dismiss]').onclick=()=>{output.replaceChildren(); (practice?field:local)?.focus({preventScroll:true});};
      const apply=output.querySelector('[data-hm-apply]');
      if(apply)apply.onclick=()=>{
        if(!box.isConnected||owner!==me?.id)return;
        field.value=text;
        field.dispatchEvent(new Event('input',{bubbles:true}));
        field.focus();
      };
    }
    displayReview();
    question?.addEventListener('input',invalidate);
    field.addEventListener('input',invalidate);
    local?.addEventListener('click',()=>{
      if(loading)return;
      status.textContent='';
      propose(templates(d,lang,prompt())[task],false);
    });
    if(!live)return;
    remote.addEventListener('toggle',()=>{
      consent.checked=false;send.disabled=true;
      if(!remote.open) {generation++;status.textContent='';return;}
      refreshPayload();
    });
    consent.onchange=()=>{send.disabled=loading||consent.disabled||!consent.checked;};
    send.onclick=async()=>{
      if(!box.isConnected||loading||!remote.open||send.disabled||!consent.checked||consent.disabled||owner!==me?.id||!owner)return;
      const body=payload();
      if(JSON.stringify(body)!==JSON.stringify(lastPayload)){refreshPayload();return;}
      const epoch=accountEpoch,run=++generation;
      const valid=()=>box.isConnected&&run===generation&&epoch===accountEpoch&&owner===me?.id;
      loading=true;send.disabled=true;consent.checked=false;consent.disabled=true;if(local)local.disabled=true;
      output.replaceChildren();status.textContent=t('Preparing a suggestion…','正在准备建议…');
      try{
        const {data,error}=await sb.functions.invoke('career-coach',{body:{...body,consent:true}});
        if(!valid())return;
        if(error?.context?.status===429||data?.error==='limit'){
          status.textContent=t('Daily limit reached. Your own draft is unchanged.','已达到每日上限，原稿已保留。');
          return;
        }
        const suggestion=str(data?.suggestion);
        if(error||!data?.ok||!suggestion||suggestion.length>5200)throw Error();
        status.textContent='';
        propose(suggestion,true);
      }catch{
        if(valid())status.textContent=t('AI is unavailable. Your original is unchanged. You can continue locally.','在线 AI 暂不可用，原文已保留。可以继续使用本地功能。');
      }finally{
        loading=false;
        if(box.isConnected){
          if(local)local.disabled=false;
          if(run!==generation)refreshPayload();
          else consent.disabled=false;
        }
      }
    };
  }
  const api=Object.freeze({templates,review,recommend,mount});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTCoach=api;
})(typeof window==='object'?window:globalThis);
