/* The source CV and editable draft stay separate from the applications queue.
   Nothing here persists a draft. Only the explicit rewrite calls cv-review. */
window.HTCvFlow = (() => {
  'use strict';
  const t = (en,zh) => lang === 'zh' ? zh : en;
  let source, session, editing, reading, aiOpen;
  function reset() {
    source = session = reading = null;
    editing = aiOpen = false;
  }
  reset();
  const glyphs = {
    upload:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
    arrow:'M4 12h16m-6-6 6 6-6 6',
    lock:'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
    edit:'M14 5 19 10M4 20l5-1L21 7l-5-5L4 14z',
    cv:'M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h5'
  };
  const icon = name => `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[name]}"/></svg>`;
  const button = (action, text, cls='') => `<button type="button" class="${cls}" data-cv-flow="${action}" ${cv.busy?'disabled':''}>${text}</button>`;
  const scoring = () => window.HTCvScore?.evaluate && window.HTCvScoreUI?.render;
  const changed = () => session.scored !== null && session.draft.trim() !== session.scored;
  const needsScore = () => session.draft.trim()!==(session.scored??session.base.text);
  const valid = text => text.trim().length >= 200 && text.length <= 20000;
  const focus = id => {
    const el=document.getElementById(id);
    el?.focus({preventScroll:true});
    el?.scrollIntoView({block:'start'});
  };
  function form() {
    return `<form id="cvForm" class="card cv-flow-source" tabindex="-1" data-no-translate>
      <div class="cv-flow-grid">
        <div class="cv-flow-cv">
          <div class="cv-flow-line"><label for="cvText">${icon('cv')} ${t('Original CV','原简历')}</label>
            ${button('upload',icon('upload')+t('Upload CV','上传简历'),'small')}
            <input hidden id="cvImport" type="file" accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain">
          </div>
          <textarea id="cvText" name="cv" rows="11" maxlength="20000" required aria-describedby="cvImportNote" placeholder="${t('Paste your CV here or upload a file. Include your skills, projects and experience.','在这里粘贴简历，或上传文件。请包含技能、项目和工作经历。')}">${esc(source.text)}</textarea>
          <small id="cvImportNote" role="status">${esc(reading ? t('Reading your file…','正在读取文件…') : source.note || t('PDF (first 6 pages), DOCX or TXT · 10 MB · 200–20,000 characters','PDF（前 6 页）、DOCX 或 TXT · 10 MB · 200 至 20,000 字符'))}</small>
        </div>
        <div class="cv-flow-role">
          <label for="cvTarget">${t('Target role','目标岗位')}</label>
          <input id="cvTarget" name="target" required minlength="2" maxlength="200" value="${esc(source.role)}" placeholder="${t('e.g. Graduate Robotics Engineer','例如，初级机器人工程师')}">
          <label for="cvAd">${t('Job description','岗位描述')}<span>${t('Optional','选填')}</span></label>
          <textarea id="cvAd" name="ad" rows="6" maxlength="8000" placeholder="${t('Paste the responsibilities and required skills to check your match.','粘贴招聘信息中的岗位职责和技能要求，评估匹配程度。')}">${esc(source.advert)}</textarea>
          <small>${t('Without specific requirements you’ll get a general CV score.','未提供具体岗位要求时，只评估简历本身。')}</small>
        </div>
      </div>
      <div class="cv-flow-line cv-flow-footer">
        <span>${icon('lock')}${t('Free, on this device. No sign-in or AI credits required.','免费在本机评分，无需登录，不消耗 AI 额度。')}</span>
        <div>${session ? button('cancel', t('Cancel','取消')) : ''}
        <button type="submit" class="primary" id="cvScore" ${reading?'disabled':''}>${t('Score my CV','给简历评分')} ${icon('arrow')}</button></div>
      </div>
      <p id="cvLocalError" role="alert"></p>
    </form>`;
  }
  function report() {
    const {role,advert,text}=session.base;
    const score = value => HTCvScore.evaluate({text:value,role,advert,lang});
    return HTCvScoreUI.render({before:score(text),after:session.scored!==null&&!changed()?score(session.scored):null,role,lang});
  }
  const restricted = () => HTCareer.analyse(session.base.advert,'',lang).policy.restricted;
  function assistant() {
    if (restricted()) return `<p class="form-note">${t('The advert restricts AI writing. Edit the CV yourself and re-score it here.','该岗位限制 AI 代写。可在下方自行修改后复评。')}</p>`;
    return `<details class="cv-flow-ai" id="cvAI" ${aiOpen||cv.busy?'open':''}>
      <summary>${t('Tailor with AI','用 AI 修改简历')}<span>${t('Quick or in-depth','快速定制或深度精修')}</span></summary>
      <div id="cvStatus">${cvStatusHtml()}</div>
      <fieldset class="cv-mode" ${cv.busy?'disabled':''}><legend class="visually-hidden">${t('Choose a rewrite','选择修改方式')}</legend>
        ${[['deep',t('In-depth check','深度精修'),t('Detailed feedback, gaps and a rewritten CV.','逐项反馈、关键词检查和完整改稿。')],
          ['fast',t('Quick tailoring','快速定制'),t('A tailored draft with brief feedback.','按目标岗位改写，附简短反馈。')]].map(([value,label,desc])=>
          `<label><input type="radio" name="mode" value="${value}" ${cv.mode===value?'checked':''}><span><strong>${label}</strong><span>${desc}</span></span></label>`).join('')}
      </fieldset>
      <p class="form-note">${t('This sends your original CV, role and job description to Anthropic via HerTech. The review is saved to your account and uses one credit of the selected type. Remove private details first.','将通过 HerTech 把原简历、目标岗位和岗位描述交给 Anthropic 处理，结果保存到账号并使用一次所选额度。请先移除私人信息。')}</p>
      ${me?`<button type="button" class="primary" data-cv-flow="rewrite" id="cvSubmit" ${cv.busy||!cvCanRun()?'disabled':''}>${cv.busy?t('Preparing your draft…','正在生成改稿…'):t('Rewrite and compare','生成改稿并复评')}</button>`:''}
    </details>`;
  }
  function editNote(){
    return !valid(session.draft)?t('Use 200–20,000 characters to compare the full CV.','完整简历需在 200 至 20,000 字符之间才能复评。')
      : session.scored!==session.draft.trim() ? t('Re-score to compare this draft with your original.','重新评分，将当前改稿与原简历对比。')
      : t('The comparison above reflects this draft.','上方对比已更新为当前改稿。');
  }
  function suggestion(){
    const {draft,base}=session;
    if(needsScore())return '';
    const focus=HTCvScore.editFocus(draft,lang);
    const figures=text=>text.match(/(?:£|€|\$)?\d+(?:[.,]\d+)*%?/g)||[];
    const known=new Set(figures(base.text));
    const extra=[...new Set(figures(draft))].filter(v=>!known.has(v));
    const warning=extra.length?`<p class="cv-flow-verify">${t('Check the new figures against your records before applying.','投递前请核对改稿中新出现的数字。')} ${esc(extra.slice(0,6).join(' · '))}</p>`:'';
    if(!focus)return warning;
    const quote=draft.slice(focus.start,Math.min(focus.end,focus.start+120))+(focus.end-focus.start>120?'…':'');
    return `${warning}<div class="cv-flow-suggestion" data-no-translate>
      <div><strong>${t('A line to improve','从这句改起')}</strong>
        <p>“${esc(quote)}”</p><p>${esc(focus.tip)}</p></div>
      ${button('locate',t('Select line','定位到原句'),'small')}
    </div>`;
  }
  function editor() {
    const {draft,review,base}=session;
    return `<section class="card cv-flow-editor" aria-labelledby="cvEditorTitle" id="cvEditor" tabindex="-1">
      <h2 id="cvEditorTitle">${t('Edit your CV','修改简历')}</h2>
      <p class="form-note">${t('Edit the copy below or generate a draft. Your original stays intact. Download your edits before leaving.','直接编辑下方副本，或生成改稿。原稿保留，离开前请下载修改后的简历。')}</p>
      ${assistant()}
      ${review ? `<details class="cv-flow-notes"><summary>${t('AI feedback on your original CV','查看原简历的 AI 修改建议')}</summary>${cvFeedbackHtml(review.result)}</details>` : ''}
      <div id="cvEditTip">${suggestion()}</div>
      <div class="cv-flow-line"><label for="cvDraft">${t('Working draft','当前改稿')}</label><small>${t('Free to re-score','可免费复评')}</small></div>
      <textarea id="cvDraft" rows="13" maxlength="20000" data-no-translate aria-describedby="cvDraftNote" ${cv.busy?'readonly':''}>${esc(draft)}</textarea>
      <p class="form-note" id="cvDraftNote" role="status">${editNote()}</p>
      <details class="cv-flow-notes"><summary>${t('View original text','对照原简历')}</summary>
        <div class="cv-rewrite" data-no-translate>${cvMarkup(base.text)}</div></details>
      <div class="cv-flow-line cv-flow-footer"><div>${button('copy',t('Copy','复制'),'small')}${button('download',t('Download for Word','下载 Word'),'small')}</div>
        ${button('rescore',t('Re-score my CV','重新评分')+icon('arrow'),'primary')}</div>
    </section>`;
  }
  function page() {
    if (!source) source={text:cv.text||'',role:'',advert:'',note:''};
    const show = session && !editing;
    const step = !show?0:session.scored!==null&&!changed()?2:1;
    return `<div class="cv-flow-head" data-no-translate>
      <div><h1>${t('CV score & review','简历评分与修改')}</h1>
      <p>${show?t('Open a score to see what to improve.','展开分项，查看评分依据和改进建议。'):t('See how your CV fits a role, then check what changed after each edit.','先看简历与岗位的差距，每次修改后都能看到分数变化。')}</p></div>
      <ol>${[t('Score','评分'),t('Edit','修改'),t('Compare','复评')].map((s,i)=>`<li ${i===step?'aria-current="step"':''}><b>${i+1}</b> ${s}</li>`).join('')}</ol>
    </div>
    ${show ? `<div class="cv-flow-line cv-flow-nav">
      ${button('source',t('Change CV or role','更换简历或岗位'),'small')}
      ${button('editor',icon('edit')+t('Edit CV','修改简历'),'primary small')}</div>
      <div id="cvReport" tabindex="-1">${report()}</div>${editor()}`:form()}
    <p class="cv-flow-end"><a href="#jobs">${t('Track my applications','查看我的投递')} →</a>
    ${button('clear',t('Clear this session','清空本次内容'),'small')}</p>`;
  }

  function scoreSource(formEl) {
    if(cv.busy||reading) return;
    const data=new FormData(formEl);
    const base={role:String(data.get('target')).trim(),text:String(data.get('cv')).trim(),advert:String(data.get('ad')).trim()};
    const fail = (id,msg) => {document.getElementById('cvLocalError').textContent=msg; document.getElementById(id).focus();};
    if(!scoring()) return fail('cvScore',t('Scoring didn’t load. Reconnect and reload this page.','评分组件未加载，请联网刷新。'));
    if(!valid(base.text)) return fail('cvText',t('Paste the full CV (200–20,000 characters).','请粘贴完整简历（200 至 20,000 字符）。'));
    if(base.role.length<2) return fail('cvTarget',t('Add the job title.','请填写岗位名称。'));
    if (!session || base.text!==session.base.text || base.role!==session.base.role || base.advert!==session.base.advert){
      if (session && session.base.text!==session.draft.trim() && !confirm(t('Start a new comparison? This replaces the current draft. Download it first to keep your edits.','开始新的对比会替换当前改稿。需要保留时请先下载。继续吗？'))) return;
      session={base,draft:base.text,scored:null,review:null};
      aiOpen=false;
    }
    source={...base,note:''};
    editing=false;cv.result=null;
    render();focus('cvReport');
  }
  async function upload(file) {
    if(!file || !source || cv.busy)return;
    const task=reading={};
    const note=document.getElementById('cvImportNote');
    document.getElementById('cvScore').disabled=true;
    note.textContent=t('Reading your file…','正在读取文件…');
    try{
      const text=(await readCvFile(file)).trim();
      if(task!==reading)return;
      if(!valid(text))throw Error('short');
      source.text=text;
      source.note=t('Check the extracted text before scoring. Up to 6 PDF pages and 20,000 characters are read.','请先核对提取的文字，最多读取 PDF 前 6 页及 20,000 字符。');
    }catch(e){
      if(task!==reading)return;
      source.note=e.message==='size'?t('Choose a file under 10 MB.','请上传小于 10 MB 的文件。'):t('Couldn’t read a full CV. Paste at least 200 characters instead.','无法读取完整简历，请直接粘贴至少 200 字符的正文。');
    }
    reading=null;
    if(route().path==='cv') { render(); focus('cvText'); }
  }
  async function rewrite(){
    if(!session||editing||cv.busy||!cvCanRun()||restricted())return;
    const original=session.base;
    if(session.draft.trim()!==original.text && !confirm(t('Replace your draft with a new AI version of the original? This uses one credit.','将根据原简历重新生成并替换当前改稿，使用一次额度。继续吗？')))return;
    const epoch=accountEpoch, current=session;
    const active=()=>epoch===accountEpoch&&session===current;
    const mode=cv.mode;
    cv.busy=true;aiOpen=true;render();
    let success=false;
    try{
      const {data:res,error}=await sb.functions.invoke('cv-review',{body:{cv:original.text,target:original.role,ad:original.advert,lang,mode}});
      if(!active())return;
      if(error||!res?.ok){
        const code=error?await functionError(error):res?.error;
        if(active())tell(CV_ERRORS[code]||t('Couldn’t generate the rewrite. Your draft is unchanged.','生成失败，已保留当前改稿。'));
        return;
      }
      const entry={id:res.id,target:res.target,result:res.result,created_at:res.created_at};
      cv.history=[entry,...(cv.history||[]).filter(h=>h.id!==entry.id)];
      const text=res.result?.rewritten_cv;
      if(typeof text!=='string'||!valid(text)){
        tell(t('The rewrite could not be compared. Check your review history. Your draft is unchanged.','改稿长度不适合对比，已保留草稿。请查看历史记录。'));return;
      }
      current.review=entry;
      current.scored=current.draft=text.trim();
      aiOpen=false;success=true;
    }catch{
      if(active())tell(t('Couldn’t reach the review service. Your draft is unchanged.','暂时无法连接修改服务，已保留当前改稿。'));
    }finally{
      if(active()){
        cv.busy=false;
        cv.allow=null;
        if(route().path==='cv'){
          render();
          focus(success?'cvReport':'cvEditor');
        }
      }
    }
  }
  function updateDraft(value) {
    const stale=changed();
    const dirty=needsScore();
    session.draft=value;
    if(dirty!==needsScore())document.getElementById('cvEditTip').innerHTML=suggestion();
    if(stale!==changed()){
      document.getElementById('cvReport').innerHTML=report();
      const steps=document.querySelectorAll('.cv-flow-head li');
      steps.forEach((li,i)=> i===(changed()?1:2)?li.setAttribute('aria-current','step'):li.removeAttribute('aria-current'));
    }
    const note=document.getElementById('cvDraftNote'), message=editNote();
    if(note.textContent!==message)note.textContent=message;
  }
  document.addEventListener('input',e=>{
    if(!e.target.closest('.cv-page'))return;
    if(e.target.id==='cvDraft'){if(session&&!cv.busy)updateDraft(e.target.value);return;}
    const key={cvText:'text',cvTarget:'role',cvAd:'advert'}[e.target.id];
    if(key&&source){
      source[key]=e.target.value;
      document.getElementById('cvLocalError').textContent='';
      if(key==='text' && reading){
        reading=null;document.getElementById('cvScore').disabled=false;
        document.getElementById('cvImportNote').textContent=source.note='';
      }
    }
  });
  document.addEventListener('toggle',e=>{
    if(e.target.id==='cvAI'&&e.target.isConnected)aiOpen=e.target.open;
  },true);
  document.addEventListener('change',e=>{
    if(e.target.id==='cvImport')upload(e.target.files?.[0]);
    if(e.target.name==='mode'&&e.target.closest('#cvAI')){
      cv.mode=e.target.value==='fast'?'fast':'deep';
      refreshCvParts();
    }
  });
  document.addEventListener('click',async e=>{
    const action=e.target.closest('[data-cv-flow]')?.dataset.cvFlow;
    if(!action||cv.busy||route().path!=='cv')return;
    switch(action){
      case 'upload': document.getElementById('cvImport').click();return;
      case 'source': editing=true;render();focus('cvForm');return;
      case 'cancel': reading=null;source={...session.base};editing=false;render();focus('cvReport');return;
      case 'editor': focus('cvEditor');return;
      case 'locate': {
        const area=document.getElementById('cvDraft');
        const target=HTCvScore.editFocus(area.value,lang);
        if(!target)return;
        focus('cvDraft');
        area.setSelectionRange(target.start,target.end);
        return;
      }
      case 'rewrite': return rewrite();
      case 'rescore':
        if(!valid(session.draft)){tell(editNote());focus('cvDraft');return;}
        session.scored=session.draft.trim();render();focus('cvReport');return;
      case 'download':if(session.draft.trim())cvDownloadWord(session.draft);return;
      case 'copy':
        try{await navigator.clipboard.writeText(cvPlainText(session.draft));tell(t('Copied.','已复制。'));}
        catch{tell(t('Select the draft and copy it manually.','请选中改稿手动复制。'));}return;
      case 'clear':
        if((session||source.text||source.advert||source.role)&&!confirm(t('Clear this CV and draft from this page? Saved reviews will stay in your account.','清空本页的简历及改稿？账号内的历史记录会保留。')))return;
        reset();source={text:'',role:'',advert:'',note:''};cv.result=null;render();focus('cvForm');return;
    }
  });
  return {page,reset,scoreSource,
    forget(id){if(session?.review?.id===id){session.review=null;}},
    original(){return session&&!editing?session.base:source;}
  };
})();
