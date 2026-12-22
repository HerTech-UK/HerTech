(() => {
  'use strict';
  // In-memory by default. Saving to the browser or to a user's own private
  // account is optional. The working copy is never placed in a URL.
  const tr = (en, zh) => lang === 'zh' ? zh : en;
  const reviewRole=(...args)=>(window.HTDirections?.review||HTCareer.analyse)(...args);
  const skillEvidence=(...args)=>(window.HTDirections?.evidenceLine||HTCareer.evidenceLine)(...args);
  const drawings = {
    arrow:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7 7-7-7 7-7',
    diagonal:'M5 19 19 5M6 5h13v13',
    paste:'M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8M8 16h6',
    check:'m4 12 5 5L20 6', cv:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h5',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
    people:'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4q7 4 0 8m1 2q5 1 5 7',
    camera:'M3 6h12v12H3zM15 10l6-3v10l-6-3',
    mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6',
    lens:'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 6 6',
    plus:'M5 12h14M12 5v14', spark:'M10 3q0 8 8 9-8 1-8 9-1-8-8-9 7-1 8-9Zm9-1v6m-3-3h6',
    bag:'M3 7h18v13H3zM9 7V4h6v3M3 12q9 4 18 0m-9 0v3',
    book:'M12 6C8 3 6 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-4-1-6-1-10 2v15',
  };
  const icon = (id, n=19) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${drawings[id]}"/></svg>`;
  const button = (id, label, kind='', extra='') => `<button type="button" data-ht="${id}" class="ht-btn ${kind}" ${extra}>${label}</button>`;
  const primary = (id,label,extra='') => button(id,label+icon('arrow'),'ht-primary',extra);
  const field = (id,label,ph='',rows=0,max=160) => {
    const attr=`data-hv="${id}" placeholder="${esc(ph)}" maxlength="${max}"`;
    return `<label class="ht-field">${label}${rows
      ? `<textarea ${attr} rows="${rows}">${esc(d[id])}</textarea>`
      : `<input ${attr} value="${esc(d[id])}">`}</label>`;
  };
  const newDraft = (evidence='') => ({
    ad:'', role:'', company:'', url:'', evidence, checked:false, confirmed:'',
    copy:'', letter:'', answer:'', practice:'', note:'', focus:0, review:'', saved:false, sample:false,
    mode:'fast', approved:false, frozen:null, appliedAt:0, jobId:'', question:''
  });
  let d=newDraft(), step=0, busy=false, version=0, active='copy', owner='', savedDrafts=[];
  // A rejected suggestion belongs only to this tab, account and working draft.
  // Never include it in pack(), saveFile() or the application record.
  let candidate=null;
  const textPractice=new WeakSet();
  const interviews=new WeakMap();
  // Private to this tab and role. Never restore a previous sharing decision.
  const practiceMeta=new WeakMap();
  const vault=window.HTVault;
  const blankStorage=()=>({uid:null,on:false,old:null,time:0,problem:''});
  let storage=blankStorage(),dirty=false;
  const sampleAd = `Junior Data Analyst
London · Hybrid
You will use SQL to build weekly reports, check data quality in Python and present findings to non-technical stakeholders. Experience with Power BI is desirable. Applicants must have the right to work in the UK. We are unable to offer visa sponsorship for this role.`;
  const exampleProfile = `Maya Patel
Graduate data analyst · London

University project · Transport data
Cleaned duplicate sensor records using Python and documented missing readings.
Used SQL to summarise daily journeys by station.
Presented a chart of peak travel times to a group of students.

Education
BSc Computer Science`;
  function reset() {
    window.HTApply?.reset();
    window.HTCvAgent?.reset('studio');
    window.HTRoadmap?.reset('studio');
    candidate=null;
    d=newDraft(); step=0;  active='copy'; busy=false; version++;
    savedDrafts=[]; owner=''; storage=blankStorage();dirty=false;
  }
  function hasWork(x){
    return Boolean(x && (x.ad||x.role||x.company||x.evidence||x.url||x.copy||x.note));
  }
  const stageOf=x=>x.frozen&&(x.appliedAt||x.stage===3)?3:
    Number.isInteger(x.stage)&&x.stage>=0&&x.stage<=2?x.stage:x.copy?2:x.ad?1:0;
  function pack(){
    return {format:'hertech-studio-2',time:Date.now(),current:{...d,stage:step,active},others:savedDrafts};
  }
  function unpack(doc) {
    if(doc?.format!=='hertech-studio-2'||!Array.isArray(doc.others)||doc.others.length>9)throw Error('invalid');
    const next=sanitise(doc.current,true),others=doc.others.map(item=>sanitise(item,true));
    savedDrafts=others;d=next;step=stageOf(d);active=d.active;
    storage.time=Number.isSafeInteger(doc.time)&&doc.time>0&&doc.time<=Date.now()+86400000?doc.time:0;
  }
  function syncOwner(){
    const uid=me?.id||'';
    if(owner&&owner!==uid)reset();
    if(storage.uid===uid)return;
    // On an authenticated site the first render precedes getSession. Do not
    // show the guest archive while the identity of the visitor is unknown.
    if(!uid && typeof sb!=='undefined' && sb && !db.loaded)return;
    const guestInProgress=storage.uid===''&&uid&&dirty;
    storage=blankStorage();storage.uid=uid;owner=uid;
    if(!vault)return;
    const raw=vault.read(uid);
    if(raw===undefined||raw===null)return;
    storage.old=raw;
    if(guestInProgress || dirty){
      // A fresh guest draft must not overwrite the signed-in member's copy.
      storage.problem='conflict';return;
    }
    try {unpack(JSON.parse(raw));storage.on=true;}
    catch {storage.problem='invalid';}
  }
  function persist(){
    dirty=true;
    if(!vault||!storage.on||storage.uid!==(me?.id||''))return;
    const doc=pack();
    try {
      storage.old=vault.write(storage.uid,doc,storage.old);
      storage.time=doc.time;storage.problem='';
      const info=document.querySelector('#hv-info');
      if(info)info.textContent=vault.formatTime(storage.time);
    }catch(err){
      storage.problem=err.message==='conflict'?'conflict':'device';storage.on=false;
      const bar=document.querySelector('#ht .hv-bar');
      if(bar)bar.outerHTML=vault.ribbon(storage,button,icon);
      tell(vault.feedback(storage.problem));
    }
  }
  function clearLocal(){
    const uid=me?.id||'';
    const ok=!vault||vault.remove(uid);
    reset();
    storage.uid=uid;owner=uid;
    if(!ok){storage.problem='device';storage.old=vault.read(uid);}
    if(route().path==='studio')redraw(true);
    return ok;
  }
  function describe(x,index){
    const r=x.ad?reviewRole(x.ad,x.confirmed||'',lang):null;
    return {index,role:x.role,company:x.company,url:x.url,step:index===0?step:stageOf(x),frozen:!!x.frozen,
      applied:!!x.appliedAt,sample:!!x.sample,skills:(r?.skills||[]).filter(s=>s.matched).map(s=>s.name),
      missing:(r?.skills||[]).filter(s=>!s.matched).map(s=>s.name)};
  }
  function summary(){
    syncOwner();
    if(storage.uid!==(me?.id||''))return null;
    const roles=[d,...savedDrafts].map((x,i)=>hasWork(x)?describe(x,i):null).filter(Boolean);
    if(!roles.length)return null;
    return {...roles[0],stored:storage.on,roles};
  }
  function resume(index=0) {
    syncOwner();
    if(busy)return;
    if(index!==0){
      if(!Number.isInteger(index)||index<1||index>savedDrafts.length)return;
      const incoming=savedDrafts.splice(index-1,1)[0];
      stash();d=incoming;active=d.active||'copy';step=stageOf(d);persist();
    }
    if(route().path==='studio')redraw(true);else go('#studio');
  }
  async function accountCopy(op) {
    const uid=me?.id,ticket=version;
    if(!uid||!sb||!vault||busy)return;
    if(op==='push'&&!hasWork(d)&&!savedDrafts.length)return tell(tr('Add a role before backing up.','请先填写岗位，再备份。'));
    const valid=()=>ticket===version&&me?.id===uid;
    busy=true;redraw();
    try{
      const result=await vault.cloud(op,pack(),uid,valid);
      if(!valid()||!result)return;
      if(result.doc){unpack(result.doc);persist();}
      tell(result.message);
    }catch(err){
      if(valid())tell(vault.feedback(err.message==='invalid'?'invalid':'cloud'));
    }finally{if(valid()){busy=false;redraw();}}
  }
  window.addEventListener('storage',e=>{
    if((!storage.on&&!storage.old)||!vault||(e.key!==null&&e.key!==vault.key(storage.uid)))return;
    if(e.newValue===storage.old)return;
    // A remote deletion must not be undone by a stale tab or its pending work.
    if(e.newValue===null){reset();redraw();return;}
    storage.on=false;storage.problem='conflict';
    const bar=document.querySelector('#ht .hv-bar');
    if(bar)bar.outerHTML=vault.ribbon(storage,button,icon);
  });
  function analyse() {
    const result=reviewRole(d.ad, d.confirmed, lang);
    if(step===3&&d.frozen) {
      const practice=reviewRole(d.ad, d.frozen.copy, lang);
      const first=practice.skills.find(s=>s.matched);
      if(first) {
        const source=skillEvidence(first.name,d.frozen.copy);
        if(source)practice.questions[0]=tr(
          `Your CV says “${source}”. Which part was your own work and how did you check the result?`,
          `你的简历写道「${source}」。其中哪一步由你独立完成？你如何核查结果？`
        );
      }
      result.questions=practice.questions;
    }
    return result;
  }
  function jobFields() {
    return `<div class="ht-pair">${field('role',tr('Job title','岗位名称'),tr('Job title from the advert','招聘原文中的职位名称'))}${field('company',tr('Company','公司'),tr('Employer name','雇主名称'),0,120)}</div>
      ${field('ad',tr('Job description','职位描述'),tr('Paste the full job advert, including any eligibility requirements.','粘贴完整招聘要求，包括工作权和签证说明。'),8,8000)}
      <details open><summary>${tr('Application link · for one-click apply','申请链接 · 用于面试后一键投递')}</summary>
        ${field('url',tr('Public job URL','公开岗位链接'),'https://…',0,500)}
        ${button('read',me?tr('Read link','读取链接'):tr('Log in to read link','登录后读取链接'))}
      </details>`;
  }
  function start() {
    return `<div class="ht-grid"><section class="ht-sheet"><h2>${tr('Which role are you considering?','你在考虑哪个岗位？')}</h2>
      ${jobFields()}
      <div class="ht-row ht-spread">${button('example',tr('Use an example','使用示例'),'ht-text')}${primary('check',tr('Check requirements','查看要求'))}</div>
      </section><aside class="ht-sheet ht-tint"><div class="ht-badge">${icon('lens',25)}</div>
      <h2>${tr('Read the details first','先判断是否值得投')}</h2><p>${tr('Paste the advert to identify technical skills, wording about sponsorship and restrictions on AI. The text check runs on your device.','粘贴职位描述，查看技能要求、担保说明及 AI 使用限制。文本分析在当前浏览器中完成。')}</p>
      ${window.HTApply?.setup?.(lang)||''}
      <a href="#visa-sponsors">${tr('Check the sponsor register','核对担保雇主名录')} ${icon('diagonal',15)}</a></aside></div>`;
  }
  function previousRole(r) {
    if(!d.confirmed||d.sample)return '';
    const previous=savedDrafts.slice().reverse().find(x=>x.frozen&&!x.sample&&x.ad!==d.ad);
    if(!previous)return '';
    const recent=reviewRole(previous.ad,previous.confirmed,lang);
    const seen=new Set(recent.skills.map(s=>s.name));
    const reusable=r.skills.filter(s=>s.matched&&seen.has(s.name)).map(s=>s.name);
    const newSkills=r.skills.filter(s=>!s.matched&&!seen.has(s.name)).map(s=>s.name);
    return `<div class="ht-assist">
      <b>${tr('Compared with','对比上次申请')} · ${esc(previous.role||previous.company||tr('Previous role','上个岗位'))}</b>
      <p>${tr('Evidence you can reuse','可复用经历')} · ${esc(reusable.join(' / ')||tr('Check the original text','请核对原文'))}</p>
      <p>${tr('New keywords to verify','新增且待核实的关键词')} · ${esc(newSkills.join(' / ')||tr('None detected','暂未发现'))}</p>
    </div>`;
  }
  function signals(r) {
    const messages={
      no:tr('The advert rules out sponsorship','原文明确不提供担保'),
      possible:tr('Sponsorship may be available','可能提供担保'),
      unclear:tr('Confirm sponsorship with the employer','担保条件需向雇主确认')
    };
    return `<aside class="ht-sheet ht-tint">
      <div class="ht-kicker">${icon('lens',17)} ${tr('Role check','岗位分析')}</div>
      <h2>${esc(d.role||tr('Your target role','目标岗位'))}</h2>
      ${d.company?`<p>${esc(d.company)}</p>`:''}
      ${step===1? `<details ${d.role&&d.company?'':'open'}><summary>${tr('Check role details','核对岗位信息')}</summary>
        ${field('role',tr('Job title','岗位名称'),tr('Job title from the advert','招聘原文中的职位名称'))}${field('company',tr('Company','公司'),tr('Employer name','公司名称'),0,120)}</details>`:''}
      ${previousRole(r)}
      <h3>${tr('Keywords in the advert','招聘原文中的关键词')}</h3>
      <div class="ht-tags">${r.skills.map(s=>`<span class="${s.matched?'seen':''}" title="${esc(s.excerpt)}">${s.matched?icon('check',14):''}${esc(s.name)}</span>`).join('') || tr('No clear keyword matches. Review the full advert.','未发现明确的技能关键词，请查看原文。')}</div>
      <p class="ht-small">${tr('A tick means a keyword appears in your confirmed text. It is not a competence score.','勾选表示关键词在已确认材料中出现，不代表能力评分。')}</p>
      <h3>${messages[r.sponsorship.status]}</h3>
      ${r.sponsorship.quote?`<blockquote>${esc(r.sponsorship.quote)}</blockquote>`:`<p>${tr('No clear statement found. Check the original advert.','没有找到明确说明，请核对原文。')}</p>`}
      <p class="ht-small">${tr('Text check only. A sponsor licence does not guarantee sponsorship for this job.','仅作文本提示。雇主持有担保牌照不代表该职位提供担保。')}</p>
      ${r.policy.restricted?`<div class="ht-warn">${tr('AI writing is disabled for this advert.','此职位已停用 AI 代写。')}<blockquote>${esc(r.policy.quote)}</blockquote></div>`:''}
      <details><summary>${tr('View the full advert','查看招聘原文')}</summary><p class="ht-pre">${esc(d.ad)}</p></details>
      <a href="#visa-sponsors">${tr('Check sponsor register','查看担保名录')} ${icon('diagonal',14)}</a>
    </aside>`;
  }
  function profileStep(r) {
    const instructions=tr('Include what you did, how you did it and what changed. Remove contact details you do not want to share.','写清自己的任务、做法和结果。可先删除不希望分享的联系方式。');
    return `<div class="ht-grid"><section class="ht-sheet">
      <h2>${tr('Bring your own evidence','用你的经历回答岗位要求')}</h2><p>${instructions}</p>
      ${d.confirmed && d.evidence===d.confirmed && savedDrafts.some(x=>x.confirmed===d.confirmed)?`<p class="ht-small">${tr('Your last confirmed experience is here. Check it for this role before continuing.','已带入上次确认的经历，请按新岗位核对后继续。')}</p>`:''}
      <div class="ht-row">
        ${button('upload',icon('cv')+tr('Import CV','导入简历'))}
        ${me?button('profile',tr('Use saved CV','读取主简历')):''}
        ${d.sample?button('sample-cv',tr('Use example CV','使用示例简历'),'ht-text'):''}
        <input hidden id="ht-upload" type="file" accept=".txt,.docx,.pdf">
      </div>
      ${field('evidence',tr('CV or project notes','主简历或项目经历'),tr('Paste your CV or describe a project here…','粘贴简历，或写下你做过的项目…'),10,20000)}
      <div class="ht-small">${tr('TXT, DOCX or PDF (first 6 pages) · 10 MB · 20,000 characters','TXT、DOCX 或 PDF（前 6 页）· 10 MB · 20,000 字符')}</div>
      <details open><summary>${tr('Questions to strengthen your evidence','补充经历的提示')}</summary>
      <ul>${r.prompts.map(p=>`<li>${esc(p)}</li>`).join('')}</ul></details>
      <label class="ht-check"><input data-hv="checked" type="checkbox" ${d.checked?'checked':''}>${tr('I’ve checked the source text and my individual contribution.','我已核对原文及个人贡献。')}</label>
      <div class="ht-row ht-spread">${button('edit',tr('Edit job','修改岗位'),'ht-text')}${primary('confirm',tr('Build application','准备申请材料'))}</div>
    </section>${signals(r)}</div>`;
  }
  const docLabels=()=>({copy:tr('CV','简历'),letter:tr('Cover letter','求职信'),answer:tr('Application answer','申请题')});
  // Derive scores from this role's source and current CV only. Neither reports
  // nor draft snapshots belong in the studio's backups or network requests.
  const sameText=(a,b)=>window.HTCvScoreUI?.sameText?.(a,b)??a.trim()===b.trim();
  function cvScoreState(action='render') {
    if(active!=='copy'||d.confirmed.trim().length<200||!window.HTCvScore?.evaluate||!window.HTCvScoreUI?.render)return '';
    const copy=d.copy.trim();
    if(copy.length<200||copy.length>20000)return 'length';
    if(sameText(copy,d.confirmed))return 'original';
    return action==='edit'?'pending':'compared';
  }
  function cvScorePanel(state) {
    const options={role:d.role,advert:d.ad,lang:tr('en','zh')};
    const evaluate=text=>window.HTCvScore.evaluate({...options,text:text.trim()});
    const before=evaluate(d.confirmed);
    const after=state==='compared'?evaluate(d.copy):null;
    const change=after?after.total-before.total:0;
    const message=state==='length'?tr('Use 200–20,000 characters for a new score.','草稿需在 200 至 20,000 字符之间才能复评。')
      :state==='original'?tr('Edit the original CV below to compare scores.','当前内容与原简历相同。修改后即可复评。')
      :state==='pending'?tr('Draft edited. Re-score below to compare.','草稿已修改，点下方「重新评分」对比。'):'';
    return `<details id="ht-cv-score" data-state="${state}">
      <summary><span class="ht-score-line">
        <span>${tr('Original CV','原简历')} <strong>${before.total}</strong>/100</span>
        ${after?`<span>${icon('arrow',15)} ${tr('Draft','修改后')} <strong>${after.total}</strong>/100
          <b>${!change?tr('No change','持平'):change>0?'+'+change:change}</b></span>` : ''}
        <span class="ht-score-link">${tr('Score breakdown','查看评分详情')}</span>
      </span>${message?`<span class="ht-small">${message}</span>`:''}</summary>
      <div>${window.HTCvScoreUI.render({before,after,lang:options.lang,role:d.role})}</div>
    </details>`;
  }
  function showComparison(){
    const panel=candidate?document.getElementById('ht-cv-candidate')
      :app.querySelector('#ht-practice-plan [data-cv-changes="studio"]');
    if(!panel)return false;
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
    return true;
  }
  function changes(){
    if(!candidate&&sameText(d.copy,d.confirmed))return '';
    const meta=practiceMeta.get(d);
    return window.HTCvChanges?.panel({
      surface:'studio',base:d.confirmed,text:d.copy,role:d.role,advert:d.ad,lang,
      held:!!candidate,candidate:candidate?.text||'',
      input:candidate?.input||meta?.input||'',
      result:candidate?candidate.result:meta?.result||null,
      source:candidate?'held':meta?.source||'manual'
    })||'';
  }
  function practicePlan(state) {
    if(!state||state==='pending'||state==='length')return '';
    const owner=d;
    const props={
      surface:'studio',owner:d,role:d.role,advert:d.ad,base:d.confirmed,text:d.copy,
      keywords:candidate?.result?.missing_keywords??practiceMeta.get(d)?.keywords,
      apply(next,previous){
        if(busy||owner!==d||step!==2||active!=='copy'||route().path!=='studio'||d.copy!==previous)return false;
        practiceMeta.set(d,{keywords:practiceMeta.get(d)?.keywords});
        d.copy=next;d.approved=false;candidate=null;
        persist();redraw();refreshCvScore('rescore');return true;
      }
    };
    const agent=candidate?candidate.result?.agent:practiceMeta.get(d)?.result?.agent;
    return (candidate?'':changes())
      +(window.HTCvAgent?.panel({...props,agent,held:!!candidate,candidate:candidate?.text||''})||'')
      +(window.HTRoadmap?.panel(props)||'');
  }
  function refreshCvScore(action,force=false) {
    const editing=action==='edit';
    const card=app.querySelector('#ht-cv-score'),state=cvScoreState(action);
    if(!card||!state||(!force&&editing&&card.dataset.state===state))return;
    const open=card.open||!editing;
    card.outerHTML=cvScorePanel(state);
    const plan=app.querySelector('#ht-practice-plan');
    if(plan)plan.innerHTML=practicePlan(state);
    const next=app.querySelector('#ht-cv-score');
    next.open=open;
    app.querySelector('[data-ht="score-copy"]').disabled=state==='length'||state==='original';
    if(!editing&&!showComparison()){
      next.querySelector('summary').focus({preventScroll:true});
      next.scrollIntoView({block:'start'});
    }
  }
  function inspectCandidate(text) {
    return HTCvFlow.checkRewrite({text:d.confirmed,role:d.role,advert:d.ad},d.copy,text);
  }
  function candidatePanel() {
    const {original,current,proposed,notes}=inspectCandidate(candidate.text);
    const same=sameText(candidate.text,d.confirmed)||sameText(candidate.text,d.copy);
    const comparison=changes();
    const identical=window.HTCvRecovery&&comparison&&sameText(candidate.text,candidate.input);
    const fallback=tr('Add a result you can verify. Who used your work and what changed for them?','补充一项可核实的结果。谁使用了你的成果？给对方带来了什么变化？');
    return `<section id="ht-cv-candidate" aria-labelledby="ht-candidate-title" tabindex="-1">
      <h3 id="ht-candidate-title">${tr('Your draft is unchanged','已保留当前草稿')}</h3>
      ${candidate.free?`<p class="ht-small">${tr('No tailoring credit used.','本次未扣定制额度。')}</p>`:''}
      ${comparison||`<div class="ht-score-line">
        <span>${tr('Original','原简历')} <strong>${original}</strong>/100</span>
        ${current!=null?`<span>${tr('Current draft','当前草稿')} <strong>${current}</strong>/100</span>`:''}
        ${same?'':`<span>${tr('AI suggestion','AI 候选稿')} <strong>${proposed}</strong>/100</span>`}
      </div>`}
      ${identical?'':`<ul>${notes.map(msg=>`<li>${esc(msg)}</li>`).join('')}</ul>
      <p class="ht-small"><b>${tr('What to check next','下一步')}</b> ${esc(candidate.tip||fallback)}</p>`}
      ${same?'':`<details><summary>${tr('Read the suggestion','查看候选稿')}</summary><p class="ht-pre">${esc(candidate.text)}</p></details>`}
      <div class="ht-row">
        ${window.HTCvAgent?`<button type="button" class="ht-btn" data-ca-review="studio">${tr('Check the evidence','核对岗位证据')}</button>`:''}
        ${button('discard-candidate',tr('Keep my draft','保留当前稿'),'ht-dark')}
        ${same?'':button('use-candidate',tr('Use suggestion instead','改用候选稿'))}
      </div>
    </section>`;
  }
  function applyCandidate(text,id,result,input,source) {
    practiceMeta.set(d,{keywords:result?.missing_keywords,result,input,source});
    d.copy=text;d.review=id;d.approved=false;candidate=null;
  }
  function documents(r) {
    const names=docLabels();
    const scoreState=cvScoreState();
    const contact=tr('Check your current CV, including any edits. Only after confirmation will it go to Anthropic with the role and advert. A saved review uses one quick tailoring credit. Your draft stays in place if the rewrite fails the quality check.','请先核实当前简历的所有内容。确认后才会将整份当前稿、岗位和招聘原文发送给 Anthropic。保存一次修改记录使用一次快速定制额度。改稿未通过质量检查时保留当前稿。');
    const allow=me && cv.allowFor===me.id && cv.allow && !cv.allow.error;
    return `<div class="ht-grid"><section class="ht-sheet">
      <h2>${tr('Make this application yours','核对与修改申请材料')}</h2>
      <div class="ht-tabs">${Object.entries(names).map(([key,label])=>button('tab',label,'',`data-tab="${key}" aria-pressed="${active===key}"`)).join('')}</div>
      ${scoreState?cvScorePanel(scoreState):''}
      ${scoreState? `<div id="ht-practice-plan">${practicePlan(scoreState)}</div>`:''}
      ${candidate&&active==='copy'&&!r.policy.restricted?candidatePanel():''}
      ${active==='copy' ? (r.policy.restricted
        ? `<p class="ht-warn">${tr('Read the employer’s rules before editing. AI tailoring is unavailable for this job.','雇主限制 AI 使用，请遵守招聘说明并自行编辑。')}</p>`
        : `<div class="ht-assist"><div class="ht-row ht-spread"><b>${icon('spark',17)} ${tr('AI tailoring','AI 定制')}</b>
        ${button('tailor',me?tr('Tailor my CV','生成定制简历'):tr('Log in to tailor','登录后定制'),'ht-dark')}</div>
        <p class="ht-small">${contact} ${allow?tr(`${cvLeft('fast')} left.`,`还剩 ${cvLeft('fast')} 次。`):''}</p></div>`)
        :`<p>${active==='answer'?tr('Prompt: How does your experience relate to the role?','示例申请题「你的经历与岗位有何关联？」'):tr('Add a specific reason for choosing this team, then check the letter against your CV.','补充选择该团队的原因，再逐句与原简历核对。')}</p>`}
      ${active==='copy'&&!r.policy.restricted?window.HTCvRecovery?.entry('studio',lang)||'':''}
      ${field(active,names[active]+' · '+(active==='copy'?tr('Current draft · verify every change','当前草稿 · 请核实修改'):tr('Editable draft','可编辑草稿')),'',12,40000)}
      <div id="ht-verify" role="status">${verifyNumbers()}</div>
      <div class="ht-row">
        ${scoreState?button('score-copy',tr('Re-score CV','重新评分'),'ht-dark',`aria-controls="ht-cv-score" ${scoreState==='length'||scoreState==='original'?'disabled':''}`):''}
        ${button('clipboard',tr('Copy text','复制全文'))}${button('print',tr('Print / Save PDF','打印 / 保存 PDF'))}</div>
      <details open><summary>${tr('Compare with confirmed evidence','对照已确认的原文')}</summary>
      ${evidenceRows(r)}
      <details><summary>${tr('See all source text','全部原文')}</summary><p class="ht-pre">${esc(d.confirmed)}</p></details></details>
      <label class="ht-check"><input data-hv="approved" type="checkbox" ${d.approved?'checked':''}>${tr('I have verified the facts and checked the employer’s AI policy.','我已核实材料中的事实并确认符合雇主对 AI 的要求。')}</label>
      <div class="ht-row ht-interview-options">
        ${videoAvailable(r)?primary('freeze-video',icon('camera')+tr('Continue to video interview','进入视频面试')):''}
        ${button('freeze',tr('Written practice','文字练习'),videoAvailable(r)?'':'ht-primary')}
        ${!d.sample&&window.HTApply?button('freeze-apply',tr('Go straight to application','直接去投递'),'ht-text'):''}
        ${button('evidence',tr('Edit sources','修改原文'),'ht-text')}
      </div>
      </section>${signals(r)}</div>`;
  }
  function evidenceRows(r) {
    return r.skills.filter(s=>s.matched).slice(0,8).map(s=>{
      const line=skillEvidence(s.name, d.confirmed);
      return line ? `<p class="ht-match"><b>${esc(s.name)}</b> ${esc(line)}</p>`:'';
    }).join('');
  }
  function verifyNumbers() {
    // Surface discrepancies, without treating formatting differences as proof
    // of fabrication or inferring qualifications from the job advert.
    const values=text=>text.match(/(?:£|€|\$)?\d+(?:[.,]\d+)*%?/g)||[];
    const facts=new Set(values(d.confirmed));
    const extra=[...new Set(values(d[active]))].filter(v=>!facts.has(v));
    if(!extra.length)return '';
    return `<p class="ht-warn">${tr('Check these figures against your records. They were not found in your confirmed text.','以下数字未出现在已确认的原文中，请核查。')} ${esc(extra.slice(0,12).join(' · '))}</p>`;
  }
  const videoAvailable=r=>!!window.HTInterview?.start&&!r.policy.restricted;
  function ticket(source=d){
    const version=source.frozen,uid=me?.id||'';
    if(!version||!window.HTApply)return;
    const existing=interviews.get(version);
    if(existing&&existing.uid===uid)return existing.token;
    // Keep the interview reference out of storage, the URL and model requests.
    // An older frozen application can be submitted without making it the
    // editable draft. Always write its receipt to the originating role.
    const current=()=>source.frozen===version&&(me?.id||'')===uid&&
      (source===d?step===3:savedDrafts.includes(source)&&stageOf(source)===3);
    const restricted=reviewRole(source.ad,source.confirmed,lang).policy.restricted;
    const token=HTApply.bind({
      current,
      list:()=>[d,...savedDrafts].filter(x=>x.frozen&&!x.sample&&
        (x===d?step:stageOf(x))===3).map(x=>ticket(x)),
      read:()=>({role:source.role,company:source.company,url:source.url,copy:version.copy,advert:source.ad,
        letter:version.letter,answer:version.answer,submitted:!!source.appliedAt,
        sample:source.sample,restricted,member:!!uid,jobId:source.jobId,
        incomplete:unfinished(version.copy)||source.jobChanged||source.copy!==version.copy}),
      link(url){
        if(!current()||source.sample||source.appliedAt)return;
        if(source.url&&source.url!==url){source.jobId='';source.saved=false;}
        source.url=url;persist();
      },
      async record(){
        if(!current()||source.sample||source.appliedAt)return false;
        const id=source.jobId;
        if(uid){
          if(!sb||!source.company.trim()||!source.role.trim())return false;
          if(id){
            const patch={status:'applied',applied_on:jobToday()};
            const {data,error}=await sb.from('applications').update(patch)
              .eq('member_id',uid).eq('id',id).eq('status','saved').select('id').maybeSingle();
            if(!current()||error||data?.id!==id)return false;
            const tracked=jobs.listFor===uid&&jobs.list?.find(j=>j.id===id);
            if(tracked)Object.assign(tracked,patch);
          }else{
            const row=await addApplication({company:source.company.trim(),role:source.role.trim(),url:source.url,
              status:'applied',source:'hertech'});
            if(!current()||!row?.id)return false;
            source.jobId=row.id;source.saved=true;
          }
        }
        source.appliedAt=Date.now();persist();redraw();return true;
      }
    });
    interviews.set(version,{uid,token});
    return token;
  }
  function enterVideo(){
    if(!d.frozen||!videoAvailable(analyse()))return;
    return HTInterview.start({role:d.role.trim(),company:d.company.trim(),advert:d.ad,studioTicket:ticket()});
  }
  function practice(r) {
    const v=d.frozen;
    const video=videoAvailable(r);
    const textOpen=!video||textPractice.has(v)||v.answers.some(Boolean)||d.note;
    return `<div class="ht-grid"><section class="ht-sheet">
      ${video?`<div class="ht-video-intro">
        <div class="ht-kicker">${icon('camera',20)} ${tr('Video interview','视频面试')}</div>
        <h2>${esc(d.role||tr('Your interview','本次面试'))}</h2>
        <p>${esc(d.company)}${d.company?' · ':''}${tr('Spoken British English · 3 rounds with a timer','英式英语提问 · 3 轮限时回答')}</p>
        ${primary('studio-video',tr('Enter video interview','进入视频面试'))}
        <small>${tr('Check your camera before joining. The review links back to your application.','进入后可检查摄像头，面试复盘页可直接继续投递。')}</small>
      </div>`:''}
      ${window.HTApply?.panel(ticket(),lang,'studio')||''}
      <details data-ht-text ${textOpen?'open':''}><summary>${tr('Written practice','文字练习')}</summary>
      <div class="ht-text-body">
      <div class="ht-kicker">${tr('Interview practice','模拟面试')} · ${d.focus+1} / ${r.questions.length}</div>
      <h2>${esc(r.questions[d.focus])}</h2>
      <p>${tr('Describe the situation, your task, the action you took and the result. Stick to facts you can explain.','按背景、任务、行动、结果回答。只用你能解释清楚的事实。')}</p>
      ${field('practice',tr('Your answer','你的回答'),'',7,6000)}
      <div class="ht-row ht-spread">${button('previous',icon('back')+tr('Previous','上一题'),'',d.focus===0?'disabled':'')}
      ${primary('next',d.focus===r.questions.length-1?tr('Review answers','回顾回答'):tr('Next question','下一题'))}</div>
      <details id="ht-answers"><summary>${tr('Review my practice','回顾练习')}</summary>${r.questions.map((q,i)=>`<h3>${esc(q)}</h3><p class="ht-pre" data-ht-answer="${i}">${esc(v.answers[i]||tr('No answer yet','尚未回答'))}</p>`).join('')}</details>
      ${field('note',tr('What will you improve next time?','下次需要改进什么？'),'',3,2000)}
      </div></details>
      <div class="ht-row">${d.appliedAt?'':button('revise',tr('Return to documents','回到材料'))}${primary('new',tr('Start another role','申请下一个岗位'))}</div>
      </section><aside class="ht-sheet ht-tint">
      <h2>${esc(d.role||tr('Application','申请材料'))}</h2>
      <p>${esc(d.company)}</p>
      <p class="ht-small">${d.appliedAt?tr('Locked as submitted','已锁定为实际投递稿'):tr('Reviewed version','已核对版本')} · ${esc(new Date(d.appliedAt||v.at||Date.now()).toLocaleDateString(lang==='zh'?'zh-CN':'en-GB'))}</p>
      <details open><summary>${tr('Reviewed CV','本次已核对的简历')}</summary><p class="ht-pre">${esc(v.copy)}</p></details>
      ${['letter','answer'].filter(k=>v[k]).map(k=>`<details><summary>${docLabels()[k]}</summary><p class="ht-pre">${esc(v[k])}</p></details>`).join('')}
      ${!v.letter||!v.answer?`<p class="ht-small">${tr('Only finished documents are included. Empty drafts and template prompts are not exported.','仅收录已完成的材料。空白草稿和带占位符的文档不会导出。')}</p>`:''}
      <div class="ht-row">${button('bundle',icon('cv',16)+tr('Download version · TXT','下载本版材料 · TXT'))}
        ${d.sample?'':button('pin-submission',d.appliedAt?tr('Unlock version','解除锁定'):tr('Mark as submitted','标记为已投原稿'),'ht-text')}</div>
      <p class="ht-small">${tr('Manually marking a version only locks your copy. It does not submit or update My applications.','手动标记只锁定这份原稿，不会发送申请或更新「我的投递」。')}</p>
      <div class="ht-row">${d.saved?`<a href="#jobs">${tr('View my applications','查看我的投递')} ${icon('arrow')}</a>`:button('save',tr('Save job to my account','保存岗位至账号'),'ht-dark')}</div>
      <p class="ht-small">${storage.on?tr('Edits and practice notes are saved on this device. Use Cloud backup to copy them to your account.','改稿和练习笔记保存在本机，跨设备使用需登录并手动备份至云端。'):tr('Enable device saving or download a backup to keep your edits and practice notes after reloading.','开启本机自动保存或下载备份，保留改稿和面试笔记。')}</p>
      <a href="#questions">${tr('Ask the community','向社区提问')} ${icon('diagonal',15)}</a></aside></div>`;
  }
  function nextStep() {
    const repeat=savedDrafts.some(item=>item.frozen);
    const noCredits=me && cv.allowFor===me.id && cv.allow && !cv.allow.error && !cvCanRun('fast');
    const ready=repeat||noCredits||step===3;
    if(!ready && step<2)return '';
    const plan=ready?`<div><strong>${tr('Planning several applications?', '要同时准备多个岗位？')}</strong>
      <p>${tr('We’re testing interest in a £9.99 pack for five roles. No purchase or subscription is required.','我们正在评估 £9.99 的 5 岗申请包，暂未开放购买。当前草稿可继续免费编辑。')}</p></div>
      <a href="#membership">${tr('Compare plans','查看方案与用量')}${icon('arrow',16)}</a>`:'';
    return `<aside class="ht-next">
      ${plan?`<div class="ht-row ht-spread">${plan}</div>`:''}
      <div class="ht-row ht-spread">
        <span>${tr('Want a second opinion? Arrange a practice session with another member.','想听听别人的建议？找一位社区伙伴互练面试。')}</span>
        <button type="button" class="ht-btn ht-text" data-ht="buddy">${tr('Draft a swap','起草互助邀请')}${icon('people',16)}</button>
      </div>
    </aside>`;
  }
  function studio() {
    if(candidate&&(candidate.uid!==me?.id||candidate.source!==d||step!==2||candidate.copy!==d.copy))candidate=null;
    const titles=[tr('Role','岗位'),tr('Evidence','经历'),tr('Application','材料'),tr('Interview & apply','面试与投递')];
    const r=step?analyse():null;
    return `<div class="ht-desk">
      <div class="ht-row ht-spread"><h1>${tr('Careers','求职')}</h1>
      <div class="ht-row">
      ${window.HTWriting?button('writing',tr('Application writing','申请写作')):''}
      ${window.HTInterview?button('interview',tr('Mock interview','模拟面试')):''}
      <a href="#jobs">${tr('My applications','我的投递')} ${icon('diagonal',15)}</a>
      ${savedDrafts.length?`<select id="ht-roles" aria-label="${tr('Previous roles','之前的岗位')}"><option value="">${tr('Other roles','其他岗位')} (${savedDrafts.length})</option>${savedDrafts.map((old,i)=>`<option value="${i}">${esc([old.role||old.ad.slice(0,32)||tr('Untitled','未命名'),old.company,old.appliedAt?tr('Submitted','已投原稿'):titles[stageOf(old)]].filter(Boolean).join(' · '))}</option>`).join('')}</select>`:''}
      ${step||d.ad?button('new',icon('plus',16)+tr('New role','新岗位')):''}</div></div>
      ${vault?vault.ribbon(storage,button,icon)+(storage.uid?vault.cloudPanel(button):''):''}
      <ol class="ht-progress">${titles.map((name,i)=>`<li ${i===step?'aria-current="step"':''} class="${i<step?'done':''}"><span>${i<step?icon('check',16):i+1}</span>${name}</li>`).join('')}</ol>
      ${d.sample?`<p class="ht-demo">${tr('Example job · fictional details for practice only','示例岗位 · 内容为虚构，仅供练习')}</p>`:''}
      ${[start,profileStep,documents,practice][step](r)}
      ${nextStep()}
      ${r?window.HTPath?.related(r.skills.map(s=>s.name),d.role)||'':''}
      ${window.HTPilot?.panel()||''}
      <div class="ht-storage ht-row ht-spread">
        <span>${icon('lock',15)} ${tr('Backups contain personal details. Keep them private.','备份含个人信息，请妥善保管。')}</span>
        <div class="ht-row">${button('download',tr('Download backup','下载备份'),'ht-text')}${button('restore',tr('Open backup','打开备份'),'ht-text')}${savedDrafts.length?button('drop-role',tr('Remove this role','删除当前岗位'),'ht-text'):''}${button('clear',tr('Clear local drafts','清空本机草稿'),'ht-text')}<input hidden id="ht-backup" type="file" accept=".json"></div>
      </div>
    </div>`;
  }
  function mount(path) {
    const focused=document.activeElement;
    const focusKey=focused?.dataset?.hv;
    const range=focusKey && focused.selectionStart!=null ? [focused.selectionStart,focused.selectionEnd] : null;
    syncOwner();
    app.innerHTML=`<div id="ht" data-no-translate lang="${lang==='zh'?'zh-CN':'en-GB'}" aria-busy="${busy}">
      ${studio()}
      ${busy?`<div class="ht-wait" role="status">${tr('Working…','正在处理…')}</div>`:''}
    </div>`;
    if(!busy&&step>0)window.HTCoach?.mount({d,step,active,r:analyse()});
    if(busy) app.querySelectorAll('#ht input,#ht textarea,#ht button,#ht select').forEach(x=>x.disabled=true);
    if(range) {
      const el=app.querySelector(`[data-hv="${focusKey}"]`);
      el?.focus({preventScroll:true}); el?.setSelectionRange(...range);
    }
  }
  function redraw(top=false) {
    const p=route().path;
    if (p==='studio') mount(p);
    if(top && p==='studio') {
      window.scrollTo(0,0);
      const h=app.querySelector('.ht-sheet h2'); if(h){h.tabIndex=-1;h.focus({preventScroll:true});}
    }
  }
  function stash() {
    if (!d.ad&&!d.evidence&&!d.url&&!d.role&&!d.company) return true;
    if(savedDrafts.length>=9) {
      tell(tr('Ten roles open. Remove one after backing up to make room.','工作台最多保留十个岗位。请先备份，再移除其中一个。')); return false;
    }
    d.stage=step;d.active=active;
    savedDrafts.push(d);return true;
  }
  function begin(example=false,project='',match=null) {
    syncOwner();
    if(busy)return;
    if(!stash())return;
    const evidence=project||(d.sample||example?'':d.confirmed);
    d=newDraft(evidence);
    if(example) Object.assign(d,{ad:sampleAd,role:'Junior Data Analyst',company:'Example Studio',sample:true});

    if(match){
      d.ad=match.ad;d.company=match.company||'';d.role=match.role||'';d.url=match.url||'';
      if(match.jobId){d.jobId=match.jobId;d.saved=true;}
      guessRole();
    }
    active='copy';step=(example||match?.ad)?1:0;persist();
    if(route().path!=='studio')go('#studio'); else redraw(true);
  }
  function openSaved(id) {
    if(busy||!me||jobs.listFor!==me.id||!Array.isArray(jobs.list))return;
    syncOwner();
    const item=jobs.list.find(row=>row.id===id);
    if(!item)return;
    const related=[d,...savedDrafts].findIndex(x=>x.jobId===id&&(storage.on||x.appliedAt));
    if(related>=0)return resume(related);
    if(!stash())return;
    const cvText=jobs.profileFor===me.id?jobs.profile?.cv_text:'';
    d=Object.assign(newDraft(String(cvText||'').slice(0,20000)),{
      role:item.role||'',company:item.company||'',url:item.url||'',ad:item.ad||'',saved:true,jobId:id
    });
    owner=me.id;active='copy';step=d.ad?1:0;persist();go('#studio');
  }
  function guessRole(){
    if(!d.url&&!d.sample)d.url=window.HTApply?.advertLink?.(d.ad)||'';
    const title=d.ad.split('\n')[0].trim();
    if(!d.role&&title.length>=2&&title.length<=72&&!/[.!?。！？]$/.test(title))d.role=title;
  }
  function goStep(n){step=n;active='copy';persist();redraw(true);}
  function templates(){
    if(window.HTCoach)return window.HTCoach.templates(d,lang);
    const r=analyse(), who=d.company||'[company]', role=d.role||'[role]';
    if(r.policy.restricted)return {letter:'',answer:''};
    const enLine=d.confirmed.split(/\n/).map(x=>x.trim()).find(x=>/^(I |Cleaned |Designed |Built |Used |Created |Developed |Managed |Analysed |Presented )/i.test(x)&&x.length>22&&!/[@<>]/.test(x));
    const work=enLine||'[Describe one verified example of your own work.]';
    return {
      letter:`Dear Hiring Team,\n\nI am applying for the ${role} position at ${who}. [Explain what attracts you to the team.]\n\n${work}\n\n[Connect this example to a specific responsibility in the advert.]\n\nThank you for considering my application.\n\nYours faithfully,\n[Your name]`,
      answer:`${work}\n\n[Explain the problem, your specific contribution and what you learned. Relate it to ${r.skills[0]?.name||'a requirement in the advert'}.]`
    };
  }
  function saveFile(){
    const doc={format:'hertech-studio-1',current:d,others:savedDrafts};
    const url=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:'application/json'}));
    const link=document.createElement('a'); link.href=url; link.download='hertech-private-drafts.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  // Whitelist fields and always re-check imported evidence. Account links never
  // travel between sessions; imported data cannot trigger requests or privileges.
  function sanitise(x,internal=false){
    if(!x||typeof x!=='object'||typeof x.ad!=='string')throw Error('invalid');
    const y=newDraft();
    y.jobChanged=x.jobChanged===true;
    for(const [k,limit] of Object.entries({ad:8000,company:120,role:160,url:500,evidence:20000,confirmed:20000,copy:40000,letter:40000,answer:40000,question:900,note:2000,practice:6000})){
      if(typeof x[k]==='string') y[k]=x[k].slice(0,limit);
    }
    y.sample=x.sample===true;
    const validDate=n=>Number.isSafeInteger(n)&&n>0&&n<=Date.now()+86400000;
    if(Array.isArray(x.frozen?.answers)){
      const v=x.frozen;
      y.frozen={copy:typeof v.copy==='string'?v.copy.slice(0,40000):y.copy,letter:typeof v.letter==='string'?v.letter.slice(0,40000):'',
        answer:typeof v.answer==='string'?v.answer.slice(0,40000):'',at:validDate(v.at)?v.at:0,
        answers:[0,1,2].map(i=>typeof v.answers[i]==='string'?v.answers[i].slice(0,6000):'')};
    }
    if(internal){
      y.active=['copy','letter','answer'].includes(x.active)?x.active:'copy';
      y.focus=[0,1,2].includes(x.focus)?x.focus:0;
      y.checked=x.checked===true&&!!y.confirmed&&y.evidence.trim()===y.confirmed;
      // Every new export or AI request still needs an explicit action.
      y.approved=false;
      y.appliedAt=y.frozen&&validDate(x.appliedAt)?x.appliedAt:0;
      y.stage=y.ad&&[1,2,3].includes(x.stage)?x.stage:0;
      if(y.stage===3&&!y.frozen)y.stage=2;
      if(y.stage===2&&!y.confirmed)y.stage=1;
      if(y.frozen&&y.stage===3)y.practice=y.frozen.answers[y.focus];
      if(typeof x.jobId==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(x.jobId)){y.jobId=x.jobId;y.saved=x.saved===true;}
      if(typeof x.pilotId==='string'&&/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(x.pilotId))y.pilotId=x.pilotId;
    }
    return y;
  }
  async function fileChange(input){
    const file=input.files[0]; if(!file||busy)return;
    const ticket=version;busy=true;redraw();
    try{
      if(input.id==='ht-backup'){
        if(file.size>15*1024*1024)throw Error();
        const backup=JSON.parse(await file.text());
        if(ticket!==version)return;
        if(backup?.format!=='hertech-studio-1'||!Array.isArray(backup.others)||backup.others.length>9)throw Error();
        const next=sanitise(backup.current),previous=backup.others.map(item=>sanitise(item));
        if(!confirm(tr('Replace all open drafts with this backup?','用备份替换本次所有草稿？')))return;
        d=next;savedDrafts=previous;active='copy';step=d.ad?1:0;persist();
      }else{
        const str=await readCvFile(file);
        if(ticket!==version)return;
        if(!str.trim())throw Error();
        d.evidence=str.slice(0,20000);d.checked=false;persist();
      }
    }catch{if(ticket===version)tell(tr('Could not import the file. Check its format, text and size.','无法读取文件，请检查格式、正文及大小。'));}
    finally{if(ticket===version){busy=false;redraw();}}
  }
  async function remote(action) {
    if(!sb) return tell(tr('Account features require the secure online site.','请在联网的正式站使用账号功能。'));
    if(!me)return showForm('login');
    if(suspended())return tell(tr('This account cannot perform that action.','此账号暂时不可操作。'));
    const uid=me.id,ticket=version,current=d;
    const valid=()=>version===ticket&&me?.id===uid&&current===d;
    if(action==='read'&&!/^https:\/\/[^\s]+$/i.test(d.url.trim()))return tell(tr('Enter a public HTTPS link.','请输入公开 HTTPS 链接。'));
    const edited=!sameText(d.copy,d.confirmed);
    const input=edited?d.copy.trim():d.confirmed;
    if(action==='tailor'){
      if(analyse().policy.restricted)return;
      if(!window.HTCvScore?.compare||!window.HTCvFlow?.checkRewrite)return tell(tr('Reload the page to check the quality of the rewrite before tailoring.','请刷新页面加载质量检查，再定制简历。'));
      if(d.confirmed.length<200)return tell(tr('Return to your sources and add at least 200 characters.','请返回原文，补充到至少 200 个字符。'));
      if(d.role.trim().length<2)return tell(tr('Add a job title in the Role step first.','请先在岗位步骤输入职位名称。'));
      if(edited){
        if(input.length<200||input.length>20000)return tell(tr('Use 200–20,000 characters in your current CV.','当前简历应为 200 至 20,000 个字符。'));
        if(!HTCvFlow.confirmProject())return;
      }else if(!confirm(tr('Send your confirmed CV and advert for tailoring? This may use one credit. Only a rewrite that passes the quality check will replace your draft automatically.','发送已确认的简历和招聘原文进行定制？本次可能使用一次额度，只有通过质量检查的改稿才会自动替换当前稿。')))return;
      candidate=null;
    }
    if(action==='save'&&(!d.company.trim()||!d.role.trim()))return tell(tr('Add the company and job title in the Role step.','请先在岗位步骤补充公司与岗位。'));
    let stage='allowance';
    busy=true;redraw();
    try{
      if(action==='profile'){
        const {data,error}=await sb.from('career_profiles').select('cv_text').maybeSingle();
        if(!valid())return;
        if(error||!data?.cv_text)return tell(tr('No saved CV was available. Paste your text instead.','找不到主简历，请粘贴简历文本。'));
        d.evidence=data.cv_text.slice(0,20000);d.checked=false;
      }else if(action==='read'){
        const {data,error}=await sb.functions.invoke('job-from-url',{body:{url:d.url.trim()}});
        if(!valid())return;
        if(error||!data?.ok||!data.job?.ad)return tell(tr('Could not read this page. Paste the advert instead.','无法读取此网页，请直接粘贴职位描述。'));
        const j=data.job;d.ad=j.ad.slice(0,8000);d.role=String(j.role||'').slice(0,160);d.company=String(j.company||'').slice(0,120);
        d.jobChanged=true;d.saved=false;d.jobId='';
      }else if(action==='save'){
        if(d.saved)return;
        const row=await addApplication({company:d.company.trim(),role:d.role.trim(),ad:d.ad,url:d.url,source:'hertech',status:'saved',cv_review_id:d.review||null});
        if(!valid())return;
        if(!row)throw Error();
        d.saved=true;d.jobId=row.id;tell(tr('Job saved. No application was sent.','已保存到待投列表，尚未提交申请。'));
      }else{
        const {data,error}=await sb.rpc('cv_allowance');
        if(!valid())return;
        if(error||!data)throw Error();
        cv.allow=data;cv.allowFor=uid;
        if(!cvCanRun('fast'))return tell(tr('No quick tailoring credits available. You can continue editing here.','暂无快速定制额度，你仍可手动编辑。'));
        stage='rewrite';
        const response=await sb.functions.invoke('cv-review',{body:{cv:input,target:d.role.trim(),ad:d.ad,mode:'fast',lang,qualityVersion:1}});
        if(!valid())return;
        const item=response.data, text=item?.result?.rewritten_cv;
        if(response.error||!item?.ok){
          const code=response.error?await functionError(response.error):item?.error;
          if(valid()){
            cv.allow=null;cv.historyFor='';
            tell(HTCvFlow.rewriteFailure(code));
          }
          return;
        }
        if(typeof text!=='string'||!text.trim())throw Error();
        const draft=text.replace(/^#{1,3}[ \t]+/gm,'').trim();
        if(draft.length<200||draft.length>20000)throw Error();
        const free=item.quality_hold===true;
        if(!free&&inspectCandidate(draft).better)applyCandidate(draft,item.id||'',item.result,input,'auto');
        else {
          const suggestion=item.result?.fixes?.[0]?.suggestion;
          const tip=typeof suggestion==='string'?suggestion.trim():'';
          candidate={uid,source:d,copy:d.copy,text:draft,id:item.id||'',free,tip,input,result:item.result};
        }
        stage='complete';
        if(!free)cv.historyFor='';
        cv.allow=null;
        const next=await sb.rpc('cv_allowance');
        if(!valid())return;
        if(next.error||!next.data)throw Error();
        cv.allow=next.data;cv.allowFor=uid;
      }
    }catch{
      if(!valid())return;
      if(action!=='tailor')tell(tr('Could not confirm the result. Check your account before trying again. Your edits are still here.','操作结果暂未确认，请先查看账号记录。编辑内容仍保留。'));
      else if(stage==='complete')tell(tr('Suggestion received. Your remaining credits could not be refreshed.','已收到建议稿，剩余额度暂时无法刷新。'));
      else if(stage==='allowance')tell(tr('Your allowance could not be checked. No CV was sent.','暂时无法查询额度，本次未发送简历。'));
      else {
        cv.allow=null;cv.historyFor='';
        tell(HTCvFlow.rewriteFailure());
      }
    }finally{
      if(valid()){
        busy=false;
        if(action!=='tailor'||!candidate)persist();
        redraw();
        if(stage==='complete'&&route().path==='studio')showComparison();
      }
    }
  }
  const unfinished=text=>!text?.trim()||/\[(?:company|role|Your name|Describe |Explain |Connect )/i.test(text);
  function downloadVersion(){
    const v=d.frozen;
    if(!v||unfinished(v.copy))return tell(tr('Review your CV before exporting.','请核对简历后再导出。'));
    const labels=docLabels();
    const text=[d.role,d.company,'',...['copy','letter','answer'].filter(k=>!unfinished(v[k])).map(k=>labels[k]+'\n'+v[k])].join('\n\n');
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='HerTech-application.txt';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function verify(){
    if(!d[active].trim())return tell(tr('Write your draft first.','请先填写材料。'));
    if(d[active].includes('[') && /\[(?:company|role|Your name|Describe |Explain |Connect )/.test(d[active]))
      return tell(tr('Replace the bracketed template prompts before exporting.','请先替换方括号中的模板提示。'));
    if(!d.approved)return tell(tr('Check your facts and confirm the box below first.','请先在下方核对材料和雇主规则并勾选确认。'));
    return true;
  }
  function run(action,btn){
    if(busy)return;
    if(window.HTApply?.running?.()&& !['bundle','download'].includes(action)){
      return tell(tr('Finish or stop the application run first.','请先等待投递完成，或停止投递。'));
    }
    switch(action) {
      case 'local-preview':
      case 'local-locate':
      case 'local-apply': {
        if(active!=='copy'||step!==2||route().path!=='studio'||analyse().policy.restricted)return;
        if(candidate&&(candidate.uid!==me?.id||candidate.source!==d||candidate.copy!==d.copy))return;
        const next=window.HTCvRecovery.handle(btn,{surface:'studio',text:d.copy,role:d.role,advert:d.ad,lang},
          app.querySelector('[data-hv="copy"]'));
        if(next){
          practiceMeta.set(d,{input:d.copy,source:'local',keywords:practiceMeta.get(d)?.keywords});
          d.copy=next;d.approved=false;candidate=null;
          persist();redraw();refreshCvScore('rescore');
        }
        return;
      }
      case 'use-candidate':
        if(!candidate||candidate.uid!==me?.id||candidate.source!==d||candidate.copy!==d.copy||active!=='copy'||step!==2||analyse().policy.restricted)return;
        if(sameText(candidate.text,d.confirmed)||sameText(candidate.text,d.copy))return;
        applyCandidate(candidate.text,candidate.id,candidate.result,candidate.input,'chosen');persist();redraw();showComparison();return;
      case 'discard-candidate':candidate=null;redraw();return;
      case 'score-copy':return refreshCvScore('rescore');
      case 'writing':
      case 'interview': {
        if(analyse().policy.restricted)return tell(tr('This employer restricts AI use. Continue with the local exercises here.','这个岗位限制使用 AI，可继续在工作台进行本地练习。'));
        const context={role:d.role,advert:d.ad};
        if(action==='interview'&&step===3&&d.frozen)return enterVideo();
        if(action==='interview')return HTInterview.start({...context,company:d.company});
        return HTWriting.start({...context,company:d.company});
      }
      case 'device-on':
        syncOwner();
        if(!vault||storage.uid===null)return tell(tr('Please wait for your account to load.','请等待账号信息加载完成。'));
        if(storage.old!==null&&!confirm(tr('Replace the existing local copy?','要替换现有本机副本吗？')))return;
        if(!vault.askLocal())return;
        storage.on=true;persist();redraw();return;
      case 'device-off':
        if(!vault||!confirm(tr('Delete the saved browser copy? Open drafts stay until you refresh.','删除本机副本？当前草稿在刷新之前仍会保留。')))return;
        if(!vault.remove(storage.uid))return tell(vault.feedback('device'));
        storage={...blankStorage(),uid:storage.uid};redraw();return;
      case 'device-reload':
        if(!confirm(tr('Replace drafts in this tab with the latest device copy?','用最新的本机副本替换当前页面的草稿？')))return;
        reset();redraw();return;
      case 'cloud-menu':{
        const panel=document.getElementById('hv-cloud');
        if(panel){panel.hidden=!panel.hidden;btn.setAttribute('aria-expanded',String(!panel.hidden));}
        return;
      }
      case 'cloud-push':case 'cloud-pull':case 'cloud-erase':return accountCopy(action.slice(6));
      case 'bundle':return downloadVersion();
      case 'pin-submission':
        if(!d.frozen||d.sample)return;
        if(!confirm(d.appliedAt
          ?tr('Unlock this version for editing? This removes the submitted label.','解除此版本的锁定并移除已投标记？')
          :tr('Have you submitted this exact version yourself? Lock it for interview practice. Work in My applications is separate.','确认你已自行投递这一版材料？确认后锁定原稿供面试练习。「我的投递」进度需另行记录。')))return;
        d.appliedAt=d.appliedAt?0:Date.now();persist();redraw();return;
      case 'buddy':
        return window.HTConnect?.offer({
          title:tr('Looking for a mock interview partner','寻找模拟面试伙伴'),
          offer:tr('I can practise with you for 30 minutes and share feedback.','我可以陪你练习面试 30 分钟，分享反馈。'),
          want:tr('I would like to practise explaining one project in English.','我想练习用英语介绍一段项目经历。')
        });
      case 'example': return begin(true);
      case 'new': return begin();
      case 'edit':return goStep(0);
      case 'check':
        if(!d.ad.trim())return tell(tr('Paste a job description first.','请先粘贴职位描述。'));
        guessRole();return goStep(1);
      case 'upload':return document.getElementById('ht-upload').click();
      case 'sample-cv': d.evidence=exampleProfile;d.checked=false;persist();return redraw();
      case 'read':case 'save':case 'tailor':case 'profile':return remote(action);
      case 'evidence': return goStep(1);
      case 'confirm': {
        if(!d.evidence.trim()||!d.checked)return tell(tr('Add your evidence and confirm it before continuing.','请补充并确认个人经历。'));
        const changed=d.confirmed!==d.evidence.trim()||d.jobChanged;
        if(changed&&d.copy&&!confirm(tr('Sources changed. Rebuild the drafts? Download a backup first to keep previous edits.','原文有变动，重新建立草稿？如需保留旧编辑，请先下载备份。')))return;
        d.confirmed=d.evidence.trim();d.approved=false;
        if(!d.copy||changed){
          practiceMeta.delete(d);
          Object.assign(d,{copy:d.confirmed,...templates(),review:'',frozen:null,practice:'',focus:0,jobChanged:false});
        }
        return goStep(2);
      }
      case 'tab':active=btn.dataset.tab;persist();return redraw();
      case 'clipboard':
        if(!verify())return;
        if(!navigator.clipboard)return tell(tr('Select the text and copy it manually.','请选中文本手动复制。'));
        return navigator.clipboard?.writeText(d[active]).then(()=>tell(tr('Copied.','已复制。'))).catch(()=>tell(tr('Select the text and copy it manually.','请选中文本手动复制。')));
      case 'print':{
        if(!verify())return;
        const paper=document.createElement('div');paper.id='ht-paper';paper.textContent=d[active];
        document.body.appendChild(paper);
        try{window.print();}finally{paper.remove();}return;
      }
      case 'studio-video':return enterVideo();
      case 'freeze-video':case 'freeze-apply':case 'freeze':
        if(step!==2||d.appliedAt)return;
        if(action==='freeze-video'&&!videoAvailable(analyse()))return;
        if(action==='freeze-apply'&&d.sample)return;
        if(!d.approved||unfinished(d.copy))return tell(tr('Verify the CV and tick the confirmation box.','请检查简历并勾选确认。'));
        d.frozen={copy:d.copy,letter:unfinished(d.letter)?'':d.letter,answer:unfinished(d.answer)?'':d.answer,at:Date.now(),answers:d.frozen?.answers||['','','']};
        if(!d.sample)window.HTPilot?.complete(d);
        d.practice=d.frozen.answers[d.focus]||'';
        if(action==='freeze')textPractice.add(d.frozen);
        goStep(3);
        if(action==='freeze-video')return enterVideo();
        if(action==='freeze-apply'){
          const panel=app.querySelector('[data-apply-panel]');
          panel?.focus({preventScroll:true});panel?.scrollIntoView({block:'start'});
        }
        return;
      case 'previous':case 'next':
        if(action==='next'&&d.focus===analyse().questions.length-1){
          const details=app.querySelector('#ht-answers');details.open=true;details.scrollIntoView({block:'center'});return;
        }
        d.focus+=action==='next'?1:-1;d.practice=d.frozen.answers[d.focus]||'';persist();return redraw();
      case 'revise':if(!d.appliedAt)return goStep(2);return;
      case 'restore':return document.getElementById('ht-backup').click();
      case 'download':return saveFile();
      case 'drop-role':
        if(!savedDrafts.length||!confirm(tr('Remove this role, documents and notes from the working copy? Account records and cloud backups stay unchanged.','从当前工作台删除此岗位、材料和面试笔记？账号记录与云端备份保持不变。')))return;
        d=savedDrafts.pop();active=d.active||'copy';step=stageOf(d);persist();redraw(true);return;
      case 'clear':
        if(confirm(tr('Clear drafts in this tab and the saved device copy? Account records and cloud backups will be kept.','清空当前草稿和本机副本？账号记录和云端备份将保留。'))&&!clearLocal())tell(vault.feedback('device'));return;
    }
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('#ht button[data-ht]'); if(b)run(b.dataset.ht,b);
  });
  document.addEventListener('input',e=>{
    const el=e.target;if(!el.closest('#ht [data-hv]'))return;
    const k=el.dataset.hv;
    const held=!!candidate;
    if(held&&['copy','role','company','url','ad','evidence'].includes(k)){
      candidate=null;document.getElementById('ht-cv-candidate')?.remove();
    }
    d[k]=el.type==='checkbox'?el.checked:el.value;
    if(k==='copy'){
      app.querySelector('[data-local-slot]')?.replaceChildren();
      if(practiceMeta.get(d)?.source)practiceMeta.set(d,{keywords:practiceMeta.get(d).keywords});
      refreshCvScore('edit',held);
    }
    if(k==='practice'){d.frozen.answers[d.focus]=d.practice;app.querySelector(`[data-ht-answer="${d.focus}"]`).textContent=d.practice;}
    if(['ad','role','company','url'].includes(k)){d.jobChanged=true;d.saved=false;d.approved=false;d.jobId='';}
    if(['copy','answer','letter','evidence','question'].includes(k)){
      const name=k==='evidence'?'checked':'approved';d[name]=false;
      if(k!=='evidence')document.getElementById('ht-verify').innerHTML=verifyNumbers();
      else d.approved=false;
      const checkbox=app.querySelector(`[data-hv="${name}"]`);if(checkbox)checkbox.checked=false;
    }
    persist();
  });
  document.addEventListener('change',e=>{
    if(busy)return;
    if(['ht-upload','ht-backup'].includes(e.target.id))return fileChange(e.target);
    if(e.target.id==='ht-roles'&&e.target.value!==''){
      if(window.HTApply?.running?.()){e.target.value='';return;}
      resume(Number(e.target.value)+1);
    }
  });
  window.HTStudio=Object.freeze({mount,reset,openSaved,summary,resume,clearLocal,
    startNew:()=>begin(),openExample:()=>begin(true),
    fromAgent:({role,company,ad,url,cv,jobId})=>{
      if(typeof cv!=='string'||!cv.trim())return;
      const clean=(s,n)=>String(s||'').trim().slice(0,n);
      begin(false,clean(cv,20000),{ad:clean(ad,8000),role:clean(role,160),company:clean(company,120),
        url:/^https:\/\//i.test(url)?clean(url,500):'',jobId:jobId||''});
    },
    fromProof:({ad,evidence})=>{if(ad?.trim()&&evidence?.trim())begin(false,evidence.trim().slice(0,20000),{ad:ad.trim().slice(0,8000)});},
    fromProject:text=>{if(typeof text==='string'&&text.trim())begin(false,text.trim().slice(0,20000));}
  });
})();
