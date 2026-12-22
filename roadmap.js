// Only skill progress travels with the user's plan. No CV, advert or notes.
window.HTRoadmap=(()=>{
  'use strict';
  const engine=window.HTPlanEngine;
  const t=(en,zh)=>lang==='zh'?zh:en;
  const records=()=>window.HTPath?.practiceRecords?.()||[];
  const general=k=>k.startsWith('@');
  const interviewThemes={
    action:'What was your own contribution to the project, and how did it fit into the team’s work?',
    reason:'Tell me about a trade-off you made. What alternative did you consider, and what made you decide?',
    outcome:'What changed as a result of your work, and how do you know?',
    check:'How did you check your solution and what did you do when it failed?',
    teamwork:'Tell me about a time you resolved a disagreement with a colleague.',
    focus:'In a few sentences, what was the problem, what did you do and what changed?',
    motivation:'Why do you want this role, and which piece of work prepared you for it?',
    plan:'How would you prioritise competing requests in your first week?'
  };
  const theme=key=>key.startsWith('@talk-')&&Object.hasOwn(interviewThemes,key.slice(6))?key.slice(6):'';
  const skillFor=key=>key.split(' / ')[0];
  function specialise(row,role,advert){
    if(row.key==='Machine learning'&&/\b(search|ranking|retrieval|relevance)\b|搜索|检索|排序/i.test(role+' '+advert))
      return {...row,key:'Machine learning / Search',label:t('Machine learning · Search','机器学习 · 搜索排序')};
    if(row.key==='Python'&&/\brobotics?\b|机器人/i.test(role))
      return {...row,key:'Python / Robotics',label:t('Python · Robotics','Python · 机器人')};
    return row;
  }
  const views=new Map();
  const button=(action,label,style='',attrs='')=>`<button type="button" data-road="${action}" class="rp-button ${style}" ${attrs}>${label}</button>`;
  const count=mask=>[1,2,4].filter(bit=>bit&mask).length;
  const minutes=m=>t(m+' min',m+' 分钟');
  const reason=kind=>({
    show:t('Listed without a clear example','提到了技能，缺少项目支撑'),
    learn:t('In the advert, missing from your CV','岗位提及，简历未体现'),
    practise:t('Supported by an example','已有经历支撑'),
    extra:t('Review suggestion, check relevance','改稿建议，请核实相关性'),
    review:t('CV review','简历提升'),saved:t('My practice','我的练习')
  }[kind]);
  function panel(props){
    if(!engine||!window.HTLearningGuides)return '';
    const {surface,owner,role,advert,base}=props;
    let s=views.get(surface);
    if(!s||s.owner!==owner||s.role!==role||s.advert!==advert||s.base!==base){
      s={open:false,tab:'practice',key:'',surface};
      views.set(surface,s);
    }
    Object.assign(s,props);
    s.list=engine.items({text:s.text,role,advert,keywords:s.keywords,lang}).map(row=>specialise(row,role,advert));
    return draw(s);
  }
  function today(){
    if(!engine||!window.HTLearningGuides)return '';
    const list=records().map(({key})=>({key,kind:'saved',label:theme(key)?
      window.HTVI.guide(theme(key),lang).label:engine.labels[key]?.[lang==='zh'?1:0]||key}));
    if(!list.length){views.delete('today');return '';}
    const s=views.get('today')||{surface:'today',open:true,tab:'practice'};
    s.list=list;
    views.set('today',s);
    return draw(s);
  }
  function tabs(s){
    const choices=[['practice',t('Skill plan','能力提升')],['opportunities',t('Opportunities','比赛与实践')]];
    if(s.apply)choices.push(['notes',t('CV shortlist','简历润色')]);
    return `<div class="rp-tabs" role="group" aria-label="${t('My next step','下一步')}">${choices.map(([key,label])=>button(key,label,'',`aria-pressed="${s.tab===key}"`)).join('')}</div>`;
  }
  function day(row){
    const range=row.start===row.end?row.start:row.start+'–'+row.end;
    const time=minutes(row.length);
    return t((row.start===row.end?'Day ':'Days ')+range,'第 '+range+' 天')+' · '+(row.start===row.end?time:t(time+' total','共 '+time));
  }
  function draw(s){
    const pick=s.list.find(x=>x.key===s.key)||s.list[0];
    if(s.key!==pick.key){s.offer='';s.days=0;}
    s.key=pick.key;
    const {label,kind,excerpt}=pick;
    const saved=records().find(r=>r.key===s.key);
    const {done,pace}=saved||{done:0,pace:30};
    const g=theme(s.key)?window.HTVI.guide(theme(s.key),lang):engine.guide(s.key,lang);
    const rows=engine.schedule(g.minutes,pace);
    const days=rows[2].end;
    const head=s.surface==='today'?t('Continue practising','继续练习'):t('Your improvement plan','岗位提升计划');
    const note=kind==='show'?t('Used this skill before? Add an example now, or build one below.','已有真实经历，可以直接补充。还没做过项目，就从下方练习开始。'):
      kind==='learn'?t('Build a small example before adding this skill to your CV.','完成并验证小项目，再把技能写进简历。'):
      kind==='practise'?t('Test a new edge case and practise explaining a trade-off.','在现有项目上再验证一个边界条件，练习讲清一次取舍。'):'';
    const active=[0,1,2].find(i=>!(done&(1<<i)));
    const steps=[g.learn,g.project,g.check];
    const titles=general(s.key)?[t('Review','对照'),t('Apply','实践'),t('Check','核查')]:[t('Learn','学习'),t('Build','项目'),t('Verify','验收')];
    const persist=window.HTPath?.practiceSaved?.();
    const route=HTOpportunities.get(saved?.route,lang);
    const detail=route?esc(route.title)+' · '+count(saved.progress||0)+'/3':
      reason(kind)+(s.tab==='practice'?' · '+minutes(g.minutes.reduce((a,b)=>a+b))+(saved?' · '+count(done)+'/3':''):'');
    return `<div class="rp" data-no-translate data-rp="${s.surface}" lang="${lang==='zh'?'zh-CN':'en-GB'}">
      <button type="button" data-road="toggle" class="rp-header" aria-expanded="${s.open}" aria-controls="rp-${s.surface}">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M3 20h6v-5h6v-5h6M4 12l8-8M5 4h7v7"/></svg>
        <span><b>${head} · ${esc(label)}</b><small>${detail}</small></span>
        <strong>${s.open?t('Close','收起'):t('View plan','查看计划')}</strong>
      </button>
      <section id="rp-${s.surface}" class="rp-body" ${s.open?'':'hidden'}>
        ${tabs(s)}
        <div class="rp-controls" ${s.tab==='notes'?'style="grid-template-columns:minmax(0,1fr)"':''}>
          <label>${t('Focus','提升方向')}<select data-rp-field="skill">${s.list.map((row,i)=>`<option value="${i}" ${row===pick?'selected':''}>${esc(row.label)}${row.kind==='saved'?'':' · '+reason(row.kind)}</option>`).join('')}</select></label>
          ${s.tab==='notes'?'':`<label>${t('Per day','每天投入')}<select data-rp-field="pace">${[15,30,60].map(n=>`<option value="${n}" ${pace===n?'selected':''}>${minutes(n)}</option>`).join('')}</select></label>`}
        </div>
        ${excerpt?`<blockquote><b>${t('Job advert','岗位原文')}</b> ${esc(excerpt)}</blockquote>`:''}
        ${s.tab==='notes'?HTPlanNotes.render(s):s.tab==='opportunities'?HTOpportunityPlan.render(s,saved):`
        ${route?`<div class="rp-route-link"><b>${esc(route.title)}</b>${button('resume-route',t('Continue practice','继续实践'),'link')}</div>`:''}
        ${note?`<p>${note}</p>`:''}
        <div class="rp-time"><b>${t('Practice plan · '+days+(days===1?' day':' days')+' estimated','练习计划 · 预计 '+days+' 天')}</b><span>${count(done)} / 3</span></div>
        <ol class="rp-steps">
          ${steps.map((text,i)=>`<li class="${active===i?'next':done&(1<<i)?'done':''}">
            <label><input type="checkbox" data-rp-step="${i}" ${done&(1<<i)?'checked':''}>
            <span><b>${titles[i]}</b><small>${day(rows[i])}</small></span></label>
            <p>${esc(text)}</p>
            ${i?'':`<a href="${esc(g.url)}" target="_blank" rel="noopener noreferrer">${esc(g.title)} ↗</a>`}
          </li>`).join('')}
        </ol>
        <p class="rp-note">${t('Times cover the exercise with tools set up. Courses may take longer.','时间按已备好工具的单次练习估算，完整课程可能需要更久。')}</p>
        <div class="rp-actions">
          ${s.apply?button('evidence',t('Preview a CV entry','预览简历条目'),'solid'):''}
          ${window.HTInterview?.rehearse?button('practise',t('Practise this in English','练习英文面试')):''}
          ${s.surface==='today'?`<a href="#journal">${t('Record my project','记录项目')}</a>`:''}
        </div>
        `}
        <div class="rp-foot">
          ${s.surface!=='today'&&(saved||s.tab!=='practice')?`<a href="#today">${t('My plan','我的计划')}</a>`:''}
          ${s.tab!=='practice'?'':saved?button('unpin',t('Remove focus','移除该方向'),'link'):button('pin',t('Add to my plan','加入我的计划'),'link')}
          ${persist?`<a href="#start">${t('Saved on this device · settings','已保存至本机 · 设置')}</a>`:button('remember',t('Session only · enable saving','仅本页有效 · 开启本机保存'),'link')}
        </div>
      </section>
    </div>`;
  }
  function update(s,changes){
    const list=records(),row=list.find(r=>r.key===s.key);
    if(changes&&!row&&list.length>=30){tell(t('Remove one of your 30 practices first.','已保存 30 个练习，请先移除一个。'));return;}
    const rest=list.filter(r=>r.key!==s.key);
    if(changes)rest.unshift({key:s.key,done:0,pace:30,...row,...changes});
    if(!HTPath.savePractice(rest))tell(t('Could not save the change.','这次进度未能保存。'));
  }
  function context(el){
    const box=el.closest('[data-rp]');
    if(!box?.isConnected||box.closest('[aria-busy="true"]'))return [];
    const s=views.get(box.dataset.rp);
    if(!s)return [];
    return [s,(focus,scroll=false)=>{
      if(!box.isConnected)return;
      box.outerHTML=s.surface==='today'?today():draw(s);
      const next=document.querySelector('[data-rp="'+s.surface+'"]');
      const target=next?.querySelector(focus||'[data-road=toggle]');
      target?.focus({preventScroll:true});
      if(scroll)target?.scrollIntoView({block:'nearest'});
    }];
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest('[data-road]');
    if(!el)return;
    const [s,refresh]=context(el);
    if(!s)return;
    const name=el.dataset.road;
    switch(name){
      case 'toggle':s.open=!s.open;return refresh();
      case 'pin':update(s,{});return refresh('[data-road=unpin]');
      case 'unpin':
        if(!confirm(t('Remove this focus, its saved opportunity and progress? Your CV stays unchanged.','移除这个方向、关联的实践和进度？简历会保留。')))return;
        update(s,null);return refresh();
      case 'remember':
        if(!confirm(t('Save your plan, practice progress, projects and bookmarks on this device without encryption? Use only a personal device.','在本机保存成长计划、练习进度、项目记录和收藏？内容未加密，请仅在私人设备上开启。')))return;
        if(HTPath.enablePracticeSave()&&!records().some(r=>r.key===s.key))update(s,{});
        return refresh();
      case 'practise':{
        const skill=general(s.key)?'project evidence':skillFor(s.key);
        const focus=theme(s.key)||({'@impact':'outcome','@structure':'focus','@evidence':'action','@opening':'focus','@check':'check'})[s.key];
        const question=interviewThemes[focus]||(s.key==='Machine learning / Search'
          ?'How would you compare a learned ranking model with keyword search, and when would you roll it back?'
          :s.key==='Python / Robotics'?'How did you handle missing or out-of-order sensor readings in Python, and how did you test the result?':'');
        return window.HTInterview?.rehearse({role:s.role||'',skill,question,focus});
      }
      case 'practice':
      case 'close-note':s.tab='practice';return refresh('[data-road=practice]',true);
      case 'opportunities':
      case 'resume-route':
        s.tab='opportunities';
        if(name==='resume-route')s.offer='';
        return refresh('[data-road=opportunities]',true);
      case 'route-drill':{
        const o=s.offers?.[Number(el.dataset.routeRow)];
        if(!o||s.tab!=='opportunities')return;
        const skill=general(s.key)?'project evidence':skillFor(s.key);
        const subject=general(s.key)?'this work':skill;
        const questions={
          competition:'How did you decide what to measure in your '+subject+' submission, and how did you validate your result?',
          open:'What did you personally contribute to the codebase, and how did you test your change?',
          volunteer:'How did you identify what the organisation needed and verify that your work helped?',
          research:'What was your research question, and how did you check whether your findings were reliable?',
          community:'How did you work with other people, and what did you personally deliver?',
          certificate:'How did you apply what you learnt to a real task, and how did you evaluate the outcome?'
        };
        return window.HTInterview?.rehearse({role:s.role||'',skill,question:questions[o.kind]||
          'Which design decision mattered most in your '+subject+' project? What did you trade off and how did you check the outcome?',
          focus:o.kind==='community'?'teamwork':o.kind==='volunteer'?'outcome':'check'});
      }
      case 'view-route':
      case 'save-route':
      case 'forget-route':
      case 'route-note':{
        const o=s.offers?.[Number(el.dataset.routeRow)];
        if(!o||s.tab!=='opportunities')return;
        const row=records().find(item=>item.key===s.key);
        if(name==='view-route'){
          if(o.id===row?.route)s.days=0;
          s.offer=o.id;
          return refresh('[data-road=view-route][aria-pressed=true]');
        }
        if(name==='route-note'){
          if(!s.apply||!HTPlanNotes.open(s,o.kind))return;
          return refresh('[data-rp-field=kind]',true);
        }
        if(name==='save-route'){
          if(row?.route&&row.route!==o.id&&!confirm(t('Replace this focus’s practice and reset its three steps?','更换这个方向的实践并重置该实践的三步进度？')))return;
          update(s,{route:o.id,days:s.days||row?.days||7,progress:0});
          s.offer=o.id;
          return refresh('[data-road=forget-route]');
        }
        if(row?.route!==o.id||!confirm(t('Remove this practice? Your skill progress and CV will stay.','移除这个实践？学习进度和简历都会保留。')))return;
        update(s,{route:null});s.offer='';s.days=0;
        return refresh('[data-road=save-route]');
      }
      case 'notes':
      case 'evidence':
        if(!s.apply)return;
        HTPlanNotes.open(s);
        return refresh(name==='notes'?'[data-road=notes]':'[data-rp-field=kind]',true);
      default:return HTPlanNotes.click(s,el,refresh,()=>views.get(s.surface)===s);
    }
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(!el.matches('[data-rp-field],[data-rp-step],[data-rp-route-step],[data-rp-pick]'))return;
    const [s,refresh]=context(el);
    if(!s)return;
    const key=el.dataset.rpField;
    const row=records().find(r=>r.key===s.key);
    if(el.hasAttribute('data-rp-step')||el.hasAttribute('data-rp-route-step')){
      const practice=el.hasAttribute('data-rp-route-step');
      if(practice&&!row?.route)return;
      const attr=practice?'data-rp-route-step':'data-rp-step',field=practice?'progress':'done';
      const i=Number(el.getAttribute(attr)),bit=1<<i,mask=row?.[field]||0;
      update(s,{[field]:el.checked?mask|bit:mask&~bit});
      return refresh('['+attr+'="'+i+'"]');
    }
    if(key==='skill'){
      s.key=s.list[Number(el.value)].key;s.days=0;s.offer='';s.reviewQuestion='';
      if(s.note)s.note.edit.confirm=false;
      return refresh('[data-rp-field=skill]');
    }
    if(key==='pace'){
      update(s,{pace:Number(el.value)});return refresh('[data-rp-field=pace]');
    }
    if(key==='days'){
      s.days=Number(el.value);
      if(row?.route&&(!s.offer||s.offer===row.route))update(s,{days:s.days});
      return refresh('[data-rp-field=days]');
    }
    if(s.tab==='notes')HTPlanNotes.change(s,el,refresh);
  });
  document.addEventListener('input',e=>{
    const el=e.target,field=el.dataset.rpField;
    if(!['action','project','outcome','url','confirm','include'].includes(field))return;
    const [s]=context(el);
    if(s?.tab==='notes')HTPlanNotes.update(s,el.closest('.rp-proof'),field,el);
  });
  function saveInterview(key){
    const skill=key.startsWith('skill:')?key.slice(6):'';
    const id=skill&&window.HTLearningGuides?.get(skill,lang)?skill:
      Object.hasOwn(interviewThemes,key)?'@talk-'+key:'';
    if(!id)return false;
    update({key:id},{});
    return records().some(item=>item.key===id);
  }
  function fromReview(surface,owner,text,skill,action,question){
    const s=views.get(surface);
    const panel=document.querySelector('[data-rp="'+surface+'"]');
    if(!s||s.owner!==owner||!panel||s.text!==text||!s.apply)return;
    const row=s.list.find(x=>skillFor(x.key)===skill)||s.list.find(x=>x.key==='@impact')||s.list[0];
    const writing=action==='answer';
    if(writing&&!HTPlanNotes.open(s))return;
    if(s.note)s.note.edit.confirm=false;
    s.open=true;s.tab=writing?'notes':'practice';s.key=row.key;s.days=0;s.offer='';
    s.reviewQuestion=writing?question:'';
    const [,refresh]=context(panel);
    refresh?.(writing?'[data-rp-field=kind]':'[data-rp-field=skill]');
    document.querySelector('[data-rp="'+surface+'"]')?.scrollIntoView({block:'start'});
  }
  return Object.freeze({panel,today,saveInterview,fromReview,reset:surface=>surface?views.delete(surface):views.clear()});
})();
