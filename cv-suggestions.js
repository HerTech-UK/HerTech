// Optional local edits when a review returns no new wording. The advert can
// prioritise an edit but never supplies any part of the replacement text.
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const rubric=node?require('./cv-score.js'):root.HTCvScore;
  const directions=node?require('./agent-engine.js'):root.HTDirections;
  const bullet=/^[ \t]*[-•*–▪●+][ \t]+/;
  const action=/^(?:(?:analysed|analyzed|automated|built|calibrated|checked|collected|compared|conducted|configured|connected|coordinated|created|debugged|delivered|deployed|designed|developed|documented|evaluated|fixed|implemented|integrated|interviewed|launched|led|maintained|managed|measured|mentored|migrated|optimised|optimized|organised|organized|prepared|presented|processed|produced|published|ran|refactored|released|researched|reviewed|tested|trained|updated|validated|verified|wrote)\s|分析|开发|设计|编写|验证|搭建|测试|部署|调研|收集|带领|维护|优化|整理|构建|实现|组织)/i;
  const skip=/@|https?:|www\.|linkedin\.|github\.|\+?\d[\d ()-]{8,}\d|[<>|{}]|\b(?:we|they|team members|teammates|our|not|never|will|would|may|could|should|planned|expected|proposed|failed|pending|if|hope|aspire|might)\b|n['’]t\b|我们|团队负责|同事|队友|希望|准备|计划|预计|不曾|没有|尚未|未完成|目标岗位/i;
  const capital=s=>s.charAt(0).toUpperCase()+s.slice(1);

  // Keep wrapped lines inside a bullet, stopping at each section or employer.
  function* entries(text){
    const lines=[...text.matchAll(/[^\r\n]+/g)];
    for(let i=0;i<lines.length;i++){
      const start=lines[i].index,prefix=lines[i][0].match(bullet)?.[0]||'';
      let end=start+lines[i][0].length;
      if(prefix){
        const limit=i+5;
        for(let j=i+1;j<lines.length&&j<=limit&&end-start<600;j++){
          const next=lines[j][0];
          if(!/^\r?\n$/.test(text.slice(end,lines[j].index))||/[.!?。！？]\s*$/.test(text.slice(start,end))||
             bullet.test(next)||!(/^\s*[a-z\u3400-\u9fff]/.test(next))||/[:：|]/.test(next))break;
          end=lines[j].index+next.length;
          i=j;
        }
      }
      const before=text.slice(start,end);
      if(before.length>600||before.length<12||skip.test(before))continue;
      yield {start,end,before,prefix,body:before.slice(prefix.length)};
    }
  }

  function edit({prefix,body},newline,t){
    // A completed action, its object and its tool can change order together.
    // Never promote an assignment, attempt, team effort or plan to a result.
    const tool=body.match(/^(?:I )?[Uu]sed (Python|R|C\+\+|C#|TypeScript|JavaScript|Java|SQL|ROS 2|ROS|Excel|Power BI|Tableau|MATLAB|Figma|Git|React|Docker|AWS) to (test|analyse|analyze|compare|build|design|validate|develop|measure|implement|monitor|document|prototype|visualise|visualize|check|debug) ([^;:!?]+?)(\.?)$/);
    if(tool&&!/\b(?:and|or|but|try|attempt|help|support|plan|explore|to|using|with|alongside)\b|\.\s|,/i.test(tool[3])){
      const verb={test:'Tested',analyse:'Analysed',analyze:'Analysed',compare:'Compared',build:'Built',
        design:'Designed',validate:'Validated',develop:'Developed',measure:'Measured',implement:'Implemented',
        monitor:'Monitored',document:'Documented',prototype:'Prototyped',visualise:'Visualised',visualize:'Visualised',
        check:'Checked',debug:'Debugged'}[tool[2]];
      return [prefix+verb+' '+tool[3]+' using '+tool[1]+tool[4],
        t('Lead with what you did, then name the tool you used. This keeps '+tool[1]+' tied to the same task.',
          '先写你具体做了什么，再点明工具。读者能看出你把 '+tool[1]+' 用在了哪项工作上。')];
    }
    // Two explicit actions under the same job. Avoid lifting a subordinate
    // verb out of a shared, attributed or hypothetical claim.
    const split=prefix&&action.test(body)&&body.match(/^(.*?)(;|；)\s*(?:and\s+|并且|并)?(.+)$/s);
    if(split&&action.test(split[3])&&!/[;；]/.test(split[3])&&!/\b(?:helped|assisted|supported|together|jointly|my team)\b|协助|参与|共同/i.test(body)){
      const [,first,sep,last]=split;
      const stop=sep==='；'?'。':'.';
      if(first.trim().length>=8&&last.trim().length>=8)
        return [prefix+first.trimEnd()+stop+newline+prefix+capital(last),
          t('Separate two actions under the same role so the second is easier to spot.','把同一段经历里的两个行动拆成两条，让读者更容易看到第二项贡献。')];
    }
    const direct=body.replace(/^I (?:personally )?|^本人(?:亲自)?|^我(?:亲自)?/,'');
    if(direct!==body&&action.test(direct))
      return [prefix+capital(direct),t('Lead with the action you performed and keep the original scope.','用具体动作开头，保留你实际完成的工作范围。')];
    // An explicit contribution is different from an assigned responsibility.
    const contribution=body.match(/^My (?:own )?contribution was (building|writing|testing|developing|designing|implementing|validating|deploying) (.+)$/s);
    if(contribution&&!/\b(?:and|or|but|towards?|working|helping)\b|[,;:]/i.test(body)){
      const verbs={building:'Built',writing:'Wrote',testing:'Tested',developing:'Developed',designing:'Designed',
        implementing:'Implemented',validating:'Validated',deploying:'Deployed'};
      return [prefix+verbs[contribution[1]]+' '+contribution[2],
        t('State your explicit contribution directly, keeping the original task and its scope.','将你已明确承担的那一项工作提到句首，保留原有任务和范围。')];
    }
    if(!action.test(body)&&!/^I was responsible for \S|^本人负责/.test(body))return null;
    const shorter=body.replace(/^I was responsible for /,'Responsible for ').replace(/^本人负责/,'负责')
      .replace(/\bin order to (?=\w)/i,'to ').replace(/\ba total of (?=\d)/i,'').replace(/总计共(?=\d)/,'共');
    if(shorter!==body)return [prefix+shorter,t('Remove redundant wording while keeping the responsibility and any figures intact.','删去冗余措辞，保留原有职责和数字。')];
    return null;
  }

  function propose({text,role='',advert='',lang='en'}={}){
    if(!rubric||!directions||typeof text!=='string'||!text.trim()||text.length>20000)return [];
    const scan=directions.review(advert,text,'en');
    if(scan.policy.restricted)return [];
    const t=(en,zh)=>lang==='zh'?zh:en;
    const newline=text.includes('\r\n')?'\r\n':'\n';
    const options=[];
    for(const row of entries(text)){
      const change=edit(row,newline,t);
      if(!change)continue;
      const [after,why]=change;
      const {start,end,before}=row;
      if(text.indexOf(before)!==text.lastIndexOf(before))continue;
      const draft=text.slice(0,start)+after+text.slice(end);
      if(draft.length>20000||(text.trim().length>=200&&draft.trim().length<200))continue;
      const relevant=scan.skills.some(s=>s.matched&&directions.evidenceLine(s.name,before));
      options.push({before,after,draft,why,relevant});
      if(options.length===12)break;
    }
    const result=[];
    for(const {before,after,draft,why} of options.sort((a,b)=>Number(b.relevant)-Number(a.relevant))){
      const check=rubric.compare({text,draft,role,advert,lang:'en'});
      // A neutral wording edit may be useful. Keep every other guard intact.
      if(!check.improved&&!(check.before.total===check.after.total&&check.issues.length===1))continue;
      result.push({before,after,draft,why});
      if(result.length===3)break;
    }
    return result;
  }
  const api=Object.freeze({propose});
  if(node)module.exports=api;
  else root.HTCvSuggestions=api;
})(globalThis);
