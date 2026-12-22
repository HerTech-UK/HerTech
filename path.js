(() => {
 'use strict';
 const t=(en,zh)=>lang==='zh'?zh:en;
 const iconPath={
   home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',people:'M8 12a4 4 0 1 0 0-8 4 4 0 1 0 0 8Zm-6 9v-2a6 5 0 0 1 12 0v2m1-17a4 4 0 0 1 0 8m2 2q5 1 5 7',
   compass:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-5-4-2.5 5.5L8 16l2.5-5.5Z',
   spark:'M9 3Q10 11 18 12 10 13 9 21 8 13 1 12 8 11 9 3Zm10-1v6m-3-3h6',
   person:'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM4 21a8 6 0 0 1 16 0',
   right:'M4 12h16m-6-6 6 6-6 6',arrow:'m5 19 14-14M7 5h12v12',
   edit:'M13 5H4v15h15v-9M10 11l8-8 3 3-8 8-4 1Z',check:'m4 12 5 5L20 6',
   file:'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h6',lock:'M6 10h12v11H6ZM8 10V6a4 4 0 1 1 8 0v4m-4 5v2',
   book:'M3 4h4q5 0 5 3v14q0-3-5-3H3Zm18 0h-4q-5 0-5 3v14q0-3 5-3h4Z',
   bag:'M3 8h18v13H3ZM8 8V4h8v4M3 12q8 4 18 0M12 14v3',
   swap:'M3 7h17l-4-4m5 14H4l4 4',map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
   idea:'M9 18q0-3-2-4a7 7 0 1 1 10 0q-2 1-2 4H9Zm1 3h4m-2-3v-7m-2-2 2 2 2-2',
   plus:'M12 4v16M4 12h16',clock:'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0ZM12 6v6l4 2',
   coffee:'M3 7h13v7a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Zm13 1h2a3 3 0 0 1 0 6h-2M7 2v2m5-2v2',
   star:'M12 2l2.9 6.3 6.9.8-5 4.9 1.4 7-6.2-3.6L5.8 21l1.4-7-5-4.9 6.9-.8Z'
 };
 const ico=(name,size=20)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${iconPath[name]}"/></svg>`;
 const goals=()=>[
  ['career','bag',t('Find a job','找工作')],
  ['founder','idea',t('Start a venture','去创业')],
  ['connect','map',t('Join events','参加活动')]
 ];
 const keyFor=()=> 'ht-plan-1:'+ (me?.id||'guest');
 const roles=()=>[
  ['software',t('Software','软件开发'),['JavaScript','Web','GitHub']],
  ['design',t('Design & research','设计与用户研究'),['Figma','UX','Design']],
  ['hardware',t('Robotics & hardware','机器人与硬件'),['Robotics','Python','Arduino']],
  ['product',t('Product & delivery','产品与项目交付'),['Product','User research','Prototype']],
  ['data',t('Data & AI','数据与 AI'),['SQL','Python','Data analysis']],
  ['infrastructure',t('Cloud, IT & security','云计算、IT 与安全'),['Cloud','DevOps','Security']],
  ['creative',t('Creative technology & games','创意技术与游戏'),['Creative coding','Games','Unity']],
  ['business',t('Technical services & sales','技术服务与销售'),['Solutions','Support','Sales']],
  ['general',t('Exploring tech','还在探索'),['Tech','Networking']]
 ];
 const code=s=>esc(encodeURIComponent(s));
 const blank=()=>({goal:'career',track:'general',city:'',focus:'',skills:'',saved:false,done:[],projects:[],bookmarks:[],practice:[]});
 // Only a canonical skill label (including C++, C#, .NET, A/B testing)
 // or a fixed @topic and its progress travel with the plan.
 function cleanPractice(records){
   const result=[],seen=new Set();
   if(!Array.isArray(records))return result;
   for(const item of records){
     const {key,done,pace}=item||{};
     if(typeof key!=='string'||key.length>64||!/^(@[a-z][a-z0-9_-]*|[a-z0-9.][a-z0-9 .+#/-]*)$/i.test(key)
       ||key!==key.trim()||seen.has(key)||!Number.isInteger(done)||done<0||done>7||![15,30,60].includes(pace))continue;
     const record={key,done,pace};
     // Only public catalogue IDs may be persisted. No free text or URL.
     if(window.HTOpportunities?.get(item.route,'en')){
       record.route=item.route;
       record.days=[3,7,14,30].includes(item.days)?item.days:7;
       record.progress=Number.isInteger(item.progress)&&item.progress>=0&&item.progress<=7?item.progress:0;
     }
     result.push(record);
     seen.add(key);
     if(result.length===30)break;
   }
   return result;
 }
 let owner='',state=blank(),demo=0,edit=null;
 function read(){
   const key=keyFor();
   if(key===owner)return state;
   owner=key;state=blank();edit=null;
   try{
     const v=JSON.parse(localStorage.getItem(key)||'null');
     if(v?.saved===true&&typeof v.focus==='string'&&typeof v.skills==='string'&&typeof v.city==='string'
         &&goals().some(x=>x[0]===v.goal)&&roles().some(x=>x[0]===v.track)
         &&[v.done,v.projects,v.bookmarks].every(s=>Array.isArray(s)&&s.every(y=>typeof y==='string'))){
       state={...blank(),...v,practice:cleanPractice(v.practice)};
     }
   }catch{}
   return state;
 }
 function write(){
   if(!owner||owner!==keyFor())return false;
   try{
     if(state.saved)localStorage.setItem(owner,JSON.stringify(state));else localStorage.removeItem(owner);
     return true;
   }catch{
     state.saved=false;tell(t('Storage unavailable. This plan is only in memory.','本机存储不可用，计划只在当前页面保留。'));return false;
   }
 }
 function reset(){owner='';edit=null;state=blank();demo=0;}
 const practiceReady=()=>!!me||typeof sb==='undefined'||!sb||db.loaded;
 function practiceRecords(){return practiceReady()?read().practice.map(row=>({...row})):[];}
 function practiceSaved(){return practiceReady()&&read().saved;}
 function savePractice(records){
   if(!practiceReady()||!Array.isArray(records))return false;
   const s=read();
   s.practice=cleanPractice(records);
   return !s.saved||write();
 }
 function enablePracticeSave(){
   if(!practiceReady())return false;
   read().saved=true;
   const ok=write();
   if(edit)edit.saved=ok;
   return ok;
 }
 function goalPanel(){
   const [name,preview,rows,cta,to]=[
    [t('Your role in tech','你的科技求职方向'),t('From your first project to your next role','从做过的项目，找到下一份工作'),
     [['file',t('Explore','找方向'),t('See roles that fit your experience','看看你的经历适合哪些岗位')],['spark',t('Compare','看机会'),t('Check skills and sponsorship','核对招聘要求和签证担保原文')],['people',t('Practise','去互练'),t('Find a mock interview partner','邀请社区伙伴模拟面试')]],t('Open my career dashboard','进入我的求职首页'),'#agent'],
    [t('Your first customer','找到第一个用户'),t('Test an idea with the community','带着一个想法来社区验证'),
     [['idea',t('Define','定问题'),t('Choose one user and one problem','先说清楚想为谁解决什么问题')],['file',t('Interview','做访谈'),t('Prepare questions about real behaviour','用访谈提纲了解真实使用习惯')],['swap',t('Test','邀互测'),t('Swap prototype feedback with a peer','邀请另一位创始人互测产品')]],t('Build an interview guide','生成访谈提纲'),'#founder'],
    [t('An event companion','一起去科技活动'),t('Make a connection before the day','出发前，先认识一个朋友'),
     [['map',t('Explore','找活动'),t('Choose a city and an upcoming event','选择一座城市，看看近期活动')],['people',t('Connect','找同行'),t('Meet the people in an event group','先在同行小组里聊一聊')],['swap',t('Share','换技能'),t('Offer your time or ask for help','用你擅长的技能换一次帮助')]],t('Find an event group','查看活动组队'),'#uk-events']
   ][demo];
   return `<div class="hp-demo" id="hp-demo">
    <div class="hp-preview-label">${ico('spark',19)} HerTech Mentor</div>
    <div class="hp-tabs" role="group" aria-label="${t('Your goal','你的目标')}">${goals().map(([id,k,l],i)=>`<button type="button" data-hp-tab="${i}" aria-pressed="${demo===i}">${l}</button>`).join('')}</div>
    <div class="hp-sheet"><div class="hp-planet" aria-hidden="true"><i></i><i></i><i></i><b></b>${ico(goals()[demo][1],29)}</div>
      <div class="hp-showcase"><h2>${name}</h2><p>${preview}</p></div>
      <ol>${rows.map(([ic,l,desc])=>`<li><i>${ico(ic,16)}</i><b>${l}</b><span>${desc}</span></li>`).join('')}</ol>
      <a href="${to}">${cta} ${ico('right',17)}</a>
    </div></div>`;
 }
 function hero(){
   const s=read(),saved=s.ready||s.projects.length||s.bookmarks.length||(!me&&!!summary());
   return `<section class="hc-hero hp-hero" data-no-translate aria-labelledby="hc-title">
    <div class="hc-copy"><div class="hc-kicker"><i></i>${t('A community for women in UK tech','英国女性科技互助社区')}</div>
    <h1 id="hc-title">${t('Your future in<br>tech <span>starts here.</span>','在科技的世界里，<br><span>找到你的下一步。</span>')}</h1>
    <p>${t('Meet women across the UK, swap skills and join events together. Prepare your next application or find your first product testers.','认识英国各地的科技女性，交换技能，相约参加活动。准备下一份申请，或在社区找到第一批产品体验者。')}</p>
    <div class="hc-actions"><a class="btn primary" data-hp-start href="${saved?'#today':'#start'}">${saved?t('Resume my plan','继续我的成长计划'):t('Start my plan for free','免费开始成长计划')}${ico('right',17)}</a>
    <a class="btn hc-ai" href="#feed">${ico('people',18)}${t('Join the conversation','进社区交流')}</a></div>
    </div>${goalPanel()}</section>`;
 }
 function exchange(){
   return `<section class="hp-exchange" data-no-translate><div><div class="hc-kicker"><i></i>HerTech Exchange</div>
   <h2>${t('What could you share?','你擅长的事，正好有人需要。')}</h2>
   <p>${t('Offer half an hour of design feedback in exchange for interview practice. You can also swap items and arrange stays with members.','你帮她看半小时作品集，她陪你练一场英文面试。也可以交换闲置物品，或为异地活动找换宿伙伴。')}</p>
   <a href="#exchange" class="hp-link">${t('See open swaps','浏览正在进行的互换')} ${ico('right',17)}</a>
   </div>${HTConnect.composer()}</section>`;
 }
 const head=(pre,title,copy='')=>`<div class="hp-head"><div><div class="hc-kicker"><i></i>${pre}</div><h1>${title}</h1>${copy?`<p>${copy}</p>`:''}</div></div>`;
 const wrap=(body,extra='')=>`<section class="home hp-area ${extra}" data-no-translate>${body}</section>`;
 const action=(href,text,attr='',primary=true)=>`<a href="${href}" class="btn ${primary?'primary':''}" ${attr}>${text}${ico('right',16)}</a>`;
 const tile=(href,symbol,title,info,attrs='')=>`<a href="${href}" class="hp-tile" ${attrs}><i>${ico(symbol)}</i><span><b>${title}</b><small>${info}</small></span>${ico('right',16)}</a>`;
 const label=(key,arr)=>arr.find(x=>x[0]===key)?.[1]||'';
 const option=(v,current,l)=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(l)}</option>`;
 function start(){
   const s=read();
   if(!edit)edit={...s,goal:s.ready?s.goal:goals()[demo][0]};
   const cities=[...new Set([s.city,...eventCities().filter(v=>v!=='All'),...Object.keys(CITY_CENTRES)].filter(Boolean))].sort();
   return wrap(head('HerTech Mentor',t('What’s your next step?','你想先做哪件事？'),t('This is your private plan. You can change it whenever you like.','这份计划只有你自己可见，之后随时可以修改。'))+`
   <form class="hp-box hp-setup" id="hp-setup">
   <fieldset><legend>${t('My goal','我的目标')}</legend><div class="hp-choices">${goals().map(([g,key,name])=>`<label><input type="radio" name="goal" value="${g}" ${edit.goal===g?'checked':''}>${ico(key,22)}${name}</label>`).join('')}</div></fieldset>
   <div class="hp-fields">
    <label>${t('Area of interest','兴趣方向')}<select name="track">${roles().map(([v,l])=>option(v,edit.track,l)).join('')}</select></label>
    <label>${t('Preferred city','活动城市')}<select name="city">${option('',edit.city,t('Anywhere in the UK','英国各城市'))}${cities.map(c=>option(c,edit.city,c)).join('')}</select></label>
   </div>
   <label>${t('What would you like to accomplish?','这段时间想达成什么？')}<input name="focus" autocomplete="off" placeholder="${t('Describe one goal for this week','写下本周想完成的一件事')}" maxlength="90" value="${esc(edit.focus)}"></label>
   <label>${t('Skills you already have','你已经掌握的技能')}<input name="skills" autocomplete="off" maxlength="130" placeholder="${t('e.g. Python, Figma, user research','例如，Python、Figma、用户访谈')}" value="${esc(edit.skills)}"></label>
   <label class="hp-consent"><input type="checkbox" name="saved" ${edit.saved?'checked':''}><span>${t('Remember my plan, practice progress, projects and saved links on this device.','在本机记住我的计划、练习进度、项目记录和收藏。')}<small>${t('Unencrypted. Use a personal device. Turning this off removes the saved plan from this browser. Studio drafts have their own setting.','本机保存未加密，仅建议在私人设备上开启。取消并提交会清除本机保存的计划。求职草稿单独设置。')}</small></span></label>
   <div class="hp-ctas"><button class="primary" type="submit">${t('Open my plan','查看我的成长计划')} ${ico('right',18)}</button><a href="${s.ready?'#today':'#home'}">${t('Go back','返回')}</a></div>
   </form>`,'hp-small');
 }
 function summary(){return db.loaded?window.HTStudio?.summary?.():null;}
 function interests(s,r){
   const track=roles().find(i=>i[0]===s.track);
   return [...new Set([...(r?.missing||[]),...(r?.skills||[]),...(track?.[2]||[]),...s.skills.split(/[,，、;；]+/),s.focus].map(x=>String(x).trim()).filter(Boolean))];
 }
 function related(skills=[],role=''){
   if(!db.loaded||db.failed)return '';
   const s=read(),q=skills.length?skills:interests(s,null);
   const all=allEvents().filter(e=>e.ends>=ukDate());
   const upcoming=s.city?all.filter(e=>e.city===s.city):all;
   const resources=db.resources.filter(r=>r.status==='approved');
   const swaps=db.swaps.filter(x=>x.status==='open'&&x.author_id!==me?.id);
   const rec=window.HTCoach?.recommend?.({skills:q,resources,events:upcoming,swaps,today:ukDate()})||{};
   const matchedResources=(rec.resources||[]).filter(r=>r.status==='approved');
   const matchedSwaps=(rec.swaps||[]).filter(r=>r.status==='open');
   const resource=matchedResources[0]||resources.find(r=>r.category===(s.goal==='career'?'Job hunting':'Communities & events'))||resources[0];
   const ev=(rec.events||[])[0]||upcoming[0];
   const sw=matchedSwaps[0]||swaps.find(x=>x.type==='Skill Swap'&&x.author_id!==me?.id);
   const friend=me?matchesFor(me.id,1)?.[0]?.p:null;
   const cards=[
    resource?tile('#r-'+code(resource.id),'book',esc(resource.title),matchedResources.length?t('Related learning','相关学习资源'):t('From the library','来自资源库')):tile('#resources','book',t('Resource library','资源库'),t('Browse learning resources','查看学习资源')),
    ev?tile('#uk-events?event='+code(ev.id),'map',esc(ev.name),esc(ev.city+' · '+ev.date)):tile('#uk-events','map',t('Explore event groups','浏览活动小组'),t('See all UK events','查看英国各地的活动')),
    sw?tile('#swap-'+code(sw.id),'swap',esc(sw.title),matchedSwaps.length?t('Related swap','相关互换'):t('Community swap','社区互换')):friend?tile('#member-'+code(friend.id),'person',esc(friend.name),t('Complementary skills','技能互补的伙伴')):tile('#exchange','swap',t('Skill swaps','技能互换'),t('Offer time for practice or feedback','交换练习时间或作品反馈'))
   ];
   return `<section data-no-translate class="hp-related"><div class="hp-heading"><h2>${t('From your community','社区可以怎样帮你？')}</h2><a href="#explore">${t('Explore all','全部探索')} ${ico('right',15)}</a></div>
   <div class="hp-three">${cards.join('')}</div></section>`;
 }


 function practiceIdea(s,r) {
   const areas={
     data:t('Start with a public dataset. Check for duplicate rows and explain how you verified your clean table.','选一份公开数据，检查重复记录，再讲清你如何验证清洗后的结果。'),
     design:t('Choose a difficult sign-up step. Sketch a new version and observe one person trying it.','挑一个难用的注册步骤，画一版新流程，请一位伙伴试用并记录她卡在哪里。'),
     software:t('Build one small feature. Save a failing example and show how your fix resolves it.','做一个小功能，留下出错的例子，再展示你如何修复并验证。'),
     infrastructure:t('Document how you diagnosed a service outage and checked the fix.','记录一次服务中断的排查过程，说明你如何验证修复效果。'),
     creative:t('Record an interaction you built. Show what changed after someone tried it.','录下自己做的一次交互，展示体验者反馈带来的改动。'),
     business:t('Pick a customer problem and demonstrate how you helped resolve it.','选一个客户遇到的问题，演示你为解决它做过的具体工作。'),
     hardware:t('Record a sensor reading and one noisy case. Document your calibration and its impact.','记录一次传感器读数和一次异常情况，说明你的校准方法与实际效果。'),
     product:t('Talk to one potential user about their last attempt. Record a decision their answer changes.','问一位潜在用户上一次遇到问题时怎么做，记下她的回答改变了哪项产品决定。'),
     general:t('Choose a real job and a project where you can explain your individual contribution.','选一份真实岗位，再挑一个能说清自己具体贡献的项目。')
   };
   const skill=s.skills.split(/[,，、;；]+/)[0].trim();
   if(r?.step>=1)return t('Pick one claim in your application. Can you explain how you verified it?','挑出申请材料里的一个结论，想想你会怎样证明它。');
   return (skill?t('Build on ','从你熟悉的 ')+skill.slice(0,30)+t('. ',' 开始。'):'')+areas[s.track];
 }
 function tasks(s,r){
   const matched=(r?.missing||[]).slice(0,2).join(' / ');
   const profileTask=[t('Add a project you worked on','记录一个亲自做过的项目'),t('Save what you did in your own words.','写下你做了哪一步，交付了什么。'),'#journal',s.projects.length>0];
   const people=[t('Introduce yourself in the community','在社区介绍自己'),t('Share which event you plan to attend and invite others to join you.','发帖说说你想去的活动，邀请大家一起参加。'),'#feed',false];
   if(s.goal==='founder')return [
    [t('Plan a customer interview','准备一次用户访谈'),t('Pick one specific difficulty to investigate.','选一个需要验证的具体困难，生成访谈提纲。'),'#founder',false],
    [t('Find a prototype tester','邀请一位伙伴互测原型'),t('Agree what feedback you will exchange.','约定各自需要什么反馈，以及互测的时间。'),'#exchange',false],
    [t('Record what you learned','记下访谈后改变的决定'),t('Use the evidence to improve your prototype.','记录你观察到的行为和下一步实验。'),'#journal',s.projects.length>0]
   ];
   if(s.goal==='connect')return [
     [t('Choose one event','选一场想参加的活动'),t('Save an event from the map.','从地图中收藏活动，在讨论区介绍自己。'),'#uk-events',s.bookmarks.some(x=>x.startsWith('e:'))],people,
     [t('Offer a skill','分享你擅长的技能'),t('Draft a swap or volunteer to help a member.','起草互换邀请，或主动回应一条互换帖。'),'#exchange',false]
   ];
   return [
    [t('Review a real job advert','核对一份真实岗位要求'),t('Look for the skills, eligibility and application rules.','核对招聘原文里的技能、工作资格和申请限制。'),'#studio',Boolean(r&&!r.sample&&r.step>=1)],
    r? [t('Confirm a relevant example','确认一段与岗位相关的经历'),matched?t('Check your own evidence for ','核实自己是否有相关经历 · ')+matched:t('Check the claims in your materials before practising.','核对材料中的事实，再用它练面试。'),'#studio',!!r.frozen&&!r.sample]:profileTask,
    [t('Practise with a peer','找伙伴模拟面试'),t('Invite someone without sharing your CV.','只分享互练需求，简历内容保留在工作台。'),'#exchange',false]
   ];
 }
 function savedLinks(s){
   const rows=s.bookmarks.map(v=>{
     const id=v.slice(2),ev=v.startsWith('e:');
     const item=(ev?allEvents():db.resources.filter(r=>r.status==='approved')).find(r=>r.id===id);
     const expired=ev&&item&&item.ends<ukDate();
     return `<div class="hp-fav">${tile(item&&!expired?(ev?'#uk-events?event='+code(id):'#r-'+code(id)):(ev?'#uk-events':'#resources'),ev?'map':'book',esc(item?.name||item?.title||t('Listing unavailable','内容暂不可用')),expired?t('Past event','已结束'):ev?esc(item?.date||''):t('Resource','资源'))}${bookmark(v)}</div>`;
   });
   return rows.length?`<section class="hp-related"><div class="hp-heading"><h2>${t('Saved for later','我的收藏')}</h2><small>${s.saved?t('On this device','保存在本机'):t('Until this page is reloaded','仅本次有效')}</small></div><div class="hp-two">${rows.join('')}</div></section>`:'';
 }
 function bookmark(v){
   const marked=read().bookmarks.includes(v);
   return `<button type="button" data-no-translate class="hp-book" data-hp-book="${esc(v)}" aria-pressed="${marked}">${ico('star',15)}${marked?t('Saved','已收藏'):t('Save','收藏')}</button>`;
 }
 function today(){
   const s=read(),r=s.goal==='career'?summary():null,name=me&&profile(me.id)?.name;
   const steps=tasks(s,r);
   const status=steps.map((row,i)=>row[3]||s.done.includes(String(i)));
   const count=status.filter(Boolean).length;
   const entry=goals().find(x=>x[0]===s.goal), role=label(s.track,roles());
   const job=r?.role||r?.company||t('Current application','当前申请');
   const sub=r?(r.sample?t('Sample role','示例岗位'):r.applied?t('Submitted copy','已投版本'):[t('Role','岗位'),t('Experience','经历'),t('Documents','申请材料'),t('Practice','面试练习')][r.step]):'';
   const gaps=r?.missing?.slice(0,3).join(' / ');
   const advice=s.goal==='founder'?t('Ask what someone did the last time they faced this problem before discussing your solution.','先问对方上一次遇到这个问题时做了什么，再谈她是否愿意购买。'):s.goal==='connect'?t('Start with a shared event. Ask which session someone is most looking forward to.','从同一场活动聊起，问问她最期待哪场分享。'):r?.frozen?t('Rehearse from the exact version you prepared. Name the decision you made and what changed.','对照这份材料练习一次。讲清你做了什么决定，带来了什么变化。'):gaps?t('Check these keywords against your own experience. Only include skills you can demonstrate. ','先核实这些关键词。只写入能用亲身经历证明的技能。 ')+gaps:practiceIdea(s,r);
   const personal=s.goal==='career'&&r;
   return wrap(`<div class="hp-head hp-greeting"><div><div class="hc-kicker"><i></i>${t('My plan','我的成长计划')}</div>
    <h1>${name?esc(t('Welcome back, ','欢迎回来，')+name):t('Your next step','今天，从这里开始。')}</h1></div>
    <a class="btn" href="#start">${ico('edit',17)}${s.ready?t('Edit goals','调整目标'):t('Set my goals','设定目标')}</a></div>
    <div class="hp-board"><article class="hp-feature">
      <div class="hp-heading"><span>${ico(entry[1])}${entry[2]}</span><small>${esc(s.city||'UK')} · ${role}</small></div>
      <h2>${esc(s.focus||(personal?job:s.goal==='founder'?t('Test an idea','验证我的创业想法'):s.goal==='connect'?t('Find my community','找到同行的伙伴'):t('Prepare my next application','准备下一份申请')))}</h2>
      <p>${esc(advice)}</p>
      ${personal?`<div class="hp-last">${ico('file',16)}${esc(job)} · ${sub}</div>`:''}
      <div class="hp-ctas">${s.goal==='career'?action(r?'#studio':'#agent',r?t('Continue in studio','继续上次申请'):t('Open my career dashboard','打开我的求职首页'),r?'data-hp-resume="'+Number(r.index)+'"':''):s.goal==='founder'?action('#founder',t('Interview guide','准备访谈提纲')):action('#uk-events',t('Find a group','去活动地图组队'))}
      ${personal&&r.frozen?`<button data-hp-new>${t('Another role','申请下一个岗位')} ${ico('plus',15)}</button>`:`<a href="#journal">${t('My projects','我的项目')}</a>`}</div>
    </article>
    <section class="hp-box hp-tasks"><div class="hp-heading"><h2>${t('My checklist','本轮行动')}</h2><small id="hp-count">${count} / 3</small></div>
      <progress aria-label="${t('Progress','完成进度')}" max="3" value="${count}"></progress>
      ${steps.map(([title,detail,dest,auto],i)=>`<div class="hp-task"><input type="checkbox" data-hp-task="${i}" aria-label="${title}" ${auto?'disabled':''} ${status[i]?'checked':''}><a href="${dest}"><span><b>${title}</b><small>${esc(detail)}</small></span>${ico('right',16)}</a></div>`).join('')}
      <div class="hp-footer-note">${s.saved?t('Checklist saved on this device.','清单保存在本机。'):`<a href="#start">${t('Keep my plan on this device','让本机记住计划')}</a>`} <button type="button" data-hp-round>${t('Reset ticks','重置手动勾选')}</button></div></section>
    </div>
    <div class="hp-short">${planLinks(s.goal)}</div>
    ${window.HTRoadmap?.today()||''}
    ${r?.roles?.length>1?`<section class="hp-related"><div class="hp-heading"><h2>${t('Open applications','工作台里的岗位')}</h2></div><div class="hp-three">${r.roles.map(v=>tile('#studio','file',esc(v.role||v.company||t('Untitled','未命名岗位')),v.applied?t('Submitted','已投'):v.frozen?t('Practise','面试练习'):t('Preparing','准备中'),'data-hp-resume="'+Number(v.index)+'"')).join('')}</div></section>`:''}
    ${savedLinks(s)}${related(interests(s,r),r?.role)}
    <div class="hp-heading"><h2>${t('Community feed','社区动态')}</h2><a href="#feed">${t('See all','打开动态')} ${ico('right',16)}</a></div>
    <div class="feed feed-preview">${feedItems('talk').slice(0,4).map(feedCard).join('')}</div>
    <div class="hp-return"><a href="#community">${t('HerTech home','HerTech 首页')}</a> · <a href="#account">${t('Settings and privacy','设置与隐私')}</a></div>`);
 }
 function planLinks(goal){
   const journal=tile('#journal','file',t('Project journal','我的项目记录'),t('Capture your contribution','记录自己的工作与成果'));
   const messages=tile('#messages','people',t('Messages','我的私信'),unreadCount()?t('Unread · ','未读 · ')+unreadCount():t('Catch up with members','联系社区伙伴'));
   if(goal==='founder')return [
     tile('#founder','idea',t('Customer interviews','用户访谈'),t('Prepare an interview guide','准备访谈提纲')),
     tile('#exchange','swap',t('Prototype feedback','原型互测'),t('Exchange product feedback','邀请社区成员体验产品')),journal,messages
   ].join('');
   if(goal==='connect')return [
     tile('#feed','people',t('Discussions','社区交流'),t('Introduce yourself','发帖介绍自己')),
     tile('#uk-events','map',t('Event groups','活动组队'),t('Plan a visit together','找一场活动结伴参加')),
     tile('#exchange','swap',t('Swaps','互换'),t('Swap skills and time','交换技能和时间')),messages
   ].join('');
   return [tile('#agent','compass',t('My opportunities','求职机会'),t('Find roles that fit','根据经历寻找岗位')),journal,
     tile('#studio','file',t('Prepare','准备申请'),t('Review a role','核对岗位要求')),
     tile('#jobs','bag',t('Applications','我的投递'),t('Track saved roles','管理岗位和进度'))].join('');
 }
 function journal(){
   const s=read();
   return wrap(head(t('Private journal','私人记录'),t('What did you build?','你做了什么项目？'),t('Capture a workshop, a hackathon or a project. Only include your own work.','活动、黑客松、个人项目都可以。把你自己的贡献写具体。'))+`
    <form class="hp-setup hp-box" id="hp-journal">
    <label>${t('Project or activity','项目或活动')}<input name="project" maxlength="100" required placeholder="${t('e.g. Accessibility hackathon','例如，无障碍设计黑客松')}"></label>
    <label>${t('What I did and how','我具体做了什么，用了什么方法')}<textarea name="action" required maxlength="850" rows="3" placeholder="${t('Describe the work you did yourself','例如，我用 Python 找出了传感器记录中的重复值。')}"></textarea></label>
    <label>${t('Result or evidence','可核实的成果')}<textarea name="outcome" rows="2" maxlength="500" required placeholder="${t('Name an output, without inventing a number','没有数字也可以，写清交付了什么。')}"></textarea></label>
    <label class="hp-consent"><input type="checkbox" name="confirmed" required><span>${t('I checked this account of my own contribution.','我已确认这是我本人真实完成的工作。')}<small>${s.saved?t('Unencrypted on this device.','按计划设置保存在本机，未加密。'):t('Session only. Reloading clears these entries.','当前未开启本机保存，刷新页面会清空记录。')}</small></span></label>
    <div class="hp-ctas"><button class="primary">${t('Add to journal','加入项目记录')}</button><a href="#start">${t('Storage settings','保存设置')}</a><a href="#today">${t('My plan','返回计划')}</a></div></form>
    <div id="hp-projects">${s.projects.map((v,i)=>`<article class="hp-box hp-entry"><p>${esc(v)}</p><div class="hp-ctas"><button data-hp-use="${i}">${t('Use in a new application','带入新岗位')} ${ico('right',16)}</button><button data-hp-remove="${i}">${t('Remove','移除记录')}</button></div></article>`).join('')}</div>`,'hp-small');
 }
 function explore(){
   return wrap(head(t('Discover HerTech','探索 HerTech'),t('Learn, meet and swap','学点新东西，认识新伙伴。'))+`<div class="hp-three">
    ${tile('#search','compass',t('Search','站内搜索'),t('Topics, people and events','找话题、成员与活动'))}
    ${tile('#resources','book',t('Resource library','资源库'),t('Courses, tools and guides','课程、工具与指南'))}
    ${tile('#uk-events','map',t('Events and groups','活动地图与组队'),t('Make plans before you go','认识一起去活动的人'))}
    ${tile('#exchange','swap',t('Swaps','互换'),t('Skills, time, items and stays','技能、时间、物品与换宿'))}
    ${tile('#feed','people',t('Community discussions','社区交流'),t('Post, reply and share experiences','发帖、回帖、分享经验'))}
    ${tile('#questions','idea',t('Questions','社区问答'),t('Get advice and share yours','提问与分享经验'))}
    </div>${savedLinks(read())}${HTDiscovery.home(allEvents().filter(e=>e.ends>=ukDate()).slice(0,3))}${exchange()}${HTConnect.beanBar()}`);
 }


 function accountPage(){
   return wrap(head('HerTech',t('My account','我的空间'),me?esc(profile(me.id)?.name||''):t('You can try a private plan before joining.','访客也可以先体验私人计划。'))+
   (!me?`<div class="hp-ctas"><button class="primary" data-action="login">${t('Log in','登录')}</button><button data-action="join">${t('Join HerTech','注册')}</button></div>`:'')+
   `<div class="hp-two">
     ${tile('#today','compass',t('My plan','我的计划'),t('Tasks, projects and saved links','任务、项目与收藏'))}
     ${tile('#start','edit',t('Goals and preferences','目标与偏好'),t('Interest, skills and city','方向、技能与活动城市'))}
     ${me?tile('#member-'+code(me.id),'person',t('Public profile','公开主页'),t('Profile, visibility and talent pool','个人资料与人才库设置')):''}
     ${tile('#messages','people',t('Messages','私信'),t('Chats with members','与伙伴的对话'))}
     ${tile('#points','coffee',t('Coffee Beans','咖啡豆'),t('Balance, rewards and activity','查看余额、获得与兑换记录'))}
     ${tile('#membership','bag',t('Plans & usage','方案与用量'),t('Review your current allowances','查看现有额度和拟议方案'))}
     ${tile('#pilot','star',t('Pilot feedback','参与试点'),t('Voluntary statistics and controls','自愿选择统计范围与撤回'))}
     ${tile('#privacy','lock',t('Privacy','隐私政策'),t('Data, controls and support','数据使用与支持'))}
     ${tile('#guidelines','book',t('Community guidelines','社区守则'),t('Sharing and meeting safely','安全交流与见面'))}
     ${isAdmin()?tile('#admin','file',t('Team dashboard','团队后台'),t('Moderation, requests and pilot metrics','内容审核、请求和试点指标')):''}
    </div>
    <section class="hp-box hp-control"><h2>${t('On this device','本机隐私设置')}</h2>
     <p>${t('Your private plan and studio files have separate controls. Local copies are unencrypted. On shared devices, clear them before leaving. This does not delete account records or cloud backups.','私人计划与求职材料分别管理，本机副本未加密。在共用设备上请先清除副本。这里的操作不会删除账号记录或云端备份。')}</p>
     <div class="hp-ctas"><button data-hp-wipe="plan">${t('Clear plan and journal','清除本机计划、收藏和项目')}</button><button data-hp-wipe="studio">${t('Clear studio drafts','清除本机求职草稿')}</button></div></section>
    <div class="hp-ctas"><a href="#delete-account">${t('Request account deletion','申请删除账号')}</a>${me?`<button data-action="logout">${t('Log out','退出登录')}</button>`:''}</div>`);
 }
 const contact=()=>`<a href="mailto:${esc(CONTACT_EMAIL)}?subject=HerTech%20account%20deletion%20request">${esc(CONTACT_EMAIL)}</a>`;
 function deletion(){
   return wrap(head('HerTech',t('Request account deletion','申请删除账号'))+`<div class="hp-box hp-control">
     <p>${t('HerTech will verify the account before removing your profile, posts and associated career data. Records required for handling safety reports may be retained. This request does not cancel a separate billing agreement.','HerTech 团队将核实账号后，处理个人资料、发布内容和求职数据的删除。处理安全举报所需的记录可能需要保留。该申请不会自动取消单独的付费协议。')}</p>
     <p><a href="#membership">${t('Check your billing settings','检查订阅和账单')}</a> · <a href="#account">${t('Clear copies on this device','清理本机副本')}</a></p>
     ${me&&sb?`<form id="hp-delete"><label class="hp-consent"><input type="checkbox" required><span>${t('I request deletion of this account and its associated data. I understand completed deletion cannot be undone.','我申请删除当前账号及相关数据，并理解删除完成后无法恢复。')}</span></label><button class="danger" type="submit">${t('Submit request to the team','向团队提交删除申请')}</button><p role="status" id="hp-delete-state"></p></form>`:`<button data-action="login">${t('Log in to submit a request','登录后在线申请')}</button>`}
     <p>${t('You can also email us from your registered address. Do not send passwords or identity documents.','也可以用注册邮箱发送删除申请，请勿发送密码或身份证件。')} ${contact()}</p>
    </div>`,'hp-small');
 }
 function adminRequests(){
   return `<details class="hp-box hp-control" data-no-translate><summary>${t('Account deletion requests','账号删除申请')}</summary>
    <p>${t('Verify the request and process the data separately before closing the case. This queue does not delete accounts.','请先核对请求并另行处理数据删除，再关闭工单。工单列表不会自动删除用户。')}</p>
    <button data-hp-requests>${t('Load requests','读取待处理申请')}</button><div id="hp-requests" role="status"></div></details>`;
 }
 async function request(op,id,button){
   if(!me||!sb||((op!=='request')&&!isAdmin()))return;
   const output=document.getElementById(op==='request'?'hp-delete-state':'hp-requests');
   const uid=me.id,epoch=accountEpoch;
   if(!output||button.disabled)return;
   button.disabled=true;output.textContent=t('Checking…','正在处理…');
   try{
     const {data,error}=await sb.rpc('ht_deletion_request',{operation:op,target:id||null});
     if(error||!Array.isArray(data))throw Error();
     if(!output.isConnected||epoch!==accountEpoch||uid!==me?.id)return;
     if(op==='request'){
       if(!data.some(x=>x.member_id===uid))throw Error();
       output.textContent=t('Request recorded. The team will verify it before deleting anything.','申请已记录，团队核实后再处理删除。');return;
     }
     output.innerHTML=data.map(row=>`<p>${esc(row.requested_at?.slice(0,10))} · ${who(row.member_id)} · ${esc(row.member_id)} <button data-hp-resolve="${esc(row.member_id)}">${t('Mark handled','标为已处理')}</button></p>`).join('')||t('No open requests.','没有待处理的请求。');
   }catch{
     if(output.isConnected)output.innerHTML=t('Could not confirm a saved request. Please contact ','尚未确认请求已记录，请联系 ')+contact();
   }finally{button.disabled=false;}
 }
 function bar(key,section){
   const el=document.getElementById('hp-bottom');if(!el)return;
   const icons={home:'home',qa:'people',agent:'bag',founder:'idea',account:'person'};
   el.innerHTML=NAV.map(([id,hash,label])=>`<a href="#${hash}"${section===id?' aria-current="page"':''}><i>${ico(icons[id],21)}</i>${id==='account'?t('Me','我的'):htNav(label)}</a>`).join('');
   const back=document.getElementById('hp-work-nav');
   const row=NAV.find(item=>item[0]===section);
   back.hidden=!['qa','agent'].includes(section);
   if(back.hidden){back.replaceChildren();return;}
   const links=navChildren(row);
   const compact={qa:t('Posts','动态'),questions:t('Q&A','问答'),events:t('Events','活动'),resources:t('Library','资源'),
     agent:t('Overview','求职首页'),studio:t('Prepare','准备申请'),career:t('Applications','投递')};
   const link=([id,hash,label],short=false)=>{
     const full=htNav(label);
     return `<a href="#${hash}"${key===id?' aria-current="page"':''}>${short&&compact[id]&&(section!=='qa'||lang!=='zh')?`<span class="hn-full">${full}</span><span class="hn-mini">${compact[id]}</span>`:full}</a>`;
   };
   const career=section==='agent';
   back.setAttribute('aria-label',htNav(row[2]));
   back.innerHTML=links.slice(0,career?3:5).map(item=>link(item,true)).join('')+
    (career?`<details class="hn-tools"${links.slice(3).some(([id])=>key===id)?' data-active':''}>
     <summary>${t('Tools','工具')}<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></summary>
     <div>${links.slice(3).map(item=>link(item)).join('')}</div></details>`:'');
 }
 document.addEventListener('click',event=>{
   const tools=document.querySelector('.hn-tools[open]');
   if(tools&&(!tools.contains(event.target)||event.target.closest('a')))tools.open=false;
 });
 document.addEventListener('keydown',event=>{
   const tools=document.querySelector('.hn-tools[open]');
   if(tools&&event.key==='Escape'){tools.open=false;tools.querySelector('summary').focus();}
 });
 function pages(path){
   const rules={today,start,explore,journal,account:accountPage,'delete-account':deletion,pilot:()=>HTPilot.page()};
   return Object.hasOwn(rules,path)?rules[path]():null;
 }
 function readForm(el){
   const form=Object.fromEntries(new FormData(el));
   const s=read();
   return {...s,goal:form.goal,track:form.track,city:form.city,focus:form.focus.trim(),skills:form.skills.trim(),saved:!!form.saved};
 }
 document.addEventListener('input',e=>{if(e.target.closest('#hp-setup'))edit=readForm(e.target.closest('form'));});
 document.addEventListener('change',e=>{
   if(!e.target.matches('[data-hp-task]'))return;
   const step=e.target.dataset.hpTask,s=read();
   s.done=s.done.filter(x=>x!==step);if(e.target.checked)s.done.push(step);write();
   const n=document.querySelectorAll('[data-hp-task]:checked').length;
   document.getElementById('hp-count').textContent=n+' / 3';
   document.querySelector('.hp-tasks progress').value=n;
 });
 document.addEventListener('submit',e=>{
   if(!['hp-setup','hp-journal','hp-delete'].includes(e.target.id))return;
   e.preventDefault();
   const s=read(),form=e.target;
   if(form.id==='hp-delete')return void request('request',null,form.querySelector('button'));
   if(form.id==='hp-setup'){
     const next=readForm(form);
     if(s.saved&&!next.saved&&!confirm(t('Remove your saved plan from this device?','关闭保存后，这台设备上的计划副本将被清除。继续吗？')))return;
     if(next.goal!==s.goal||next.track!==s.track||next.focus!==s.focus)next.done=[];
     state={...next,ready:true};edit=null;write();go('#today');
   }else{
     const q=new FormData(form),lines=['project','action','outcome'].map(k=>q.get(k).trim());
     if(lines.some(v=>!v))return tell(t('Complete all fields.','请补全项目内容。'));
     if(s.projects.length>=30)return tell(t('Remove an old entry before adding more.','已保存 30 条，请先整理旧记录。'));
     s.projects.unshift(lines.join('\n'));write();render();document.getElementById('hp-projects')?.scrollIntoView({block:'center'});
   }
 });
 document.addEventListener('click',e=>{
   const btn=e.target.closest('a,button');if(!btn)return;
   const a=btn.dataset;
   if('hpTab' in a){
    const i=Number(a.hpTab);if(i===demo)return;demo=i;
    document.getElementById('hp-demo').outerHTML=goalPanel();
    document.querySelector('[data-hp-tab="'+demo+'"]')?.focus({preventScroll:true});
   }else if('hpStart' in a){edit=null;}
   else if('hpResume' in a){e.preventDefault();HTStudio.resume(Number(a.hpResume));}
   else if('hpNew' in a){HTStudio.startNew();}
   else if('hpBook' in a){
     const s=read(),key=a.hpBook,exists=s.bookmarks.includes(key);
     s.bookmarks=exists?s.bookmarks.filter(x=>x!==key):[key,...s.bookmarks];
     write();
     if(btn.closest('.hp-fav'))render();else btn.outerHTML=bookmark(key);
     tell(exists?t('Removed from my plan.','已取消收藏。'):s.saved?t('Saved to My plan.','已收藏到我的计划。'):t('In My plan until you reload. Turn on storage in settings to keep it.','已加入计划，刷新后清空。在「我的」里可开启本机保存。'));
   }else if('hpRemove' in a){
     if(confirm(t('Remove this journal entry?','确认移除这条项目记录？'))){read().projects.splice(Number(a.hpRemove),1);write();render();}
   }else if('hpUse' in a){HTStudio.fromProject(read().projects[Number(a.hpUse)]);}
   else if('hpWipe' in a){
     if(!confirm(t('Clear the selected local data? This cannot be undone.','确定清除所选本机数据？此操作不可恢复。')))return;
     let ok=false;
     if(a.hpWipe==='plan'){
       try{localStorage.removeItem(keyFor());reset();ok=true;}catch{}
     }else ok=HTStudio.clearLocal();
     render();tell(ok?t('Cleared on this device.','本机记录已清除。'):t('Could not clear local storage.','无法清除本机存储。'));
   }else if('hpRound' in a){read().done=[];write();render();}
   else if('hpRequests' in a){void request('list',null,btn);}
   else if('hpResolve' in a&&confirm(t('Confirm this request has been processed?','已完成该申请的核实与处理？')))void request('resolve',a.hpResolve,btn);
 });
 window.HTPath=Object.freeze({projects:()=>read().projects.slice(),practiceRecords,savePractice,practiceSaved,enablePracticeSave,hero,exchange,bar,pages,today,bookmark,related,adminRequests,reset});
})();
