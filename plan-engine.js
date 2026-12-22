// Use the same advert vocabulary and evidence rules as the CV report. A
// completed lesson is progress, never evidence of professional experience.
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const directions=node?require('./agent-engine.js'):root.HTDirections;
  const rubric=node?require('./cv-score.js'):root.HTCvScore;
  const labels={
    '@impact':['Results and impact','成果与影响'],
    '@evidence':['Project evidence','项目证据'],
    '@structure':['Structure','结构与可读性'],
    '@opening':['First impression','开头吸引力'],
    '@check':['Final review','投递前核查']
  };
  const cvLink='https://nationalcareers.service.gov.uk/careers-advice/cv-sections';
  const readme='https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes';
  const metrics='https://www.gov.uk/service-manual/measuring-success/how-to-set-performance-metrics-for-your-service';
  function general(key,lang){
    const t=(en,zh)=>lang==='zh'?zh:en;
    const cv='National Careers Service · '+t('Writing a CV','简历撰写');
    const pages={
      '@impact':[metrics,'GOV.UK · '+t('Performance metrics','选择衡量指标'),[15,45,20],
        t('Pick one outcome the project was meant to change. Define how to observe it and record a starting point.','选一个项目原本希望改善的结果，明确如何观察它，记录改动前的情况。'),
        t('Try the same task before and after your change. Keep the input, outputs and test conditions together.','在相同条件下，用同一任务对比改动前后的表现。保留输入、输出和测试条件。'),
        t('Record what actually changed, even if it was mixed. Without a baseline, describe a real use or a deliverable instead of a percentage.','记录真实变化，包括没有改善的地方。没有基准数据时，写清谁用了成果或交付了什么，省略百分比。')],
      '@evidence':[readme,'GitHub Docs · README',[15,60,20],
        t('Choose one advertised task. Identify a small example you can demonstrate without sharing private data.','从岗位职责选一项，用公开或虚构材料设计一个可演示的小任务。'),
        t('Make one working example, from an input to a visible output. Document the decision you made and an alternative you rejected.','做出一份有输入和结果的作品，记录你做的决定、理由和放弃的另一种方案。'),
        t('Ask someone to reproduce it from your notes. Record where they got stuck and what you changed.','请人按说明复现，记录对方卡住的地方和你做的调整。')],
      '@structure':[cvLink,cv,[10,15,10],
        t('Check which headings are easy to find in plain text.','把简历转成纯文本，找出不容易识别的分区标题。'),
        t('Give each section a separate heading. Split a long paragraph into actions and remove any unfinished notes.','每个分区标题单独一行，把长段落拆成行动要点，删掉未完成的标记。'),
        t('Check the export against the original for missing dates, skills and employers, then re-score it.','对照原稿检查导出版本的日期、技能和雇主，重新评分。')],
      '@opening':[cvLink,cv,[10,15,10],
        t('Find the first requirement you can support with real work.','挑出第一项你有实际经历支撑的岗位要求。'),
        t('Move a relevant example into the first two lines. Start with what you built, tested or decided.','把相关项目提到开头两行，写清你做出了什么、测试了什么或做了哪项决定。'),
        t('Ask a reader to name your contribution after seeing only the opening. Check their answer against your source.','请人只读开头，说出你的贡献，再核实对方理解的内容是否准确。')],
      '@check':[cvLink,cv,[10,15,10],
        t('Read the essential criteria again. Mark the lines you can support.','重读岗位硬性要求，标出有证据支撑的原句。'),
        t('For each claim, find one artefact or decision you can explain in an interview.','给每个关键陈述找出一份作品或一项能在面试中讲清的决定。'),
        t('Check dates, project links and your personal contribution against the originals before submitting.','投递前核对日期、作品链接和本人贡献。')]
    };
    const [url,title,minutes,learn,project,check]=pages[key]||pages['@evidence'];
    return {url,title,minutes,learn,project,check};
  }

  function items({text,role='',advert='',keywords=[],lang='en'}){
    const zh=lang==='zh';
    const job=String(advert||'').slice(0,8000).trim();
    const description=job.toLowerCase()===String(role).trim().toLowerCase()?'':job;
    const score=rubric.evaluate({text,role,advert:description,lang:'en'});
    const rows=directions.review(description,text,'en').skills;
    const translated=zh?directions.review(description,text,'zh').skills:rows;
    const result=[];
    // A lone term can guide practice even when there is too little to score
    // role fit. Reuse only the rubric's evidence checks for that skill.
    const evidence=!score.hasFit&&rows.length===1
      ?rubric.evaluate({text,advert:'Skills\n'+description,lang:'en'}):score;
    rows.forEach(({name,excerpt},i)=>{
      const required=/\b(?:must|essential|required|mandatory)\b|必须|必备/i.test(excerpt);
      const optional=/\b(?:desirable|preferred|optional|nice to have|bonus)\b|加分项|优先/i.test(excerpt);
      const kind=evidence.applied.includes(name)?'practise':evidence.matched.includes(name)?'show':'learn';
      const rank=(kind==='practise'?100:kind==='show'?1:2)+(optional?4:required?-1:0);
      result.push({key:name,label:translated[i]?.name||name,excerpt,kind,rank});
    });
    for(const x of score.dimensions){
      if(x.id==='fit'||!x.weight||x.score===100)continue;
      result.push({key:'@'+x.id,kind:'review',label:labels['@'+x.id][zh?1:0],rank:3+x.score/100,excerpt:''});
    }
    // Suggestions from a review are not confirmed job requirements. Only
    // match against the fixed local skill vocabulary and never use CV content
    // or model output in external link targets.
    if(Array.isArray(keywords))for(const term of keywords.slice(0,12)){
      if(typeof term!=='string'||!term.trim()||term.length>60)continue;
      const matches=directions.review(term,text,'en').skills;
      const local=zh?directions.review(term,text,'zh').skills:matches;
      for(const [i,s] of matches.entries()){
        if(!s.matched&&!result.some(x=>x.key===s.name))
          result.push({key:s.name,label:local[i]?.name||s.name,kind:'extra',rank:8,excerpt:''});
      }
    }
    if(!result.length)result.push({key:'@check',label:labels['@check'][zh?1:0],kind:'review',rank:4,excerpt:''});
    return result.sort((a,b)=>a.rank-b.rank);
  }
  function guide(key,lang){
    if(Object.hasOwn(labels,key))return general(key,lang);
    const entry=root.HTLearningGuides?.get(key,lang);
    if(entry&&/^https:\/\/[a-z0-9.-]+\//i.test(entry.url)&&entry.minutes?.length===3&&entry.minutes.every(v=>Number.isInteger(v)&&v>0))return entry;
    return general('@evidence',lang);
  }
  function schedule(minutes,pace){
    const perDay=[15,30,60].includes(pace)?pace:30;
    let total=0;
    return minutes.map(length=>{
      const start=1+Math.floor(total/perDay);
      total+=length;
      return {start,end:Math.ceil(total/perDay),length};
    });
  }
  function bullet({project,action,outcome}={}){
    const clean=(value,max)=>typeof value==='string'&&value.length<=max?value.trim().replace(/\s+/g,' '):'';
    const facts=[clean(project,100),clean(action,500),clean(outcome,360)];
    const placeholder=/\[[^\]]+\]|【待|_{3,}|\b(?:TODO|TBD|TBC|XX+)\b|\bX\s*%|待(?:补充|确认|核实|填写)/i;
    const unknown=/^(?:n\/?a|unknown|unsure|not sure|to be confirmed|pending|不确定|不清楚|未知|暂无)[.。!！?？]*$/i;
    if(facts.some(x=>x.length<2||!/[\p{L}\p{N}]/u.test(x)||placeholder.test(x)||unknown.test(x)||/\d\s*[%％]?\s*[?？]/.test(x)))return '';
    return facts[0]+'\n- '+facts[1]+( /[.!?。！？]$/.test(facts[1])?' ':/[一-鿿]/.test(facts[1])?'。':'. ')+facts[2];
  }
  function insert(text,block){
    const original=text.trim();
    if(!block||original.includes(block))return '';
    const heading=/^[ \t]*(?:#{1,6}[ \t]+)?(\*\*|__)?(?:(?:selected|key|technical|personal|academic|research|relevant|university) )*(?:projects?|项目(?:经历|经验|成果)?)[:：]?\1[ \t:：]*$/im.exec(original);
    const pos=heading&&heading.index+heading[0].length;
    const draft=heading?original.slice(0,pos)+'\n'+block+original.slice(pos):original+'\n\n'+(/[一-鿿]/.test(block)?'项目经历':'Projects')+'\n'+block;
    return draft.trim().length<=20000?draft.trim():'';
  }
  const api=Object.freeze({items,guide,schedule,bullet,insert,labels});
  if(node)module.exports=api;
  else root.HTPlanEngine=api;
})(globalThis);
