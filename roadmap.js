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
  const blank=()=>({project:'',action:'',outcome:'',confirm:false});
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
      s={open:false,writing:false,forms:new Map(),key:'',surface};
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
    const s=views.get('today')||{surface:'today',open:true,forms:new Map()};
    s.list=list;
    views.set('today',s);
    return draw(s);
  }
  function form(s){
    if(!s.forms.has(s.key))s.forms.set(s.key,blank());
    return s.forms.get(s.key);
  }
  function evidence(s){
    const data=form(s),projects=window.HTPath?.projects?.()||[];
    const line=engine.bullet(data);
    return `<section class="rp-proof">
      <h3>${t('Turn your work into a CV entry','把实际成果写进简历')}</h3>
      <p>${t('Describe your own work. Include the tool you used and what changed. These notes stay in this tab until you add them.','写清所用工具、个人贡献和实际变化。加入草稿前，笔记仅在当前页面保留。')}</p>
      ${projects.length?`<label>${t('Use a journal entry','从项目记录选取')}<select data-rp-field="journal"><option value="">${t('Choose a project','选择项目')}</option>${projects.map((p,i)=>`<option value="${i}">${esc(p.split('\n')[0].slice(0,65))}</option>`).join('')}</select></label>`:''}
      <label>${t('Project name','项目名称')}<input data-rp-field="project" maxlength="100" value="${esc(data.project)}"></label>
      <label>${t('What did you personally do and how?','你亲自做了什么，用了什么方法？')}<textarea data-rp-field="action" rows="2" maxlength="500">${esc(data.action)}</textarea></label>
      <label>${t('What did you deliver or verify?','有什么交付物或可核实的结果？')}<textarea data-rp-field="outcome" rows="2" maxlength="360">${esc(data.outcome)}</textarea></label>
      <div class="rp-preview" data-rp-preview ${line?'':'hidden'}>${esc(line)}</div>
      <label class="rp-confirm"><input type="checkbox" data-rp-field="confirm" ${data.confirm?'checked':''}>${t('I did this work and can substantiate the result.','我确认这是我本人完成的工作，能够证明以上结果。')}</label>
      <div class="rp-actions">${button('insert',t('Add to draft & re-score','加入草稿并复评'),'solid',line&&data.confirm?'':'disabled')}${button('close-note',t('Close','收起'))}</div>
      <small role="status" data-rp-error></small>
    </section>`;
  }
  function day(row){
    const range=row.start===row.end?row.start:row.start+'–'+row.end;
    const time=minutes(row.length);
    return t((row.start===row.end?'Day ':'Days ')+range,'第 '+range+' 天')+' · '+(row.start===row.end?time:t(time+' total','共 '+time));
  }
  function draw(s){
    const pick=s.list.find(x=>x.key===s.key)||s.list[0];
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
    return `<div class="rp" data-no-translate data-rp="${s.surface}" lang="${lang==='zh'?'zh-CN':'en-GB'}">
      <button type="button" data-road="toggle" class="rp-header" aria-expanded="${s.open}" aria-controls="rp-${s.surface}">
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M3 20h6v-5h6v-5h6M4 12l8-8M5 4h7v7"/></svg>
        <span><b>${head} · ${esc(label)}</b><small>${reason(kind)} · ${minutes(g.minutes.reduce((a,b)=>a+b))}${saved?' · '+count(done)+'/3':''}</small></span>
        <strong>${s.open?t('Close','收起'):t('View plan','查看计划')}</strong>
      </button>
      <section id="rp-${s.surface}" class="rp-body" ${s.open?'':'hidden'}>
        <div class="rp-controls">
          <label>${t('Focus','提升方向')}<select data-rp-field="skill">${s.list.map((row,i)=>`<option value="${i}" ${row===pick?'selected':''}>${esc(row.label)}${row.kind==='saved'?'':' · '+reason(row.kind)}</option>`).join('')}</select></label>
          <label>${t('Per day','每天投入')}<select data-rp-field="pace">${[15,30,60].map(n=>`<option value="${n}" ${pace===n?'selected':''}>${minutes(n)}</option>`).join('')}</select></label>
        </div>
        ${excerpt?`<blockquote><b>${t('Job advert','岗位原文')}</b> ${esc(excerpt)}</blockquote>`:''}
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
          ${s.apply&&!s.writing?button('evidence',t('Add my project','补充项目经历'),'solid'):''}
          ${window.HTInterview?.rehearse?button('practise',t('Practise this in English','练习英文面试')):''}
          ${s.surface==='today'?`<a href="#journal">${t('Record my project','记录项目')}</a>`:''}
        </div>
        ${s.writing&&s.apply?evidence(s):''}
        <div class="rp-foot">
          ${saved?`<a href="#today">${t('My plan','我的计划')}</a>${button('unpin',t('Remove practice','移除练习'),'link')}`:button('pin',t('Add to my plan','加入我的计划'),'link')}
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
        if(!confirm(t('Remove this practice and its progress? Your CV stays unchanged.','移除这个练习及其进度？简历会保留。')))return;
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
      case 'evidence':s.writing=true;return refresh('[data-rp-field=project]',true);
      case 'close-note':s.writing=false;return refresh('[data-road=evidence]');
      case 'insert':{
        const data=form(s),line=engine.bullet(data);
        if(!s.writing||!data.confirm||!line||!s.apply)return;
        const next=engine.insert(s.text,line);
        if(!next)return tell(t('Already added, or the CV would exceed 20,000 characters.','项目已存在，或加入后将超过 20,000 字符。'));
        if(!general(s.key)&&!window.HTDirections.evidenceLine(skillFor(s.key),line)){
          const note=t('Name the skill you actually used in your action, or change the focus.','请在个人贡献中说明实际用过的这项技能，或切换提升方向。');
          el.closest('.rp').querySelector('[data-rp-error]').textContent=note;return;
        }
        const key=s.key;
        s.writing=false;s.open=false;s.key='';
        if(!s.apply(next,s.text)){
          s.key=key;s.writing=true;s.open=true;
          data.confirm=false;
          refresh('[data-rp-field=confirm]');
          return tell(t('Check the latest draft and re-score it before adding this project.','请核对最新草稿并复评，再加入这个项目。'));
        }
        s.forms.delete(key);
        tell(t('Project added to the draft and re-scored. Your source is unchanged.','已加入草稿并复评，原稿保留。'));
        return;
      }
    }
  });
  document.addEventListener('change',e=>{
    const el=e.target;
    if(!el.matches('[data-rp-field],[data-rp-step]'))return;
    const [s,refresh]=context(el);
    if(!s)return;
    const key=el.dataset.rpField;
    if(el.hasAttribute('data-rp-step')){
      const i=Number(el.dataset.rpStep),bit=1<<i;
      const mask=records().find(r=>r.key===s.key)?.done||0;
      update(s,{done:el.checked?mask|bit:mask&~bit});
      return refresh('[data-rp-step="'+i+'"]');
    }
    if(key==='skill'){
      s.key=s.list[Number(el.value)].key;s.writing=false;
      return refresh('[data-rp-field=skill]');
    }
    if(key==='pace'){
      update(s,{pace:Number(el.value)});return refresh('[data-rp-field=pace]');
    }
    if(key==='journal'&&el.value){
      const lines=HTPath.projects()[Number(el.value)]?.split('\n');
      if(!lines||lines.length<3)return;
      const [project,action,...rest]=lines;
      s.forms.set(s.key,{project,action,outcome:rest.join(' '),confirm:false});
      refresh('[data-rp-field=action]');
    }
  });
  document.addEventListener('input',e=>{
    const el=e.target,field=el.dataset.rpField;
    if(!['action','project','outcome','confirm'].includes(field))return;
    const [s]=context(el);
    if(!s?.writing)return;
    const box=el.closest('.rp-proof'),data=form(s);
    if(field==='confirm')data.confirm=el.checked;
    else{
      data[field]=el.value;
      data.confirm=false;box.querySelector('[data-rp-field=confirm]').checked=false;
    }
    const line=engine.bullet(data),preview=box.querySelector('[data-rp-preview]');
    preview.hidden=!line;preview.textContent=line;
    box.querySelector('[data-road=insert]').disabled=!line||!data.confirm;
    box.querySelector('[data-rp-error]').textContent=!line&&data.project&&data.action&&data.outcome?
      t('Use specific, confirmed details within the field limits.','请填写长度合适、可确认的具体事实。'):'';
  });
  function saveInterview(key){
    const skill=key.startsWith('skill:')?key.slice(6):'';
    const id=skill&&window.HTLearningGuides?.get(skill,lang)?skill:
      Object.hasOwn(interviewThemes,key)?'@talk-'+key:'';
    if(!id)return false;
    update({key:id},{});
    return records().some(item=>item.key===id);
  }
  return Object.freeze({panel,today,saveInterview,reset:surface=>surface?views.delete(surface):views.clear()});
})();
