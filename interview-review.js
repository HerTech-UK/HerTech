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
    return {checks,mentioned,tip,words};
  }
  const api=Object.freeze({review});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTVI=api;
})(globalThis);
