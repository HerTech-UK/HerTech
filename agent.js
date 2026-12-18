(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const $=id=>document.getElementById('ha-'+id);
  const paths={
    file:'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h4',upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
    user:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 6 0 0 1 16 0v2',
    bag:'M3 7h18v13H3zM9 7V4h6v3M3 12q9 4 18 0m-9 0v3',
    compass:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-5-4-2.6 5.4L8 16l2.6-5.4Z',
    tick:'M5 12l5 5L20 7',right:'M4 12h16m-6-6 6 6-6 6',outside:'M5 19 19 5M6 5h13v13',
    refresh:'M19 10a7.5 7.5 0 0 0-14-1l-2 3m0-6v6h6m-4 2a7.5 7.5 0 0 0 14 1l2-3m-6 0h6v6',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',star:'M6 3h12v18l-6-4-6 4z'
  };
  const ico=(id,n=18)=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[id]}"/></svg>`;
  const button=(key,label,style='ha-plain',props='')=>`<button type="button" data-ha="${key}" class="${style}" ${props}>${label}</button>`;
  const cap=(text,n)=>typeof text==='string'?text.slice(0,n):'';
  const opt=(list,value)=>list.map(([id,name])=>`<option value="${id}" ${value===id?'selected':''}>${name}</option>`).join('');
  const levels=()=>[['any',t('Any level','不限经验')],['graduate',t('Graduate or intern','应届生或实习')],['junior',t('Early career','初级岗位')],['experienced',t('Experienced','有工作经验')]];
  const permits=()=>[['unsure',t('Not sure / prefer not to say','不确定或暂不提供')],['free',t('No sponsorship needed','不需要雇主担保')],['now',t('I need sponsorship now','现在需要担保')],['later',t('I may need it later','将来可能需要担保')]];
  const permitted=(list,id)=>list.some(x=>x[0]===id)?id:list[0][0];
  const fresh=()=>({cv:'',target:'',city:'',level:'any',permit:'unsure',remember:false,auto:true});
  // Optional fictional backgrounds for exploration. No default career or fixed
  // job list. The same local analysis runs for these and for an imported CV.
  const samples=[
    ['software','Software','软件开发','I built a booking app with React, TypeScript, HTML and CSS. I added accessible navigation and wrote unit tests. I reviewed pull requests using Git.'],
    ['robotics','Robotics','机器人','I built a mobile robot using ROS 2, C++ and Python. I used an Arduino to read sensors and tested a computer vision system on a university robotics project.'],
    ['design','UX design','体验设计','I used Figma to design wireframes and a prototype for a travel app. I carried out user research and usability testing and iterated on the UX after user interviews.'],
    ['product','Product','产品管理','I led product discovery for a student marketplace. I ran user interviews, prioritised user stories, wrote a product roadmap and tested a new onboarding flow with A/B testing.'],
    ['creative','Creative technology','创意技术','I built an interactive installation using TouchDesigner and creative coding in p5.js. I combined projection mapping with live motion tracking for a gallery exhibition.'],
    ['security','Cyber security','网络安全','I worked on a university information security project. I used a SIEM to review alerts, documented an incident response process and checked network security on Linux.'],
    ['ml','Machine learning','机器学习','I trained and evaluated a machine learning model for text classification with Python, PyTorch and scikit-learn. I compared NLP models and tracked experiments in Git.'],
    ['data','Data analysis','数据分析','MSc Economics\nI used Python and SQL for time series data analysis. I cleaned survey data and removed duplicate records. I built Power BI dashboards and presented the results to my research group. I used Excel, statistics and data visualisation.'],
    ['services','Technical support','技术支持','I provided technical support for a student IT help desk. I handled service desk tickets, documented troubleshooting steps and helped users resolve Windows and Microsoft 365 issues.']
  ];
  const titleList=()=>`<datalist id="ha-titles">${HTDirections.titles.map(v=>`<option value="${esc(v)}"></option>`).join('')}</datalist>`;
  const cleanTitle=raw=>!raw||/[@<>]|https?:|\d[\d ()-]{7,}/i.test(raw)?'':
    /^(?:科技岗位|全部科技岗位|各类科技岗位|tech jobs|all tech)$/i.test(raw.trim())?'Tech jobs':HTDirections.resolveTitle(raw.trim());
  const sameTitle=(a,b)=>{
    const plain=s=>s.replace(/^(?:graduate|junior)\s+/i,'').toLowerCase();
    return plain(a)===plain(b);
  };
  const blank=()=>({profile:null,query:'',saved:[],batch:null,progress:{}});
  const key=()=> 'hertech-career-v1.'+(me?.id||'guest');
  let owner='',state=blank(),pending=null,epoch=0,controller=null,reading=false,loading=false;
  let issue='',warning='',attempt='',view='results',searchTerm='',accountDay='',importTicket=0;
  const locale=()=>lang==='zh'?'zh':'en';
  const safeURL=raw=>{
    try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<=500?u.href:'';}catch{return '';}
  };
  const dateKey=raw=>/^\d{4}-\d\d-\d\d$/.test(raw)?raw:'';
  const displayTime=iso=>{
    const d=new Date(iso);return isNaN(d)?'':new Intl.DateTimeFormat(t('en-GB','zh-CN'),{timeZone:'Europe/London',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(d);
  };
  function profile(v){
    if(!v||!cap(v.cv,20000).trim())return null;
    return {cv:cap(v.cv,20000).trim(),city:cap(v.city,60).trim(),target:cap(v.target,80).trim(),level:permitted(levels(),v.level),
      permit:permitted(permits(),v.permit),remember:v.remember===true,auto:v.auto===true};
  }
  function normalJob(v){
    if(!v||!safeURL(v.url)||!cap(v.title,160).trim()||!cap(v.ad,8000).trim())return null;
    return {title:cap(v.title,160),url:safeURL(v.url),company:cap(v.company,120),location:cap(v.location,160),
      ad:cap(v.ad,8000),posted:dateKey(v.posted),expires:dateKey(v.expires),level:['entry','senior'].includes(v.level)?v.level:'unknown',truncated:!!v.truncated||v.ad.length>8000};
  }
  const listJobs=v=>Array.isArray(v)?[...new Map(v.slice(0,40).map(normalJob).filter(Boolean).map(j=>[j.url,j])).values()]:[];
  const expired=j=>!!j.expires&&j.expires<ukDate();
  function validBatch(b){
    if(!b||!Array.isArray(b.jobs)||!dateKey(b.day)||!cap(b.query,80))return null;
    const alternatives=Array.isArray(b.alternatives)?b.alternatives.slice(0,6).map(v=>cap(v,80)).filter(cleanTitle):[];
    return {day:b.day,query:cap(b.query,80),jobs:listJobs(b.jobs),alternatives,checkedAt:cap(b.checkedAt,36),source:b.source==='reed'?'reed':'boards',partial:!!b.partial};
  }
  function stop(){
    epoch++;controller?.abort();controller=null;loading=false;
    importTicket++;reading=false;
  }
  function reset(){
    stop();owner='';state=blank();pending=null;issue='';warning='';attempt='';accountDay='';view='results';searchTerm='';
  }
  function restore(){
    if(!db.loaded&&sb&&!me)return;
    if(owner===key())return;
    reset();owner=key();
    try{
      const raw=JSON.parse(localStorage.getItem(owner)||'null');
      const p=profile(raw?.profile);
      if(!p?.remember)return;
      state={profile:p,query:cap(raw.query,80),saved:listJobs(raw.saved),batch:validBatch(raw.batch),
        progress:raw.progress?.day===ukDate()&&Array.isArray(raw.progress.done)?{day:ukDate(),done:raw.progress.done.map(v=>cap(v,620)).filter(Boolean).slice(-12)}:{}};
      searchTerm=state.query;
    }catch{warning=t('Could not restore a local profile.','无法读取本机档案。');}
  }
  function persist(){
    if(!owner||owner!==key())return;
    try{
      if(state.profile?.remember)localStorage.setItem(owner,JSON.stringify(state));
      else localStorage.removeItem(owner);
      warning='';
    }catch{warning=t('Local storage failed. Your last saved copy may remain unchanged.','本机存储操作失败，旧副本可能仍保留。');}
  }
  function home(){
    if(!db.loaded)return false;
    restore();return !!state.profile?.remember;
  }
  const visible=()=>!!$('page')&&owner===key();
  const active=()=>route().path==='agent'||(route().path==='home'&&!!state.profile?.remember);
  function onRoute(path){
    if(path==='agent-profile'&&loading){stop();attempt='';}
    if(path!=='agent'&&path!=='agent-profile'&&!(path==='home'&&state.profile?.remember)){
      if(loading){stop();attempt='';}
      if(reading)stop();
    }
  }
  function actions(){
    return `<nav class="ha-tools"><a href="#feed">${t('Ask the community','去社区交流')}</a><a href="#resources">${t('Resource library','资源库')}</a></nav>`;
  }
  function directTools(){
    return `<nav class="ha-direct" aria-label="${t('Prepare for a role','准备目标岗位')}">
      <a href="#writing">${ico('file')}${t('Application writing','申请写作')}</a>
      <a href="#interview"><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 10a7 7 0 0 0 14 0m-7 7v5m-4 0h8"/></svg>${t('Mock interview','模拟面试')}</a>
    </nav>`;
  }
  function setup(){
    if(!pending)pending={...(state.profile||fresh())};
    const p=pending;
    const later=!!state.profile;
    return `<section class="ha-intro"><div class="ha-heading"><div class="hc-kicker"><i></i>HerTech Career Agent</div>${later?'':directTools()}</div>
      <h1>${later?t('Your career profile','你的求职档案'):t('Find your next role in tech','找到适合你的<wbr><span>科技岗位</span>')}</h1>
      <p>${t('Tell us about your work or a project. Explore roles that fit your experience, check UK openings and plan your next application.','上传简历或写几句项目经历，探索适合你的方向，查看英国在招岗位，安排今天的求职计划。')}</p></section>
      <form id="ha-setup" class="ha-form" autocomplete="off">
        <section class="ha-box">
          <div class="ha-heading"><h2>${ico('file',21)}${t('Your experience','你的经历')}</h2>
          ${!later?button('example',t('Try a practice CV','体验不同岗位'),'ha-plain','aria-controls="ha-examples" aria-expanded="false"'):''}</div>
          ${!later?`<div id="ha-examples" hidden>
           <small>${t('Pick a fictional background to try. You can search any role with your own CV.','选一份虚构的经历试试。使用自己的简历时，可以搜索任意岗位。')}</small>
           <div class="ha-pills">${samples.map(([id,en,zh])=>button('sample',t(en,zh),'ha-pill',`data-sample="${id}"`)).join('')}</div></div>`:''}
          <button type="button" class="ha-drop" data-ha="upload" id="ha-drop">
            <i>${ico('upload',25)}</i><b>${t('Choose or drop your CV','选择或拖入简历')}</b>
            <span>PDF · DOCX · TXT　${t('10 MB max, first 6 PDF pages','最大 10 MB，PDF 前 6 页')}</span>
          </button>
          <input id="ha-file" type="file" hidden accept=".pdf,.docx,.txt">
          <div class="ha-heading"><label for="ha-cv">${t('Or paste text','也可以直接粘贴')}</label>
            ${me&&sb?button('existing',t('Use saved CV','读取主简历')):''}</div>
          <textarea id="ha-cv" name="cv" maxlength="20000" data-hc-field="ha-cv" spellcheck="false" rows="6" required placeholder="${t('What did you build or analyse? Which tools did you use? Leave out contact details.','你在哪个项目里用过哪些工具？无需填写姓名、联系方式或证件号码。')}">${esc(p.cv)}</textarea>
          <div id="ha-filemsg" role="status">${reading?t('Reading locally…','正在读取…'):''}</div>
          <small>${ico('lock',14)}${t('Analysed in this browser. Up to 20,000 characters. No CV is sent to a job board.','在浏览器中分析，最多 20,000 字符。简历不会发送到招聘网站。')}</small>
        </section>
        <section class="ha-box ha-options">
          <h2>${ico('compass',21)}${t('Job preferences','求职偏好')}</h2>
          <label>${t('Target role (optional)','目标岗位（选填）')}<input name="target" list="ha-titles" maxlength="80" value="${esc(p.target)}" placeholder="${t('Any job title, or leave blank for ideas','可自填岗位，留空则根据经历推荐')}"></label>
          ${titleList()}
          <div class="ha-fields">
            <label>${t('UK location','英国工作地点')}<input name="city" maxlength="60" value="${esc(p.city)}" placeholder="${t('Anywhere in the UK','全英')}"></label>
            <label>${t('Experience level','经验阶段')}<select name="level">${opt(levels(),p.level)}</select></label>
          </div>
          <label>${t('UK work permission · sponsorship needs','英国工作资格 · 担保需求')}<select name="permit">${opt(permits(),p.permit)}</select></label>
          <label class="ha-check"><input name="auto" type="checkbox" ${p.auto?'checked':''}><span>${t('Check public vacancies when I open my dashboard each day','每天打开求职首页时查看最新岗位')}
            <small>${t('Loads employer listings from Greenhouse. Matching and preferences stay here.','加载 Greenhouse 公开招聘页面，偏好与简历在本机匹配。')}</small></span></label>
          <label class="ha-check"><input name="remember" type="checkbox" ${p.remember?'checked':''}><span>${t('Remember me on this device and open my dashboard first','在本机保存，下次打开网站直接进入求职首页')}
            <small>${t('CV, preferences and shortlist are stored unencrypted. Use a private device. Untick and save to erase this local copy.','简历、偏好与收藏在本机未加密保存，仅建议在私人设备上使用。取消并保存会清除本机副本。')}</small></span></label>
          <div class="ha-row"><button type="submit" class="ha-cta" ${reading?'disabled':''}>${later?t('Save changes','保存修改'):t('See my opportunities','查看我的求职首页')} ${ico('right')}</button>
           ${later?button('cancel',t('Cancel','取消')):''}</div>
          <p id="ha-alert" role="alert"></p>
          ${later?button('erase',t('Clear profile and shortlist','清除档案与收藏'),'ha-danger'):''}
        </section></form>${actions()}`;
  }

  const terms=(v,n=6)=>esc(v.slice(0,n).join(' · '));
  const roleScan=()=>HTDirections.analyse({...state.profile,target:state.query||state.profile.target,locale:locale()});
  const knownJobs=()=>me&&jobs.listFor===me.id&&Array.isArray(jobs.list)?jobs.list:[];
  const studioRoles=()=>window.HTStudio?.summary()?.roles?.filter(x=>!x.sample)||[];
  const showSponsor=k=>({
    yes:t('Sponsorship offered','原文明确提供担保'),no:t('No sponsorship','明确不提供担保'),
    conditional:t('Conditional sponsorship','担保有条件'),unknown:t('Sponsorship unclear','担保情况未明确')
  }[k]);
  const jobKey=j=>j.url;
  const saved=j=>state.saved.some(x=>jobKey(x)===jobKey(j));
  const inAccount=j=>knownJobs().find(x=>x.url===j.url);
  const continued=j=>studioRoles().find(x=>x.url===j.url);
  const markDone=i=>state.progress.day===ukDate()&&state.progress.done.includes(i);
  function available(){
    const b=state.batch;
    if(!b||b.query!==state.query)return [];
    return b.jobs.filter(j=>!expired(j)&&!continued(j)?.applied&&(!inAccount(j)||inAccount(j).status==='saved'));
  }
  function evaluate(j){
    const p=state.profile;
    const m=HTDirections.match({cv:p.cv,ad:j.ad,locale:locale()});
    const preferred=p.permit==='now'||p.permit==='later';
    const priority=preferred?({yes:4,conditional:2,no:-15,unknown:0})[m.sponsorship.kind]:0;
    const entry=['junior','graduate'].includes(p.level)&&j.level==='entry';
    return {j,m,score:priority+Math.min(m.matched.length,6)+(entry?3:0)};
  }
  function direction(result,rows){
    const p=state.profile;
    const active=result.roles.find(v=>sameTitle(v.title,state.query));
    const own=state.query&&!active;
    const found=[...new Set(rows.flatMap(row=>row.m.matched))];
    const missing=[...new Set(rows.flatMap(row=>row.m.missing))];
    return `<article class="ha-box ha-profile">
      <div class="ha-heading"><h2>${ico('compass')}${t('Career directions','适合探索的方向')}</h2><a href="#agent-profile">${t('Edit profile','修改档案')}</a></div>
      ${own?`<p class="ha-custom">${t('Searching for your chosen role.','正在按你选择的岗位查找。')} ${rows.length?t('Skills below come from the listings shown here.','下方技能取自本次招聘原文。'):t('Bring a job description to compare specific requirements.','也可以带入招聘原文，核对这份工作的具体要求。')}</p>`:''}
      ${result.roles.length?`<div class="ha-pills">${result.roles.map((v,i)=>button('focus',esc(v.title),'ha-pill',`data-i="${i}" aria-pressed="${v===active}"`)).join('')}</div>`:own?'':
        `<p>${t('We need more detail to suggest a direction. Add tools or projects to your profile, or search a title yourself.','还没有足够的信息判断方向。可以补充项目和工具，或直接输入想找的岗位名称。')}</p>`}
      ${active?`<div class="ha-insights"><div><small>${t('Skills in your CV','简历中提到的技能')}</small><strong>${terms(active.matched)}</strong></div>
        <div><small>${t('Common skills to check','常见要求中简历未提到的技能')}</small><strong>${active.gaps.length?terms(active.gaps):t('No other common terms flagged','暂未发现其他常见项')}</strong></div></div>
        <details><summary>${t('Why ','为什么推荐 ')}${esc(active.title)}${t('?','？')}</summary>
        <p>${t('This line matches terms commonly used in the role. It does not establish qualification.','这句原文提到了该方向的常用技能，仍需逐份核对具体岗位。')}</p><blockquote>${esc(active.evidence)}</blockquote></details>`:
        own&&rows.length?`<div class="ha-insights"><div><small>${t('In your CV and the listings','简历与招聘原文都提到')}</small><strong>${terms(found)||'—'}</strong></div>
        <div><small>${t('In listings, not found in your CV','招聘原文提到，简历中未识别')}</small><strong>${terms(missing)||'—'}</strong></div></div>`:
        result.skills.length?`<div class="ha-insights"><div><small>${t('Skills in your CV','简历中提到的技能')}</small><strong>${terms(result.skills)}</strong></div></div>`:''}
      <small class="ha-mode">${ico('lock',14)}${p.remember?t('Saved on this device','已在本机保存'):t('Session only · refresh clears the profile','本次使用 · 刷新后档案会清空')} · ${esc(permits().find(x=>x[0]===p.permit)[1])}</small>
      </article>`;
  }
  function plan(result,rows){
    const p=state.profile,q=state.query;
    const ref=result.roles.find(r=>sameTitle(r.title,q));
    const pick=rows.find(v=>p.permit!=='now'||v.m.sponsorship.kind!=='no');
    const interview=knownJobs().find(v=>v.status==='interview');
    const draft=studioRoles().find(v=>!v.applied);
    const gap=pick?pick.m.missing[0]:ref?.gaps[0];
    const need=p.permit==='now'||p.permit==='later';
    const one=pick?t(`Review ${pick.j.company} · ${pick.j.title}`,`查看 ${pick.j.company} 的 ${pick.j.title}`):
      state.saved.length?t('Review your shortlist','核对收藏的岗位'):q?t('Check openings for '+q,'查看 '+q+' 的招聘机会'):t('Choose a job title to explore','选一个想了解的岗位');
    const two=need&&pick&&pick.m.sponsorship.kind!=='yes'?t('Check sponsorship with the employer','查看招聘原文，向雇主确认担保条件'):
      gap?t('Check whether your projects show '+gap,'核对做过的项目是否涉及 '+gap):t('Match one project to a requirement','挑一个项目对应岗位要求');
    const tasks=[[one,'show'],[two,need&&pick&&pick.m.sponsorship.kind!=='yes'?'wording':'proof'],
      interview?[t('Practise for your interview with ','准备面试 · ')+interview.company,'jobs']:
      draft?[t('Continue your draft for ','继续准备申请 · ')+(draft.role||draft.company||q),'resume']:
      [t('Arrange a mock interview with a peer','约一位社区伙伴模拟面试'),'pair']];
    const ids=tasks.map(([,task],i)=>task+'|'+(i===2?(interview?.id||draft?.url||draft?.role||q):(pick?.j.url||q))+'|'+(i===1?gap||'':''));
    const count=ids.filter(markDone).length;
    return `<article class="ha-plan"><div class="ha-heading"><h2>${t('Today’s plan','今天的求职计划')}</h2><b>${count} / 3</b></div>
      <progress max="3" value="${count}" aria-label="${t('Progress','进度')}"></progress>
      ${tasks.map(([label,task],i)=>`<div class="ha-task"><input type="checkbox" data-ha-task="${i}" data-reference="${esc(ids[i])}" aria-label="${esc(label)}" ${markDone(ids[i])?'checked':''}>
        ${button(task,`<span>${esc(label)}</span>${ico('right',15)}`,'ha-tasklink',`data-i="${task==='resume'?Number(draft.index):rows.indexOf(pick)}"`)}</div>`).join('')}
      <div class="ha-bottom">${button('manual',t('I have a job advert','我已有招聘原文')+' →')}<a href="#jobs">${t('My applications','我的投递')}${knownJobs().length?' · '+knownJobs().length:''}</a></div>
    </article>`;
  }
  function jobCard(row,i){
    const {j,m}=row;
    const k=m.sponsorship.kind;
    const existing=continued(j), tracker=inAccount(j);
    const checked=tracker&&tracker.status!=='saved'||existing?.applied;
    return `<article class="ha-job" id="ha-row-${i}">
      <div class="ha-heading"><div><small>${esc(j.company)} · ${esc(j.location||'UK')}</small>
        <h3>${esc(j.title)}</h3></div>
        ${button('save',ico('star',16)+(saved(j)?t('Saved','已收藏'):t('Save','收藏')),'ha-save',`data-i="${i}" aria-pressed="${saved(j)}"`)}</div>
      <div class="ha-flags"><span class="ha-${k}">${showSponsor(k)}</span>
        ${m.restricted?`<span class="ha-no">${t('AI use restricted','限制使用 AI')}</span>`:''}
        ${j.level==='unknown'?`<span>${t('Level unclear','级别未注明')}</span>`:''}
        ${j.expires?`<span>${t('Closes ','截止 ')}${esc(j.expires)}</span>`:''}
        ${expired(j)?`<span class="ha-no">${t('Expired','已过期')}</span>`:''}
        ${checked?`<span>${t('Tracked','已跟进')}</span>`:''}
      </div>
      ${m.sponsorship.quote?`<blockquote>${esc(m.sponsorship.quote)}</blockquote>`:''}
      <p>${m.matched.length?`<b>${t('In both','双方都提到')}</b>　${terms(m.matched)}`:t('Title match only. Check the requirements in the advert.','岗位名相关，暂未识别出共同技能。请核对招聘原文。')}</p>
      ${m.missing.length?`<p><b>${t('Not found in your CV','简历中未提到')}</b>　${terms(m.missing,4)}</p>`:''}
      <details><summary>${t('Job description','招聘原文')}${j.truncated?t(' (excerpt)','（节选）'):''}</summary>
       <div class="ha-ad" tabindex="0">${esc(j.ad)}</div></details>
      <div class="ha-row">${expired(j)||checked?'':button('prepare',existing?t('Resume draft','继续准备'):t('Prepare application','准备申请'),'ha-solid',`data-i="${i}"`)}
        <a target="_blank" rel="noopener noreferrer" href="${esc(j.url)}">${t('Open original listing','查看原始招聘页')} ${ico('outside',15)}</a>
      </div></article>`;
  }
  const results=()=>available().map(evaluate).sort((a,b)=>b.score-a.score);
  const visibleRows=()=>view==='saved'?state.saved.map(evaluate):results();
  function listings(rows){
    const p=state.profile,b=state.batch;
    const from= b?.source==='reed'?'Reed':'Greenhouse';
    const current=b?.query===state.query;
    const fresh=current&&b.day===ukDate();
    const cache=current&&!fresh;
    const firms=window.HTBoards?.employers||[];
    const status=loading?t('Checking job pages…','正在核对招聘页面…'):!current?t('Search by role to see UK openings.','按岗位名称查看英国招聘机会。'):
      `${cache?t('Previous results · ','上次结果 · '):''}${from} · ${esc(displayTime(b.checkedAt))} ${t('UK time','英国时间')}${b.partial?t(' · Some listings unavailable',' · 部分来源未返回'):''}`;
    const savedTab=view==='saved';
    const shown=savedTab?state.saved.map(evaluate):rows;
    const empty=savedTab?t('Save an opening to come back to it here.','在职位旁点击收藏，稍后就能在这里找到。'):loading?t('Comparing job descriptions with your experience…','正在对照岗位要求和简历经历…'):
      issue?'':!current?t('Enter a job title above. You can also bring a job advert straight into the workspace.','输入岗位名称开始，也可以直接带着招聘原文进入工作台。'):
      t('No more open matches in this search. Try another role, change location or check your saved list.','这次搜索没有其他匹配的在招岗位。可以更换方向、调整地点或查看收藏。');
    return `<section id="ha-list" class="ha-box ha-list">
      <div class="ha-heading"><h2>${ico('bag',21)}${t('UK job openings','英国招聘机会')}</h2>
      <div class="ha-pills">${button('results',t('Search','搜索结果')+(current&&!loading?' · '+rows.length:''),'ha-pill',`aria-pressed="${!savedTab}"`)}
      ${button('shortlist',t('Shortlist','我的收藏')+' · '+state.saved.length,'ha-pill',`aria-pressed="${savedTab}"`)}</div></div>
      ${savedTab?`<p>${t('Saved copies can go out of date. Check the original listing before applying.','收藏的是岗位快照，投递前请打开招聘页确认仍在招聘。')}</p>`:
      `<form id="ha-search" class="ha-search" autocomplete="off">
        <input aria-label="${t('Job title','岗位名称')}" id="ha-query" list="ha-titles" data-hc-field="ha-query" placeholder="${t('Enter any job title','输入想找的岗位名称')}" value="${esc(searchTerm)}" maxlength="80" required>
        ${titleList()}
        <button class="ha-solid" type="submit" ${loading?'disabled':''}>${ico('refresh',15)}${t('Search employers','查询雇主职位')}</button></form>
        <div class="ha-meta"><span role="status">${status}</span>
        ${state.query!=='Tech jobs'?button('explore',t('Explore more tech roles','浏览各类科技岗位'),'ha-plain'):''}
        <details><summary>${t('Sources & scope','职位来源与范围')}</summary>
        <p>${esc(firms.join(' · '))}</p>
        <p>${t('A shortlist from selected employers, not a complete UK search. The browser requests listings and role IDs. Check dates, work eligibility and sponsorship with the employer.','仅覆盖所列雇主，浏览器按岗位编号读取公开招聘原文。岗位有效期、工作资格和担保条件须与雇主核对。')}</p>
        ${me&&sb?`<p>${t('A Reed search sends the entered title, city and level to HerTech. Only the job title and city go to Reed. It uses one search from the shared allowance.','扩展搜索会将输入的岗位、城市和级别交给 HerTech，仅岗位名称和城市发送给 Reed。每次占用一次共享搜索额度。')}</p>
          ${button('reed',t('Also search Reed','在 Reed 上搜索'),'ha-plain',loading?'disabled':'')}`:''}</details></div>
        ${issue?`<p class="ha-warning" role="alert">${esc(issue)}</p>`:''}
        ${cache?`<p class="ha-warning">${t('These listings were not rechecked today. Refresh before applying.','这些职位今天尚未重新核对，请先刷新。')}</p>`:''}`}
      ${shown.length?`<div class="ha-cards">${shown.map(jobCard).join('')}</div>`:`<div class="ha-empty">${esc(empty)}
        ${!savedTab&&fresh&&!loading&&!issue&&b.alternatives.length?`<p>${t('Related titles on these boards. Select one to check the listing.','雇主目录里还有这些相近的职位，点选后核对招聘详情。')}</p>
          <div class="ha-pills">${b.alternatives.map((v,i)=>button('related',esc(v),'ha-pill',`data-i="${i}"`)).join('')}</div>`:''}
        <div class="ha-row">${button('manual',t('Use my own advert','带入自己的岗位')+' →')}
        ${!savedTab&&!loading?`<a href="https://www.gov.uk/find-a-job" target="_blank" rel="noopener noreferrer">${t('Browse more jobs on GOV.UK','在 GOV.UK 查看更多职位')} ${ico('outside',14)}</a>`:''}</div>
        </div>`}
      <small>${t('Verify eligibility and closing dates on the original posting. Opening or preparing a role never submits an application.','申请资格和截止时间以招聘原文为准。打开或准备岗位不会自动投递。')}</small>
    </section>`;
  }
  function dashboard(){
    const p=state.profile,result=roleScan(),rows=results();
    const label=state.query==='Tech jobs'?t('Explore tech roles','浏览各类科技岗位'):state.query||t('Your next role','寻找你的下一份工作');
    const date=new Intl.DateTimeFormat(t('en-GB','zh-CN'),{timeZone:'Europe/London',weekday:'short',month:'short',day:'numeric'}).format(new Date());
    return `<div class="ha-title"><div>
      <div class="hc-kicker"><i></i>HerTech Career Agent</div><h1>${esc(label)}</h1>
      <p>${esc(p.city||t('Across the UK','全英'))} · ${levels().find(x=>x[0]===p.level)[1]} · ${esc(date)}</p>
    </div>${directTools()}</div>
    <div class="ha-board">${plan(result,rows)}${direction(result,rows)}</div>${listings(rows)}${actions()}`;
  }
  function page(path){
    restore();
    return `<section id="ha-page" data-no-translate>
     ${warning?`<p role="alert" class="ha-warning">${esc(warning)}</p>`:''}
     ${!state.profile||path==='agent-profile'?setup():dashboard()}</section>`;
  }

const attemptKey=()=>ukDate()+'|'+state.query;
  function redraw(top=false){
    if(!visible())return;
    render();
    if(top)window.scrollTo(0,0);
  }
  async function search(title,source='boards'){
    title=cleanTitle(cap(title,80));
    if(!visible()||!active())return;
    if(!title){
      attempt=attemptKey();issue=t('Enter an English job title without personal details or URLs.','请输入英文岗位名称，请勿包含联系方式或网址。');redraw();return;
    }
    stop();
    const ticket=epoch,p=state.profile,identity=owner;
    const valid=()=>visible()&&active()&&epoch===ticket&&key()===identity;
    const next=new AbortController();controller=next;
    if(state.query!==title){state.batch=null;state.progress={};}
    state.query=searchTerm=title;view='results';issue='';loading=true;attempt=attemptKey();
    redraw();
    let timer;
    try{
      const params={keywords:title,location:p.city,level:p.level};
      let data;
      if(source==='reed'){
        if(!me||!sb||suspended())throw Error('login');
        const result=await Promise.race([sb.functions.invoke('job-recommend',{body:{action:'opportunities',...params}}),
          new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),24000);})]);
        if(result.error?.context?.status===429)throw Error('limit');
        if(result.error||!result.data)throw Error('reed');
        data=result.data;
      }else data=await HTBoards.search({...params,signal:next.signal});
      if(!valid())return;
      if(!Array.isArray(data?.jobs))throw Error('unavailable');
      state.batch=validBatch({...data,source,query:title,day:ukDate()});
      if(!state.batch)throw Error('unavailable');
      const latest=new Map(state.batch.jobs.map(j=>[j.url,j]));
      state.saved=state.saved.map(j=>latest.get(j.url)||j);
      persist();
    }catch(e){
      if(!valid())return;
      issue=e.message==='limit'?t('Daily search limit reached. The public employer search is still available.','搜索额度已用完，可继续使用公开雇主查询。'):
        t('Could not refresh '+(source==='reed'?'Reed':'employer listings')+'. Check your connection and retry. Any previous results below have not been refreshed.',
        '暂时无法刷新'+(source==='reed'?' Reed ':'雇主')+'职位，请检查网络后重试。下方如有上次结果，本次未更新。');
    }finally{
      clearTimeout(timer);
      if(valid()){loading=false;controller=null;redraw();}
    }
  }
  function mount(){
    lastDay=ukDate();
    if(!visible()||!state.profile||!active())return;
    if(me&&sb&&accountDay!==ukDate()){
      accountDay=ukDate();
      const uid=me.id,session=accountEpoch;
      loadJobs(true).then(()=>{if(visible()&&active()&&me?.id===uid&&accountEpoch===session)redraw();}).catch(()=>{});
    }
    const needs=state.profile.auto&&state.query&&state.batch?.day!==ukDate()&&!loading&&attempt!==attemptKey();
    if(needs){
      attempt=attemptKey();
      const then=epoch;
      queueMicrotask(()=>{if(visible()&&active()&&then===epoch)search(state.query);});
    }
  }
  function syncPending(){
    const form=$('setup');if(!form)return;
    const fd=new FormData(form);
    pending={cv:fd.get('cv'),target:fd.get('target'),city:fd.get('city'),level:fd.get('level'),permit:fd.get('permit'),
      remember:fd.has('remember'),auto:fd.has('auto')};
  }
  async function importCV(file,fromAccount=false){
    if(!file&&!fromAccount||!$('setup')||reading)return;
    if($('cv').value.trim()&&!confirm(t('Replace the CV text in this form?','替换表单里已有的简历内容？')))return;
    reading=true;const stamp=++importTicket,id=key();
    const valid=()=>visible()&&$('setup')&&stamp===importTicket&&id===key();
    $('filemsg').textContent=fromAccount?t('Loading…','正在读取…'):t('Reading the file locally…','正在本机读取…');
    $('setup').querySelector('[type=submit]').disabled=true;
    const before=$('cv').value;
    try{
      let cv;
      if(fromAccount){
        if(!me||!sb)return;
        await loadCareerProfile(true);
        if(!valid())return;
        cv=jobs.profileFor===me.id?jobs.profile?.cv_text:'';
      }else cv=await readCvFile(file);
      if(!valid())return;
      if($('cv').value!==before)throw Error('changed');
      if(!cv?.trim())throw Error('empty');
      $('cv').value=cv.slice(0,20000);
      syncPending();
      $('filemsg').textContent=(cv.length>20000?t('First 20,000 characters only. ','仅保留前 20,000 字符。'):'')+
        t('Text imported. Check it before continuing.','已导入，请核对文字后继续。');
    }catch(e){
      if(!valid())return;
      $('filemsg').textContent=e.message==='changed'?t('Your changes were kept.','已保留你刚才的输入。'):fromAccount?
        t('No saved CV was available. Upload or paste your text.','没有可用的主简历，请上传或粘贴。'):
        t('Could not read this file. Use a text-based PDF, DOCX or TXT under 10 MB, or paste the text.','未读到文字。可使用 10 MB 内的文字版 PDF、DOCX 或 TXT，扫描件请粘贴文字。');
    }finally{
      if(valid()){reading=false;$('setup').querySelector('[type=submit]').disabled=false;$('file').value='';}
    }
  }
  function prepare(j){
    const open=j&&continued(j);
    if(open)return HTStudio.resume(open.index);
    if(j&&expired(j))return tell(t('This listing has expired.','该岗位已过期。'));
    const item=j&&inAccount(j);
    HTStudio.fromAgent({role:j?.title||'',company:j?.company||'',ad:j?.ad||'',url:j?.url||'',cv:state.profile.cv,jobId:item?.id});
  }
  function goBoard(){
    if(route().path==='agent')redraw(true);
    else go('#agent');
  }
  document.addEventListener('submit',e=>{
    if(!e.target.matches('#ha-setup,#ha-search'))return;
    e.preventDefault();
    if(e.target.id==='ha-search'){
      if(!loading)search($('query').value);
      return;
    }
    if(reading)return;
    syncPending();
    const p=profile(pending);
    if(!p||p.cv.length<8){$('alert').textContent=t('Describe at least one project or skill in a sentence.','请至少写一句你的项目或技能经历。');$('cv').focus();return;}
    if(p.target&&!cleanTitle(p.target)){
      $('alert').textContent=t('Enter an English job title or leave it blank for suggestions.','未识别该岗位，请输入英文岗位名称，或留空获取推荐。');return;
    }
    if(/[@<>]|https?:|\d[\d ()-]{7,}/i.test(p.city)){
      $('alert').textContent=t('Use a city name only.','工作地点只需填写城市。');return;
    }
    stop();
    const previous=state.profile;
    p.target=cleanTitle(p.target);
    state.profile=p;
    const result=HTDirections.analyse({...p,locale:locale()});
    const q=p.target||result.roles[0]?.title||'';
    if(!previous||previous.cv!==p.cv||previous.city!==p.city||previous.level!==p.level||previous.permit!==p.permit||q!==state.query){
      state.progress={};state.batch=null;
    }
    state.query=searchTerm=q;
    pending=null;issue='';attempt='';view='results';
    persist();goBoard();
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='ha-query')searchTerm=e.target.value;
    if(e.target.closest('#ha-setup'))syncPending();
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(el.id==='ha-file')return importCV(el.files[0]);
    if(!el.hasAttribute('data-ha-task')||!state.profile)return;
    const i=Number(el.dataset.haTask);
    if(state.progress.day!==ukDate())state.progress={day:ukDate(),done:[]};
    const set=new Set(state.progress.done);if(el.checked)set.add(el.dataset.reference);else set.delete(el.dataset.reference);
    state.progress.done=[...set].slice(-12);persist();redraw();
    document.querySelector(`[data-ha-task="${i}"]`)?.focus({preventScroll:true});
  });
  for(const name of ['dragover','drop','dragleave'])document.addEventListener(name,e=>{
    const el=e.target.closest?.('#ha-drop');if(!el)return;
    e.preventDefault();el.classList.toggle('ha-over',name==='dragover');
    if(name==='drop')importCV(e.dataTransfer.files[0]);
  });
  function scrollToRow(i,expand=false){
    const el=$('row-'+i)||$('list');
    if(expand&&el?.querySelector('details'))el.querySelector('details').open=true;
    el?.scrollIntoView({block:'start'});
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-ha]');
    if(!el||!visible())return;
    const action=el.dataset.ha,i=Number(el.dataset.i);
    if(action==='upload')return $('file').click();
    if(action==='existing')return importCV(null,true);
    if(action==='example'){
      const box=$('examples');
      box.hidden=!box.hidden;el.setAttribute('aria-expanded',String(!box.hidden));return;
    }
    if(action==='sample'){
      const sample=samples.find(v=>v[0]===el.dataset.sample);if(!sample||reading)return;
      if($('cv').value.trim()&&!confirm(t('Replace this text with a sample CV?','用示例替换目前输入的内容？')))return;
      $('cv').value=sample[3];
      $('examples').hidden=true;
      $('setup').querySelector('[data-ha=example]').setAttribute('aria-expanded','false');
      $('cv').focus({preventScroll:true});
      $('setup').elements.remember.checked=false;syncPending();
      $('filemsg').textContent=t('Sample profile. You can replace it with your own details.','这是示例档案，可以替换为自己的经历。');return;
    }
    if(action==='cancel'){stop();pending=null;goBoard();return;}
    if(action==='erase'){
      if(!confirm(t('Erase this profile, checklist and shortlist on this device? Your studio drafts and account applications are separate.','清除此设备上的求职档案、计划和收藏？工作台草稿和账号投递记录独立保留。')))return;
      try{localStorage.removeItem(owner);}catch{return tell(t('Cannot clear local storage.','暂时无法清除本机存储。'));}
      reset();go('#agent');return;
    }
    if(!state.profile)return;
    if(action==='explore')return search('Tech jobs');
    if(action==='related')return search(state.batch?.alternatives?.[i]);
    if(action==='focus'){const role=roleScan().roles[i];if(role)search(role.title);return;}
    if(action==='reed')return search($('query').value,'reed');
    if(action==='manual')return prepare(null);
    if(action==='results'||action==='shortlist'){view=action==='results'?'results':'saved';redraw();return;}
    if(action==='show'||action==='wording'){
      view=i<0&&state.saved.length?'saved':'results';redraw();scrollToRow(i,action==='wording');return;
    }
    if(action==='resume')return HTStudio.resume(i);
    if(action==='proof')return HTProofUI.fromAgent({ad:results()[i]?.j.ad,cv:state.profile.cv});
    if(action==='jobs')return go('#jobs');
    if(action==='pair')return HTConnect.offer({title:t('Mock interview practice','相约模拟面试'),
      offer:t('I can give feedback on your interview answers.','我可以听你的面试回答，给出具体反馈。'),
      want:t('I would like to practise explaining one project.','我想练习介绍一个项目。')});
    const j=visibleRows()[i]?.j;if(!j)return;
    if(action==='prepare')return prepare(j);
    if(action==='save'){
      if(!saved(j)&&state.saved.length>=40)return tell(t('Your shortlist is full. Remove an old listing first.','收藏已满，请先移除旧岗位。'));
      state.saved=saved(j)?state.saved.filter(x=>x.url!==j.url):[j,...state.saved];
      persist();redraw();
      if(view==='results')$('row-'+i)?.querySelector('.ha-save')?.focus({preventScroll:true});
    }
  });
  function revisit(){
    if(visible()&&active()&&state.profile&&lastDay!==ukDate()){
      lastDay=ukDate();attempt='';redraw();
    }
  }
  let lastDay='';
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)revisit();});
  window.addEventListener('focus',revisit);
  window.addEventListener('storage',e=>{
    if(e.key!==owner||!state.profile?.remember)return;
    reset();
    if($('page'))render();
  });
  window.HTAgent=Object.freeze({page,home,mount,reset,onRoute});
})();
