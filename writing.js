// One in-memory writing session. Never fetch a whole CV or send text on navigation.
(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const slots=()=>[
    ['letter',t('Cover letter','求职信'),t('Connect a requirement to your work in a short UK cover letter.','用一两段真实经历回应岗位要求，写成简短的英式求职信。')],
    ['answer',t('Application answer','申请问答'),t('Draft a focused answer to an employer’s question.','针对招聘方的提问，用具体行动和结果组织回答。')],
    ['bullet',t('CV bullet','简历要点'),t('Turn one specific action into a concise line for your UK CV.','把一件亲手做过的事，写成一句适合英式简历的项目要点。')]
  ];
  const blank=()=>({task:'letter',role:'',company:'',advert:'',evidence:'',question:'',drafts:{},error:'',sending:false});
  let s=blank();
  const reset=()=>{s=blank();};
  const field=id=>document.getElementById('hw-'+id);
  const repaint=()=>{if(route().path==='writing')render();};
  const hasWork=()=>s.evidence.trim()||s.question.trim()||Object.values(s.drafts).some(x=>x.trim());
  function start({role='',company='',advert=''}={}){
    if(s.sending)return tell(t('A draft is still being prepared.','正在生成草稿，请稍候。'));
    if(hasWork()&&!confirm(t('Replace the current writing session and its drafts?','要用这个岗位替换当前写作内容和草稿吗？')))return;
    reset();s.role=role.slice(0,160);s.company=company.slice(0,120);s.advert=advert.slice(0,3500);
    go('#writing');
  }
  function page(){
    const bullet=s.task==='bullet', answer=s.task==='answer';
    const hint=slots().find(x=>x[0]===s.task)[2];
    const long=(name,label,placeholder,max,rows=4)=>`<label>${label}
       <textarea id="hw-${name}" name="${name}" rows="${rows}" required maxlength="${max}" placeholder="${esc(placeholder)}">${esc(s[name])}</textarea></label>`;
    const short=(name,label,max)=>`<label>${label}<input id="hw-${name}" name="${name}" maxlength="${max}" value="${esc(s[name])}"></label>`;
    const draft=s.drafts[s.task]||'';
    return `<section id="hw-page" data-no-translate>
      <div class="hw-title"><div><h1>${t('Application writing','申请写作')}</h1><p>${hint}</p></div>
        <a href="#cv">${t('Review my full CV','诊断完整简历')} →</a></div>
      <div class="hw-tabs" role="group" aria-label="${t('Document','选择文稿')}">
      ${slots().map(([key,label])=>`<button type="button" data-hw="${key}" aria-pressed="${s.task===key}" ${s.sending?'disabled':''}>${label}</button>`).join('')}</div>
      <div class="hw-grid">
       <form id="hw-form" class="hw-paper" autocomplete="off">
        <fieldset ${s.sending?'disabled':''}><legend>${t('Your source material','写作素材')}</legend>
        ${bullet?'':`<div class="hw-pair">${short('role',t('Role (optional)','岗位（选填）'),160)}${short('company',t('Company (optional)','公司（选填）'),120)}</div>`}
        ${long('advert',bullet?t('One job requirement','一条岗位要求'):t('Relevant job requirements','岗位要求摘录'),t('Paste just the relevant lines from the advert.','只粘贴这次需要回应的招聘原文。'),bullet?900:3500,3)}
        ${answer?long('question',t('Employer’s question','招聘方的提问'),t('Paste the exact question.','粘贴申请表中的问题。'),900,2):''}
        ${long('evidence',t('What you did','你做过的事'),t('Describe your own contribution, decisions and results. Only include facts you can verify.','写下你负责的部分、做过的选择和真实结果。请只填写能核实的事实。'),1800)}
        <p class="hw-note">${t('Remove personal or confidential details. Only the fields above will go to Anthropic for this request. Six coaching requests per UTC day, shared with interviews.','请移除联系方式和保密信息。仅将上面可见的素材发送给 Anthropic。每天按 UTC 计 6 次，与模拟面试等教练功能共用。')}</p>
        ${me?`<label class="hw-check"><input type="checkbox" required id="hw-consent"><span>${t('The employer allows AI assistance and I agree to send these excerpts once.','雇主允许使用 AI，我同意本次发送以上素材。')}</span></label>`:''}
        <div class="hw-controls">${me?`<button class="primary" type="submit">${s.sending?t('Writing…','正在生成…'):t('Generate English draft','生成英文草稿')}</button>`:`<button type="button" class="primary" data-action="login">${t('Log in to generate','登录后生成')}</button>`}
         <button type="button" data-hw="clear">${t('Clear','清空')}</button></div></fieldset>
        <p role="alert" id="hw-error">${esc(s.error)}</p>
       </form>
       <section class="hw-paper hw-output" aria-busy="${s.sending}">
         <div class="hw-title"><h2><label for="hw-draft">${t('Your draft','我的草稿')}</label></h2><button type="button" data-hw="copy" ${s.sending?'disabled':''}>${t('Copy','复制')}</button></div>
         <textarea id="hw-draft" lang="en-GB" rows="14" autocomplete="off" ${s.sending?'readonly':''} placeholder="${t('Write here or generate a first draft from your notes. You can edit every line before copying.','可以直接在这里写，或根据素材生成初稿。复制前可逐句修改。')}">${esc(draft)}</textarea>
         <p class="hw-note" role="status" id="hw-status">${t('Check facts and replace any bracketed prompts. Drafts stay in this tab until you refresh or sign out.','请核对事实并替换方括号中的提示。草稿只保留在当前标签页，刷新或退出后清除。')}</p>
         <a href="#interview">${t('Practise a mock interview','参加模拟面试')} →</a>
       </section>
      </div></section>`;
  }
  document.addEventListener('input',e=>{
    if(!e.target.closest('#hw-page'))return;
    const el=e.target;
    if(el.id==='hw-draft'){s.drafts[s.task]=el.value;return;}
    if(!['role','company','advert','evidence','question'].includes(el.name))return;
    s[el.name]=el.value;s.error='';field('error').textContent='';
    if(field('consent'))field('consent').checked=false;
  });
  document.addEventListener('click',async e=>{
    const action=e.target.closest('#hw-page [data-hw]')?.dataset.hw;
    if(!action||s.sending)return;
    if(action==='copy'){
      const area=field('draft');
      if(!area.value.trim()){area.focus();return;}
      try{await navigator.clipboard.writeText(area.value);if(area.isConnected)field('status').textContent=t('Copied.','已复制。');}
      catch{if(area.isConnected){area.select();field('status').textContent=t('Use your device’s copy command.','请用设备的复制功能。');}}
    }else if(action==='clear'){
      if(!hasWork()||confirm(t('Clear the source material and all three drafts?','清空素材和三份草稿吗？'))){reset();repaint();}
    }else if(slots().some(x=>x[0]===action)&&s.task!==action){
      s.task=action;s.error='';repaint();
    }
  });
  document.addEventListener('submit',async e=>{
    if(e.target.id!=='hw-form')return;
    e.preventDefault();
    if(!me||s.sending||!field('consent')?.checked)return;
    const fail=msg=>{s.error=msg;if(field('error'))field('error').textContent=msg;};
    const {task}=s;
    const input={advert:s.advert.trim(),evidence:s.evidence.trim()};
    if(task!=='bullet')Object.assign(input,{role:s.role.trim(),company:s.company.trim(),question:task==='answer'?s.question.trim():'',response:''});
    if(!input.advert||!input.evidence||(task==='answer'&&!input.question))
      return fail(t('Complete the required fields first.','请填完必填内容。'));
    if(task==='bullet'&&input.advert.length>900)
      return fail(t('Shorten the requirement to 900 characters.','请将岗位要求缩短到 900 字以内。'));
    if(Object.values(input).some(v=>/@|(?:\+?\d[\s().-]*){10,}|https?:\/\/|www\./i.test(v)))
      return fail(t('Remove links, emails and phone numbers first.','请先移除链接、邮箱和电话号码。'));
    if(HTCareer.analyse(input.advert,'',lang).policy.restricted)
      return fail(t('This employer restricts AI writing. Edit the draft yourself.','该岗位限制 AI 写作，请手动填写草稿。'));
    if((s.drafts[task]||'').trim()&&!confirm(t('Replace this draft if a new one is ready?','生成成功后替换这份草稿吗？')))return;
    const current=s,epoch=accountEpoch;
    s.sending=true;s.error='';repaint();
    let success=false;
    try{
      const {data,error}=await sb.functions.invoke('career-coach',{body:{task,...input,lang:lang==='zh'?'zh':'en',consent:true}});
      if(s!==current||epoch!==accountEpoch)return;
      const status=error?.context?.status;
      if(status===429||data?.error==='limit')return fail(t('Daily limit reached. Your draft is safe.','已达今日上限，原稿已保留。'));
      if(status===403)return fail(t('This role restricts AI assistance.','岗位限制使用 AI，请手动填写。'));
      if(status===400||data?.error==='clarify')return fail(t('Describe one specific action you completed and remove personal details.','请去掉个人信息，写清一件由你完成的事。'));
      if(status===401)return fail(t('Sign in again to continue.','请重新登录后继续。'));
      if(error||!data?.ok||typeof data.suggestion!=='string'||!data.suggestion.trim()||data.suggestion.length>5200)throw Error();
      s.drafts[task]=data.suggestion.trim();success=true;
    }catch{
      if(s===current&&epoch===accountEpoch)fail(t('Online writing is unavailable. Your notes and draft are unchanged. Please retry later.','在线写作暂不可用，素材和原稿已保留，请稍后重试。'));
    }finally{
      if(s===current&&epoch===accountEpoch){
        s.sending=false;repaint();
        if(success&&field('draft')){field('draft').focus();field('draft').scrollIntoView({block:'center'});}
      }
    }
  });
  window.HTWriting=Object.freeze({page,start,reset});
})();
