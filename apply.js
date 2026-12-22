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
  let active=null,ready=false,ping='';
  function reset(){active=null;ready=false;ping='';}
  function bind(api){
    const ticket=Object.freeze({});
    registered.set(ticket,{api,id:nonce(),busy:false,sent:false,status:'',recording:false});
    return ticket;
  }
  function findBox(s){return document.querySelector('[data-apply-id="'+s.id+'"]');}
  function live(s){return !!s&&s===active&&s.api.current()&&!!findBox(s);}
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
      '<a download href="./hertech-apply-0.3.0.zip">'+t('Download HerTech Apply 0.3.0','下载 HerTech Apply 0.3.0')+'</a></details>';
  }
  function setup(lang){
    if(location.origin!==rules.site)return '';
    const t=tr(lang);
    probe();
    return '<div class="ha-setup"><strong>'+t('One-click apply','面试后一键投递')+'</strong>'+
      '<p>'+t('For standard Greenhouse, Lever and Ashby vacancies. Set up the desktop helper before starting.','支持 Greenhouse、Lever 和 Ashby 的标准岗位页。建议开始前先在电脑上安装助手。')+'</p>'+
      '<div data-apply-setup>'+(ready?t('Helper connected','投递助手已连接'):instructions(t,false))+'</div></div>';
  }
  function render(s){
    const d=s.api.read(),t=tr(s.lang);
    const role=html([d.role,d.company].filter(Boolean).join(' · '));
    const head='<div class="ha-head"><strong>'+t('Apply for this role','投递这个岗位')+'</strong><span>'+t('Reviewed CV','已核对简历')+'</span></div><div class="ha-role">'+role+'</div>';
    if(d.sample)return '<div class="ha-note">'+t('Practice vacancy. No application will be sent.','练习岗位，不对外投递。')+'</div>';
    if(d.submitted)return head+'<div class="ha-status">'+(s.confirmed?t('Submission confirmed by the application page.','招聘页面已确认收到申请。'):t('You marked this version as submitted.','你已将此版本标为已投递。'))+'</div>'+
      (d.member?'<a href="#jobs">'+t('My applications','我的投递')+' →</a>':'');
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
    const edit=s.locked?'<div class="ha-note">'+html(domain)+'</div>':'<details class="ha-url"'+(!url?' open':'')+'><summary>'+ (url?t('Check destination','核对投递地址')+' · '+html(domain):t('Add the employer’s application link','补充雇主申请链接'))+'</summary>'+
      '<label>'+t('Official application page','雇主官方申请页')+'<input type="url" value="'+html(d.url)+'" data-apply-url autocomplete="off" placeholder="https://…" maxlength="500"></label>'+
      button('url',t('Use this link','使用这个链接'))+'</details>';
    const auto=available&&!printable&&!s.locked;
    const details=auto?contacts(d.copy):{};
    const profile=auto?'<div class="ha-contact">'+[['firstName',t('First name','名')],['lastName',t('Last name','姓')],['email',t('Email','邮箱')],['phone',t('Phone','电话')]].map(([k,label])=>
      '<label>'+label+'<input data-ha-field="'+k+'" autocomplete="off" type="'+(k==='email'?'email':k==='phone'?'tel':'text')+'" maxlength="'+(k==='phone'?35:k==='email'?254:100)+'" value="'+html(details[k])+'"></label>').join('')+'</div>':'';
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
  function panel(ticket,lang,surface){
    const s=registered.get(ticket);
    if(!s||!s.api.current()||!['studio','interview'].includes(surface))return '';
    active=s;s.lang=lang;
    probe();
    return '<section data-no-translate tabindex="-1" data-apply-id="'+s.id+'" data-apply-panel="'+surface+'">'+render(s)+'</section>';
  }
  function update(s){
    if(!live(s))return;
    const box=findBox(s);
    box.innerHTML=render(s);
    if(s.busy||s.recording)box.querySelectorAll('button,input').forEach(el=>el.disabled=true);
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
    s.recording=true;s.locked=true;
    s.status=t('Saving your application record…','正在保存投递记录…');
    update(s);
    let ok=false;
    try{ok=await s.api.record();}catch{}
    s.recording=false;
    s.status=ok?'':s.confirmed?t('Submission confirmed, but tracking could not be updated. Do not apply again.','招聘页面已确认提交，但记录未能同步。请勿重复投递。'):
      t('The record could not be updated. Check My applications before retrying.','未能更新记录，请先核对「我的投递」。');
    update(s);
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
      s.status=t('Submission could not be verified. Check the employer’s page or email. No automatic retry.','暂时无法确认是否提交，请查看招聘页面或确认邮件。助手不会自动重投。');
    }else{
      s.sent=true;s.locked=true;
      s.status=t('Not submitted. Contact fields filled: ','尚未提交。已填写的联系栏数量为 ')+Math.min(4,Math.max(0,Number(msg.count)||0))+
        (msg.uploaded?t('. CV attached. ', '，已附简历。'):t('. Check the CV attachment. ','，请检查简历附件。'))+
        t('Finish the remaining questions or checks on the employer’s site.','请在雇主页面完成剩余问题或核验。');
    }
    update(s);
  }
  window.addEventListener('message',event=>{
    const msg=event.data;
    if(event.source!==window||event.origin!==rules.site||location.origin!==rules.site||
       !event.isTrusted||msg?.type!=='HERTECH_APPLY_REPLY')return;
    const s=active;
    if(msg.id===ping&&ping&&msg.status==='ready'&&msg.v===3){
      ready=true;ping='';
      const info=document.querySelector('#ht [data-apply-setup]');
      if(info)info.textContent=document.getElementById('ht').lang.startsWith('zh')?'投递助手已连接':'Helper connected';
      if(live(s)&&!s.busy&&rules.target(s.api.read().url))update(s);
      return;
    }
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
    const s=active;
    if(!btn||!live(s)||!findBox(s).contains(btn)||s.busy||s.recording||btn.disabled)return;
    const box=findBox(s),d=s.api.read(),action=btn.dataset.apply,t=tr(s.lang);
    if(d.sample||d.submitted)return;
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
    const value=address(input?.value);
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
      s.sent=true;s.locked=true;
      s.status=t('Finish on the employer’s page. If it did not open, use the link below.','请在雇主官网完成申请。若页面未打开，请点击下方链接。');
      update(s);return;
    }
    if(action!=='fill'||!ready||location.origin!==rules.site||!rules.target(url)||d.restricted||!event.isTrusted)return;
    const fields=Array.from(box.querySelectorAll('[data-ha-field]'));
    const profile=rules.profile(Object.fromEntries(fields.map(el=>[el.dataset.haField,el.value])));
    const invalid=fields.find(el=>(el.dataset.haField!=='phone'||el.value.trim())&&!profile[el.dataset.haField]);
    if(invalid||!profile.firstName||!profile.lastName||!profile.email){
      invalid?.focus();
      return say(s,t('Check your first name, last name and email. Phone is optional.','请核对名、姓和邮箱。电话可选。'));
    }
    let bytes;
    try{bytes=pdf.create(d.copy);}catch{return say(s,t('Use Print / Save PDF and attach the file yourself.','请打印保存 PDF 后自行上传。'));}
    s.request=nonce();s.busy=true;
    box.querySelectorAll('button,input').forEach(el=>el.disabled=true);
    say(s,t('Opening your application…','正在打开申请…'));
    s.timer=setTimeout(()=>conclude(s,{status:'timeout'}),42000);
    window.postMessage({type:'HERTECH_APPLY_V1',id:s.request,submit:true,url,profile,pdf:bytes,filename:'HerTech-CV.pdf'},rules.site);
  });
  root.HTApply=Object.freeze({bind,panel,reset,advertLink,setup});
})(globalThis);
