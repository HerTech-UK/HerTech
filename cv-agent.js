// Role-specific coaching in the browser. A job advert supplies criteria, never CV facts.
(function(root){
  'use strict';
  const node=typeof module==='object'&&module.exports;
  const rubric=node?require('./cv-score.js'):root.HTCvScore;
  const directions=node?require('./agent-engine.js'):root.HTDirections;
  const requirement=/\b(?:must(?: have)?|essentials?|mandatory|required|minimum qualifications?|need to have|you need)\b|必须|必备|硬性|需具备/i;
  const bonus=/\b(?:bonus|desirable|preferred|optional|a plus|nice[- ]to[- ]have|advantageous|ideally|not required)\b|加分|优先考虑|优先|非必需/i;
  function priorities(advert,skills){
    const levels=new Map();
    let section='advert';
    if(!skills.length)return levels;
    for(const raw of advert.split(/\s+(?:but|while|whereas|although|however)\s+|[\r\n;；。]+|(?<=\.)\s+|，但|\s*,\s*(?=(?:ideally|preferably|preferred|required|essential|optional|bonus|desirable)\b)/i)){
      const part=raw.trim();
      if(!part)continue;
      const here=bonus.test(part)?'bonus':requirement.test(part)?'must':'';
      const names=skills.filter(s=>directions.evidenceLine(s.name,part));
      if(!names.length&&part.length<70&&(here||/[:：]$/.test(part)))section=here||'advert';
      const level=here||section;
      for(const {name} of names){
        if(!levels.has(name)||level==='must'||levels.get(name)==='advert')levels.set(name,level);
      }
    }
    return levels;
  }
  // A short reply should collect the missing fact, not tell the user what to claim.
  function prompt(key,kind,lang){
    const t=(en,zh)=>lang==='zh'?zh:en;
    if(key==='APIs')return t('Which systems did your API connect? What did you implement and how did you check the data?','这个 API 连接了哪两个系统？你实现了哪一步，怎样核对传输的数据？');
    if(/ROS|Robotics/.test(key))return t('Which sensor, node or controller did you work on, and how did you test its behaviour?','你具体负责哪个传感器、节点或控制器？你怎样测试它的行为？');
    if(/SQL/.test(key))return t('What question did your query answer, and how did you check the result?','你的查询回答了什么业务问题？你怎样验证结果？');
    if(/Machine learning|NLP|LLM|Deep learning/.test(key))return t('What baseline did you compare against, and which failure case changed your design?','你用什么基准做对照？哪次失败让你调整了方案？');
    if(/UX|UI|research|Figma|design/i.test(key))return t('What did you learn from a user and what did you personally change as a result?','用户反馈暴露了什么问题？你据此亲自改了哪一步？');
    if(!key||kind==='shown')return t('Who actually used this work and what changed? A verified observation is enough.','谁实际用到了这项成果？有什么变化？没有数字也可以写可核实的现象。');
    return t('Where did you use '+key+'? What did you deliver yourself, and how did you verify it?',
      '在哪个项目中用过 '+key+'？你亲自交付了什么，如何验证？');
  }
  function assess({text,role='',advert='',lang='en'}){
    if(advert.trim().toLowerCase()===role.trim().toLowerCase())advert='';
    const scan=directions.review(advert,text,'en');
    const skills=scan.skills,translated=lang==='zh'?directions.review(advert,text,'zh').skills:skills;
    const levels=priorities(advert,skills);
    const evidence=rubric.evidence(text);
    const rows=skills.map(({name,excerpt,matched},index)=>{
      const matches=matched?evidence.filter(item=>directions.evidenceLine(name,item.line)):[];
      const item=matches.find(x=>x.impact)||matches.find(x=>x.scale)||matches[0];
      const kind=item?'shown':matched?'listed':'missing';
      const level=levels.get(name)||'advert';
      const line=item?.line||(matched?directions.evidenceLine(name,text):'');
      return {key:name,label:translated[index]?.name||name,level,kind,excerpt,line,related:item?.related||'',
        question:prompt(name,kind,lang),rank:({must:0,advert:3,bonus:6})[level]+({listed:0,missing:1,shown:2})[kind]};
    });
    rows.sort((x,y)=>x.rank-y.rank);
    const issue=rows.find(r=>r.kind==='listed'&&r.level!=='bonus')||rows.find(r=>r.kind!=='shown')||rows[0];
    return {rows,issue,restricted:scan.policy.restricted,source:evidence.find(r=>!r.impact)?.line||evidence[0]?.line||''};
  }
  const heading=/^(?:#{1,5}\s*)?(?:\*\*)?((?:(?:selected|technical|professional|work|personal|relevant|key|academic|research|industry|employment|career|core|additional|other|university) )*(?:projects?|skills|education|training|experience|qualifications|profile|summary|certifications|employment|publications|awards|volunteering|interests|portfolio|competitions|references|languages|achievements|open source contributions|community involvement)|(?:项目经历|项目经验|个人项目|工作经历|实习经历|专业技能|技能|个人简介|教育背景|教育经历|研究经历|志愿服务|竞赛经历|证书|作品集|兴趣爱好))[:：]?(?:\*\*)?$/i;
  function refocus(input){
    const text=input.text.trim();
    if(!text||text.length>20000)return null;
    const parts=[];
    for(const m of text.matchAll(/^[^\r\n]+/gm)){
      const hit=m[0].trim().match(heading);
      if(hit)parts.push({index:m.index,heading:hit[1]});
    }
    if(parts.length<2||parts.length>24||new Set(parts.map(p=>p.heading.toLowerCase())).size!==parts.length)return null;
    const start=parts.find(p=>!/summary|profile|简介/i.test(p.heading))?.index;
    if(start==null)return null;
    let best=null;
    // Only move a complete section. Keep titles, dates, results and bullet order together.
    for(const [i,p] of parts.entries()){
      if(p.index<=start||!/projects?|experience|portfolio|contributions|项目|研究经历|工作经历|实习经历|作品集/i.test(p.heading))continue;
      const end=parts[i+1]?.index??text.length;
      const block=text.slice(p.index,end).trim();
      if(!rubric.evidence(block).length)continue;
      const draft=[text.slice(0,start),block,text.slice(start,p.index),text.slice(end)]
        .map(x=>x.trim()).filter(Boolean).join(text.includes('\r\n')?'\r\n\r\n':'\n\n');
      const check=rubric.compare({...input,text,draft});
      if(!check.improved||check.after.total<=(best?.total||0))continue;
      best={draft,section:p.heading,total:check.after.total,before:check.before.total,reasons:check.reasons};
    }
    return best;
  }
  const identity=line=>line.replace(/^\s*(?:[-•*]|#{1,6})\s+/,'').trim().replace(/\s+/g,' ').toLowerCase();
  function difference(text,draft){
    const before=new Set(text.split(/\r?\n/).map(identity));
    return draft.split(/\r?\n/).map(line=>line.trim()).filter(line=>line.length>22&&!before.has(identity(line))&&
      !/@|https?:\/\/|www\.|\d[\d ()\-]{8,}\d/.test(line)).slice(0,3);
  }
  if(node){module.exports={assess,refocus,difference};return;}
  const views=new Map(),t=(en,zh)=>lang==='zh'?zh:en;
  const btn=(name,text,style='')=>`<button type="button" class="ca-act ${style}" data-ca="${name}">${text}</button>`;
  const levels=k=>({must:t('Required','必备'),bonus:t('Preferred','加分'),advert:t('In the advert','岗位提及')})[k];
  const status=k=>({shown:t('Evidence found','有具体经历'),listed:t('Mentioned only','仅提及'),missing:t('No direct evidence','未找到直接证据')})[k];
  const tag=row=>row?levels(row.level)+' · '+row.label+' · '+status(row.kind):'';
  function body(s){
    const row=s.rows.find(x=>x.key===s.focus),quote=row?.line||(!row?s.source:'');
    const shown=s.rows.filter(x=>x.kind==='shown').length;
    const label=s.rows.length?t(shown+' of '+s.rows.length+' skills have examples',s.rows.length+' 项岗位技能中，'+shown+' 项有经历支撑'):t('Review your strongest example','核对最有说服力的经历');
    const handoff=row&&row.kind!=='shown'?t('Only add work you actually did. A similar task using a different tool is valuable too.','只补充实际做过的工作。用其他工具完成过相似任务，也可以按真实工具写。'):'';
    const intro=s.held?t('Draft kept · check the evidence','已保留当前稿，先核对证据'):s.tie?t('Same score · what to add','分数持平，下一步补什么'):t('Match your CV to the job','逐条核对岗位要求');
    const fresh=s.held?s.candidate:s.text;
    const differences=fresh!==s.base?difference(s.held?s.text:s.base,fresh):[];
    return `<section data-no-translate data-ca-panel="${s.surface}" class="htca" lang="${lang==='zh'?'zh-CN':'en-GB'}">
      <button class="ca-open" type="button" data-ca="toggle" aria-expanded="${s.open}" aria-controls="htca-${s.surface}">
        <span><b>${intro}</b><small>${label}${row&&row.kind!=='shown'?' · '+esc(row.label)+' '+status(row.kind):''}</small></span>
        <strong>${s.open?t('Close','收起'):t('Review','查看建议')}</strong>
      </button>
      <div id="htca-${s.surface}" class="ca-body" ${s.open?'':'hidden'}>
        ${s.agent?.attempts?`<p class="ca-meta">${t('Drafting attempts','生成尝试')} · ${Number(s.agent.attempts)||1}${s.held?t(' · Suggestion not applied',' · 候选稿未写入'):''}</p>`:''}
        ${differences.length?`<details><summary>${s.held?t('New wording in the suggestion','候选稿中的新表述'):t('New wording in your draft','当前稿中的新表述')}</summary>${differences.map(x=>`<p>${esc(x)}</p>`).join('')}</details>`:''}
        ${row?`<label>${t('Review a requirement','对照岗位要求')}
        <select data-ca-select>${s.rows.map((r,i)=>`<option value="${i}" ${row===r?'selected':''}>${esc(tag(r))}</option>`).join('')}</select></label>
        <div class="ca-pair"><div><b>${t('Job advert','招聘原文')}</b><p>${esc(row.excerpt)}</p></div>
          <div><b>${t('Your CV','对应的简历内容')}</b><p>${esc(quote||t('No direct match found in your CV.','简历中还没找到直接证据。'))}</p>
            ${row.related?`<p>${esc(row.related)}</p>`:''}</div></div>`:
        `<p>${t('Paste the job requirements for a skill-by-skill check.','粘贴岗位要求后，可以逐条对照经历。')}</p>${quote?`<p>${esc(quote)}</p>`:''}`}
        <b class="ca-question">${esc(row?.question||prompt('',null,lang))}</b>
        ${handoff?`<p>${handoff}</p>`:''}
        <div class="ca-actions">
          ${btn('answer',t('Add my evidence','补充真实经历'),'primary-ca')}
          ${btn('practice',t('I need practice','先去练习'))}
        </div>
        ${s.reorder?`<div class="ca-priority"><b>${t('Move your evidence up','把相关经历提前')}</b>
          <p>${t('Move the complete “','将「')}${esc(s.reorder.section)}${t('” section up. Only the order changes.','」整段前移，保留原有措辞和事实。')}</p>
          <small>${t('Local preview','本机预估')} · ${s.reorder.before} → ${s.reorder.total} / 100</small>
          <details><summary>${t('Review the new order','预览新顺序')}</summary>
            <pre>${esc(s.reorder.draft)}</pre>
            ${btn('apply',t('Use order and re-score','采用顺序并复评'))}
          </details></div>`:''}
        ${s.restricted?`<p>${t('The employer limits AI writing. Make any changes yourself.','该岗位限制 AI 代写，请自行修改。')}</p>`:''}
      </div>
    </section>`;
  }
  function panel(props){
    const {surface,text,advert,role,owner,base}=props;
    if(!text.trim())return '';
    let s=views.get(surface);
    if(!s||s.owner!==owner||s.text!==text||s.base!==base||s.advert!==advert||s.role!==role||s.locale!==lang||s.held!==props.held||s.candidate!==props.candidate){
      const input={text,advert,role,lang};
      const tie=!window.HTCvScoreUI.sameText(base,text)&&rubric.evaluate(input).total===rubric.evaluate({...input,text:base}).total;
      const review=assess(input);
      const keep=s?.owner===owner&&s.role===role&&s.base===base&&s.advert===advert&&s.text===text;
      s={...props,...review,tie,locale:lang,focus:keep&&s.focus||review.issue?.key,open:!!(tie||props.held||(keep&&s.open)),reorder:null};
      views.set(surface,s);
    }
    Object.assign(s,props);
    if(s.open&&!s.checked){
      s.checked=true;
      if(!s.restricted)s.reorder=refocus({text,role,advert,lang});
    }
    return body(s);
  }
  function context(el){
    const box=el.closest('[data-ca-panel]');
    if(!box?.isConnected||box.closest('[aria-busy="true"]'))return [];
    const s=views.get(box.dataset.caPanel);
    return s?[s,box]:[];
  }
  function redraw(s,box,selector){
    box.outerHTML=panel(s);
    document.querySelector('[data-ca-panel="'+s.surface+'"] '+selector)?.focus({preventScroll:true});
  }
  document.addEventListener('change',event=>{
    if(!event.target.matches('[data-ca-select]'))return;
    const [s,box]=context(event.target);
    if(!s)return;
    s.focus=s.rows[Number(event.target.value)]?.key;
    redraw(s,box,'[data-ca-select]');
  });
  document.addEventListener('click',event=>{
    const shortcut=event.target.closest('button[data-ca-review]');
    if(shortcut){
      const surface=shortcut.dataset.caReview;
      if(!views.has(surface))return;
      const panel=()=>document.querySelector('[data-ca-panel="'+surface+'"]');
      const toggle=panel()?.querySelector('[data-ca=toggle]');
      if(!toggle||toggle.closest('[aria-busy=true]'))return;
      if(toggle.getAttribute('aria-expanded')!=='true')toggle.click();
      const box=panel();
      (box.querySelector('[data-ca-select]')||box.querySelector('[data-ca=toggle]')).focus({preventScroll:true});
      box.scrollIntoView({block:'center'});
      return;
    }
    const btn=event.target.closest('[data-ca]');
    if(!btn)return;
    const [s,box]=context(btn);
    if(!s)return;
    const action=btn.dataset.ca;
    if(action==='toggle'){s.open=!s.open;return redraw(s,box,'[data-ca=toggle]');}
    if(!s.open)return;
    if(action==='apply'&&s.reorder&&!s.restricted){
      if(!s.apply(s.reorder.draft,s.text))tell(t('Re-score the current draft first.','请先核对当前草稿并复评。'));
      return;
    }
    if(action==='answer'||action==='practice'){
      const row=s.rows.find(x=>x.key===s.focus);
      window.HTRoadmap?.fromReview(s.surface,s.owner,s.text,s.focus,action,row?.question||prompt('',null,lang));
    }
  });
  root.HTCvAgent=Object.freeze({panel,reset:surface=>surface?views.delete(surface):views.clear()});
})(globalThis);
