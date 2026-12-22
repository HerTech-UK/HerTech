// One in-memory notebook per CV and role. Nothing here is added to a CV by default.
window.HTPlanNotes=(()=>{
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const blank=(kind='project')=>({kind,project:'',action:'',outcome:'',url:'',style:'action',confirm:false});
  const note=s=>s.note||(s.note={edit:blank(),saved:[]});
  const label=kind=>HTOpportunityPlan.label(kind);
  const touched=d=>[d.project,d.action,d.outcome,d.url].some(v=>v.trim());
  function advice(d){
    if(d.project.length>100||d.action.length>500||d.outcome.length>360)
      return t('Shorten your entry. Title '+d.project.length+'/100, action '+d.action.length+'/500, result '+d.outcome.length+'/360.',
        '请精简超长的内容。标题 '+d.project.length+'/100，个人贡献 '+d.action.length+'/500，成果 '+d.outcome.length+'/360。');
    if(d.url.trim()&&!/^https?:\/\/[^\s]+$/i.test(d.url.trim()))
      return t('Use a complete public link, or leave it empty.','请填写完整的公开链接，或留空。');
    return t('Check the link and completed facts. Finish or clear the current entry before inserting.','请核对链接和已完成的事实。填完或清空当前条目后才能写入。');
  }
  const button=(op,text,style='',attrs='')=>`<button type="button" data-road="${op}" class="rp-button ${style}" ${attrs}>${text}</button>`;
  const line=d=>HTEvidence.preview({...d,lang});
  const opts=(options,chosen)=>options.map(([key,name])=>`<option value="${key}" ${key===chosen?'selected':''}>${esc(name)}</option>`).join('');
  const prompt=kind=>({
    competition:t('Name the challenge and your submission. Only include a placing confirmed by the organiser.','写明赛题和提交物。名次以主办方公布的结果为准。'),
    open:t('Describe the change you made. Distinguish an open pull request from a merged one.','写清修改内容，区分已提交和已合并的贡献。'),
    volunteer:t('Describe your role and deliverable without naming beneficiaries.','写明自己的职责和交付物，隐去服务对象的个人信息。'),
    certificate:t('Name the credential and issuer. Only list credentials already awarded.','注明证书及颁发方，只填写已经取得的证书。'),
    community:t('Explain your contribution to the event and what participants could use afterwards.','说明你在活动中的贡献和留给参与者的成果。'),
    research:t('Explain your method and finding. State the actual publication status.','说明研究方法、发现与真实发表状态。'),
    work:t('Include role, organisation and dates. Separate your contribution from the team result.','注明岗位、机构和日期，区分个人贡献与团队成果。'),
    portfolio:t('Name the piece and explain one design decision and how you tested it.','写明作品、你做的一次设计决策和验证方法。'),
    skill:t('Use an example you can demonstrate in an interview.','通过一项面试时能够演示的成果说明你如何运用了技能。')
  })[kind]||t('Describe the part you built and how you checked it.','写清你亲自完成的部分，以及如何验证它。');
  function linked(s,d){
    // A project entered for a specific skill must substantiate it. A separate
    // qualification or competition may be relevant to the role as a whole.
    return !['project','skill'].includes(d.kind)||s.key.startsWith('@')||
      window.HTDirections.evidenceLine(s.key.split(' / ')[0],d.action);
  }
  function render(s){
    const n=note(s),d=n.edit,projects=window.HTPath?.projects?.()||[],value=line(d);
    const selected=n.saved.filter(r=>r.picked).length;
    const include=!selected||d.include!==false;
    const ready=value&&include||((!include||!touched(d))&&selected);
    return `<section class="rp-proof">
      <h3>${esc(s.reviewQuestion||t('Choose what goes on your CV','选择写进简历的内容'))}</h3>
      <p>${t('Use completed work only. Your shortlist stays in this tab for this CV and role.','只填写已完成的经历。备选内容仅在当前页面、这份简历和岗位下保留。')}</p>
      ${n.saved.length?`<div class="rp-shelf"><b>${t('Shortlist','备选经历')}</b>
        ${n.saved.map((r,i)=>`<div><label class="rp-confirm"><input type="checkbox" data-rp-pick="${i}" ${r.picked?'checked':''}>
        <span><b>${label(r.kind)}</b><span class="rp-line">${esc(r.line)}</span></span></label>
        ${button('delete-note',t('Remove','移除'),'link','data-note-index="'+i+'"')}</div>`).join('')}</div>`:''}
      <label>${t('Experience type','经历类型')}<select data-rp-field="kind">${opts(HTOpportunityPlan.kinds.map(k=>[k,label(k)]),d.kind)}</select></label>
      <small>${prompt(d.kind)}</small>
      ${projects.length?`<label>${t('Use a journal entry','从项目记录选取')}<select data-rp-field="journal"><option value="">${t('Choose a project','选择项目')}</option>${projects.map((p,i)=>`<option value="${i}">${esc(p.split('\n')[0].slice(0,65))}</option>`).join('')}</select></label>`:''}
      <label>${t('Title or name','名称或标题')}<input data-rp-field="project" maxlength="100" value="${esc(d.project)}"></label>
      <label>${t('What did you personally do and how?','你亲自做了什么，用了什么方法？')}<textarea data-rp-field="action" rows="2" maxlength="500">${esc(d.action)}</textarea></label>
      <div class="rp-polish">
        ${button('polish',n.pending?t('Polishing…','润色中…'):t('Polish this sentence in UK English','用 AI 润色为英式英语'),'link',n.pending?'disabled':'')}
        <small>${t('Optional · uses the daily writing allowance','可选 · 使用每日写作额度')}</small>
      </div>
      ${d.suggestion?`<div class="rp-suggestion" data-rp-ai><p>${esc(d.suggestion)}</p>
        ${button('use-polish',t('Use this wording','采用这句'))} ${button('dismiss-polish',t('Keep mine','保留原句'),'link')}</div>`:''}
      <small data-rp-status role="status">${esc(n.status||'')}</small>
      <label>${t('What did you deliver or verify?','交付了什么，有什么可核实的结果？')}<textarea data-rp-field="outcome" rows="2" maxlength="360">${esc(d.outcome)}</textarea></label>
      <label>${t('Public evidence link (optional)','公开证明链接（可选）')}<input type="url" placeholder="https://" data-rp-field="url" maxlength="500" value="${esc(d.url)}"></label>
      <label>${t('CV wording','简历表达')}<select data-rp-field="style">${opts([['action',t('Action first','突出个人贡献')],['impact',t('Outcome first','突出结果')],['plain',t('Separate bullet points','分条呈现')]],d.style)}</select></label>
      <div class="rp-preview" data-rp-preview ${value?'':'hidden'}>${esc(value)}</div>
      <label class="rp-confirm" data-rp-include ${selected&&touched(d)?'':'hidden'}><input type="checkbox" data-rp-field="include" ${include?'checked':''}>${t('Include this entry alongside the ticked items','将当前条目与勾选的备选经历一起写入')}</label>
      <div class="rp-actions">${button('keep-note',t('Shortlist only','只放入备选'),'link',value?'':'disabled')}${button('close-note',t('Return without adding','暂不写入'),'link')}</div>
      <label class="rp-confirm"><input type="checkbox" data-rp-field="confirm" ${d.confirm?'checked':''}>
      <span data-rp-consent>${consent(include&&value,selected)}</span></label>
      ${button('insert',t('Add to draft & re-score','加入草稿并复评'),'solid',ready&&d.confirm?'':'disabled')}
      <small role="status" data-rp-error>${!value&&d.project&&d.action&&d.outcome?advice(d):''}</small>
    </section>`;
  }
  function consent(value,count){
    const amount=(value?1:0)+count;
    return t('I confirm the facts in the preview and ticked entries ('+amount+'). Add them to my draft.',
      '我确认当前预览和已勾选的经历属实，共 '+amount+' 条，同意写入简历草稿。');
  }
  function update(s,box,field,target){
    const n=note(s),d=n.edit;
    if(field==='confirm')d.confirm=target.checked;
    else{
      if(field==='include')d.include=target.checked;
      if(['project','action','outcome','url','style','kind'].includes(field))d[field]=target.value;
      if(field==='action'){
        d.suggestion='';n.status='';
        box.querySelector('[data-rp-ai]')?.remove();
        box.querySelector('[data-rp-status]').textContent='';
      }
      d.confirm=false;
      box.querySelector('[data-rp-field=confirm]').checked=false;
    }
    const value=line(d),preview=box.querySelector('[data-rp-preview]');
    const selected=n.saved.filter(r=>r.picked).length;
    if(!selected)d.include=true;
    const include=d.include!==false;
    box.querySelector('[data-rp-include]').hidden=!(selected&&touched(d));
    box.querySelector('[data-rp-field=include]').checked=include;
    preview.hidden=!value;preview.textContent=value;
    box.querySelector('[data-rp-consent]').textContent=consent(include&&value,selected);
    box.querySelector('[data-road=keep-note]').disabled=!value;
    box.querySelector('[data-road=insert]').disabled=!(value&&include||((!include||!touched(d))&&selected))||!d.confirm;
    box.querySelector('[data-rp-error]').textContent=include&&!value&&((d.project&&d.action&&d.outcome)||(selected&&touched(d)))?
      advice(d):'';
  }
  async function polish(s,n,refresh,isCurrent){
    const d=n.edit;
    if(n.pending)return;
    if(!me||!sb)return tell(t('Sign in to use writing assistance.','登录后可使用在线润色。'));
    if(HTCareer.analyse(s.advert||'','',lang).policy.restricted)
      return tell(t('The advert restricts AI writing. Use your own wording.','该岗位限制 AI 代写，请使用自己的原句。'));
    const evidence=d.action.trim();
    const focus=s.list.find(x=>x.key===s.key);
    const advert=(focus?.excerpt||s.role||s.advert||'').trim().slice(0,900);
    if(!advert||evidence.length<6)return tell(t('Add a role and a specific completed action first.','请先提供岗位信息和一个具体的已完成行动。'));
    // The writing service can return exactly one sentence, never replace a paragraph with it.
    if(evidence.split(/(?<=[。！？!?])|\.(?=\s|$)|[\r\n]+/).filter(x=>x.trim()).length>1)
      return tell(t('Polish one sentence at a time. Keep other details in the result field.','一次只润色一句。请把其他细节保留在成果栏。'));
    if([advert,evidence].some(x=>/@|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\./i.test(x)))
      return tell(t('Remove links, emails and phone numbers first.','请先移除链接、邮箱和电话号码。'));
    if(!confirm(t('Send only these two excerpts to Anthropic for one CV bullet? Check for private details. This may use one daily writing request.',
      '确认只将以下岗位要求和个人行动交给 Anthropic 润色？请先去除隐私信息，可能使用一次每日写作额度。')+'\n\n'+advert+'\n\n'+evidence))return;
    const epoch=accountEpoch,key=s.key;
    n.pending=true;n.status='';d.suggestion='';d.confirm=false;
    refresh('[data-rp-field=action]');
    const valid=()=>isCurrent()&&epoch===accountEpoch&&n.edit===d&&d.action.trim()===evidence&&key===s.key;
    const fail=()=>t('Could not polish this sentence. Keep your wording or try again.','这句暂时无法润色。可以保留原句或稍后再试。');
    try{
      const {data,error}=await sb.functions.invoke('career-coach',{body:{task:'bullet',advert,evidence,lang:lang==='zh'?'zh':'en',consent:true}});
      if(!valid())return;
      const status=error?.context?.status;
      if(status===429||data?.error==='limit')n.status=t('Daily writing limit reached.','今日写作额度已用完。');
      else if(status===400||data?.error==='clarify')n.status=t('Describe one action you personally completed.','请写清一件由你亲自完成的事。');
      else if(status===403)n.status=t('This role restricts AI writing.','该岗位限制 AI 代写。');
      else if(error||!data?.ok||typeof data.suggestion!=='string'||!data.suggestion.trim()||data.suggestion.length>320||/[\n\r<>]/.test(data.suggestion))n.status=fail();
      else d.suggestion=data.suggestion.trim();
    }catch{if(valid())n.status=fail();}
    finally{
      n.pending=false;
      if(isCurrent()&&s.tab==='notes'){
        const box=document.querySelector('[data-rp="'+s.surface+'"] .rp-proof');
        // Keep focus and edits intact if the user moved on while we were waiting.
        if(box){
          const btn=box.querySelector('[data-road=polish]');
          btn.disabled=false;
          btn.textContent=t('Polish this sentence in UK English','用 AI 润色为英式英语');
          if(valid()){
            box.querySelector('[data-rp-status]').textContent=n.status;
            if(d.suggestion){
              const tmp=document.createElement('template');
              tmp.innerHTML=render(s);
              box.querySelector('[data-rp-status]').before(tmp.content.querySelector('[data-rp-ai]'));
            }
          }
        }
      }
    }
  }
  function open(s,kind){
    const n=note(s);
    s.reviewQuestion='';
    if(kind&&n.edit.kind!==kind){
      if(touched(n.edit)&&!confirm(t('Clear the current unsaved entry? Shortlisted items will stay.','清空当前未暂存的条目？已有备选会保留。')))return false;
      n.edit=blank(kind);n.status='';
    }
    s.tab='notes';return true;
  }
  function change(s,el,refresh){
    const n=note(s),key=el.dataset.rpField;
    if(el.hasAttribute('data-rp-pick')){
      const row=n.saved[Number(el.dataset.rpPick)];
      if(row){row.picked=el.checked;update(s,el.closest('.rp-proof'),'picked',el);}
    }else if(key==='kind'||key==='style'){
      update(s,el.closest('.rp-proof'),key,el);
      if(key==='kind')refresh('[data-rp-field=kind]');
    }else if(key==='journal'&&el.value){
      const lines=HTPath.projects()[Number(el.value)]?.split('\n');
      if(!lines||lines.length<3)return;
      if(touched(n.edit)&&!confirm(t('Replace this entry from your journal?','用项目记录替换当前内容？')))return;
      const [project,action,...rest]=lines;
      n.edit={...blank(n.edit.kind),project,action,outcome:rest.join(' ')};n.status='';
      refresh('[data-rp-field=action]');
    }
  }
  function click(s,el,refresh,isCurrent){
    if(!s.apply||s.tab!=='notes')return;
    const n=note(s),d=n.edit,op=el.dataset.road;
    const error=message=>{el.closest('.rp-proof').querySelector('[data-rp-error]').textContent=message;};
    const value=line(d);
    if(op==='polish')return polish(s,n,refresh,isCurrent);
    if(op==='use-polish'||op==='dismiss-polish'){
      if(!d.suggestion)return;
      if(op==='use-polish')d.action=d.suggestion;
      d.suggestion='';d.confirm=false;
      return refresh('[data-rp-field=action]',true);
    }
    if(op==='delete-note'){
      n.saved.splice(Number(el.dataset.noteIndex),1);d.confirm=false;
      return refresh('[data-rp-field=kind]');
    }
    if(op!=='keep-note'&&op!=='insert')return;
    const include=op==='keep-note'||!n.saved.some(r=>r.picked)||d.include!==false;
    if(include&&!value&&(op==='keep-note'||touched(d)))return;
    if(include&&value&&!linked(s,d))return error(t('Name the selected skill in the work you did, or switch focus.','请在个人贡献中说明实际用过的这项技能，或切换提升方向。'));
    if(op==='keep-note'){
      if(n.saved.length>=12)return error(t('Remove a shortlisted entry first.','备选已满 12 条，请先移除一条。'));
      if(n.saved.some(r=>r.line===value))return error(t('Already on your shortlist.','已经在备选中。'));
      n.saved.push({line:value,kind:d.kind,picked:false});
      n.edit=blank();n.status='';
      return refresh('[data-rp-pick="'+(n.saved.length-1)+'"]',true);
    }
    const entries=n.saved.filter(r=>r.picked);
    if(include&&value)entries.push({kind:d.kind,line:value});
    if(!d.confirm||!entries.length||!isCurrent())return;
    const next=HTEvidence.insert(s.text,entries);
    if(!next)return error(t('Check for duplicates or a CV longer than 20,000 characters. Nothing was added.','请检查重复内容或超过 20,000 字符的情况。本次没有写入。'));
    const key=s.key;
    s.open=false;s.tab='practice';s.key='';
    if(!s.apply(next,s.text)){
      s.key=key;s.open=true;s.tab='notes';d.confirm=false;
      refresh('[data-rp-field=confirm]');
      return tell(t('Re-score the current draft first.','请先核对当前草稿并复评。'));
    }
    n.saved=n.saved.filter(r=>!r.picked);
    n.edit=include?blank():{...d,confirm:false,include:true};n.status='';
    tell(t('Added '+entries.length+' to the draft and re-scored. The original is unchanged.','已加入 '+entries.length+' 条并复评，原稿保留。'));
  }
  return Object.freeze({render,click,open,change,update});
})();
