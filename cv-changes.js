// Local comparison only. Never store drafts or send another model request.
((root)=>{
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const diff=node?require('./cv-diff.js'):root.HTCvDiff;
  const rubric=node?require('./cv-score.js'):root.HTCvScore;
  const ui=node?require('./cv-score-ui.js'):root.HTCvScoreUI;
  const directions=node?require('./agent-engine.js'):root.HTDirections;
  const symbols={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>symbols[c]);
  const signed=n=>n>0?'+'+n:String(n);
  const words=s=>s.match(/\p{Script=Han}|[\p{L}\p{M}\d]+(?:['’.-][\p{L}\d]+)*|[^\s]|\s+/gu)||[];
  // Mark only changed runs. Bound the alignment table even for a one-line PDF.
  function highlight(oldLine,newLine){
    const a=words(oldLine),b=words(newLine);
    const keepA=new Set(),keepB=new Set();
    let i=0,j=0,m=a.length,n=b.length;
    while(i<m&&j<n&&a[i]===b[j]){keepA.add(i++);keepB.add(j++);}
    while(i<m&&j<n&&a[m-1]===b[n-1]){keepA.add(--m);keepB.add(--n);}
    if((m-i)*(n-j)<=48000&&i<m&&j<n){
      const width=n-j+1,base=i,offset=j;
      const grid=new Uint16Array((m-i+1)*width);
      const pos=(x,y)=>(x-base)*width+y-offset;
      for(let x=m-1;x>=i;x--)for(let y=n-1;y>=j;y--){
        const k=pos(x,y);
        grid[k]=a[x]===b[y]?grid[k+width+1]+(/\S/.test(a[x])?3:1):Math.max(grid[k+width],grid[k+1]);
      }
      while(i<m&&j<n){
        if(a[i]===b[j]){keepA.add(i++);keepB.add(j++);}
        else if(grid[pos(i+1,j)]>=grid[pos(i,j+1)])i++;
        else j++;
      }
    }
    function mark(tokens,kept){
      let html='',run='';
      for(let k=0;k<tokens.length;k++){
        if(!kept.has(k)||run&&!tokens[k].trim()){run+=tokens[k];continue;}
        if(run){html+='<mark>'+esc(run)+'</mark>';run='';}
        html+=esc(tokens[k]);
      }
      return html+(run?'<mark>'+esc(run)+'</mark>':'');
    }
    return [mark(a,keepA),mark(b,keepB)];
  }

  const headingGroups=[
    /^(?:(?:personal|professional|career) )?(?:profile|summary|about me)$|个人简介|自我介绍|个人总结|个人概述/i,
    /^(?:(?:professional|work|relevant|employment|industry) )*(?:experience|employment|internships?|work history)$|工作经历|实习经历|职业经历/i,
    /^(?:(?:personal|selected|technical|academic|research|key|relevant) )*(?:projects?|portfolio|research experience)$|项目|作品集|研究经历/i,
    /^(?:education|qualifications|certifications|academic background)$|教育|学历|证书/i,
    /^(?:(?:technical|key|core|relevant|professional) )?(?:skills|competencies|technologies|toolkit)$|技能/i
  ];
  const group=name=>headingGroups.findIndex(re=>re.test(String(name||'').replace(/^(?:#+\s*|\*\*)|[:：*]+$/g,'').trim()));
  const digits=s=>s.match(/(?:[£$€]\s*)?\d+(?:[.,]\d+)*(?:%|倍)?/g)||[];
  const direct=s=>s.trim().replace(/^(?:[-*•–]|\d+\.)\s*/,'').split(/\s+/)[0]||'';
  const signal=s=>{
    const evidence=rubric.evidence(s);
    return {action:evidence.length>0,impact:evidence.some(x=>x.impact),scale:evidence.some(x=>x.scale)};
  };

  // Observations about the two passages. Never infer a recruiter's intent or
  // allocate the whole CV's point change to one edit.
  function explain(row,ctx){
    const {type,before,after,from,to}=row;
    const {t,skills,knownFigures,original,revision}=ctx;
    if(type==='format')return t('Check the heading, spacing or punctuation. The underlying wording is similar.','调整了标题、间距或标点，主要措辞相近。');
    if(type==='move'){
      if(to===from)return t('The order relative to nearby content changed. The wording is preserved.','这段与相邻内容的顺序改变了，原有措辞保留。');
      return to<from?t('Moved earlier so a reader reaches this work sooner.','将这段内容前移，读者可以更早看到它。'):
        t('This now comes later. Check that the most relevant evidence still comes first.','这段内容后移了。请确认和岗位最相关的经历仍然排在前面。');
    }
    if(type==='remove'){
      if(revision.toLowerCase().includes(before.trim().toLowerCase()))return t('This wording still occurs elsewhere. Check that only a duplicate was removed.','其他位置仍有相同表述，请确认只删掉了重复内容。');
      return t('This passage is no longer separate. Check that any role, date and outcome it contained are still accurate elsewhere.','这段原文没有单独保留，请核对相关职位、日期和成果是否已在别处写清。');
    }
    const figure=digits(after).find(n=>!knownFigures.has(n));
    if(figure)return t('The earlier CV did not contain “'+figure+'”. Check it against your records before applying.','原稿中没有“'+figure+'”，请对照原始记录核实后再投递。');
    const skill=skills.find(name=>directions.evidenceLine(name,after)&&!directions.evidenceLine(name,before));
    if(skill&&!directions.evidenceLine(skill,original))return t('The advert mentions '+skill+', but the earlier CV did not. Keep it only if you have used it.','岗位提到 '+skill+'，但改前的简历没有提及。请确认实际用过再保留。');
    const a=signal(before),b=signal(after);
    if(b.action&&direct(before)!==direct(after)&&/^(?:[a-z]+ed|built|led|wrote|cut|ran|grew|drove|made|won|sent|taught|set|brought|spent|met|kept)$/i.test(direct(after)))
      return t('Opening with “'+direct(after)+'” puts your contribution first. Check that it reflects your own role.','用“'+direct(after)+'”开头，先交代你做了什么。请核对是否符合你的实际分工。');
    if(b.impact&&!a.impact)return t('The new wording shows an outcome or who used the work. Verify the connection to this task.','这段现在写出了实际成果或使用者。请核实它与这项工作的关联。');
    if(b.scale&&!a.scale)return t('The size of the task is now visible here. Check that the figure belongs to this project.','这段补充了工作规模。请确认数字对应的是这个项目。');
    if(skill)return t('This passage now mentions '+skill+', a requirement in the advert. Check that it belongs with this example.','这里补充了岗位提到的 '+skill+'。请确认它确实用在这段经历中。');
    if(b.action&&!a.action)return t('This now describes an action. Check that it was your contribution and that the wording reflects your role.','这段现在写出了具体行动，请核对是否准确反映了你亲自完成的部分。');
    if(a.impact&&!b.impact)return t('The earlier outcome is less explicit here. Verify that it is still clear in the full CV.','这里对成果的表述变弱了。请检查完整简历是否还保留了这项成果。');
    if(group(after)>=0&&after.length<35)return t('A clearer section label helps a reader find this information. Check the content still belongs under it.','分区标题发生了变化，方便读者定位内容。请检查标题与下方经历是否对应。');
    if(type==='add')return t('A new passage gives this information its own place. Check it against the source CV.','这段内容现在单独列出，请对照原稿核实事实。');
    if(after.split('\n').length<before.split('\n').length)return t('Nearby lines were combined. Check that each outcome still belongs to the right task.','将相邻几行合并成一段，请核对每项成果是否仍对应原来的任务。');
    if(after.split('\n').length>before.split('\n').length)return t('Splitting the passage makes individual points easier to scan.','将一段拆成多行，方便逐条阅读。');
    if(after.length<before.length*.8)return t('The shorter wording is easier to scan. Check that no necessary context was lost.','缩短了表述，方便快速阅读。请确认关键背景没有遗漏。');
    if(after.length>before.length*1.25)return t('This passage gives more context. Verify the added details before keeping them.','这段补充了上下文，请核对新增的细节是否准确。');
    if(!a.action&&!b.action)return t('The phrasing changed. Neither passage demonstrates an action the rubric recognises. If relevant, say what you built or tested.','这里调整了措辞。前后两段都没有识别到具体行动。如果有相关经历，可以写明你做了什么、怎么验证的。');
    return t('The wording changed. Check whether it describes your contribution more precisely.','这里调整了措辞，请核对新表述能否更准确地描述你的贡献。');
  }

  function describeScore({before,after,reasons},t,lang,formatOnly){
    const change=after.total-before.total;
    let msg='';
    if(change===0){
      const equal=after.dimensions.every(d=>before.dimensions.find(old=>old.id===d.id)?.score===d.score);
      msg=equal?(formatOnly?t('Layout or labels changed. All section scores stayed the same.','仅调整格式或标题，各项得分不变。'):
        t('No score changed. The new wording earned no extra points.','各项得分都没变，这些改动没有带来额外分数。')):ui.tieReason(before,after,lang);
      if(equal&&!formatOnly&&after.hasFit&&before.applied.length===after.applied.length&&before.matched.length===after.matched.length)
        msg+=t(' Both versions mention '+after.matched.length+' job skills and show '+after.applied.length+' in context.','两版都提到 '+after.matched.length+' 项岗位技能，其中 '+after.applied.length+' 项有经历支撑。');
    }
    const dims=reasons.map(s=>'<li>'+esc(s)+'</li>').join('');
    return '<div data-diff-score><strong>'+before.total+' → '+after.total+'</strong><span class="dc-delta" data-trend="'+Math.sign(change)+'">'+
      (change?signed(change):t('Level','持平'))+'</span></div>'+
      (msg?'<div class="dc-tie">'+esc(msg)+'</div>':'')+
      (dims?'<details class="dc-breakdown"><summary>'+t('What affected the score','分数变化的原因')+'</summary><ul>'+dims+'</ul></details>':'');
  }
  function view(props,prior,draft,againstOriginal){
    const {role,advert,lang,source,t}=props;
    const held=source==='held';
    const different=!ui.sameText(prior,draft);
    const rows=different?diff.compare(prior,draft):[];
    const model=['auto','chosen','held'].includes(source)&&(!props.input||ui.sameText(prior,props.input));
    const title=held?t('Suggestion not applied','候选稿未写入'):source==='auto'?t('Draft updated','已更新草稿'):
      source==='local'?t('Local edit applied','已采用本机建议'):source==='chosen'?t('Suggestion applied','已采用候选稿'):t('Your edits','草稿改动');
    const oldLabel=againstOriginal?t('Original CV','原文'):t('Before this rewrite','本次输入');
    const newLabel=held?t('Suggestion','候选稿'):t('Current draft','当前稿');
    const labels={
      edit:t('Rewritten','改写'),add:t('Added','新增'),remove:t('Removed','删去'),
      format:t('Formatting','格式'),move:t('Reordered','调序')
    };
    const n=rows.length;
    if(!different){
      if(held&&root.HTCvRecovery)return root.HTCvRecovery.panel({surface:props.surface,role,advert,lang,text:props.text,agent:props.result?.agent,unchanged:true});
      const unchanged=t('The returned text matches the submission. Your draft is unchanged.','返回的正文与本次输入相同，当前草稿未变。');
      return '<div class="dc-none" data-diff-unchanged><b>'+t('No new wording','没有新的改写')+'</b><div>'+unchanged+'</div></div>';
    }
    const check=rubric.compare({text:prior,draft,role,advert,lang});
    const counts=new Map();
    for(const r of rows)counts.set(r.type,(counts.get(r.type)||0)+1);
    const order=['edit','add','remove','move','format'];
    rows.sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
    const formatOnly=n>0&&rows.every(r=>r.type==='format');
    const tally=order.filter(k=>counts.has(k)).map(k=>labels[k]+' '+counts.get(k)).join(' · ');
    const stats=describeScore(check,t,lang,formatOnly);
    const skills=[...new Set([...check.after.applied,...check.after.matched])];
    const ctx={original:prior,revision:draft,skills,t,knownFigures:new Set(digits(prior))};
    const explanations=new Map();
    if(model&&Array.isArray(props.result?.fixes)){
      for(const fix of props.result.fixes.slice(0,8)){
        if(!fix||typeof fix.problem!=='string'||!fix.problem.trim())continue;
        const key=group(fix.section);
        if(key!==-1&&!explanations.has(key))explanations.set(key,fix.problem.trim().slice(0,430));
      }
    }
    function item(row,index){
      const {type,before,after,from,to,section}=row;
      const [oldText,newText]=type==='edit'?highlight(before,after):[esc(before),esc(after)];
      const sectionLabel=section&&section.length<75?section:'';
      const local=t('Line ','第 ')+(from??to)+t('',' 行');
      const subtitle=sectionLabel||local;
      const groupId=group(sectionLabel);
      const feedback=type==='edit'&&explanations.get(groupId);
      if(feedback)explanations.delete(groupId);
      const pos=line=>line==null?'':' · '+t('Line '+line,'第 '+line+' 行');
      return '<details class="dc-item" data-diff-row="'+type+'"'+(!index?' open':'')+'>'+
        '<summary><span class="dc-kind">'+labels[type]+'</span><span class="dc-where">'+esc(subtitle)+'</span>'+
        '<span class="dc-number">'+(index+1)+' / '+n+'</span><span class="dc-caret" aria-hidden="true"></span></summary>'+
        '<div class="dc-detail"><div class="dc-pair">'+
          '<div class="dc-before"><b>'+oldLabel+pos(from)+'</b><div data-diff-before dir="auto">'+(oldText||t('No corresponding passage','没有对应原文'))+'</div></div>'+
          '<div class="dc-after"><b>'+newLabel+pos(to)+'</b><div data-diff-after dir="auto">'+(newText||t('No corresponding passage','没有对应段落'))+'</div></div>'+
        '</div><div class="dc-note"><b>'+t('What changed','改动说明')+'</b><span data-diff-why>'+esc(explain(row,ctx))+'</span></div>'+
        (feedback?'<div class="dc-note"><b>'+t('Section feedback','本节诊断')+'</b><span>'+esc(feedback)+'</span></div>':'')+
        '</div></details>';
    }
    const list=rows.slice(0,3).map(item).join('');
    // A pasted PDF can have one line per word. Bound the document size
    // while still making both complete versions available to inspect.
    const rest=n>80?'<details class="dc-more"><summary>'+
      t('Showing 3 of '+n+' changes. Compare full texts','共 '+n+' 处改动，已显示前 3 处。展开对照完整文本')+'</summary>'+
      '<div class="dc-detail"><div class="dc-pair"><div class="dc-before"><b>'+oldLabel+'</b><div dir="auto">'+esc(prior)+'</div></div>'+
      '<div class="dc-after"><b>'+newLabel+'</b><div dir="auto">'+esc(draft)+'</div></div></div></div></details>':
      n>3?'<details class="dc-more"><summary>'+t('See all '+n+' changes','展开全部 '+n+' 处改动')+'</summary>'+
        rows.slice(3).map((r,i)=>item(r,i+3)).join('')+'</details>':'';
    const info=n?tally:t('Only line spacing differs','只有空白或换行差异');
    return '<div class="dc-head"><div class="dc-titles"><strong>'+title+'</strong><span>'+info+'</span></div>'+stats+'</div>'+list+rest;
  }
  function panel(props){
    const {surface,base,text,lang='en',held,candidate,input}=props;
    const source=held?'held':['auto','chosen','local'].includes(props.source)?props.source:'manual';
    const draft=held?candidate:text;
    const prior=held?(input||text):source==='manual'?base:input||base;
    if(!prior||!draft||!diff||!ui||!rubric||!directions||!['studio','cv'].includes(surface))return '';
    if(source==='manual'&&ui.sameText(prior,draft))return '';
    const t=(en,zh)=>lang==='zh'?zh:en;
    const options={...props,lang,source,t};
    const multiple=!!base&&!ui.sameText(prior,base)&&!ui.sameText(prior,draft)&&!ui.sameText(base,draft);
    const heading=t('Compare wording','逐条对比');
    const first=view(options,prior,draft,!multiple&&ui.sameText(prior,base));
    const switches=multiple?'<div class="dc-switch" role="group" aria-label="'+t('Compare with','选择对照版本')+'">'+
      '<button type="button" data-diff-select="input" aria-pressed="true">'+t('This rewrite','本次改写')+'</button>'+
      '<button type="button" data-diff-select="original" aria-pressed="false">'+t('From original CV','对照最初原稿')+'</button></div>':'';
    return '<section tabindex="-1" data-no-translate data-cv-changes="'+surface+'" data-source="'+source+
      '" aria-label="'+heading+'" lang="'+t('en-GB','zh-CN')+'">'+
      '<div class="dc-title"><b>'+heading+'</b>'+switches+'</div>'+
      '<div data-diff-view="input">'+first+'</div>'+
      (multiple?'<div data-diff-view="original" hidden>'+view(options,base,draft,true)+'</div>':'')+'</section>';
  }
  if(node){module.exports={panel,highlight};return;}
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-diff-select]');
    const box=button?.closest('[data-cv-changes]');
    if(!box)return;
    box.querySelectorAll('button[data-diff-select]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    box.querySelectorAll('[data-diff-view]').forEach(v=>v.hidden=v.dataset.diffView!==button.dataset.diffSelect);
  });
  root.HTCvChanges=Object.freeze({panel,highlight});
})(globalThis);
