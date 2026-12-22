// Local rehearsal. Detect wording to check, never infer competence or a hiring decision.
((root)=>{
  'use strict';
  function matches(advert,answer){
    if(!advert.trim())return [];
    const analyse=root.HTDirections?.review||root.HTCareer?.analyse;
    if(!analyse)return [];
    const skills=analyse(advert,answer,'en').skills||[];
    return skills.filter(x=>typeof x.name==='string'&&x.name.length<50);
  }
  const own=/\bI(?:’d|'d| would| had| have)?\s+(?:personally |then |first |also |initially |would |had |helped |chose to |decided to )?(?:built|build|test\w*|tri\w+|try|analys\w*|analyz\w*|redesign\w*|design\w*|chose|choos\w*|chang\w*|wrote|write|led|lead|organis\w*|creat\w*|measur\w*|fix\w*|investigat\w*|ask\w*|interview\w*|check\w*|work\w*|compar\w*|implement\w*|prioriti[sz]\w*|validat\w*|suggest\w*|develop\w*|propos\w*|found|find|add\w*|decid\w*|introduc\w*|ran|run|spoke|speak|took|take|identif\w*|contact\w*|improv\w*|reduc\w*|learn\w*|used?|made|make|split|collaborat\w*|explain\w*|review\w*|clarif\w*|taught|set|refactor\w*|debug\w*|present\w*|discuss\w*)\b|我(?:负责|做|组织|提出|选择|决定|分析|实现|测试|检查|设计|对比|编写|验证)/i;
  const result=/\b(?:as a result|this (?:meant|led|helped|allowed)|so that|resulted in|reduced|increased|improved|dropped|fell|rose|cut|saved|outcome|confirmed|found that|showed|revealed|reported|feedback|learnt|learned|faster|slower|fewer|more reliable|passed|from \d.+? to \d)\b|[0-9]\s*%|结果|从.+到|提高|节省|降低|减少|反馈|验证了/i;
  const reason=/\b(?:because|instead of|rather than|so that|in order to|weighed|trade[- ]off|chose|compared|priority|based on|reason|risk)\b|因为|因此|权衡|基于|考虑到/i;
  const motive=/\b(?:appeals|drawn|draws|interest\w*|motivated|excited|attracted|keen|want to|particularly|aligns|enjoy|opportunity|because)\b|吸引|感兴趣|希望/i;
  const plan=/\b(?:I would|I'd|I’d|my first step|firstly|I will|start by)\b|我会|首先/i;
  function review(turn,advert='',lang='en'){
    const t=(en,zh)=>lang==='zh'?zh:en;
    const answer=turn.answer.trim(),q=turn.question;
    const hypothetical=/\b(?:how|what|when|which) would you\b|\bimagine\b|假设/i.test(q);
    const why=/\b(?:what draws|what motivates|why (?:do|would|are|this|our|us)|appeals to|interest\w* you|attract\w* you|good next step)\b/i.test(q);
    const parts=answer.split(/(?<=[.!?。！？])\s+|[\n。！？]+|,\s+(?=I |we |this )/i).map(x=>x.trim()).filter(Boolean);
    function cue(label,pattern,hint){
      const source=parts.find(v=>pattern.test(v))||'';
      const i=source.search(pattern),start=Math.max(0,i-30);
      const quote=source?(start?'…':'')+source.slice(start,start+140)+(source.length>start+140?'…':''):'';
      return {label,quote,hint};
    }
    const checks=[
      why?cue(t('Motivation','岗位动机'),motive,t('Name one responsibility you genuinely want and say why.','指出你真正想承担的一项职责，解释原因。')):
      hypothetical?cue(t('First step','第一步'),plan,t('Start with the first action you would take in this situation.','先明确这种情况下你会做的第一件事。')):
      cue(t('Your contribution','个人贡献'),own,t('Choose one decision you made. Explain exactly what you did, even on a team project.','挑一个由你做的决定。即使是团队项目，也要说明你具体做了什么。')),
      why?cue(t('Supporting example','相关经历'),own,t('Connect that interest to a specific piece of work you did.','用自己的一个具体项目，解释这份兴趣从何而来。')):
      cue(t('Your reasoning','选择依据'),reason,t('Explain why you chose this approach and the alternative you considered.','说清为什么选这个做法，以及当时考虑过的另一个方案。')),
      hypothetical?cue(t('Checking the outcome','验证办法'),/\b(?:check\w*|measure\w*|monitor\w*|confirm\w*|validat\w*|success|feedback|test\w*)\b|验证|确认|检查|衡量/i,t('Finish with a specific check that would tell you whether the plan worked.','最后说出一个能验证方案是否有效的办法。')):
      cue(t('Outcome or learning','结果或收获'),result,t('Close with what changed, how you checked it or what you learnt. Use only real evidence.','最后交代发生了什么变化、如何验证，或你学到了什么。只使用真实证据。'))
    ];
    const skills=matches(advert,answer),mentioned=skills.filter(x=>x.matched).map(x=>x.name).slice(0,4);
    const missing=checks.find(x=>!x.quote);
    const tip=missing?.hint||t('Try cutting one background detail. Keep the decision and the evidence that explains it.','删去一句非必要背景，保留决定和支撑它的证据。');
    const words=answer.match(/[A-Za-z0-9]+(?:[’'-][A-Za-z0-9]+)*/g)?.length||0;
    checks[0].key=why?'motivation':hypothetical?'plan':'action';
    checks[1].key=why?'action':'reason';
    checks[2].key=hypothetical?'check':'outcome';
    return {checks,mentioned,tip,words};
  }
  // These are practice prompts and phrase checks, not a second assessment.
  const cues={
    action:own,reason,outcome:result,motivation:motive,plan,
    check:/\b(?:check\w*|measur\w*|monitor\w*|confirm\w*|validat\w*|success|feedback|test\w*)\b|验证|确认|检查|衡量/i,
    teamwork:/\b(?:agreed|asked|listened|discussed|resolved|negotiated|paired|shared|feedback|colleague|client|stakeholder)\b|讨论|沟通|协调|反馈/i
  };
  const topics=[
    ['reason',/\b(?:why(?! (?:this|us|our)\b)|trade[- ]?offs?|alternatives?|rationale|reasoning|chose|choice|decision)\b|为什么|权衡|决策|取舍/i],
    ['outcome',/\b(?:impact|metrics?|measurable|results?|outcomes?|quantif\w*|evidence|learn\w*)\b|结果|成果|量化|影响|证据|收获/i],
    ['action',/\b(?:your role|individual|personal\w*|contribution|ownership|specific example|you did)\b|个人|贡献|具体例子/i],
    ['check',/\b(?:validat\w*|verif\w*|test\w*|monitor\w*|check\w*)\b|测试|验证|检验/i],
    ['motivation',/\b(?:motivation|interest|why this|why us|why our)\b|兴趣|动机/i],
    ['teamwork',/\b(?:collaborat\w*|communication|stakeholders?|conflict|disagreement|teamwork)\b|协作|沟通|冲突/i],
    ['plan',/\b(?:first step|prioriti[sz]\w*|sequence|approach)\b|第一步|优先级|顺序/i],
    ['focus',/\b(?:concise|rambling|shorter|brevity|succinct|structure|pacing|cut down)\b|简洁|精简|冗长|结构|语速/i]
  ];
  function technicalGuide(skill,lang){
    const item=root.HTLearningGuides?.get(skill,lang);
    if(item&&/^https:\/\/[a-z0-9.-]+\//i.test(item.url)&&
       [item.title,item.learn,item.project,item.check].every(v=>typeof v==='string'&&v.trim())&&
       Array.isArray(item.minutes)&&item.minutes.length===3&&item.minutes.every(v=>Number.isInteger(v)&&v>0))return item;
    return null;
  }
  // Recruiter wording differs from the advert parser. In particular, a standalone
  // skill name can be shorter than its advert alias (Go vs Go programming).
  const interviewTerms=[
    ['Go',/\b(?:[Uu]s(?:e|ed|ing)|[Ww]ith|[Ii]n|[Oo]f|[Ll]earn(?:ed|t)?) Go\b|\bGo (?:code|language|routine|module|project|application)\b/],
    ['Excel',/\b(?:[Uu]s(?:e|ed|ing)|[Ww]ith|[Oo]f|[Mm]icrosoft) Excel\b/],
    ['Research publications',/\bresearch publications?\b/i],
    ['Ticket management',/\bticket management\b/i],
    ['Routing',/\brouting\b/i],['Accessibility',/\baccessibility\b/i],
    ['Communication',/\bcommunication\b/i]
  ];
  function guide(key,lang='en'){
    const t=(en,zh)=>lang==='zh'?zh:en;
    const skill=key.startsWith('skill:')?key.slice(6):'';
    const technical=skill&&technicalGuide(skill,lang);
    if(technical)return {...technical,label:skill,key,answerTip:t(
      `Describe a specific use of ${skill}. Explain one decision and how you verified the result. Identify practice projects as such.`,
      `结合具体任务说清怎样使用 ${skill}、做了什么选择、如何验证结果。练习项目请如实说明。`)};
    const items={
      action:[t('Your contribution','个人贡献'),
        t('Separate the team goal from one decision you personally made.','先说团队目标，再说自己做的一个决定。'),
        t('Open a change log, design or lab note. Pick one change you made and explain exactly how you made it.','找一条提交记录、设计稿或实验笔记，说明自己具体改了什么、怎么改的。'),
        t('Could a listener identify your work separately from the team’s?','听完能否分清你的工作和团队成果？')],
      reason:[t('Explain a trade-off','解释方案取舍'),
        t('Name two options and the constraint that mattered most.','列出两个方案和最重要的限制条件。'),
        t('Run both options on the same small example or revisit a decision note. Record one benefit and one cost.','用同一个小案例试两种方案，或回看决策记录。记下一项收益和一项代价。'),
        t('Say why you chose one option and when you would switch.','说清选择依据，以及什么情况下会改用另一种方案。')],
      outcome:[t('Show the impact','说明实际影响'),
        t('Choose one observable change for a user, team or process.','选一个用户、团队或流程中可观察的变化。'),
        t('Compare two versions using a test result or dated feedback. If you lack figures, describe what someone could do afterwards.','用测试记录或带日期的反馈对照两个版本。没有数字时，说明改动后用户能做什么。'),
        t('Finish with what changed, who benefited and how you know.','最后交代变化、受益人和验证依据。')],
      check:[t('Verify the result','验证结果'),
        t('Choose a success condition and one way the solution could fail.','确定成功条件和一种可能的失败情形。'),
        t('Try a normal case and a boundary case in a small prototype. Keep the expected and observed results.','用小原型跑一个正常场景和一个边界场景，记录预期与实际结果。'),
        t('Explain what you would check and which result would make you reconsider.','说出检查方式，以及哪种结果会让你重新考虑方案。')],
      plan:[t('Set priorities','安排优先顺序'),
        t('Identify the most urgent risk and the information you need first.','找出最紧迫的风险和最先需要的信息。'),
        t('Sketch a three-step response to the scenario. Decide what can wait and what would trigger escalation.','为题目中的情境写三步处理方案，标明可推迟的事和需要求助的条件。'),
        t('Lead with your first action and say what happens next if it fails.','先讲第一步，再说明如果不奏效会怎么办。')],
      motivation:[t('Connect to the role','联系岗位动机'),
        t('Pick one responsibility from the advert and a product or team it serves.','从岗位描述挑一项职责和对应的产品或团队。'),
        t('Find a real assignment or project where you enjoyed a similar task. Note a choice you made in it.','找一个做过的类似项目或课程作业，记下你喜欢的任务和一次具体选择。'),
        t('Explain why this particular role is the next step for you.','解释这份工作的哪一项具体职责吸引你，以及原因。')],
      teamwork:[t('Working with others','团队协作'),
        t('Identify two different needs in one real conversation.','找一次真实沟通，列出双方的不同需求。'),
        t('Use anonymised meeting notes or comments on a draft. Trace one suggestion you received to a change you made.','从匿名会议笔记或文档评论中选一条建议，找出自己据此做的修改。'),
        t('Describe what you heard, what you did and what both sides agreed.','讲清对方的观点、你的行动和双方达成的共识。')],
      focus:[t('Keep it concise','精简表达'),
        t('Write the answer to the question in one sentence.','用一句话直接回答问题。'),
        t('Underline the action and the result in your transcript. Cut one background detail but keep the evidence.','在原回答中标出行动和成果。删掉一句背景，保留能证明结果的事实。'),
        t('Check that the first sentence answers the question and the last gives evidence.','检查第一句是否切题，最后一句是否提供依据。')]
    };
    const [label,learn,project,check]=items[key]||items.action;
    const common=key==='motivation'||key==='focus';
    return {key,label:skill||label,learn,project,check,minutes:[2,5,3],
      title:common?t('National Careers Service · Interview questions','英国国家职业服务中心 · 常见面试问题'):t('National Careers Service · STAR examples','英国国家职业服务中心 · STAR 案例'),
      url:'https://nationalcareers.service.gov.uk/careers-advice/'+(common?'top-10-interview-questions':'interview-advice/the-star-method')};
  }
  function targets(turn,summary='',lang='en'){
    const keys=new Set();
    function technical(text){
      for(const skill of matches(text,'')){
        if(technicalGuide(skill.name,lang))keys.add('skill:'+skill.name);
      }
      for(const [name,rule] of interviewTerms){
        if(rule.test(text)&&technicalGuide(name,lang))keys.add('skill:'+name);
      }
    }
    function feedback(text){
      technical(text);
      for(const [key,rule] of topics)if(rule.test(text))keys.add(key);
    }
    // A comment often praises one part before asking about a different point.
    // Prefer concrete requests to incidental mentions in the praise.
    const comment=turn.feedback||'';
    const requests=comment.split(/(?:[.!?。！？]+\s*|\b(?:but|however)\b|不过|但是)/i)
      .filter(s=>/\b(?:explain|describe|add|clarify|show|give|include|try|quantify|consider|missing|unclear|more detail|next time|could|should|lacks?|improve|elaborate|practise)\b|补充|需要|建议|尝试|缺乏|还需|请|说明|改进/i.test(s));
    feedback(requests.length?requests.join(' '):comment);
    technical(turn.question);
    for(const cue of review(turn,'',lang).checks)if(!cue.quote)keys.add(cue.key);
    feedback(summary);
    if(!keys.size)keys.add('focus');
    return Array.from(keys,key=>guide(key,lang));
  }
  function marker(key,turn){
    if(!turn)return '';
    const skill=key.startsWith('skill:')?key.slice(6):'';
    const extra=interviewTerms.find(([name])=>name===skill)?.[1];
    const line=turn.answer.split(/(?<=[.!?。！？])\s+|[\n。！？]+/).find(s=>skill?
      extra?.test(s)||matches(skill,s).some(x=>x.matched&&x.name===skill)||
        !!root.HTDirections?.evidenceLine?.(skill,s):cues[key]?.test(s));
    return line?line.slice(0,200):'';
  }
  const api=Object.freeze({review,guide,targets,marker});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTVI=api;
})(globalThis);
