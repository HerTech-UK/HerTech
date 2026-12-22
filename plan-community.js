// Lookup only. Use the public catalogue already loaded by the site and keep all
// job text, member details and group posts out of navigation and display labels.
(function(root){
  'use strict';
  const common=typeof module==='object'&&module.exports;
  const directions=common?require('./agent-engine.js'):root.HTDirections;
  const guides=common?require('./learning-guides.js'):root.HTLearningGuides;
  const fields=[
    ['AI & machine learning','人工智能与机器学习',/\b(?:AI|ML|machine learning|artificial intelligence|deep learning|neural networks?|LLMs?|NLP|computer vision|PyTorch|TensorFlow)\b|人工智能|机器学习|神经网络|深度学习|大语言模型|计算机视觉/i],
    ['Data analytics','数据分析',/\b(?:data analy\w+|business intelligence|data visuali[sz]ation|Power BI|Tableau|Looker)\b|数据分析|商业智能|数据可视化/i],
    ['Data science','数据科学',/\b(?:data scien\w+|predictive modelling)\b|数据科学/i],
    ['Data engineering','数据工程',/\b(?:data engineer\w*|data pipelines?|ETL|Airflow|big data)\b|数据工程|数据管道|大数据/i],
    ['Robotics','机器人',/\b(?:robot(?:s|ics)?|ROS ?2?|mechatronics|autonomous systems)\b|机器人|机电一体化/i],
    ['Embedded systems','嵌入式系统',/\b(?:embedded|firmware|microcontrollers?|Arduino|IoT|electronics?|hardware design)\b|嵌入式|物联网|硬件设计/i],
    ['Product & UX design','产品与体验设计',/\b(?:UX|UI|user experience|product design\w*|user research\w*|Figma|usability)\b|交互设计|产品设计|用户体验|用户研究/i],
    ['Product management','产品管理',/\bproduct (?:manage\w*|owners?|strategy|leadership)\b|产品经理|产品管理/i],
    ['Software development','软件开发',/\b(?:software (?:develop\w*|engineer\w*)|programming|coding|algorithms?|data structures?|system design)\b|软件开发|软件工程|编程|算法|数据结构/i],
    ['Web development','网页开发',/\b(?:front[ -]?end|full[ -]?stack|web develop\w*|JavaScript|TypeScript|React(?:JS)?|Vue(?:JS)?|Angular)\b|前端|全栈|网页开发/i],
    ['Backend development','后端开发',/\b(?:back[ -]?end|server[ -]?side|microservices?|API design)\b|后端|微服务/i],
    ['Mobile development','移动开发',/\b(?:mobile develop\w*|mobile engineer\w*|iOS|Android|Flutter|React Native)\b|移动开发|安卓/i],
    ['Cloud & operations','云计算与运维',/\b(?:cloud|DevOps|SRE|site reliability|platform engineer\w*|AWS|Azure|Kubernetes|Docker)\b|云计算|云平台|运维/i],
    ['Cyber security','网络安全',/\b(?:cyber(?:[ -]?security)?|information security|network security|InfoSec)\b|网络安全|信息安全/i],
    ['Testing','软件测试',/\b(?:test automation|automated testing|quality assurance|QA engineer\w*|software test\w*)\b|软件测试|自动化测试/i],
    ['Game development','游戏开发',/\b(?:game(?:s)? (?:develop\w*|design\w*|engineer\w*)|Unity|Unreal Engine)\b|游戏开发|游戏设计/i],
    ['Business analysis','业务分析',/\bbusiness analy\w+\b|业务分析|商业分析/i],
    ['Technical writing','技术写作',/\b(?:technical writ\w*|API documentation)\b|技术写作|技术文档/i]
  ];
  const categories=new Map([['Learning','学习'],['Job hunting','求职'],['Courses & skills','课程与技能'],['Tools','工具'],['Communities & events','社群与活动']]);
  const clean=(s,n=160)=>typeof s==='string'?s.slice(0,n).trim():'';
  const publicText=(s,n)=>clean(s,n).replace(/[\r\n\t]+/g,' ');
  const validId=id=>typeof id==='string'&&/^[a-z0-9_-]{1,80}$/i.test(id);
  function validDate(value){
    if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return false;
    const date=new Date(value+'T00:00:00Z');
    return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===value;
  }
  function keyword(term){
    // Use a fixed vocabulary and whole words, including punctuation in C++ or C#.
    if(term==='Go')return /\b(?:Golang|Go (?:programming|backend|services?))\b/;
    if(term==='R')return /\bR(?:Studio|\s+(?:programming|language|for data|workshop))\b/;
    const escaped=term.replace(/[.*+?^$()|[\]\\]/g,'\\$&');
    return new RegExp('(?:^|[^a-z0-9])'+escaped+'(?![a-z0-9])','i');
  }
  function topics({role,advert,skill},zh){
    const position=clean(role,200),ad=clean(advert,8000),focus=clean(skill,60);
    const rules=new Map();
    function add(label,pattern,rank){
      // The same display label can mean a whole field or an exact skill.
      const key=pattern.toString();
      if(!rules.has(key)||rules.get(key).rank<rank)rules.set(key,{label,pattern,rank});
    }
    if(guides?.get(focus))add(focus,keyword(focus),100);
    if(/^@(structure|opening|check|impact)$/.test(focus))
      add(zh?'简历':'CV',/\b(?:CVs?|resumes?|résumés?)\b|简历/i,90);
    if(focus==='@evidence')add(zh?'作品集':'Portfolio',/\b(?:portfolio[s]?|project evidence)\b|作品集/i,90);
    for(const [en,cn,pattern] of fields){
      const rank=pattern.test(position)?64:pattern.test(focus)?54:0;
      if(rank)add(zh?cn:en,pattern,rank);
    }
    for(const [text,rank] of [[position,75],[ad,46]]){
      if(!text||!directions)continue;
      for(const {name} of directions.review(text,'','en').skills){
        if(!guides?.get(name)||['Communication','Problem solving'].includes(name))continue;
        add(name,keyword(name),rank);
      }
    }
    return [...rules.values()].sort((a,b)=>b.rank-a.rank);
  }
  function rank(request={},catalogue={}){
    const zh=request.lang==='zh',t=(en,cn)=>zh?cn:en;
    const rules=topics(request,zh);
    if(!rules.length)return [];
    const {resources=[],events=[],groups=[],today}=catalogue;
    const grouped=new Set(groups.map(g=>g?.event_id));
    const found=[];
    function match(item,description,bonus,day=''){
      if(!item.title)return;
      const hit=rules.find(r=>r.pattern.test(item.title)||r.pattern.test(description));
      if(!hit)return;
      const score=hit.rank+(hit.pattern.test(item.title)?10:0)+bonus;
      const reason=hit.rank===100?t('Practise ','练习重点 · ')+hit.label:
        hit.rank===46?t('In the job description · ','岗位要求 · ')+hit.label:
        t('Related to ','相关方向 · ')+hit.label;
      found.push({score,day,item:{...item,reason}});
    }
    for(const r of resources){
      if(r?.status!=='approved'||!validId(r.id))continue;
      const meta=categories.has(r.category)?t(r.category,categories.get(r.category)):t('Resource','资源');
      match({kind:'resource',title:publicText(r.title),url:'#r-'+r.id,meta},clean(r.description,600),r.is_pick?2:0);
    }
    if(validDate(today))for(const e of events){
      if(!validId(e?.id)||!validDate(e.ends)||e.ends<today)continue;
      const team=grouped.has(e.id);
      const meta=[publicText(e.date,60)||e.ends,publicText(e.city,60),
        catalogue.offline?'':team?t('View groups','查看组队'):t('Start a group','发起组队')].filter(Boolean).join(' · ');
      match({kind:'event',title:publicText(e.name),url:'#uk-events?event='+encodeURIComponent(e.id),meta},'',team?3:1,e.ends);
    }
    found.sort((a,b)=>b.score-a.score||a.day.localeCompare(b.day));
    const output=[],seen=new Set();
    for(const {item} of found){
      if(seen.has(item.url))continue;
      seen.add(item.url);output.push(item);
      if(output.length===3)break;
    }
    return output;
  }
  function suggest(request){
    if(typeof db==='undefined'||!db.loaded)return [];
    // Resource detail routes and groups are unavailable in the offline shell.
    if(db.failed&&root.location?.protocol==='file:')return [];
    return rank(request,{
      resources:db.failed?[]:db.resources,groups:db.failed?[]:db.groups,offline:db.failed,
      events:typeof allEvents==='function'?allEvents():db.events,
      today:typeof ukDate==='function'?ukDate():new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date())
    });
  }
  const api=Object.freeze({rank,suggest});
  if(common)module.exports=api;
  else root.HTPlanCommunity=api;
})(globalThis);
