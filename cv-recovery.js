// Everything here runs against the current editor text. No storage, requests or model retries.
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const rubric=node?require('./cv-score.js'):root.HTCvScore;
  const edits=node?require('./cv-suggestions.js'):root.HTCvSuggestions;
  const changes=node?require('./cv-changes.js'):root.HTCvChanges;
  const escape={'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>escape[c]);
  const translate=lang=>(en,zh)=>lang==='zh'?zh:en;
  const routeAttr=surface=>surface==='cv'?'data-cv-flow':'data-ht';
  const valid=text=>typeof text==='string'&&text.trim().length>=200&&text.length<=20000;

  function entry(surface,lang){
    const t=translate(lang);
    return '<div data-recovery-entry data-no-translate><button type="button" data-open-recovery '+routeAttr(surface)+'="local-preview">'+
      '<span>'+t('Compare edits & see scores','逐句对比与评分分析')+'</span><small>'+t('Free on this device','本机免费查看')+' →</small></button><div data-local-slot></div></div>';
  }

  function feedback(text,report,lang,agent){
    const focus=rubric.editFocus(text,lang);
    const skill=report.matched.find(s=>!report.applied.includes(s));
    const weakest=report.dimensions.filter(d=>d.weight).sort((a,b)=>b.weight*(100-b.score)-a.weight*(100-a.score))[0];
    const question=typeof agent?.nextQuestion==='string'?agent.nextQuestion.trim().slice(0,220):'';
    const t=translate(lang);
    const ask=question||(skill?t('If you used '+skill+' on a project, which task was yours and how did you check the result?',
      '如果你在项目里用过 '+skill+'，请写明自己完成的任务和验证结果的方式。'):weakest?.tip);
    return {focus,ask};
  }

  function panel({surface,role,advert,lang,text,agent,unchanged=false}){
    const t=translate(lang),act=routeAttr(surface);
    if(!valid(text))return '<div data-cv-recovery tabindex="-1">'+t('Use a CV of 200–20,000 characters to see a preview.','草稿需在 200 至 20,000 字符之间才能预览。')+'</div>';
    const input={text,role,advert,lang};
    const report=rubric.evaluate(input);
    const {focus,ask}=feedback(text,report,lang,agent);
    const proposals=edits.propose(input);
    const graded=report.dimensions.filter(d=>d.weight);
    const score='<div data-recovery-score><div class="cr-line"><strong>'+t('Current score','当前稿评分')+'</strong><b>'+report.total+' <small>/ 100</small></b></div>'+
      '<div class="cr-dimensions">'+graded.map(d=>
        '<div><span>'+esc(d.label)+'</span><strong>'+d.score+'</strong></div>').join('')+'</div>'+
      '<details class="cr-factors"><summary>'+t('How this CV was scored','查看评分依据')+'</summary>'+
      graded.map(d=>'<div><strong>'+esc(d.label)+' · '+d.weight+'%</strong><div>'+esc(d.detail)+'</div></div>').join('')+'</details></div>';
    const status=unchanged?'<div data-diff-unchanged><b>'+t('Draft protected · 0 changes','质量保护 · 正文改动 0 处')+'</b>'+
      '<div>'+t('The returned text matches your submission. There is no new version to compare.','返回的正文与本次输入相同，没有新版本可对比。')+'</div></div>':'';
    const focusText=focus?text.slice(focus.start,focus.end):'';
    const help='<div class="cr-next"><strong>'+t('Evidence to add','可补充的事实')+'</strong>'+
      '<div>'+esc(ask)+'</div>'+
      (focus?'<strong class="cr-focus">'+t('One line to revisit','原稿中值得核对的一句')+'</strong><blockquote dir="auto">'+esc(focusText)+'</blockquote><div>'+esc(focus.tip)+'</div>':'')+
      '<button type="button" '+act+'="local-locate">'+(focus?t('Edit this sentence','定位到原句修改'):t('Edit my draft','编辑当前稿'))+' →</button></div>';
    function preview(proposal,i){
      const {before,after,draft,why}=proposal;
      const [a,b]=changes.highlight(before,after);
      const projected=rubric.evaluate({...input,text:draft}).total;
      const stats=report.total+' → '+projected+(projected===report.total?t(' · Level',' · 持平'):'');
      return '<div data-local-proposal><div class="cr-line"><strong>'+t('Edit ','建议 ')+(i+1)+'</strong><span>'+t('Preview ','预计 ')+stats+'</span></div>'+
        '<div class="cr-vers"><div><b>'+t('Current wording','原文')+'</b><div dir="auto" data-local-before>'+a+'</div></div>'+
        '<div><b>'+t('Suggested wording','建议改成')+'</b><div dir="auto" data-local-after>'+b+'</div></div></div>'+
        '<div data-local-why><b>'+t('Why this edit','修改说明')+'</b> '+esc(why)+'</div>'+
        '<button type="button" data-local-apply="'+i+'" '+act+'="local-apply">'+t('Apply this edit & re-score','采用这条并复评')+'</button></div>';
    }
    const list=proposals.length?'<div class="cr-intro"><strong>'+t('Line edits on this device','本机逐句建议')+'</strong>'+
      '<div>'+t('Each preview uses your current CV. Only the edit you choose goes into the draft.','以下建议仅使用现有内容。选择一条才会写入草稿，原稿保留。')+'</div></div>'+
      proposals.map(preview).join(''):'<div class="cr-intro">'+t('No wording change could be suggested safely from this draft. Check the evidence below, then edit and re-score for free.','暂时没有能安全改写的句子。请按下方提示补充真实经历，再免费复评。')+'</div>';
    return '<section data-cv-recovery tabindex="-1" data-no-translate>'+status+score+list+help+'</section>';
  }

  // Check the visible proposal against the current draft again at click time.
  function handle(button,input,editor){
    if(!button?.isConnected||!editor||editor.readOnly||editor.disabled||
       editor.value!==input.text.replace(/\r\n?/g,'\n'))return;
    const {surface,text,lang}=input;
    const action=button.getAttribute(routeAttr(surface));
    if(action==='local-preview'){
      const entry=button.closest('[data-recovery-entry]');
      const slot=entry.querySelector('[data-local-slot]');
      const existing=document.querySelector('[data-cv-changes="'+surface+'"] [data-cv-recovery]');
      if(!existing)slot.innerHTML=panel(input);
      const region=existing||slot.firstElementChild;
      region.focus({preventScroll:true});
      region.scrollIntoView({block:'start'});
    }else if(action==='local-locate'){
      const focus=rubric.editFocus(editor.value,lang);
      editor.focus({preventScroll:true});
      if(focus){
        editor.setSelectionRange(focus.start,focus.end);
        // A focused textarea scrolls its selection into view on most browsers.
        editor.blur();editor.focus({preventScroll:true});
      }
      editor.scrollIntoView({block:'center'});
    }else if(action==='local-apply'&&valid(text)){
      const row=button.closest('[data-local-proposal]');
      const pick=edits.propose(input)[Number(button.dataset.localApply)];
      const visible=el=>el.textContent.replace(/\r\n?/g,'\n');
      if(!row||!pick||!valid(pick.draft)||
         visible(row.querySelector('[data-local-before]'))!==pick.before.replace(/\r\n?/g,'\n')||
         visible(row.querySelector('[data-local-after]'))!==pick.after.replace(/\r\n?/g,'\n'))return;
      return pick.draft;
    }
  }
  const api=Object.freeze({panel,entry,handle});
  if(node)module.exports=api;
  else root.HTCvRecovery=api;
})(globalThis);
