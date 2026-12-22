// A ticket is never serialised. It refers to one frozen CV, one job and one account in this tab.
((root)=>{
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const rules=node?require('./extension/target.js'):root.HTApplyRules;
  const pdf=node?require('./cv-pdf.js'):root.HTCvPDF;
  const html=value=>String(value??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const tr=lang=>(en,zh)=>lang==='zh'?zh:en;
  function address(input){
    const raw=String(input||'').trim();
    if(!/^https:\/\//i.test(raw)||/[\s\\\u0000-\u001f\u007f]/.test(raw)||raw.length>500)return '';
    try{
      const url=new URL(raw);
      if(url.username||url.password||url.port||url.href.length>500||
        !/^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z][\w-]+$/i.test(url.hostname)||
        /(?:^|\.)(?:localhost|local|internal|invalid|hertech\.uk)$/.test(url.hostname))return '';
      return url.href;
    }catch{return '';}
  }
  // Personal details are shown for editing before any transfer. Never infer
  // demographics, sponsorship answers or consent, or inspect interview notes.
  function contacts(cv){
    const lines=cv.trim().split(/[\r\n]+/).slice(0,7);
    const text=lines.join(' ');
    const email=text.match(/[a-z\d._%+-]+@[a-z\d.-]+\.[a-z]{2,}/i)?.[0];
    const phone=text.match(/(?:^|[^\d])((?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[ .-]?){2,4}\d{2,4})(?!\d)/)?.[1];
    const name=lines[0].trim().match(/^(\p{Lu}[\p{L}'’-]+)(?:\s+\(\p{Lu}[\p{L}'’-]+\))?\s+(\p{Lu}[\p{L}'’-]+)$/u);
    const genuine=name&&!/\b(?:curriculum|vitae|profile|developer|engineer|analyst|manager|designer|consultant|experience|student|graduate|education|summary|assistant|scientist|director|resume|skills|professional|research|technician|project|business|data|marketing|product|sales|education|leadership|creative|work|information|support|software|technical)\b/i.test(name[0]);
    return rules.profile({firstName:genuine?name[1]:'',lastName:genuine?name[2]:'',email,
      phone:phone&&phone.replace(/\D/g,'').length>=10?phone:''});
  }
  function advertLink(ad){
    const links=new Set();
    for(const raw of String(ad||'').match(/https:\/\/[^\s<>"'()，。；）]+/gi)||[]){
      const url=address(raw.replace(/[.,;:!?]+$/,''));
      if(url&&rules.target(url))links.add(url);
    }
    return links.size===1?[...links][0]:'';
  }
  if(node){module.exports={address,contacts,advertLink};return;}
  const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const registered=new WeakMap();
  let active=null,ready=false,batchReady=false,ping='',run=null;
  // Session-only guards. No CV, contact details or authorisations are persisted.
  const attempts=new Map();
  function reset(){
    stop();
    if(run)clearTimeout(run.timer);
    run=null;active=null;ready=batchReady=false;ping='';attempts.clear();
  }
  function bind(api){
    const ticket=Object.freeze({});
    registered.set(ticket,{api,id:nonce(),busy:false,sent:false,status:'',recording:false,
      bulk:!!api.bulk,excluded:new Set()});
    return ticket;
  }
  function findBox(){return active&&document.querySelector('[data-apply-id="'+active.id+'"]');}
  function live(s){return !!s&&!!active&&active.api.current()&&s.api.current()&&!!findBox()&&(s===active||active.selected===s||active.bulk);}
  function members(host){
    return host.api.list?.().map(token=>registered.get(token)).filter(s=>s?.api.current())||[host];
  }
  function selected(){return active?.selected||active;}
  function keyOf(d){return rules.jobKey(rules.target(address(d.url)));}
  function lockedElsewhere(s,d){
    const key=keyOf(d);
    if(!key)return false;
    return attempts.has(key)&&attempts.get(key)!==s.id ||
      (typeof jobs!=='undefined'&&typeof me!=='undefined'&&me?.id&&jobs.listFor===me.id&&
        Array.isArray(jobs.list)&&jobs.list.some(x=>x.status!=='saved'&&keyOf(x)===key));
  }
  function button(name,label,cls=''){
    return '<button type="button" class="ha-btn '+cls+'" data-apply="'+name+'">'+label+'</button>';
  }
  const arrow='<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 19 19 5M5 5h14v14"/></svg>';
  function probe(){
    if(ready||location.origin!==rules.site)return;
    ping=nonce();
    window.postMessage({type:'HERTECH_APPLY_PING',id:ping},rules.site);
  }
  function instructions(t,open){
    return '<details class="ha-help"'+(open?' open':'')+'><summary>'+t('Enable one-click apply · one-time installation','启用一键投递 · 只需安装一次')+'</summary>'+
      '<div>'+t('On desktop Chrome or Edge, download and extract the extension. Open Manage extensions, enable Developer mode, and choose Load unpacked. Select the extracted folder. Save your work before reloading HerTech.','电脑端 Chrome 或 Edge 下载并解压扩展。进入“管理扩展”，开启开发者模式，点“加载已解压的扩展程序”，选择解压后的文件夹。请先备份草稿再刷新 HerTech。')+'</div>'+
      '<a download href="./hertech-apply-0.4.0.zip">'+t('Download HerTech Apply 0.4.0','下载 HerTech Apply 0.4.0')+'</a></details>';
  }
  function setup(lang){
    if(location.origin!==rules.site)return '';
    const t=tr(lang);
    probe();
    return '<div class="ha-setup"><strong>'+t('One-click apply','面试后一键投递')+'</strong>'+
      '<p>'+t('For standard Greenhouse, Lever and Ashby vacancies. Set up the desktop helper before starting.','支持 Greenhouse、Lever 和 Ashby 的标准岗位页。建议开始前先在电脑上安装助手。')+'</p>'+
      '<div data-apply-setup>'+(ready?t('Helper connected','投递助手已连接'):instructions(t,false))+'</div></div>';
  }
  function contactFields(details,t){
    return '<div class="ha-contact">'+[['firstName',t('First name','名')],['lastName',t('Last name','姓')],['email',t('Email','邮箱')],['phone',t('Phone','电话')]].map(([k,label])=>
      '<label>'+label+'<input data-ha-field="'+k+'" autocomplete="off" type="'+(k==='email'?'email':k==='phone'?'tel':'text')+'" maxlength="'+(k==='phone'?35:k==='email'?254:100)+'" value="'+html(details[k])+'"></label>').join('')+'</div>';
  }
  function single(s){
    const d=s.api.read(),t=tr(s.lang);
    const role=html([d.role,d.company].filter(Boolean).join(' · '));
    const head='<div class="ha-role">'+role+'</div>'+preview(d,t);
    if(d.sample)return '<div class="ha-note">'+t('Practice vacancy. No application will be sent.','练习岗位，不对外投递。')+'</div>';
    if(d.submitted)return head+'<div class="ha-status">'+(s.confirmed?t('Submission confirmed by the application page.','招聘页面已确认收到申请。'):t('You marked this version as submitted.','你已将此版本标为已投递。'))+'</div>'+
      (d.member?'<a href="#jobs">'+t('My applications','我的投递')+' →</a>':'');
    if(d.incomplete)return head+'<div class="ha-note">'+t('Review and complete this CV first.','请先核对并补全这份简历。')+'</div>';
    if(!s.sent&&lockedElsewhere(s,d))return head+'<div class="ha-note">'+t('Already submitted or attempted. Check the application record first.','此岗位已投递或已尝试过，请先核对记录。')+'</div>';
    const url=address(d.url),target=url&&rules.target(url);
    const domain=url?new URL(url).hostname:'';
    const support=!s.locked&&!target&&!d.restricted?'<div class="ha-note">'+t(
      'One-click apply supports standard Greenhouse, Lever and Ashby vacancy links. Other applications open on the employer’s site.',
      '一键投递支持 Greenhouse、Lever 和 Ashby 的标准岗位链接。其他链接需在雇主官网提交。')+'</div>':'';
    const available=target&&!d.restricted&&ready;
    let printable=false;
    try{pdf.create(d.copy);}catch{printable=true;}
    const materials='<div class="ha-row">'+button('pdf',printable?t('Print / Save PDF','打印 / 存为 PDF'):t('Download CV · PDF','下载简历 · PDF'),'ha-link')+
      (d.letter?button('letter',t('Copy cover letter','复制求职信'),'ha-link'):'')+
      (d.answer?button('answer',t('Copy application answer','复制申请题回答'),'ha-link'):'')+'</div>';
    const edit=s.locked||!s.api.link?'<div class="ha-note">'+html(domain||t('No application link. Edit the saved job first.','缺少申请链接，请先编辑待投岗位。'))+'</div>':'<details class="ha-url"'+(!url?' open':'')+'><summary>'+ (url?t('Check destination','核对投递地址')+' · '+html(domain):t('Add the employer’s application link','补充雇主申请链接'))+'</summary>'+
      '<label>'+t('Official application page','雇主官方申请页')+'<input type="url" value="'+html(d.url)+'" data-apply-url autocomplete="off" placeholder="https://…" maxlength="500"></label>'+
      button('url',t('Use this link','使用这个链接'))+'</details>';
    const auto=available&&!printable&&!s.locked;
    const profile=auto?contactFields(s.profile||contacts(d.copy),t):'';
    const upload=auto?'<div class="ha-note">'+t('Check the details. Clicking will fill the form and upload your CV to ','请核对网址和联系方式。点击即授权助手填写联系栏、上传简历并尝试提交一次，目标为 ')+
      '<strong>'+html(domain+' / '+target.company+' / '+target.job)+'</strong>'+t('. This authorises one submission to this vacancy. The employer may save the form before submission.','。雇主可能提前保存信息。遇到必答题、验证码或声明会暂停。')+'</div>':'';
    const fallback=!auto&&url&&!s.locked?'<div class="ha-note">'+(printable?
      t('Some characters need system fonts. Save the CV as a PDF, then attach it on the employer’s page.','部分文字需要系统字体，请先打印为 PDF，再到雇主页面上传。'):
      t('Attach the downloaded CV, check the details and submit on the employer’s site.','请在雇主官网上传下载的简历，核对后提交。'))+'</div>':'';
    const aids=!s.locked&&target&&!ready&&!d.restricted&&!printable?instructions(t,true):'';
    const manual=button('manual',(printable?t('Open application','打开申请页'):t('Download CV & open application','下载简历并打开申请页'))+arrow,auto||aids?'ha-link':'ha-main');
    const launch=url&&!s.locked?'<div class="ha-row">'+(auto?button('fill',t('Apply in one click','一键投递')+arrow,'ha-main'):'')+manual+'</div>':'';
    const record=s.confirmed?button('sync',t('Retry saving record only','仅重试保存记录')):s.sent?button('record',d.member?t('I submitted · update My applications','我已提交，更新我的投递'):t('I submitted · mark this version','我已提交，标记此版本'),'ha-record'):'';
    const repeat=url&&s.sent?'<a href="'+html(url)+'" rel="noopener noreferrer" target="_blank">'+t('Open employer page','打开雇主页面')+' ↗</a>':'';
    return head+edit+support+aids+profile+upload+launch+fallback+
      '<div class="ha-status" role="status">'+html(s.status)+'</div><div class="ha-row" data-ha-confirm>'+record+repeat+'</div>'+
      materials+'<div class="ha-foot">'+t('Your interview answers, notes and video stay out of the application.','投递材料不含面试回答、复盘或视频。')+'</div>';
  }
  function preview(d,t){
    if(!d.copy)return '';
    const label=d.cvLabel||t('Reviewed CV','已核对简历');
    return '<details class="ha-preview"><summary>'+html(label)+' · '+t('Preview','预览')+'</summary><pre>'+html(d.copy)+'</pre></details>';
  }
  function rows(host){
    const destinations=new Set(),items=members(host).map(s=>({s,d:s.api.read()}));
    const submitted=new Set(items.filter(x=>x.d.submitted).map(x=>keyOf(x.d)));
    return items.map(({s,d})=>{
      const url=address(d.url),target=rules.target(url),key=rules.jobKey(target);
      let reason=d.submitted?'submitted':s.phase||(
        d.sample||d.restricted?'restricted':d.incomplete||!d.copy||!d.role.trim()||!d.company.trim()?'incomplete':
        !key?'unsupported':submitted.has(key)||lockedElsewhere(s,d)||destinations.has(key)?'duplicate':'');
      if(!reason){
        if(s.checkedCopy!==d.copy){
          s.checkedCopy=d.copy;
          try{s.pdfOk=pdf.create(d.copy).length<=rules.limit;}catch{s.pdfOk=false;}
        }
        if(!s.pdfOk)reason='pdf';
        else destinations.add(key);
      }
      return {s,d,url,target,key,reason,chosen:!reason&&!host.excluded.has(s.id)};
    });
  }
  function render(host){
    const t=tr(host.lang),group=members(host);
    if(host.api.read().sample)return single(host);
    if(!group.includes(host.selected))host.selected=host;
    const s=host.selected;
    s.lang=host.lang;
    const locked=!!run||group.some(x=>x.busy||x.recording);
    const tab=(name,label,pressed)=>'<button type="button" data-apply="'+name+'" aria-pressed="'+pressed+'"'+(locked?' disabled':'')+'>'+label+'</button>';
    const heading='<div class="ha-head"><strong>'+t('Send applications','投递申请')+'</strong><span>'+
      (batchReady?t('Helper connected','助手已连接'):ready?t('Single apply connected','单份投递已连接'):t('Desktop helper required','自动投递需电脑扩展'))+'</span></div>'+
      '<div class="ha-modes" role="group" aria-label="'+t('How to apply','投递方式')+'">'+
      tab('individual',t('One at a time','逐个投递'),!host.bulk)+tab('bulk',t('Apply to all','一键投递全部'),host.bulk)+'</div>';
    if(host.bulk)return heading+bulk(host,t);
    const picker=group.length>1?'<label>'+t('Choose a role','选择岗位')+
      '<select data-ha-choose '+(locked?'disabled':'')+'>'+group.map(x=>{
        const d=x.api.read();
        return '<option value="'+x.id+'"'+(s===x?' selected':'')+'>'+html([d.company,d.role].filter(Boolean).join(' · '))+
          (d.submitted?t(' · Submitted',' · 已投递'):'')+'</option>';
      }).join('')+'</select></label>':'';
    return heading+picker+single(s);
  }
  function bulk(host,t){
    const items=rows(host),eligible=items.filter(x=>!x.reason),picks=items.filter(x=>x.chosen);
    const running=run?.host===host,locked=!!run||items.some(x=>x.s.recording);
    const labels={
      submitted:t('Submitted','已投递'),saving:t('Saving receipt','正在保存回执'),sync:t('Submitted · sync needed','已提交，记录待同步'),
      unsupported:t('Use employer site','需到雇主官网投递'),restricted:t('Automation restricted','限制自动投递'),incomplete:t('Check role and CV','待核对岗位和简历'),
      duplicate:t('Duplicate or previously attempted','重复岗位或已尝试'),pdf:t('Save PDF manually','需手动保存 PDF'),
      queued:t('Queued','排队中'),opened:t('Checking form','检查表单中'),submitting:t('Awaiting receipt','等待回执'),
      partial:t('Complete on site','需补充信息'),unconfirmed:t('Check receipt first','请核对回执'),manual:t('Opened manually','已手动打开'),
      error:t('Check the application page','请检查申请页')
    };
    const line=({s,d,target,url,chosen,reason},i)=>{
      const input=!reason&&!locked?'<input type="checkbox" data-ha-pick="'+s.id+'" aria-label="'+html(d.company+' '+d.role)+'"'+(chosen?' checked':'')+'>':
        '<span class="ha-index">'+String(i+1).padStart(2,'0')+'</span>';
      const hint=target?new URL(url).hostname+' / '+target.company+' / '+target.job:url?new URL(url).hostname:'';
      const more=['sync','unconfirmed','partial','error','unsupported','manual','pdf'].includes(reason)&&!locked?
        '<button type="button" data-apply="view" data-role-id="'+s.id+'" class="ha-btn ha-link">'+t('Review','查看处理')+' →</button>':'';
      return '<div class="ha-item" data-ha-result="'+(reason||'ready')+'">'+input+
        '<div><strong>'+html([d.role,d.company].filter(Boolean).join(' · '))+'</strong><small>'+html(hint)+'</small>'+preview(d,t)+'</div>'+
        '<div class="ha-state">'+(labels[reason]||'')+more+'</div></div>';
    };
    const total=picks.length;
    const hint=host.api.savedList?t('Selected from My applications. Check each CV and destination before sending.','来自「我的投递」的勾选岗位。请核对每个岗位的简历和地址。'):
      t('Only reviewed roles in this workspace are listed. Prepare another role to add it here.','仅列出工作台中已核对的岗位。新岗位核对材料后会加入这里。');
    const main=items.filter(x=>!x.reason||host.round?.has(x.s.id));
    const rest=items.filter(x=>!main.includes(x));
    const list='<div class="ha-note">'+hint+'</div><div class="ha-list">'+main.map(line).join('')+'</div>'+
      (rest.length?'<details class="ha-excluded"'+(!main.length?' open':'')+'><summary>'+
        t('Outside this run','不参与本轮投递')+' · '+rest.length+'</summary>'+rest.map(line).join('')+'</details>':'');
    const last=items.filter(x=>host.round?.has(x.s.id));
    const finished=last.filter(x=>x.d.submitted||x.s.confirmed).length;
    const attention=last.filter(x=>x.s.sent&&!x.s.confirmed&&!x.d.submitted).length;
    const report=running?t('Processed ','已处理 ')+run.finished+' / '+run.entries.length:
      last.length?t('Last run · Submitted ','本轮已提交 ')+finished+' · '+t('To check ','待处理 ')+attention+' · '+t('Not sent ','未发送 ')+(last.length-finished-attention):
      t('Selected ','已选 ')+total+' / '+eligible.length+t(' eligible roles',' 个可投岗位');
    const summary='<div class="ha-report" role="status">'+report+'</div>';
    const log='<div class="ha-status" role="status">'+html(host.feedback||'')+'</div>';
    if(running)return '<div class="ha-head">'+summary+(run.stopping?t('Stopping after the current check…','正在停止，等待当前结果…'):
      button('stop',t('Stop applications','停止投递')) )+'</div>'+list+log;
    const upgrade=batchReady?'':(ready?'<div class="ha-note">'+t('Update the helper to 0.4.0, disable the old copy, then reload this page.','批量投递需要 0.4.0 版。请停用旧版、加载新版后刷新页面。')+'</div>':'')+instructions(t,true);
    const apply=batchReady&&total&&!locked?contactFields(host.contact||contacts(picks[0].d.copy),t)+
      '<div class="ha-note">'+t('Use these details for every selected job. One click authorises the helper to upload the CV shown for each employer and try submitting it once. Leave this tab open. Questions and consent stay with you.',
      '所选岗位共用以上联系方式。点击后，助手会按清单逐个上传对应简历并尝试提交一次。请保留本页，必答题、声明和验证码留给你处理。')+'</div>'+
      button('all',(total===eligible.length?t('Apply to all','一键投递全部'):t('Apply to selected','投递已选岗位'))+' · '+total+arrow,'ha-main'):'';
    return summary+list+upgrade+apply+log+'<div class="ha-foot">'+
      t('Only contact details and the corresponding CV are shared. No interview notes or video.','只发送联系方式和对应简历，面试回答、复盘和视频均不发送。')+'</div>';
  }
  function panel(ticket,lang,surface){
    const s=registered.get(ticket);
    if(!s||!s.api.current()||!['studio','interview','jobs'].includes(surface))return '';
    if(run&&s!==active)stop();
    active=s;s.lang=lang;
    probe();
    return '<section data-no-translate tabindex="-1" data-apply-id="'+s.id+'" data-apply-panel="'+surface+'">'+render(s)+'</section>';
  }
  function update(s){
    if(!live(s))return;
    const box=findBox(s);
    box.innerHTML=render(active);
  }
  function say(s,value){
    s.status=value;
    if(live(s)){
      const el=findBox(s).querySelector('.ha-status');
      if(el)el.textContent=value;
    }
  }
  function print(text){
    const paper=document.createElement('div');paper.id='ht-paper';paper.textContent=text;
    document.body.appendChild(paper);
    try{window.print();}finally{paper.remove();}
  }
  function saveCV(text,canPrint=true){
    let bytes;
    try{bytes=pdf.create(text);}catch{if(canPrint)print(text);return false;}
    const a=document.createElement('a');
    a.download='HerTech-CV.pdf';a.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    return true;
  }
  async function record(s){
    if(!s.api.current()||s.recording||!s.sent)return;
    const t=tr(s.lang);
    if(!s.confirmed&&!confirm(t('Have you submitted this application on the employer’s site? This only updates your record.','已在雇主官网完成提交吗？确认后只更新投递记录。')))return;
    s.recording=true;s.locked=true;s.phase='saving';
    s.status=t('Saving your application record…','正在保存投递记录…');
    update(s);
    let ok=false;
    try{ok=await s.api.record();}catch{}
    s.recording=false;
    s.phase=ok?'submitted':s.confirmed?'sync':'unconfirmed';
    s.status=ok?'':s.confirmed?t('Submission confirmed, but tracking could not be updated. Do not apply again.','招聘页面已确认提交，但记录未能同步。请勿重复投递。'):
      t('The record could not be updated. Check My applications before retrying.','未能更新记录，请先核对「我的投递」。');
    if(active&&members(active).includes(s))update(active);
  }
  function conclude(s,msg){
    if(!s.busy||!s.api.current())return;
    const t=tr(s.lang);
    clearTimeout(s.timer);s.request=null;s.busy=false;
    if(msg.status==='submitted'){
      s.sent=true;s.confirmed=true;s.locked=true;
      void record(s);return;
    }
    if(msg.status==='unconfirmed'||msg.duplicate||s.submitting||msg.status==='timeout'||msg.status==='error'){
      s.sent=true;s.locked=true;
      s.phase='unconfirmed';
      s.status=t('Submission could not be verified. Check the employer’s page or email. No automatic retry.','暂时无法确认是否提交，请查看招聘页面或确认邮件。助手不会自动重投。');
    }else{
      s.sent=true;s.locked=true;
      s.phase='partial';
      s.status=t('Not submitted. Contact fields filled: ','尚未提交。已填写的联系栏数量为 ')+Math.min(4,Math.max(0,Number(msg.count)||0))+
        (msg.uploaded?t('. CV attached. ', '，已附简历。'):t('. Check the CV attachment. ','，请检查简历附件。'))+
        t('Finish the remaining questions or checks on the employer’s site.','请在雇主页面完成剩余问题或核验。');
    }
    update(s);
  }
  function stop(){
    if(!run||run.stopping)return;
    run.stopping=true;
    window.postMessage({type:'HERTECH_APPLY_STOP',id:run.id},rules.site);
    update(run.host);
  }
  window.addEventListener('hashchange',stop);
  window.addEventListener('pagehide',stop);
  function finishBatch(reason){
    const {host,entries,timer,stopping}=run;
    clearTimeout(timer);
    run=null;
    const t=tr(host.lang);
    for(const {s,key} of entries){
      if(s.phase==='queued'&&reason!=='timeout'){
        s.phase='';attempts.delete(key);
      }else if(['queued','opened','submitting'].includes(s.phase)){
        s.sent=true;s.locked=true;s.phase='unconfirmed';
        s.status=t('Check the employer’s site before trying again.','请核对雇主页面，避免重复投递。');
      }
    }
    host.feedback=reason==='error'?t('The helper did not accept this list. Check the extension and start again.','助手未接收清单，请检查扩展。'):
      reason==='timeout'?t('Connection lost. Check each outstanding application.','连接中断，请逐项核对尚未确认的申请。'):
      stopping||entries.some(x=>!x.s.phase)?t('Stopped. Unstarted jobs have not been sent.','已停止。未开始的岗位没有发送。'):
      t('Finished. Check any jobs needing attention before applying again.','本轮结束。需要补充信息或核对回执的岗位可逐个查看。');
    update(host);
  }
  function armTimer(){
    clearTimeout(run.timer);
    run.timer=setTimeout(()=>{stop();finishBatch('timeout');},48000);
  }
  function batchReply(msg){
    if(!run||msg.v!==3)return;
    if(msg.id===run.id&&['done','error'].includes(msg.status))return finishBatch(msg.status);
    if(msg.batchId!==run.id)return;
    const entry=run.entries.find(x=>x.id===msg.id);
    if(!entry||entry.done)return;
    const {s}=entry;
    if(!s.api.current()){stop();return;}
    const t=tr(s.lang);
    if(msg.status==='opened'||msg.status==='submitting'){
      s.phase=msg.status;
      armTimer();update(run.host);return;
    }
    if(!['submitted','unconfirmed','error','partial','filled'].includes(msg.status))return;
    entry.done=true;run.finished++;armTimer();
    s.sent=true;s.locked=true;
    if(msg.status==='submitted'){
      s.confirmed=true;
      void record(s);
    }else{
      s.phase=msg.duplicate?'duplicate':msg.status==='filled'?'partial':msg.status;
      s.status=s.phase==='partial'?t('Not submitted. Complete the additional questions on the employer’s page.','尚未提交，请在已打开的雇主页面完成核验或补充问题。'):
        t('Check the employer’s page or email. No automatic retry.','请先核对雇主页面和邮件，不会自动重投。');
    }
    update(run.host);
  }
  function profileFrom(box,s){
    const fields=Array.from(box.querySelectorAll('[data-ha-field]'));
    const profile=rules.profile(Object.fromEntries(fields.map(el=>[el.dataset.haField,el.value])));
    const invalid=fields.find(el=>(el.dataset.haField!=='phone'||el.value.trim())&&!profile[el.dataset.haField]);
    if(invalid||!profile.firstName||!profile.lastName||!profile.email){
      invalid?.focus();
      say(s,tr(s.lang)('Check your first name, last name and email. Phone is optional.','请核对名、姓和邮箱。电话可选。'));
      return;
    }
    return profile;
  }
  function sendBatch(host,box){
    if(!host.bulk||run||!batchReady||location.origin!==rules.site)return;
    const picks=rows(host).filter(x=>x.chosen);
    const checked=Array.from(box.querySelectorAll('[data-ha-pick]:checked'));
    if(!picks.length||picks.length>rules.batchLimit||checked.length!==picks.length||
        picks.some((x,i)=>x.s.id!==checked[i].dataset.haPick||x.s.busy||x.s.recording||x.s.sent)){
      host.feedback=tr(host.lang)('The list changed. Review it first.','清单有变化，请重新核对。');
      return update(host);
    }
    const profile=profileFrom(box,host);
    if(!profile)return;
    const entries=picks.map(({s,key})=>({id:nonce(),s,key}));
    host.round=new Set(entries.map(e=>e.s.id));
    const items=picks.map(({d,url},i)=>({id:entries[i].id,url,profile,pdf:pdf.create(d.copy),submit:true}));
    host.feedback='';
    for(const {s,key} of entries){
      s.lang=host.lang;s.phase='queued';attempts.set(key,s.id);
    }
    run={host,entries,id:nonce(),finished:0};
    armTimer();update(host);
    try{window.postMessage({type:'HERTECH_APPLY_BATCH',id:run.id,items},rules.site);}
    catch{finishBatch('error');}
  }
  document.addEventListener('input',event=>{
    const el=event.target;
    if(!el.matches('[data-ha-field]')||!findBox()?.contains(el)||run)return;
    const s=selected(),profile=Object.fromEntries(Array.from(findBox().querySelectorAll('[data-ha-field]'),e=>[e.dataset.haField,e.value]));
    if(active.bulk)active.contact=profile;
    else s.profile=profile;
  });
  document.addEventListener('change',event=>{
    const el=event.target;
    if(!findBox()?.contains(el)||!live(active)||run)return;
    if(el.matches('[data-ha-choose]')){
      active.selected=members(active).find(s=>s.id===el.value);
      update(active);
    }
    if(el.matches('[data-ha-pick]')){
      const id=el.dataset.haPick;
      if(el.checked)active.excluded.delete(id);else active.excluded.add(id);
      update(active);
      findBox()?.querySelector('[data-ha-pick="'+id+'"]')?.focus({preventScroll:true});
    }
  });
  window.addEventListener('message',event=>{
    const msg=event.data;
    if(event.source!==window||event.origin!==rules.site||location.origin!==rules.site||
       !event.isTrusted||msg?.type!=='HERTECH_APPLY_REPLY')return;
    const s=selected();
    if(msg.id===ping&&ping&&msg.status==='ready'&&msg.v===3){
      ready=true;batchReady=msg.batch===true;ping='';
      const info=document.querySelector('#ht [data-apply-setup]');
      if(info)info.textContent=document.getElementById('ht').lang.startsWith('zh')?'投递助手已连接':'Helper connected';
      if(live(s)&&!s.busy)update(s);
      return;
    }
    if(run&&(msg.id===run.id||msg.batchId===run.id))return batchReply(msg);
    if(!s?.busy||msg.id!==s.request||!s.api.current())return;
    const t=tr(s.lang);
    if(msg.status==='opened')return say(s,t('Application opened. Checking the form…','已打开申请页，正在检查表单…'));
    if(msg.status==='submitting'){
      s.submitting=true;
      return say(s,t('Waiting for confirmation from the employer…','正在等待招聘页面确认…'));
    }
    if(['error','partial','filled','submitted','unconfirmed'].includes(msg.status))conclude(s,msg);
  });
  document.addEventListener('click',async event=>{
    const btn=event.target.closest('button[data-apply]');
    const s=selected();
    if(!btn||!live(s)||!findBox(s).contains(btn)||btn.disabled)return;
    const box=findBox(s),d=s.api.read(),action=btn.dataset.apply,t=tr(s.lang);
    if(action==='stop'&&run?.host===active)return stop();
    if(run||s.busy||s.recording||d.sample)return;
    if(action==='bulk'||action==='individual'||action==='view'){
      if(action==='view')active.selected=members(active).find(x=>x.id===btn.dataset.roleId);
      active.bulk=action==='bulk';
      update(active);return;
    }
    if(action==='all'&&event.isTrusted)return sendBatch(active,box);
    if(active.bulk||d.submitted||d.incomplete)return;
    const url=address(d.url);
    if(action==='pdf')return saveCV(d.copy);
    if(['letter','answer'].includes(action)&&d[action]){
      try{await navigator.clipboard.writeText(d[action]);say(s,t('Copied.','已复制。'));}
      catch{say(s,t('Copy from your reviewed documents in the workspace.','请在工作台已核对的材料中复制。'));}
      return;
    }
    if(action==='record'||action==='sync')return record(s);
    if(s.locked)return;
    const input=box.querySelector('[data-apply-url]');
    const value=input?address(input.value):url;
    if(action==='url'){
      if(!value)return say(s,t('Enter a public HTTPS job link.','请填写公开的 HTTPS 岗位网址。'));
      const original=rules.target(url),next=rules.target(value);
      if(original&&next&&(next.provider!==original.provider||next.company!==original.company||next.job!==original.job)){
        return say(s,t('This link points to a different vacancy. Update the role in the workspace first.','这个链接指向另一个岗位，请先返回工作台修改目标岗位。'));
      }
      s.api.link(value);s.sent=false;s.status='';update(s);return;
    }
    if(!url||value!==url)return say(s,t('Check and save the new application link first.','请先核对并保存新的投递链接。'));
    if(action==='manual'){
      const a=document.createElement('a');
      a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.click();
      saveCV(d.copy,false);
      s.sent=true;s.locked=true;s.phase='manual';
      if(keyOf(d))attempts.set(keyOf(d),s.id);
      s.status=t('Finish on the employer’s page. If it did not open, use the link below.','请在雇主官网完成申请。若页面未打开，请点击下方链接。');
      update(s);return;
    }
    if(action!=='fill'||!ready||location.origin!==rules.site||!rules.target(url)||d.restricted||!event.isTrusted||lockedElsewhere(s,d))return;
    const profile=profileFrom(box,s);
    if(!profile)return;
    let bytes;
    try{bytes=pdf.create(d.copy);}catch{return say(s,t('Use Print / Save PDF and attach the file yourself.','请打印保存 PDF 后自行上传。'));}
    s.request=nonce();s.busy=true;attempts.set(keyOf(d),s.id);
    box.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
    say(s,t('Opening your application…','正在打开申请…'));
    s.timer=setTimeout(()=>conclude(s,{status:'timeout'}),42000);
    window.postMessage({type:'HERTECH_APPLY_V1',id:s.request,submit:true,url,profile,pdf:bytes,filename:'HerTech-CV.pdf'},rules.site);
  });
  root.HTApply=Object.freeze({bind,panel,reset,advertLink,setup,running:()=>!!run||!!selected()?.busy||
    !!(active&&active.api.current()&&members(active).some(s=>s.recording))});
})(globalThis);
