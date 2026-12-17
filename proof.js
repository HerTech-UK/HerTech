(() => {
  'use strict';
  if(!window.HTProof || !window.HTCareer)return;
  const t=(en,zh)=>lang==='zh'?zh:en;
  const by=id=>document.getElementById('pr-'+id);
  const action=(key,name,style='pr-link',attrs='')=>`<button type="button" class="${style}" data-pr="${key}" ${attrs}>${name}</button>`;
  const arrow='<span aria-hidden="true">→</span>';
  const lock='<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';
  const blank=()=>({ad:'',evidence:''});
  // In-memory only. Trying the example never overwrites a visitor's inputs.
  let form=blank(), run=null;
  function reset(){form=blank();run=null;}
  function fromAgent({ad='',cv=''}){
    // Only prefill the editable form. Keep complete lines and leave contact
    // information out of project matching. No upload, submission or AI request.
    const lines=cv.split(/[\r\n]+|(?<=[。！？])|(?<=\.)\s+/).map(s=>s.trim()).filter(Boolean);
    let evidence='';
    for(const line of lines){
      if(/@|https?:\/\/|www\.|\+?\d[\d ()-]{7,}\d/i.test(line))continue;
      if(evidence.length+line.length+1>6000)continue;
      evidence+=(evidence?'\n':'')+line;
    }
    if(form.ad!==ad||form.evidence!==evidence){
      if((form.ad||form.evidence)&&!confirm(t('Replace the last project match with this role and your CV excerpts?','用当前的岗位和简历摘录替换上一次的项目匹配？')))return;
      run=null;form={ad,evidence};
    }
    go('#proof');
  }
  function hero(){
    const projects=window.HTPath?.projects()||[];
    return `<section class="hc-hero hp-hero pr-hero" data-no-translate aria-labelledby="hc-title">
      <div class="hc-copy">
        <div class="hc-kicker"><i></i>${t('A community for women in UK tech','英国女性科技互助社区')}</div>
        <h1 id="hc-title">${t('Which project<br><span>fits this role?</span>','想投这个岗位，<br><span>该讲哪段经历？</span>')}</h1>
        <p>${t('Compare the job description with your own projects. Find a specific example for your CV and practise the follow-up question with a peer.','贴上招聘要求和做过的项目，找出最值得写进英文简历的一段经历，再约社区伙伴练一道面试追问。')}</p>
        <div class="hc-shortcuts"><a href="#feed">${t('Meet the community','逛社区')}</a><i></i><a href="#exchange">${t('Swap skills','互换技能')}</a><i></i><a href="#today">${t('My plan','我的成长计划')}</a></div>
      </div>
      <form id="pr-form" class="pr-form" autocomplete="off">
        <div class="pr-cap"><h2>${t('Match my experience','匹配项目经历')}</h2>${action('demo',t('Try an example','用示例试一次')+' '+arrow)}</div>
        <div class="pr-sheet">
          <label for="pr-ad"><b>1</b>${t('Job requirements','岗位要求')}</label>
          <textarea id="pr-ad" data-hc-field="pr-ad" required rows="2" maxlength="8000" spellcheck="false" placeholder="${t('Paste the job description, e.g. Use Python to clean sensor data.','粘贴招聘原文，如 Use Python to clean sensor data.')}">${esc(form.ad)}</textarea>
          <div class="pr-line"><label for="pr-evidence"><b>2</b>${t('What did you do?','你亲手做过什么？')}</label>
          ${projects.length?action('journal',t('Use journal','从项目记录导入')):''}</div>
          <textarea id="pr-evidence" data-hc-field="pr-evidence" required rows="3" maxlength="6000" spellcheck="false" placeholder="${t('One example per line. Coursework counts. Try “I used Python to remove duplicate sensor readings.”','课程项目也可以，每行一段。比如我用 Python 清理了传感器数据，删除了重复记录。')}">${esc(form.evidence)}</textarea>
          <button type="submit" class="pr-primary">${t('Find my best example','找出匹配经历')} ${arrow}</button>
        </div>
        <small>${lock}${t('Free, no sign-up. Matching runs in this tab. Omit personal details.','免费免注册 · 在本页匹配，请隐去个人信息')}</small>
      </form></section>`;
  }
  function start(sample){
    const inputs=sample?{ad:'Junior Data Analyst\nUse Python to clean sensor data. Excel is desirable. SQL is a plus.',
      evidence:t('I analysed sales data using Excel.\nI cleaned sensor data using Python and removed duplicate records.','我用 Excel 分析了销售数据。\n我用 Python 清理了传感器数据，删除了重复记录。')}:{...form};
    run={inputs,sample,index:-1,example:0,entries:new Map()};
    go('#proof-result');
  }
  function current(){
    const scan=window.HTProof.analyse({...run.inputs,locale:lang,example:run.example});
    if(run.index<0)run.index=scan.skills.indexOf(scan.focus);
    const focus=scan.skills[run.index];
    const r=!focus||focus===scan.focus ? scan : window.HTProof.analyse({...run.inputs,locale:lang,focus,example:run.example});
    const key=[run.index,r.source,r.requirement].join('\n');
    if(!run.entries.has(key))run.entries.set(key,{text:r.bullet,checked:false,answer:'',reviewed:false,suggestion:''});
    run.result=r;run.entry=run.entries.get(key);
    return r;
  }
  function refine(r,d){
    if(!me||!sb||run.sample||!r.requirement||r.requirement.length>900||r.source.length>1800)return '';
    return `<details id="pr-online"><summary>${t('Optional online editing','在线润色（可选）')}</summary>
      <p>${t('This sends only the job requirement and your original sentence shown above for AI editing by Anthropic. The output will be in UK English. Remove any personal or confidential information first. Coaching shares a limit of 6 requests per UTC day.','本次仅将上方的岗位原句和经历原句发给 Anthropic，由 AI 提供英式英文建议。请先去除个人与保密信息。与在线教练共用每日 6 次额度，按 UTC 计算。')}</p>
      ${action('online',t('Agree and send these two excerpts once','同意本次发送这两句原文'),'pr-minor')}
      <p id="pr-status" role="status"></p></details><div id="pr-option">${proposal(d)}</div>`;
  }
  function proposal(d){
    return d.suggestion?`<aside class="pr-aside"><b>${t('AI suggestion · check against the original','AI 建议 · 请逐项核对')}</b><p lang="en">${esc(d.suggestion)}</p>
      ${action('apply',t('Replace my draft','替换当前草稿'))} ${action('dismiss',t('Dismiss','忽略'))}</aside>`:'';
  }
  function review(r,d){
    if(!d.reviewed||!window.HTCoach)return '';
    const v=HTCoach.review({answer:d.answer,confirmed:r.source,question:r.question,focus:1,skills:[r.focus],locale:lang});
    return `<div class="pr-aside"><b>${t('One thing to work on','下一次可以这样说')}</b><p>${esc(v.next)}</p></div>`;
  }
  function draft(r,d){
    return `<article class="pr-card pr-draft">
      <label for="pr-text">${t('Your CV bullet','英文简历要点')}</label>
      <textarea id="pr-text" lang="en-GB" data-hc-field="pr-text" maxlength="900" rows="3" spellcheck="false" placeholder="${t('Write one sentence in your own words.','在这里写下自己的一句英文表述。')}">${esc(d.text)}</textarea>
      <p>${esc(r.prompt)}</p>${refine(r,d)}
      ${run.sample?`<div class="pr-choices">${action('own',t('Try my own role','换成我的岗位')+' '+arrow,'pr-primary')}</div>`:
      `<label class="pr-confirm"><input id="pr-check" type="checkbox" ${d.checked?'checked':''}>${t('I have checked that this describes my own work accurately.','我已核对过，这句话如实描述了我自己的贡献。')}</label>
       <div class="pr-choices">${action('copy',t('Copy sentence','复制这句话'),'pr-primary')}
       ${action('continue',t('Continue application','带入求职工作台')+' '+arrow,'pr-minor')}</div>
       <small>${t('Continuing opens a new draft with the job advert and your sentence. Your studio storage settings apply.','继续申请会将岗位原文和这句话带入新草稿，沿用工作台的保存设置。')}</small>`}</article>`;
  }
  function practice(r,d){
    return `<article class="pr-card pr-practice">
      <h2>${t('One interview follow-up','面试官可能会追问')}</h2><p class="pr-question">${esc(r.question)}</p>
      <label for="pr-answer">${t('Rehearse your answer','试着回答')}</label>
      <textarea id="pr-answer" data-hc-field="pr-answer" rows="3" maxlength="2400" spellcheck="false" placeholder="${t('Describe one action, your reason and how you checked the result.','说说你怎么做的、为什么，以及如何核对结果。')}">${esc(d.answer)}</textarea>
      ${action('review',t('Check my answer','检查回答'),'pr-minor')}<div id="pr-review" role="status">${review(r,d)}</div>
      <div class="pr-pair">${action('pair',t('Find a practice partner','找社区伙伴互练')+' '+arrow)}<small>${t('Review a general invitation first. No job, project or answer will be shared.','先预览互练邀请。不会带入岗位、项目或回答。')}</small></div>
      </article>`;
  }
  function comparison(r){
    const picked=r.alternatives.find(v=>v.id===r.selected);
    if(!picked)return '';
    const others=r.alternatives.filter(v=>v.id!==r.selected);
    const label=names=>names.map(v=>esc(v)+(r.optional.includes(v)?t(' (desirable)','（加分项）'):'')).join(' · ');
    const best=picked.matches.length>1?t('This example covers ','这段经历同时对应 '):t('This example covers ','这段经历对应 ');
    return `<div class="pr-why">${best}<strong>${label(picked.matches)}</strong></div>
      ${others.length?`<details class="pr-compare"><summary>${t('Compare other examples','对比其他经历')} (${others.length})</summary>
        ${others.map(v=>`<div><p>${esc(v.source)}</p>
          ${v.matches.length?`<small>${label(v.matches)}</small>${action('pick',t('Choose this example','改用这段')+' '+arrow,'pr-link',`data-example="${v.id}"`)}`:`<small>${t('No shared skill identified in this sentence.','这句话里暂未识别出岗位要求的技能。')}</small>`}</div>`).join('')}</details>`:''}
      ${r.missing.length?`<small>${t('No example found for ','以下技能暂未匹配到经历　')}${label(r.missing)}</small>`:''}`;
  }
  function page(path){
    if(!run||path==='proof')return `<div class="home lp hc-main">${hero()}</div>`;
    const r=current(),d=run.entry,ok=!!r.source&&!r.restricted;
    const title=r.restricted?t('Review the application rules','先核对申请规则'):ok?(run.example?t('Your chosen example','你选中的经历'):t('Lead with this example','这段经历值得先讲')):!r.focus?t('Add the skills from the advert','请补充具体的岗位要求'):t('We need a clearer example','还需要一条具体经历');
    const list=r.skills.map((skill,i)=>{
      const found=r.matched.includes(skill);
      return action('choose',(found?'✓ ':'')+esc(skill),'pr-chip',`data-index="${i}" aria-pressed="${i===run.index}"`);
    }).join('');
    return `<section class="pr-result" data-no-translate>
      <div class="pr-top">${action('own','← '+(run.sample?t('Try my role','换成我的岗位'):t('Edit inputs','修改原文')))}
      ${run.sample?`<span>${t('Example · Junior Data Analyst','示例 · 初级数据分析师')}</span>`:action('clear',t('Clear this match','清除此轮内容'))}</div>
      <h1 id="pr-title" tabindex="-1">${title}</h1>
      ${list&&!r.restricted?`<div class="pr-tabs" role="group" aria-label="${t('Select a skill','选择岗位技能')}">${list}<small>${r.matched.length?t('✓ Example found · Select a skill to review','✓ 已找到经历 · 点选技能查看依据'):t('No clear project example for these skills yet','这些技能暂时没有匹配的项目经历')}</small></div>`:''}
      <div class="pr-grid"><div>
        <article class="pr-card pr-sources">
          ${r.requirement?`<h2>${t('Job requirement','岗位原句')}</h2><p dir="auto">${esc(r.requirement)}</p>`:''}
          ${r.source?`<h2>${t('Your own evidence','对应的项目经历')}</h2><p dir="auto">${esc(r.source)}</p>`:''}
          ${ok?comparison(r):''}
          ${!ok?`<div class="pr-aside"><p>${esc(r.prompt)}</p>
            ${r.restricted?`<blockquote>${esc(run.inputs.ad)}</blockquote>`:''}
            ${action('own',run.sample?t('Try my own role','换成我的岗位'):t('Edit my inputs','返回补充原文'),'pr-primary')}</div>`:''}
        </article>
        ${ok?draft(r,d):''}</div>
        ${ok?practice(r,d):`<article class="pr-card"><h2>${t('Keep preparing','继续准备')}</h2>
        <p>${t('Use the library to practise a skill or arrange a practice session.','可以从资源库找练习材料，也可以和社区成员约一次互练。')}</p>
        <div class="pr-choices"><a href="#resources">${t('Resource library','资源库')} ${arrow}</a><a href="#exchange">${t('Skill swaps','技能互换')} ${arrow}</a></div></article>`}
      </div></section>`;
  }
  async function online(btn){
    const {result:r,entry:d}=run;
    if(!me||!sb||run.sample||r.restricted||!r.source||btn.disabled)return;
    const status=by('status'),owner=me.id,epoch=accountEpoch,original=d.text;
    const valid=()=>btn.isConnected && run?.entry===d && me?.id===owner && accountEpoch===epoch;
    btn.disabled=true; status.textContent=t('Preparing a suggestion…','正在准备建议…');
    try{
      const {data,error}=await sb.functions.invoke('career-coach',{body:{task:'bullet',lang:t('en','zh'),advert:r.requirement,evidence:r.source,consent:true}});
      if(!valid())return;
      if(original!==d.text)status.textContent=t('You edited the sentence. The earlier suggestion was discarded.','你已修改草稿，先前的建议已丢弃。');
      else if(error?.context?.status===429)status.textContent=t('Daily limit reached.','今天的额度已用完。');
      else if(error?.context?.status===400||data?.error==='clarify')status.textContent=t('Check for sensitive details and give a specific example of your own contribution.','请去除敏感信息，补充你具体完成的步骤。');
      else if(error||!data?.ok||typeof data.suggestion!=='string')throw Error();
      else{
        d.suggestion=data.suggestion;
        by('option').innerHTML=proposal(d);
        status.textContent=t('Review below. Your draft has not changed.','请核对下方建议，原稿已保留。');
      }
    }catch{if(valid())status.textContent=t('Online editing unavailable. Keep editing your own draft.','暂时无法在线润色，你可以继续编辑原稿。');}
    finally{if(valid())btn.disabled=false;}
  }
  function sync(){
    form={ad:by('ad').value,evidence:by('evidence').value};
    if(run&&!run.sample&&(form.ad!==run.inputs.ad||form.evidence!==run.inputs.evidence))run=null;
  }
  document.addEventListener('submit',e=>{
    if(e.target.id!=='pr-form')return;
    e.preventDefault();
    for(const el of [by('ad'),by('evidence')]){
      if(!el.value.trim()){el.focus();tell(t('Enter both a requirement and an example.','请填写岗位要求和个人经历。'));return;}
    }
    sync();start(false);
  });
  document.addEventListener('input',e=>{
    const el=e.target;
    if(el.id==='pr-ad'||el.id==='pr-evidence')sync();
    const d=run?.entry;
    if(!d)return;
    if(el.id==='pr-text'){d.text=el.value;d.checked=false;if(by('check'))by('check').checked=false;}
    if(el.id==='pr-check')d.checked=el.checked;
    if(el.id==='pr-answer'){d.answer=el.value;d.reviewed=false;by('review').textContent='';}
  });
  document.addEventListener('click',async e=>{
    const btn=e.target.closest('[data-pr]');
    if(!btn)return;
    const k=btn.dataset.pr;
    if(k==='demo'){sync();return start(true);}
    if(k==='journal'){
      const el=by('evidence'),joined=[...new Set([...el.value.split('\n'),...HTPath.projects()])].filter(Boolean).join('\n');
      if(joined.length>el.maxLength)return tell(t('Choose fewer projects and paste them here.','内容太长，请选取部分项目手动粘贴。'));
      el.value=joined;sync();el.focus();return;
    }
    if(!run)return;
    if(k==='clear'){reset();go('#proof');return;}
    if(k==='own'){go('#proof');return;}
    if(k==='choose'||k==='pick'){
      run.index=k==='pick'?-1:Number(btn.dataset.index);
      run.example=k==='pick'?Number(btn.dataset.example):0;
      render();
      document.querySelector('.pr-chip[aria-pressed="true"]')?.focus({preventScroll:true});return;
    }
    const {entry:d,result:r}=run;
    if(!d||r.restricted||!r.source)return;
    if(k==='review'){d.reviewed=true;by('review').innerHTML=review(r,d);return;}
    if(k==='pair')return window.HTConnect?.offer({
      title:t('Looking for a mock interview partner','寻找模拟面试伙伴'),
      offer:t('I can practise with you and give feedback on a project example.','我可以陪你模拟面试，给你介绍项目的方式提建议。'),
      want:t('I would like to practise explaining a project in English.','我想练习用英语介绍一段项目经历。')
    });
    if(run.sample)return;
    if(k==='online')return online(btn);
    if(k==='apply'||k==='dismiss'){
      if(k==='apply'&&d.suggestion){
        by('text').value=d.suggestion;
        by('text').dispatchEvent(new Event('input',{bubbles:true}));
      }
      d.suggestion='';by('option').innerHTML='';return;
    }
    if(k!=='copy'&&k!=='continue')return;
    if(!d.text.trim()){by('text').focus();return tell(t('Write your sentence first.','请先写下英文要点。'));}
    if(!d.checked){by('check').focus();return tell(t('Check your contribution first.','请先核对并确认自己的贡献。'));}
    if(k==='continue')return HTStudio.fromProof({ad:run.inputs.ad,evidence:d.text});
    try{await navigator.clipboard.writeText(d.text.trim());tell(t('Sentence copied.','已复制这句话。'));}
    catch{by('text')?.select();tell(t('Copy the selected text manually.','请手动复制选中的文字。'));}
  });
  window.HTProofUI=Object.freeze({hero,page,reset,fromAgent});
})();
