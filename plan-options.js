// Opportunities use public catalogue ids. Never save the advert, CV or search terms.
window.HTOpportunityPlan=(()=>{
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const kinds={
    competition:['Competition','比赛'],open:['Open source','开源贡献'],volunteer:['Volunteering','公益实践'],
    portfolio:['Portfolio','作品集'],research:['Research','研究'],community:['Community','社区活动'],
    certificate:['Certification','资格证书'],project:['Project','项目'],work:['Employment','工作经历'],skill:['Skill','技能']
  };
  const label=id=>t(...(kinds[id]||kinds.project));
  const action=(name,text,idx,style='')=>`<button type="button" class="rp-button ${style}" data-road="${name}" data-route-row="${idx}">${text}</button>`;
  const external=(url,title)=>/^https:\/\//i.test(url)?`<a href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(title)} ↗</a>`:'';
  function context(s){
    return {role:s.role||'',advert:s.advert||'',skill:s.key,lang};
  }
  function matches(s,saved){
    const q=context(s);
    const chosen=window.HTOpportunities.get(saved?.route,lang);
    const list=window.HTOpportunities.suggest(q);
    if(chosen&&!list.some(o=>o.id===chosen.id)){
      const same=list.findIndex(row=>row.kind===chosen.kind);
      if(same!==-1)list.splice(same,1);
      list.unshift(chosen);
    }
    return list;
  }
  function community(s){
    const items=window.HTPlanCommunity.suggest(context(s));
    if(!items.length)return '';
    return `<div class="rp-local"><h3>${t('From HerTech','HerTech 相关资源与活动')}</h3>
      ${items.map(x=>`<div><span>${x.kind==='event'?t('Event','活动'):t('Resource','资源')}</span>
      <div>${/^#(?:r-|uk-events\?event=)/.test(x.url)?`<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)} ↗</a>`:external(x.url,x.title)}
      <small>${[x.meta,x.reason].filter(Boolean).map(esc).join(' · ')}</small></div></div>`).join('')}</div>`;
  }
  function badge(o,i,current){
    return `<button type="button" class="rp-kind" data-road="view-route" data-route-row="${i}" aria-pressed="${current===o.id}">${label(o.kind)}</button>`;
  }
  function schedule(o,days,pace,done,chosen){
    // Keep the last day for the application. The task estimate excludes the event itself.
    const activeDays=Math.ceil(o.minutes/pace),fits=activeDays<days;
    const prep=Math.min(pace,Math.max(5,Math.floor(o.minutes/5)));
    const rows=HTPlanEngine.schedule([prep,o.minutes-prep,pace],pace);
    const titles=[t('Check the brief','核对规则'),t('Make a first version','完成初版'),t('Review the evidence','核验成果')];
    const details=[t('Check dates, entry criteria, fees and rights to publish your work on the organiser’s site.','先到主办方官网核对日期、参与资格、费用和作品公开规则。'),o.task,o.proof];
    return `<div class="rp-route-time"><b>${t('Allow '+activeDays+(activeDays===1?' day':' days')+' to prepare','预计准备 '+activeDays+' 天')}</b>
      <small>${t(o.minutes+' min prep + '+pace+' min review','准备共 '+o.minutes+' 分钟，另留 '+pace+' 分钟复盘')}</small></div>
      ${!fits?`<p class="rp-caution">${t('Apply with existing evidence first. Keep this practice for your next application.','准备时间较紧。先用已有成果投递，把这项实践留给下一次申请。')}</p>`:''}
      <ol class="rp-route-list">${rows.map(({start,end},i)=>{
        const when=start===end?t('Day '+start,'第 '+start+' 天'):t('Days '+start+'–'+end,'第 '+start+'–'+end+' 天');
        return `<li>${chosen?`<input type="checkbox" aria-label="${titles[i]}" data-rp-route-step="${i}" ${done&(1<<i)?'checked':''}>`:`<i>${i+1}</i>`}
          <div><b>${titles[i]}</b><small>${when}</small><p>${esc(details[i])}</p></div></li>`;
      }).join('')}</ol>
      ${fits?`<p><b>${t('Before applying','投递前')}</b> · ${t('Check what the advert asks for. Use a verified result and prepare to explain one trade-off.','对照岗位要求，挑选已核实的成果，准备解释一次关键取舍。')}</p>`:''}
      <small>${t('Time estimates cover preparation and review only. Check the official site for open places.','时间仅为个人准备和复盘估算。活动周期及是否开放以官网为准。')}</small>`;
  }
  function render(s,saved){
    const revision=[s.key,saved?.route,saved?.days].join(':');
    if(s.savedRevision!==revision){
      s.days=0;s.offer='';s.savedRevision=revision;
    }
    const offers=matches(s,saved);
    s.offers=offers;
    const idx=Math.max(0,offers.findIndex(o=>o.id===(s.offer||saved?.route)));
    const o=offers[idx],pace=saved?.pace||30,days=s.days||saved?.days||7;
    if(!o)return community(s);
    const chosen=saved?.route===o.id;
    return `<div class="rp-route-head">
      <div><h3>${esc(s.role||s.list.find(r=>r.key===s.key)?.label||t('Practice','实践'))}</h3>
        <small>${t('Choose one way to show what you can do.','选一项适合你的实践，做出可展示的成果。')}</small></div>
      <label>${t('Time to apply','距离投递')}<select data-rp-field="days">${[3,7,14,30].map(n=>`<option value="${n}" ${n===days?'selected':''}>${t(n+' days',n+' 天')}</option>`).join('')}</select></label>
      </div>
      <div class="rp-kinds" role="group" aria-label="${t('Practice options','实践方向')}">${offers.map((x,i)=>badge(x,i,o.id)).join('')}</div>
      <div class="rp-route">
        <h3>${external(o.url,o.title)}</h3>
        <p>${esc(o.why)}</p>
        ${schedule(o,days,pace,saved?.progress||0,chosen)}
        <div class="rp-actions">${chosen?action('forget-route',t('Remove from plan','移出计划'),idx,'link'):action('save-route',saved?.route?t('Change my practice','更换我的实践'):t('Add to plan only','只加入计划'),idx,'solid')}
        ${s.apply?action('route-note',t('Preview my results','我已有成果，预览入稿'),idx):`<a href="#journal">${t('Record my work','记录实际成果')}</a>`}
        ${window.HTInterview?.rehearse?action('route-drill',t('Practise explaining it','练习面试表达'),idx,'link'):''}</div>
        ${saved?.route?`<small>${t('In my plan','已加入计划')} · ${esc(HTOpportunities.get(saved.route,lang)?.title||'')} · ${[1,2,4].filter(n=>(saved.progress||0)&n).length}/3</small>`:''}
      </div>
      ${community(s)}`;
  }
  return Object.freeze({render,label,kinds:Object.keys(kinds)});
})();
