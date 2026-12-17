/* Optional, first-party pilot. No backfill, text, revenue inference or third-party tracker.
 * New events are accepted only after opt-in. A remote participant can leave from any device. */
(() => {
  'use strict';
  const t = (en, zh) => lang==='zh' ? zh : en;
  const uuid4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const dayMs = 86400000;
  const key = () => 'ht-pilot-v1:'+(me?.id || 'guest');
  const canShare = () => !!(sb && me && !isAdmin() && !db.failed && location.protocol==='https:');
  const session = () => ({owner:me?.id, key:key(), epoch:accountEpoch});
  const current = s => s.key===key() && s.epoch===accountEpoch;
  const opts = {local:1,shared:1,stopped:1};
  const notices = new Map(), busy = new Set();
  const notice = (s,en,zh) => { if(current(s)) notices.set(s.key,[en,zh]); };
  const iso = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
  function read() {
    try {
      const data=JSON.parse(localStorage.getItem(key())||'null');
      if(!data || !Object.hasOwn(opts,data.mode)) return null;
      if(data.mode==='shared' && (!me || !uuid4.test(data.token)))return null;
      const events=Array.isArray(data.events) ? data.events.filter(e=>e && iso(e.day) &&
        (e.kind==='interest'||(e.kind==='role' && uuid4.test(e.id)))) : [];
      return {mode:data.mode,events,token:data.mode==='shared'?data.token:undefined};
    } catch { return null; }
  }
  function save(s,value) {
    if(!current(s))return false;
    try {
      if(!value)localStorage.removeItem(s.key);
      else localStorage.setItem(s.key,JSON.stringify(value));
      return true;
    } catch {
      notice(s,'Storage unavailable. Check your browser settings.','本机存储不可用，请检查浏览器设置。');
      return false;
    }
  }
  function stats(events) {
    const jobs=events.filter(e=>e.kind==='role');
    const first=jobs[0]?.day;
    const repeat=jobs.some(e=>e.day>first && Date.parse(e.day)-Date.parse(first)<=7*dayMs);
    return {count:jobs.length,first,repeat,interested:events.some(e=>e.kind==='interest')};
  }
  function metric(label,value) {
    return `<div class="hp-cell"><span>${label}</span><strong>${value}</strong></div>`;
  }
  const button=(action,label,primary=false)=>`<button type="button" data-hp="${action}" class="${primary?'primary':''}" ${busy.has(key())?'disabled':''}>${label}</button>`;
  function body() {
    const cfg=read(), mode=cfg?.mode, on=mode==='local'||mode==='shared', mine=stats(cfg?.events||[]);
    const state=mode==='shared'?t('Shared pilot','已参与试点'):mode==='local'?t('This browser only','仅限本机'):t('Off','未开启');
    const message=notices.get(key());
    const no=t('No','未点击'), yes=t('Yes','已点击');
    const repeat=!mine.first?'—':mine.repeat?t('Yes','已复用'):
      Date.parse(ukDate())-Date.parse(mine.first)>7*dayMs?t('No','未复用'):t('In progress','观察中');
    return `<div class="hp-body">
      <div class="hp-top"><strong>${t('My application activity','我的申请记录统计')}</strong><span>${state}</span></div>
      <p>${t('Optional. Count newly confirmed application versions and clicks on pack feedback by UK date and random role ID. This never records CV text, job details, answers or messages. You can use every feature with tracking off.',
      '自愿开启，不影响任何功能。只记录新确认的申请版本和申请包反馈点击，按英国日期与随机岗位编号去重。不记录简历、职位内容、面试回答或消息。')}</p>
      ${on?`<div class="hp-grid">
        ${metric(t('Roles confirmed','已确认岗位'),mine.count)}
        ${metric(t('Another role on days 1–7','7 天内跨日新岗位'),repeat)}
        ${metric(t('Pack feedback clicked','点击申请包反馈'),mine.interested?yes:no)}
      </div>
      <p>${t('These counts cover this browser. A confirmation is not a download or a submitted application. A click is not a purchase.',
      '此处仅统计本浏览器。确认版本不代表下载成功或实际投递，点击反馈不代表购买。')}</p>`:''}
      <p>${t('Local counts stay in this browser until cleared. Avoid shared devices.','本机记录保留在此浏览器，直至清除。公用设备请勿开启。')}
      ${mode==='shared'||canShare()?t(' Sharing sends only new events to HerTech linked to your account. Admins see totals. Leaving deletes shared records across devices and clears this browser.','选择参与试点后，新动作会与账号关联并发送给 HerTech，管理看板仅展示合计。退出可删除账号下全部试点记录并清除此浏览器的统计。'):''}</p>
      <div class="hp-actions">
        ${!cfg?button('local',t('Count on this device','仅在本机统计')):''}
        ${mode!=='shared'&&canShare()?button('share',t('Join and share new activity','同意参与并分享后续统计'),true):''}
        ${mode==='local'?button('clear',t('Turn off and clear local counts','关闭并清除本机统计')):''}
        ${mode==='shared'||mode==='stopped'||canShare()?button('leave',mode==='shared'?t('Leave and delete records','退出并删除统计'):t('Delete pilot data on my account','删除账号下的试点记录')):''}
      </div>
      <p role="status" aria-live="polite">${busy.has(key())?t('Updating…','正在更新…'):message?t(...message):mode==='stopped'?t('Sharing paused. Retry deletion when online.','已停止本机分享，联网后请重试删除云端记录。'):''}</p>
      <a class="hp-more" href="#privacy">${t('Privacy policy','隐私政策')} ↗</a>
    </div>`;
  }
  function panel() {
    return `<details class="hp-panel" data-no-translate><summary>${t('Optional activity counts','申请统计与试点选择')}<span>${t('Manage','管理')}</span></summary><div data-hp-body>${body()}</div></details>`;
  }
  function page() {
    return `<section class="home hp-page" data-no-translate><a href="#studio" class="back">← ${t('Career studio','求职工作台')}</a><h1>${t('My pilot settings','我的试点设置')}</h1><div class="hp-panel" data-hp-body>${body()}</div>${dashboard()}</section>`;
  }
  function dashboard() {
    if(!isAdmin())return '';
    return `<section class="hp-panel hp-admin" data-no-translate>
      <div class="hp-top"><h2>${t('Career studio pilot','求职工作台试点')}</h2>${button('summary',t('Load totals','查询汇总'))}</div>
      <p>${t('Opted-in accounts only. Local counts and administrators are excluded. Totals reflect reported actions, not verified submissions or sales.',
      '仅汇总同意分享的账号，排除本机模式和管理员。数据来自用户端动作，不代表实际投递或成交。')}</p>
      <div data-hp-dashboard role="status" aria-live="polite"></div></section>`;
  }
  function totals(data) {
    const names=['enrolled','first_role','next_role','mature','repeat','interest'];
    if(!names.every(n=>Number.isSafeInteger(data?.[n])&&data[n]>=0)||
       data.repeat>data.mature||data.mature>data.first_role||data.next_role>data.first_role||data.first_role>data.enrolled)throw Error();
    const rate=data.mature?(100*data.repeat/data.mature).toFixed(1)+'%':'—';
    return `<div class="hp-grid">
      ${metric(t('Participants','试点账号'),data.enrolled)}
      ${metric(t('First confirmed role','确认首岗'),data.first_role)}
      ${metric(t('2+ roles','确认至少两岗'),data.next_role)}
      ${metric(t('7-day repeat rate','7 天跨日复用率'),rate)}
      ${metric(t('Repeat / eligible','复用人数 / 到期人数'),data.repeat+' / '+data.mature)}
      ${metric(t('Pack feedback clicks · people','点击申请包反馈人数'),data.interest)}
    </div>
    <p>${t('Counts begin at opt-in. Later edits to one role never count twice. Repeat rate covers only accounts with seven full UK calendar days after first confirmation and measures a different role on days 1–7. Feedback measures unique clickers after first confirmation, not orders.',
      '从授权后开始统计。同一随机岗位编号多次修改只计一次。复用分母为确认首岗后已过完整 7 个英国自然日的账号，分子为其后第 1–7 天确认新岗位的人数。反馈只计首岗确认后点击的去重人数。')}</p>
    <p><b>${t('Verified orders','真实订单')}</b> · ${t('Not connected to billing. No conversion rate is inferred.','尚未接入订单数据，不计算付费转化率。')}</p>`;
  }
  function mount() {
    for(const el of document.querySelectorAll('[data-hp-body]'))el.innerHTML=body();
  }
  async function aggregate(button) {
    if(!isAdmin()||!sb)return;
    const s=session(),el=button.closest('.hp-admin')?.querySelector('[data-hp-dashboard]');
    if(!el)return;
    button.disabled=true;
    el.textContent=t('Loading…','正在查询…');
    const valid=()=>current(s)&&el.isConnected&&isAdmin();
    try {
      const r=await sb.rpc('pilot_admin_counts');
      if(r?.error)throw Error();
      if(valid())el.innerHTML=totals(r.data);
    } catch {
      if(valid())el.textContent=t('Totals unavailable. Check the connection and database migration 011.','汇总暂不可用，请检查连接及数据库迁移 011。');
    } finally { if(valid())button.disabled=false; }
  }
  async function manage(action) {
    const s=session(),cfg=read();
    if(busy.has(s.key))return;
    notices.delete(s.key);
    if(action==='local' && !cfg){save(s,{mode:'local',events:[]});mount();return;}
    if(action==='clear' && cfg?.mode==='local'){save(s,null);mount();return;}
    if(action!=='share'&&action!=='leave')return;
    if(action==='share'&&(!canShare()||cfg?.mode==='shared'))return;
    if(action==='leave'&&(!s.owner||!confirm(t('Delete all pilot records for your account and local counts here? Your applications are unaffected.',
       '删除账号下全部试点记录和当前浏览器的统计？不会删除任何申请材料。'))))return;
    if(action==='leave')save(s,{mode:'stopped',events:[]});
    else if(!save(s,cfg)){mount();return;}
    busy.add(s.key);mount();
    try {
      if(!sb)throw Error();
      const r=await sb.rpc(action==='share'?'pilot_join':'pilot_leave',{p_member:s.owner});
      if(r?.error||!r)throw Error();
      if(!current(s))return;
      if(action==='leave'){
        if(r.data!==true)throw Error();
        if(save(s,null))notice(s,'Pilot records deleted.','试点记录已删除。');
      }else{
        if(!uuid4.test(r.data))throw Error();
        if(save(s,{mode:'shared',events:cfg?.events||[],token:r.data})){
          notice(s,'Sharing new actions only.','已开启，仅分享之后的新动作。');
        }
      }
    } catch {
      if(action==='leave')notice(s,'Sharing stopped locally. Retry account deletion here when online.','已在本机停止统计，云端试点记录尚未确认删除，请联网重试。');
      else notice(s,'Sharing unavailable. You can still use local counts.','暂时无法开通试点分享，可使用本机统计。');
    } finally {
      busy.delete(s.key);
      if(current(s))mount();
    }
  }
  async function send(s,token,e) {
    try {
      const r=await sb.rpc('pilot_record',{p_member:s.owner,p_token:token,p_kind:e.kind,p_role:e.id||null});
      if(r.error||r.data!==true)throw Error();
    } catch {
      if(!current(s)||read()?.token!==token)return;
      notice(s,'This action was saved here but sharing could not be confirmed. It will not be retried.','已保留本机统计，本次分享未确认，不会自动补传。');
      mount();
    }
  }
  function record(kind,d) {
    const s=session(), cfg=read();
    if(!cfg||cfg.mode==='stopped'||busy.has(s.key))return false;
    const e={kind,day:ukDate()};
    if(kind==='role') {
      if(!d||d.sample||!d.frozen||!d.confirmed||!d.ad)return false;
      if(!uuid4.test(d.pilotId)){
        if(!window.crypto?.randomUUID)return false;
        d.pilotId=window.crypto.randomUUID();
      }
      e.id=d.pilotId;
    }
    if(kind==='interest'&&!cfg.events.some(x=>x.kind==='role'))return false;
    if(cfg.events.some(x=>x.kind===kind&&(kind==='role'?x.id===e.id:x.day===e.day)))return false;
    cfg.events.push(e);
    if(!save(s,cfg))return false;
    if(cfg.mode==='shared' && canShare())void send(s,cfg.token,e);
    mount();
    return true;
  }
  function complete(d) {
    try{return record('role',d);}catch{return false;}
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-hp]');
    if(b && !b.disabled){
      if(b.dataset.hp==='summary')void aggregate(b);
      else void manage(b.dataset.hp);
    }
    if(e.target.closest('[data-pilot-interest]'))record('interest');
  });
  window.addEventListener('storage',e=>{if(e.key===key()||e.key===null)mount();});
  window.HTPilot=Object.freeze({panel,page,dashboard,mount,complete});
})();
