(() => {
  'use strict';
  // The studio keeps private working copies in memory. No tracking pixels, URL
  // parameters, account changes or uploads are required for the local workflow.
  const tr = (en, zh) => lang === 'zh' ? zh : en;
  const drawings = {
    arrow:'M4 12h16m-7-7 7 7-7 7', back:'M20 12H4m7 7-7-7 7-7',
    diagonal:'M5 19 19 5M6 5h13v13',
    paste:'M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8M8 16h6',
    check:'m4 12 5 5L20 6', cv:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h5',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
    people:'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4q7 4 0 8m1 2q5 1 5 7',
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
    mode:'fast', approved:false, frozen:null
  });
  let d=newDraft(), step=0, hero='', busy=false, version=0, active='copy', owner='', savedDrafts=[];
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
    d=newDraft(); step=0; hero=''; active='copy'; busy=false; version++;
    savedDrafts=[]; owner='';
  }
  function analyse() {
    const result=HTCareer.analyse(d.ad, d.confirmed, lang);
    if(step===3&&d.frozen) {
      const practice=HTCareer.analyse(d.ad, d.frozen.copy, lang);
      const first=practice.skills.find(s=>s.matched);
      if(first) {
        const source=HTCareer.evidenceLine(first.name,d.frozen.copy);
        if(source)practice.questions[0]=tr(
          `Your CV says “${source}”. Which part was your own work and how did you check the result?`,
          `你的简历写道「${source}」。其中哪一步由你独立完成？你如何核查结果？`
        );
      }
      result.questions=practice.questions;
    }
    return result;
  }
  function landing() {
    const tools=[
      ['lens','studio',tr('Check a job advert','分析职位'),tr('Find the skills and sponsorship terms that matter.','找出所需技能，核对担保原文。')],
      ['cv','cv',tr('Tailor your CV','AI 简历定制'),tr('Adapt your experience to a UK role with AI.','用真实经历定制英式简历。')],
      ['bag','jobs',tr('Track applications','管理投递'),tr('Keep deadlines, versions and next steps together.','保存职位、更新状态、跟进进展。')],
      ['people','community',tr('Meet the community','女性科技社区'),tr('Ask a question, share advice or find an event.','提问互助、分享经验、参加活动。')]
    ];
    return `<div class="ht-home">
      <section class="ht-hero">
        <div class="ht-pitch">
          <div class="ht-kicker"><i></i>${tr('For women in UK tech','面向在英国求职的科技女性')}</div>
          <h1>${tr('One profile.<br><em>Every application.</em>','一份经历，<br><em>用好每次申请。</em>')}</h1>
          <p>${tr('Check a UK job advert, tailor your CV with AI and practise for interviews. Start with the role you want.','从一份英国职位描述开始，核对岗位要求，用 AI 定制英文简历，再根据已核对的版本练习面试。')}</p>
          <div class="ht-compose">
            <label for="ht-home-ad">${icon('paste',17)}${tr('Job description','职位描述')}</label>
            <textarea id="ht-home-ad" data-hv="hero" rows="3" maxlength="8000" placeholder="${tr('Paste a job description here…','在这里粘贴招聘要求…')}">${esc(hero)}</textarea>
            <div class="ht-row ht-spread">
              ${button('example',icon('spark',17)+tr('Try an example','试试示例岗位'),'ht-text')}
              ${primary('begin',tr('Analyse role','分析职位'))}
            </div>
          </div>
          <div class="ht-hint">${icon('lock',15)} ${tr('Free role check. No account needed.','免费分析职位，无需注册。')}</div>
        </div>
        <div class="ht-visual" aria-hidden="true">
          <img width="540" height="470" src="./studio-hero.svg" alt="" fetchpriority="high">
          <div class="ht-float"><div class="ht-badge">${icon('bag',22)}</div><div><b>${tr('Data analyst','数据分析师')}</b><small>London  ·  ${tr('Hybrid','混合办公')}</small></div><span>${icon('check',15)}</span></div>
        </div>
      </section>
      <section class="ht-tools"><h2>${tr('Explore HerTech','探索 HerTech')}</h2>
        <div>${tools.map(([g,href,title,sub])=>`<a href="#${href}"><span class="ht-badge">${icon(g,23)}</span>${icon('diagonal',17)}<h3>${title}</h3><p>${sub}</p></a>`).join('')}</div>
      </section>
      <div class="ht-community"><div><b>${tr('Bringing a new product to market?','正在验证自己的创业产品？')}</b>
      <p>${tr('Explore a user research pilot for women-led technology teams.','了解为女性创始团队设计的产品体验诊断。')}</p></div><a href="#membership">${tr('See pilot plans','查看试点方案')} ${icon('arrow')}</a></div>
    </div>`;
  }
  function jobFields() {
    return `<div class="ht-pair">${field('role',tr('Job title','岗位名称'),'Junior Data Analyst')}${field('company',tr('Company','公司'),tr('Employer name','雇主名称'),0,120)}</div>
      ${field('ad',tr('Job description','职位描述'),tr('Paste the full job advert, including any eligibility requirements.','粘贴完整招聘要求，包括工作权和签证说明。'),8,8000)}
      <details ${d.url?'open':''}><summary>${tr('Import a job link · sign in required','从岗位网址读取 · 需登录')}</summary>
        ${field('url',tr('Public job URL','公开岗位链接'),'https://…',0,500)}
        ${button('read',tr('Read link','读取链接'))}
      </details>`;
  }
  function start() {
    return `<div class="ht-grid"><section class="ht-sheet"><h2>${tr('Which role are you considering?','你在考虑哪个岗位？')}</h2>
      ${jobFields()}
      <div class="ht-row ht-spread">${button('example',tr('Use an example','使用示例'),'ht-text')}${primary('check',tr('Check requirements','查看要求'))}</div>
      </section><aside class="ht-sheet ht-tint"><div class="ht-badge">${icon('lens',25)}</div>
      <h2>${tr('Read the details first','先判断是否值得投')}</h2><p>${tr('Paste the advert to identify technical skills, wording about sponsorship and restrictions on AI. The text check runs on your device.','粘贴职位描述，查看技能要求、担保说明及 AI 使用限制。文本分析在当前浏览器中完成。')}</p>
      <a href="#visa-sponsors">${tr('Check the sponsor register','核对担保雇主名录')} ${icon('diagonal',15)}</a></aside></div>`;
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
        ${field('role',tr('Job title','岗位名称'),'Junior Data Analyst')}${field('company',tr('Company','公司'),tr('Employer name','公司名称'),0,120)}</details>`:''}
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
  function documents(r) {
    const names=docLabels();
    const contact=tr('The AI check sends the confirmed CV and advert to HerTech’s existing service and saves the review to your account. It uses one quick tailoring credit.','AI 定制会将已确认的简历和招聘信息发送至 HerTech 现有服务，保存到账号的简历历史，并使用一次快速定制额度。');
    const allow=me && cv.allowFor===me.id && cv.allow && !cv.allow.error;
    return `<div class="ht-grid"><section class="ht-sheet">
      <h2>${tr('Make this application yours','核对与修改申请材料')}</h2>
      <div class="ht-tabs">${Object.entries(names).map(([key,label])=>button('tab',label,'',`data-tab="${key}" aria-pressed="${active===key}"`)).join('')}</div>
      ${active==='copy' ? (r.policy.restricted
        ? `<p class="ht-warn">${tr('Read the employer’s rules before editing. AI tailoring is unavailable for this job.','雇主限制 AI 使用，请遵守招聘说明并自行编辑。')}</p>`
        : `<div class="ht-assist"><div class="ht-row ht-spread"><b>${icon('spark',17)} ${tr('AI tailoring','AI 定制')}</b>
        ${button('tailor',me?tr('Tailor my CV','生成定制简历'):tr('Log in to tailor','登录后定制'),'ht-dark')}</div>
        <p class="ht-small">${contact} ${allow?tr(`${cvLeft('fast')} left.`,`还剩 ${cvLeft('fast')} 次。`):''}</p></div>`)
        :`<p>${active==='answer'?tr('Prompt: How does your experience relate to the role?','示例申请题「你的经历与岗位有何关联？」'):tr('Add a specific reason for choosing this team, then check the letter against your CV.','补充选择该团队的原因，再逐句与原简历核对。')}</p>`}
      ${field(active,names[active]+' · '+(active==='copy'?(d.review?tr('AI draft · verify every change','AI 草稿 · 请核实修改'):tr('Editable source','可编辑原稿')):tr('Editable template','可编辑模板')),'',12,40000)}
      <div id="ht-verify" role="status">${verifyNumbers()}</div>
      <div class="ht-row">${button('clipboard',tr('Copy text','复制全文'))}${button('print',tr('Print / Save PDF','打印 / 保存 PDF'))}</div>
      <details open><summary>${tr('Compare with confirmed evidence','对照已确认的原文')}</summary>
      ${evidenceRows(r)}
      <details><summary>${tr('See all source text','全部原文')}</summary><p class="ht-pre">${esc(d.confirmed)}</p></details></details>
      <label class="ht-check"><input data-hv="approved" type="checkbox" ${d.approved?'checked':''}>${tr('I have verified the facts and checked the employer’s AI policy.','我已核实材料中的事实并确认符合雇主对 AI 的要求。')}</label>
      <div class="ht-row ht-spread">${button('evidence',tr('Edit sources','修改原文'),'ht-text')}${primary('freeze',tr('Save version & practise','保存版本并练习'))}</div>
      </section>${signals(r)}</div>`;
  }
  function evidenceRows(r) {
    return r.skills.filter(s=>s.matched).slice(0,8).map(s=>{
      const line=HTCareer.evidenceLine(s.name, d.confirmed);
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
  function practice(r) {
    const v=d.frozen;
    return `<div class="ht-grid"><section class="ht-sheet">
      <div class="ht-kicker">${tr('Interview practice','模拟面试')} · ${d.focus+1} / ${r.questions.length}</div>
      <h2>${esc(r.questions[d.focus])}</h2>
      <p>${tr('Describe the situation, your task, the action you took and the result. Stick to facts you can explain.','按背景、任务、行动、结果回答。只用你能解释清楚的事实。')}</p>
      ${field('practice',tr('Your answer','你的回答'),'',7,6000)}
      <div class="ht-row ht-spread">${button('previous',icon('back')+tr('Previous','上一题'),'',d.focus===0?'disabled':'')}
      ${primary('next',d.focus===r.questions.length-1?tr('Review answers','回顾回答'):tr('Next question','下一题'))}</div>
      <details id="ht-answers"><summary>${tr('Review my practice','回顾练习')}</summary>${r.questions.map((q,i)=>`<h3>${esc(q)}</h3><p class="ht-pre" data-ht-answer="${i}">${esc(v.answers[i]||tr('No answer yet','尚未回答'))}</p>`).join('')}</details>
      ${field('note',tr('What will you improve next time?','下次需要改进什么？'),'',3,2000)}
      <div class="ht-row">${button('revise',tr('Return to documents','回到材料'))}${primary('new',tr('Start another role','申请下一个岗位'))}</div>
      </section><aside class="ht-sheet ht-tint">
      <h2>${esc(d.role||tr('Application','申请材料'))}</h2>
      <p>${esc(d.company)}</p>
      <p>${tr('Your reviewed version stays in this tab. HerTech does not submit applications for you.','已核对的版本保留在当前页面。HerTech 不会代你向雇主提交申请。')}</p>
      <details open><summary>${tr('CV for this interview','本次面试使用的简历')}</summary><p class="ht-pre">${esc(v.copy)}</p></details>
      <div class="ht-row">${d.saved?`<a href="#jobs">${tr('View my applications','查看我的投递')} ${icon('arrow')}</a>`:button('save',tr('Save job to my account','保存岗位至账号'),'ht-dark')}</div>
      <p class="ht-small">${tr('Saves the job to your list as “Saved”. Download a private backup to keep edits and practice notes.','账号只记录待投岗位。手动编辑的内容和练习笔记请下载私人备份。')}</p>
      <a href="#questions">${tr('Ask the community','向社区提问')} ${icon('diagonal',15)}</a></aside></div>`;
  }
  function studio() {
    const titles=[tr('Role','岗位'),tr('Evidence','经历'),tr('Application','材料'),tr('Interview','面试')];
    const r=step?analyse():null;
    return `<div class="ht-desk">
      <div class="ht-row ht-spread"><h1>${tr('Career studio','求职工作台')}</h1>
      <div class="ht-row">
      ${savedDrafts.length?`<select id="ht-roles" aria-label="${tr('Previous roles','之前的岗位')}"><option value="">${tr('Other roles','其他岗位')} (${savedDrafts.length})</option>${savedDrafts.map((old,i)=>`<option value="${i}">${esc(old.role||old.ad.slice(0,32))} · ${esc(old.company)}</option>`).join('')}</select>`:''}
      ${step||d.ad?button('new',icon('plus',16)+tr('New role','新岗位')):''}</div></div>
      <ol class="ht-progress">${titles.map((name,i)=>`<li ${i===step?'aria-current="step"':''} class="${i<step?'done':''}"><span>${i<step?icon('check',16):i+1}</span>${name}</li>`).join('')}</ol>
      ${d.sample?`<p class="ht-demo">${tr('Example job · fictional details for practice only','示例岗位 · 内容为虚构，仅供练习')}</p>`:''}
      ${[start,profileStep,documents,practice][step](r)}
      <div class="ht-storage ht-row ht-spread">
        <span>${icon('lock',15)} ${tr('Drafts clear on reload or sign out. Backups contain private text.','刷新或退出将清空草稿。备份含个人信息，请妥善保存。')}</span>
        <div class="ht-row">${button('download',tr('Download backup','下载备份'),'ht-text')}${button('restore',tr('Open backup','打开备份'),'ht-text')}${button('clear',tr('Clear all','全部清空'),'ht-text')}<input hidden id="ht-backup" type="file" accept=".json"></div>
      </div>
    </div>`;
  }
  function mount(path) {
    const focused=document.activeElement;
    const focusKey=focused?.dataset?.hv;
    const range=focusKey && focused.selectionStart!=null ? [focused.selectionStart,focused.selectionEnd] : null;
    if (owner && owner!==me?.id) reset();
    owner=me?.id || '';
    app.innerHTML=`<div id="ht" data-no-translate lang="${lang==='zh'?'zh-CN':'en-GB'}" aria-busy="${busy}">
      ${path==='home'?landing():studio()}
      ${busy?`<div class="ht-wait" role="status">${tr('Working…','正在处理…')}</div>`:''}
    </div>`;
    if(busy) app.querySelectorAll('#ht input,#ht textarea,#ht button,#ht select').forEach(x=>x.disabled=true);
    if(range) {
      const el=app.querySelector(`[data-hv="${focusKey}"]`);
      el?.focus({preventScroll:true}); el?.setSelectionRange(...range);
    }
  }
  function redraw(top=false) {
    const p=route().path;
    if (p==='studio'||p==='home') mount(p);
    if(top && p==='studio') {
      window.scrollTo(0,0);
      const h=app.querySelector('.ht-sheet h2'); if(h){h.tabIndex=-1;h.focus({preventScroll:true});}
    }
  }
  function stash() {
    if (!d.ad&&!d.evidence&&!d.url&&!d.role&&!d.company) return true;
    if(savedDrafts.length>=9) {
      tell(tr('Ten drafts open. Back up and clear the session before adding more.','最多同时保存十份草稿，请先备份并清空。')); return false;
    }
    savedDrafts.push(d);return true;
  }
  function begin(example=false) {
    if(!stash())return;
    const evidence=d.sample||example?'':d.confirmed;
    d=newDraft(evidence);
    if(example) Object.assign(d,{ad:sampleAd,role:'Junior Data Analyst',company:'Example Studio',sample:true});
    else d.ad=hero.trim();
    hero=''; active='copy';step=d.ad && !/^https?:\/\/\S+$/i.test(d.ad)?1:0;
    if(!step && d.ad){d.url=d.ad.slice(0,500);d.ad='';}
    if(step&&!d.role)guessRole();
    if(route().path!=='studio')go('#studio'); else redraw(true);
  }
  function openSaved(id) {
    if(busy||!me||jobs.listFor!==me.id||!Array.isArray(jobs.list))return;
    const item=jobs.list.find(row=>row.id===id);
    if(!item||!stash())return;
    const cvText=jobs.profileFor===me.id?jobs.profile?.cv_text:'';
    d=Object.assign(newDraft(String(cvText||'').slice(0,20000)),{
      role:item.role||'',company:item.company||'',url:item.url||'',ad:item.ad||'',saved:true
    });
    owner=me.id;active='copy';step=d.ad?1:0;hero='';go('#studio');
  }
  function guessRole(){
    const title=d.ad.split('\n')[0].trim();
    if(!d.role&&title.length>=2&&title.length<=72&&!/[.!?。！？]$/.test(title))d.role=title;
  }
  function goStep(n){step=n;active='copy';redraw(true);}
  function templates(){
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
  function sanitise(x){
    if(!x||typeof x!=='object'||typeof x.ad!=='string')throw Error();
    const y=newDraft();
    y.jobChanged=x.jobChanged===true;
    for(const [k,limit] of Object.entries({ad:8000,company:120,role:160,url:500,evidence:20000,confirmed:20000,copy:40000,letter:40000,answer:40000,note:2000,practice:6000})){
      if(typeof x[k]==='string') y[k]=x[k].slice(0,limit);
    }
    y.sample=x.sample===true;
    if(Array.isArray(x.frozen?.answers))y.frozen={copy:y.copy,answers:[0,1,2].map(i=>String(x.frozen.answers[i]||'').slice(0,6000))};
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
        const next=sanitise(backup.current),previous=backup.others.map(sanitise);
        if(!confirm(tr('Replace all open drafts with this backup?','用备份替换本次所有草稿？')))return;
        d=next;savedDrafts=previous;active='copy';step=d.ad?1:0;
      }else{
        const str=await readCvFile(file);
        if(ticket!==version)return;
        if(!str.trim())throw Error();
        d.evidence=str.slice(0,20000);d.checked=false;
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
    if(action==='tailor'){
      if(analyse().policy.restricted)return;
      if(d.confirmed.length<200)return tell(tr('Return to your sources and add at least 200 characters.','请返回原文，补充到至少 200 个字符。'));
      if(d.role.trim().length<2)return tell(tr('Add a job title in the Role step first.','请先在岗位步骤输入职位名称。'));
      if(!confirm(tr('Replace the CV draft using one AI credit? Your confirmed text and job advert will be sent for review.','使用一次额度并替换当前简历草稿？已确认的经历和招聘原文将发送至 AI 服务。')))return;
    }
    if(action==='save'&&(!d.company.trim()||!d.role.trim()))return tell(tr('Add the company and job title in the Role step.','请先在岗位步骤补充公司与岗位。'));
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
        d.jobChanged=true;d.saved=false;
      }else if(action==='save'){
        if(d.saved)return;
        const row=await addApplication({company:d.company.trim(),role:d.role.trim(),ad:d.ad,url:d.url,source:'hertech',status:'saved',cv_review_id:d.review||null});
        if(!valid())return;
        if(!row)throw Error();
        d.saved=true;tell(tr('Job saved. No application was sent.','已保存到待投列表，尚未提交申请。'));
      }else{
        const {data,error}=await sb.rpc('cv_allowance');
        if(!valid())return;
        if(error||!data)throw Error();
        cv.allow=data;cv.allowFor=uid;
        if(!cvCanRun('fast'))return tell(tr('No quick tailoring credits available. You can continue editing here.','暂无快速定制额度，你仍可手动编辑。'));
        const response=await sb.functions.invoke('cv-review',{body:{cv:d.confirmed,target:d.role.trim(),ad:d.ad,mode:'fast',lang}});
        if(!valid())return;
        const item=response.data, text=item?.result?.rewritten_cv;
        if(response.error||!item?.ok||typeof text!=='string'||!text.trim())throw Error();
        d.copy=text.replace(/^#{1,3}\s+/gm,'').slice(0,40000);d.review=item.id||'';
        d.approved=false;cv.historyFor='';cv.allow=null;
        const next=await sb.rpc('cv_allowance');
        if(valid()&&!next.error){cv.allow=next.data;cv.allowFor=uid;}
      }
    }catch{
      if(valid())tell(tr('Could not confirm the result. Check your account before trying again. Your edits are still here.','操作结果暂未确认，请先查看账号记录。编辑内容仍保留。'));
    }finally{if(valid()){busy=false;redraw();}}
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
    switch(action) {
      case 'example': return begin(true);
      case 'begin':case 'new': return begin();
      case 'edit':return goStep(0);
      case 'check':
        if(!d.ad.trim())return tell(tr('Paste a job description first.','请先粘贴职位描述。'));
        guessRole();return goStep(1);
      case 'upload':return document.getElementById('ht-upload').click();
      case 'sample-cv': d.evidence=exampleProfile;d.checked=false;return redraw();
      case 'read':case 'save':case 'tailor':case 'profile':return remote(action);
      case 'evidence': return goStep(1);
      case 'confirm': {
        if(!d.evidence.trim()||!d.checked)return tell(tr('Add your evidence and confirm it before continuing.','请补充并确认个人经历。'));
        const changed=d.confirmed!==d.evidence.trim()||d.jobChanged;
        if(changed&&d.copy&&!confirm(tr('Sources changed. Rebuild the drafts? Download a backup first to keep previous edits.','原文有变动，重新建立草稿？如需保留旧编辑，请先下载备份。')))return;
        d.confirmed=d.evidence.trim();d.approved=false;
        if(!d.copy||changed)Object.assign(d,{copy:d.confirmed,...templates(),review:'',frozen:null,practice:'',focus:0,jobChanged:false});
        return goStep(2);
      }
      case 'tab':active=btn.dataset.tab;return redraw();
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
      case 'freeze':
        if(!d.approved||!d.copy.trim())return tell(tr('Verify the CV and tick the confirmation box.','请检查简历并勾选确认。'));
        d.frozen={copy:d.copy,letter:d.letter,answer:d.answer,answers:d.frozen?.answers||['','','']};
        d.practice=d.frozen.answers[d.focus]||'';return goStep(3);
      case 'previous':case 'next':
        if(action==='next'&&d.focus===analyse().questions.length-1){
          const details=app.querySelector('#ht-answers');details.open=true;details.scrollIntoView({block:'center'});return;
        }
        d.focus+=action==='next'?1:-1;d.practice=d.frozen.answers[d.focus]||'';return redraw();
      case 'revise':return goStep(2);
      case 'restore':return document.getElementById('ht-backup').click();
      case 'download':return saveFile();
      case 'clear':
        if(confirm(tr('Clear all local drafts? Account records will be kept.','清空全部本地草稿？账号内的记录会保留。'))){reset();redraw(true);}return;
    }
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('#ht button[data-ht]'); if(b)run(b.dataset.ht,b);
  });
  document.addEventListener('input',e=>{
    const el=e.target;if(!el.closest('#ht [data-hv]'))return;
    const k=el.dataset.hv;
    if(k==='hero'){hero=el.value;return;}
    d[k]=el.type==='checkbox'?el.checked:el.value;
    if(k==='practice'){d.frozen.answers[d.focus]=d.practice;app.querySelector(`[data-ht-answer="${d.focus}"]`).textContent=d.practice;}
    if(['ad','role','company','url'].includes(k)){d.jobChanged=true;d.saved=false;d.approved=false;}
    if(['copy','answer','letter','evidence'].includes(k)){
      const name=k==='evidence'?'checked':'approved';d[name]=false;
      if(k!=='evidence')document.getElementById('ht-verify').innerHTML=verifyNumbers();
      else d.approved=false;
      app.querySelector(`[data-hv="${name}"]`).checked=false;
    }
  });
  document.addEventListener('change',e=>{
    if(busy)return;
    if(['ht-upload','ht-backup'].includes(e.target.id))return fileChange(e.target);
    if(e.target.id==='ht-roles'&&e.target.value!==''){
      const index=Number(e.target.value), next=savedDrafts.splice(index,1)[0];
      stash();d=next;goStep(d.approved&&d.frozen?3:d.checked&&d.copy?2:d.ad?1:0);
    }
  });
  window.HTStudio=Object.freeze({mount,reset,openSaved});
})();
