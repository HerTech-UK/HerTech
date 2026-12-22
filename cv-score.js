// Same local rubric for the source CV, a rewrite and every manual edit.
// Assess evidence on the page only. No applicant database or employer scores.
(function (root) {
  'use strict';
  const common = typeof module === 'object' && module.exports;
  const directions = common ? require('./agent-engine.js') : root.HTDirections;
  const placeholder = /\[[^\]\n]{1,100}\]|【[^】\n]{1,100}】|\b(?:TBD|TODO|XX+)\b|\bX\s*%|待补充/i;
  const action = /\b(?:analysed|analyzed|applied|architected|automated|built|calibrated|checked|cleaned|coached|collected|combined|compared|conducted|configured|coordinated|created|cut|debugged|defined|delivered|deployed|designed|developed|diagnosed|directed|documented|eliminated|established|evaluated|extracted|facilitated|fixed|founded|generated|grew|identified|implemented|improved|increased|integrated|interviewed|introduced|investigated|launched|led|lowered|maintained|managed|measured|mentored|migrated|modelled|modeled|monitored|negotiated|onboarded|operated|optimised|optimized|organised|organized|owned|partnered|performed|piloted|planned|prepared|presented|processed|produced|prototyped|published|queried|ran|redesigned|reduced|refactored|released|removed|reported|researched|resolved|reviewed|scaled|secured|shipped|simplified|solved|streamlined|supported|tested|trained|transformed|updated|validated|verified|visualised|visualized|won|wrote)\b|清洗|分析了?|构建|搭建|创建|设计|重构|制作|开发|编写|撰写|实现|部署|规划|带领|主导|优化|排查|解决|改进|收集|提取|访谈|调研|测试|修复|协调|验证|上线|推动|交付|发布|管理|组织|维护|建模|监控|培训|整合|迁移|策划/i;
  const unsupported = /\b(?:we|they|my team|team[- ]?mates?|colleagues?|want to|aspiring|plan to|would|could|will|hope to|aim to|never|not|no experience)\b|n['’]t\b|我们|团队负责|队友|同学|同事|希望|计划学习|准备学习|预计|尚未|没有|不曾|未曾|不会|未使用|求职意向|目标岗位/i;
  const outcome = /\b(?:reduc(?:ed|ing)|cut(?:ting)?|sav(?:ed|ing)|improv(?:ed|ing)|increas(?:ed|ing)|enabl(?:ed|ing)|eliminat(?:ed|ing)|prevent(?:ed|ing)|remov(?:ed|ing)|lower(?:ed|ing)|grew|boost(?:ed|ing)|accelerat(?:ed|ing)|shorten(?:ed|ing)|rais(?:ed|ing)|halv(?:ed|ing)|doubl(?:ed|ing)|resolved|result(?:ed|ing) in|led to|(?:adopted|accepted|used|approved|chosen|selected|reused) by|rolled out to|went live|shipped to|deployed to production|informed|won)\b|降低|下降|减少|提升|提高|缩短|节省|节约|避免|解决了?|消除|增长|采用|采纳|上线|获奖|通过验收|应用于|用于|帮助.{1,20}(?:完成|实现)/i;
  // Quantified scope is useful context, but does not by itself prove a result.
  const scale = /(?:£|\$|€)\s*\d|\b\d[\d,.]*\s*(?:%|倍|人|名|位|次|条|个|万|小时|天|分钟|毫?秒|份|行|(?:ms|seconds?|minutes?|hours?|days?|weeks?|users?|records?|entries|rows?|tickets?|teams?|clients?|customers?|participants?|students?|interviews?|requests?|projects?|reports?|sites?|tests?|devices?|people|transactions?)\b)/i;
  const sections = [
    /^(?:(?:personal|professional|career) )?(?:summary|profile|about me)|^(?:个人简介|个人总结|自我介绍|个人概述)/i,
    /^(?:(?:relevant|professional|work|employment|industry|internship|volunteer|career) )*(?:experience|employment|work history|internships?)|^(?:工作|实习|职业|志愿)(?:经历|经验)/i,
    /^(?:(?:selected|key|technical|personal|academic|research|relevant|university) )*(?:projects?|portfolio|research experience)|^(?:项目|科研)(?:经历|经验|成果)?/i,
    /^(?:education|qualifications|academic background|certifications)|^(?:教育|学历|证书)/i,
    /^(?:(?:technical|key|core|relevant|professional) )?(?:skills|competencies|technologies|toolkit)|^(?:专业|技术|核心)?技能/i
  ];

  // Plain CVs and Markdown exports should produce the same text signals.
  function plain(text) {
    return text.normalize('NFKC')
      .replace(/\[([^\]\r\n]{1,120})\]\((?:https?:\/\/|mailto:)[^\s)]*\)/gi, '$1')
      .replace(/^[ \t]*(?:#{1,6}|[-*–+]|\d{1,2}[.)])[ \t]+/gm, '')
      .replace(/\*\*|__|`/g, '');
  }
  // Treat adjacent statements as one result only when a named group uses
  // the same artefact. A heading, blank line, duplicate or intervening
  // statement always breaks the link. Keep the two quotations separate.
  const userGroup = /^(?:the )?(?:(?:workshop|factory|plant|production|line|shift|sales|support|operations|quality|maintenance|field|project|product|service|warehouse|clinical|lab|site|design|software|data|customer|school|floor|technical|research|manufacturing|assembly) ){0,2}(?:operators?|supervisors?|managers?|technicians?|engineers?|staff|users?|customers?|analysts?|reviewers?|students?|teachers?|nurses?|clinicians?|inspectors?|designers?|administrators?|developers?|planners?|recruiters?)\b/i;
  const objectName = '(?:dashboard|report|script|prototype|app|application|pipeline|guide|checklist|fixture|tracker|portal|template|toolkit|handbook|visualisation|service|model|tool)';
  const artefact = new RegExp('^(?:the|my|this) ((?:[a-z][\\w-]* ){0,2}'+objectName+')(?=[.,;! ]|$)','i');
  const adoption = new RegExp('\\b('+objectName+'),? (?=(?:that|which|is|was|has been|now|used|adopted|reused) )(?:(?:that|which) )?(?:is |was |has been )?(?:now )?(used by |adopted by |reused by )?(.+)$','i');
  const hypothetical = /\b(?:may|might|possibly|potentially|potential|expected|intended|planned|designed|due|scheduled|proposed|likely|yet|supposed|going|hoping|aiming|meant) (?:to )?(?:be |get )?(?:used|adopted|reused) by\b|\bto be (?:used|adopted|reused) by\b|\b(?:no longer|never|not|pending|incomplete|unfinished|unverified)\b/i;
  // Match actual use, including "a dashboard that supervisors use". The
  // product and user group identify a repeated summary of the same result.
  function adoptionKey(row) {
    const {line,related}=row;
    if(!row.action||hypothetical.test(line)||/\bused to (?:ignore|avoid|reject|dislike|bypass)\b/i.test(line))return '';
    const match=related?artefact.exec(related.replace(userGroup,'').replace(/^ (?:now |regularly |also )?(?:use|uses|used|adopted|reused) /i,'')):adoption.exec(line);
    if(!match)return '';
    const rest=related||match[3],group=userGroup.exec(rest);
    if(!group)return '';
    if(!related&&!match[2]){
      if(!/\b(?:that|which) /i.test(match[0]))return '';
      if(!/^ (?:now |regularly |also )?(?:use|uses|used|adopted|reused)(?=$|[.,;!]| (?:to|for|when|during|in|at|on|every|each|daily|weekly|before|after|as|while)\b)/i.test(rest.slice(group[0].length)))return '';
    }
    const noun=match[1].split(' ').pop().toLowerCase();
    const before=line.slice(0,related?line.toLowerCase().lastIndexOf(noun):match.index);
    const modifier=/\b([a-z][\w-]*) $/i.exec(before)?.[1].toLowerCase()||'';
    const qualifier=/^(?:a|an|the|my|this|our|your|to|of|their|new|another)$/i.test(modifier)?'':modifier;
    return {key:noun+'|'+group[0].toLowerCase().replace(/^the /,''),qualifier};
  }
  function relatedUse(previous,line) {
    if(!previous?.action||previous.impact||line.length>280||placeholder.test(line)||unsupported.test(line)||hypothetical.test(line))return false;
    const group=userGroup.exec(line);
    if(!group)return false;
    const rest=line.slice(group[0].length);
    const use=/^ (?:now |regularly |also )?(?:use|uses|used|adopted|reused) /i.exec(rest);
    if(!use)return false;
    const item=artefact.exec(rest.slice(use[0].length));
    if(!item||/\b(?:another|other|different|unrelated|separate|previous|existing|old|legacy|external|planned|pending|instead|elsewhere|might|should)\b/i.test(line))return false;
    if(!/\b(?:built|created|developed|implemented|integrated|connected|linked|wired|designed|delivered|configured|wrote|produced|deployed|connecting|building|designing|integrating|writing|developing)\b/i.test(previous.line))return false;
    if(/\b(?:tested|reviewed|evaluated|compared|checked|documented|observed|unrelated|instead of)\b/i.test(previous.line))return false;
    return new RegExp('\\b'+item[1]+'\\b','i').test(previous.line);
  }
  function statements(text) {
    const seen=new Set(), rows=[];
    let previous;
    for(const raw of plain(String(text||'').slice(0,20000)).replace(/\r\n/g,'\n')
      .replace(/(?:https?:\/\/|www\.)\S+|[^\s<>]*@[^\s<>]+|(?:\+?\d[\d ()-]{7,}\d)/gi,' ')
      .split(/[\r\n•]|(?<=[。！？!?])|(?<=\.)[ \t]+/u)) {
      const line=raw.replace(/\s+/g,' ').trim();
      const key=line.toLowerCase().replace(/[.,;。；]+$/,'');
      if(!key||seen.has(key)){previous=null;continue;}
      seen.add(key);
      const own=example(line);
      if(relatedUse(previous,line)){
        previous.impact=true;
        previous.related=line;
      }
      previous={line,action:own,impact:own&&outcome.test(line)&&!hypothetical.test(line),scale:own&&scale.test(line)};
      rows.push(previous);
    }
    const credited=new Map();
    for(const row of rows) {
      const use=adoptionKey(row);
      if(!use)continue;
      const {key,qualifier}=use, prior=credited.get(key);
      if(prior&&(!qualifier||prior.has('')||prior.has(qualifier))){
        row.action=row.impact=row.scale=false;
      }else{
        row.impact=true;
        credited.set(key,(prior||new Set()).add(qualifier));
      }
    }
    return rows;
  }
  function evidence(text) {
    return statements(text).filter(x=>x.action).map(row=>{
      const clean={...row,line:evidenceOnly(row.line).trim()};
      if(row.related)clean.related=evidenceOnly(row.related).trim();
      return clean;
    }).filter(row=>row.line);
  }
  const units = line => (line.match(/[\u3400-\u9fff]|[a-z0-9+#]+/gi) || []).length;
  function example(line) {
    if (line.length < 10 || line.length > 600 || placeholder.test(line) || unsupported.test(line)) return false;
    if(userGroup.test(line)||/^(?:(?:our|the|a|another|engineering|project|design|software|development|product|delivery|research) ){0,3}team\b|^(?:he|she|others|someone else)\b/i.test(line))return false;
    if(/\b(?:uncompleted|unfinished|pending|planned to|hoping to|expected to|aimed to|proposed to|yet to|was to|intended to|trying to|failed to|unable to|should|might|not yet|going to|in progress|incomplete)\b/i.test(line))return false;
    if(/\b(?:by|from) (?:our |the )?(?:[a-z]+ ){0,2}team\b/i.test(line)&&!outcome.test(line))return false;
    if(/^(?:(?:technical|core|key|relevant|professional) )?(?:skills?|technologies|toolkit|competencies|tools|(?:专业|技术)?技能)\s*[:：]/i.test(line))return false;
    // Disambiguate common job titles and skill names from actual actions.
    const content = line.replace(/(?:数据|业务|需求|市场|商业|系统|定性|主题)分析|(?:产品|用户体验|交互|界面|原型|视觉)设计|(?:软件|后端|前端|全栈|游戏|移动端)开发|(?:项目|产品|风险)管理|(?:设计|分析)师|(?:开发|测试|设计)工程师|(?:可用性|自动化|单元)测试/g,'');
    const connection=/^(?:i )?(?:connected|linked|wired|interfaced)\b.{2,120}\b(?:to|into|with|through|via)\b\s+\S+/i.test(content);
    const personal=/^my (?:part|role|contribution) (?:was|included|involved) (?:connecting|configuring|debugging|integrating|developing|building|designing|testing|writing|implementing|deploying|validating|calibrating|automating)\s+\S+/i.test(content);
    if (!action.test(content) && !connection && !personal && !/^(?:I )?used\b.{1,80}\b(?:to|for)\b/i.test(content)) return false;
    if(/^(?:I )?(?:configured|connected|debugged|linked|built|integrated)\s+[\w.+#-]+(?:\s*[,|/]\s*[\w.+#-]+)*(?:\s+(?:and|&)\s+[\w.+#-]+)\.?$/i.test(line))return false;
    if (/^[a-z]+\s+(?:[\w.+#-]+\s*[,|]\s*){2,}(?:and\s+)?[\w.+#-]+[.]?$/i.test(line)) return false;
    // A repeated tool name alone cannot turn a list into a project.
    const unique = new Set(line.toLowerCase().match(/[\u3400-\u9fff]|[a-z0-9+#]+/g));
    return unique.size >= 4;
  }
  function roleVisible(role, opening) {
    const words = role.toLowerCase().match(/[\u3400-\u9fff]+|[a-z][a-z+#.]{1,}/g) || [];
    const focus = words.filter(word => !/^(?:the|of|and|for|in|at|junior|graduate|senior|lead|intern|london|uk)$/.test(word));
    const tokens = new Set(opening.toLowerCase().match(/[a-z][a-z+#.]*/g)?.map(w => w.replace(/\.$/, '')));
    const visible = focus.filter(word => /[\u3400-\u9fff]/.test(word) ? opening.includes(word) : tokens.has(word));
    return focus.length > 0 && visible.length >= Math.ceil(focus.length * 2 / 3);
  }

  function assess({text = '', role = '', advert = '', lang = 'en'} = {}) {
    const zh = lang === 'zh';
    const t = (en, cn) => zh ? cn : en;
    const rows = statements(text);
    const lines = rows.map(row=>row.line);
    const source = lines.filter(line => !placeholder.test(line)).join('\n');
    const job = String(advert).slice(0, 8000).trim();
    const examples = rows.filter(row=>row.action).map(row=>row.line);
    const effects = rows.filter(row=>row.impact).map(row=>row.line);
    const scoped = rows.filter(row=>row.scale).map(row=>row.line);
    const firstLines = source.slice(0, 350);
    const opening = (firstLines.match(/[\u3400-\u9fff]/g) || []).length > 60 ? firstLines.slice(0, 130) : firstLines;
    const skills = cv => directions.review(job, cv, lang).skills;
    const requirements = job && job.toLowerCase() !== String(role).trim().toLowerCase() ? skills(source) : [];
    // Do not infer a list of requirements from a title or an unknown advert.
    const hasFit = requirements.length >= 2 || (requirements.length === 1 &&
      /(?:\b(?:required|must|essential|proficiency|experience|knowledge|familiarity|skills|using|expertise)\b|必备|要求|熟练|掌握|经验|使用)/i.test(job));
    const names = list => list.filter(s => s.matched).map(s => s.name);
    const matched = hasFit ? names(requirements) : [];
    const missing = hasFit ? requirements.filter(s => !s.matched).map(s => s.name) : [];
    const applied = hasFit && examples.length ? names(skills(examples.join('\n'))).filter(name => matched.includes(name)) : [];
    const listed = matched.find(name => !applied.includes(name));
    const fitScore = hasFit ? Math.round((60 * matched.length + 40 * applied.length) / requirements.length) : null;
    const fitDetail = !hasFit
      ? t('Too few explicit skills to compare. The other four checks share the weight.', '可识别的岗位技能不足，暂按其余四项计算总分。')
      : t('Your CV mentions ' + matched.length + ' of ' + requirements.length + ' recognised skills (60% of this score) and shows ' + applied.length + ' in context (40%).',
        '识别出 ' + requirements.length + ' 项岗位技能。简历提到 ' + matched.length + ' 项（占本项 60%），具体经历体现 ' + applied.length + ' 项（占 40%）。');
    let fitTip = t('Move your strongest relevant example to the top of your experience section.', '把最能体现岗位要求的经历放在经验部分的第一条。');
    if (!hasFit) fitTip = t('Paste the responsibilities and required skills from the advert.', '粘贴招聘信息中的岗位职责和技能要求。');
    else if (listed) fitTip = t('Where did you use ' + listed + '? Name the task and your own contribution.', '你在哪个项目中用到了 ' + listed + '？写清任务和你亲自完成的部分。');
    else if (missing.length) fitTip = t('Check the advert for ' + missing[0] + '. Add it only if you have a real example.', '核对岗位中的“' + missing[0] + '”。有真实经历再补充，避免堆砌关键词。');

    const n = examples.length;
    // Two or three distinct examples can suffice, regardless of years worked.
    const specific = Math.min(2, new Set([...effects, ...scoped]).size);
    const evidenceScore = hasFit
      ? Math.min(n, 3) * 10 + specific * 15 + Math.round(40 * Math.min(applied.length / Math.min(2, requirements.length), 1))
      : Math.min(n, 3) * 20 + specific * 20;
    const evidenceDetail = t('Your CV shows ' + n + ' distinct actions. We found a measure of scale in ' + scoped.length + ' of them.',
      '找到 ' + n + ' 条描述个人行动的经历，其中 ' + scoped.length + ' 条写明了规模或数据。') +
      (applied.length ? t(' Examples include ', '经历中用到的技能包括 ') + applied.slice(0, 3).join(zh ? '、' : ', ') + t('.', '。') : '');
    const evidenceTip = hasFit && !applied.length && matched.length
      ? t('Show one decision you made using ' + matched[0] + ' and how you tested it.', '写出你使用 ' + matched[0] + ' 做的一项决定，以及验证过程。')
      : n < 3 ? t('Pick a work or university project. Describe one thing you built, tested or decided yourself.', '选一个工作或课程项目，写明你亲自完成的设计、测试或决策。')
        : t('Lead with the most relevant project. Explain its scale, constraints or trade-offs.', '把最相关的项目放在前面，说明规模、限制或取舍。');
    const impactScore = Math.min(2, effects.length) * 40 + specific * 10;
    const impactDetail = t('We found ' + effects.length + (effects.length === 1 ? ' example' : ' examples') + ' showing a change or who used the work.',
      '有 ' + effects.length + ' 条经历说明了实际变化或成果的使用者。');
    const impactTip = effects.length < 2
      ? t('Add a verified result. If you have no figures, say who used the work and what changed.', '补一项可核实的成果。没有数字时，说明谁使用了成果、发生了什么变化。')
      : t('Check the source and timeframe of each result and make your own part clear.', '核对每项成果的来源、时间范围和你个人的贡献。');

    const detected = sections.map(pattern => lines.some(line => line.length < 100 && pattern.test(line)));
    const headings = detected.filter(Boolean).length;
    const unfinished = lines.filter(line => placeholder.test(line)).length;
    const long = lines.filter(line => units(line) > (/[\u3400-\u9fff]/.test(line) ? 70 : 35)).length;
    const structureScore = Math.max(0, Math.min(3, headings) * 20 +
      (lines.length >= 4 ? 20 : 0) + (n ? 20 : 0) - Math.min(2, long) * 10 - Math.min(2, unfinished) * 20);
    const structureDetail = t('We found ' + headings + ' section ' + (headings === 1 ? 'type' : 'types') + ', ' +
      long + ' long ' + (long === 1 ? 'sentence' : 'sentences') + ' and ' + unfinished + (unfinished === 1 ? ' line' : ' lines') + ' with placeholders.',
      '识别到 ' + headings + ' 类分区、' + long + ' 个长句、' + unfinished + ' 条含占位符的内容。');
    const structureTip = unfinished ? t('Replace bracketed prompts with verified facts or remove them before applying.', '投递前用真实信息替换占位符，无法核实的内容请删去。')
      : headings < 3 ? t('Use clear headings such as Projects, Skills and Education.', '使用清楚的分区标题，例如项目经历、技能和教育背景。')
        : long ? t('Split the longest sentence into short points, one action per line.', '拆开最长的句子，每条只描述一个行动。')
          : t('Check the extracted text follows the same reading order as your CV.', '核对提取出的文字顺序是否和原简历一致。');

    const title = roleVisible(String(role).slice(0, 200), opening);
    const early = hasFit ? names(skills(opening)).find(name => matched.includes(name)) : null;
    const startsStrong = examples.some(line => opening.includes(line));
    const earlyResult = rows.some(row=>row.impact&&opening.includes(row.line)&&(!row.related||opening.includes(row.related)));
    const openingScore = (title || early ? 45 : 0) + (startsStrong ? 40 : 0) +
      ((early && title) || earlyResult ? 15 : 0);
    const openingDetail = (early ? t('The opening mentions ' + early + '. ', '开头已提到 ' + early + '。')
      : title ? t('Your target role appears early. ', '开头包含目标岗位。') : t('Your focus is unclear at first glance. ', '开头尚未突出求职方向。')) +
      (startsStrong ? t('An example is visible early.', '能看到具体经历。') : t('No clear example yet.', '还缺具体经历。'));
    const openingTip = title || early
      ? t('Put one relevant achievement next to your role or specialism in the first few lines.', '在前几行的岗位或专业方向旁，放一条最相关的成果。')
      : t('Name your specialism in the first line and follow it with a relevant example.', '第一行点明专业方向，紧接着写一条相关经历。');
    const weights = hasFit ? [35, 25, 20, 10, 10] : [0, 38, 31, 16, 15];
    const dimensions = [
      ['fit', t('Role fit', '岗位匹配度'), fitScore, fitDetail, fitTip],
      ['evidence', t('Competitive evidence', '市场竞争力'), evidenceScore, evidenceDetail, evidenceTip],
      ['impact', t('Results and impact', '成果与影响'), impactScore, impactDetail, impactTip],
      ['structure', t('Structure', '结构与可读性'), structureScore, structureDetail, structureTip],
      ['opening', t('First impression', '开头吸引力'), openingScore, openingDetail, openingTip]
    ].map(([id, label, score, detail, tip], i) => ({id, label, score, detail, tip, weight: weights[i]}));
    const total = Math.round(dimensions.reduce((sum, d) => sum + d.weight * d.score, 0) / 100);
    return {
      report:{total, dimensions, matched, applied, missing, hasFit},
      signals:{detected, headings, long, unfinished, lines:lines.length, examples:n, effects:effects.length,
        specific, title, early, startsStrong, earlyResult}
    };
  }
  function evaluate(input) {
    return assess(input).report;
  }
  // Omit contact lines when comparing evidence. Removing a home address or
  // phone number is legitimate, but inserting one must still prompt a check.
  function evidenceOnly(text) {
    return plain(text.slice(0,20000))
      .replace(/(?:https?:\/\/|www\.)\S+|(?<!\S)\S+@\S+/gi,'')
      .replace(/^(?:[ \t]*(?:address|home address|住址|地址)\s*[:：]|[ \t]*\d{1,5}[a-z]?\s+(?:[\w.'-]+ ){1,4}(?:street|st|road|rd|lane|avenue|ave|drive|close|way|place|park|terrace)\b).*$/gim,'')
      .replace(/\b[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}\b/gi,'')
      .replace(/(?:\+?[\d(][\d ()-]{7,}\d)/g, n=>/^(?:\+|0[ (0-9]|1[ (])/.test(n)&&n.replace(/\D/g,'').length>=10?'':n);
  }
  // The advert is not a complete inventory. Reuse the site's aliases for
  // common technologies so a rewrite cannot freely add a tool outside the JD.
  const technologies='Python SQL NoSQL Excel Power BI Tableau Looker pandas Spark Snowflake JavaScript TypeScript Java C++ C# .NET React Vue Angular Node.js HTML CSS Git PostgreSQL MySQL AWS Azure Google Cloud Docker Kubernetes CI/CD Figma Terraform Linux PyTorch TensorFlow NLP LLMs Kafka Rust ROS';
  function toolsIn(cv) {
    return directions.review(technologies,cv,'en').skills.filter(s=>s.matched).map(s=>s.name);
  }
  // A subject under Education is not a degree. A target title, advert or
  // teammate's seniority is not evidence of a position the applicant held.
  const credentials=[
    /\b(?:bachelor(?:['’]s)?|b\.?\s?(?:sc|eng|tech|a))\b|学士|本科/i,
    /\b(?:master(?:['’]s| of (?:science|arts|engineering)| degree)|m\.?\s?(?:sc|eng|tech|ba|phil|a))\b|硕士/i,
    /\b(?:ph\.?\s?d|dphil|doctorate|doctoral degree)\b|博士/i,
    /\b(?:certified|chartered|licensed)\b|获得认证|持证/i,
    /\b(?:first[- ]class honours|with distinction|summa cum laude)\b|一等荣誉/i
  ];
  const completion=/\b(?:graduated|graduate(?! (?:scheme|programme|program|role|position|student|opportunit|trainee|engineer|analyst|developer|designer|consultant))|(?:earned|awarded|completed|holds?) (?:an? |the )?(?:degree|bachelor|master|phd|bsc|msc))\b|已毕业|毕业于|获得.{0,10}学位/i;
  const pending=/\b(?:expected|candidate|studying|student|pursuing|in progress|ongoing|due to graduate|undergraduate|current(?:ly)?)\b|在读|预计|攻读/i;
  function newQualification(oldCV,newCV) {
    if(credentials.some(pattern=>pattern.test(newCV)&&!pattern.test(oldCV)))return true;
    const finished=cv=>cv.split(/\r?\n/).some(line=>completion.test(line)&&!pending.test(line));
    if(!finished(newCV)||finished(oldCV))return false;
    // Allow an existing degree, but not one still listed as pending.
    return !credentials.slice(0,3).some(pattern=>pattern.test(oldCV))||pending.test(oldCV);
  }
  const responsibilities=[
    /^(?:i (?:am|was) (?:an? )?|as (?:an? )?)?(?:staff|principal|senior|sr\.?|lead) (?:[\w-]+ ){0,4}(?:engineer|scientist|developer|analyst|designer|consultant|manager|architect|researcher)\b|^(?:高级|首席|资深).{0,10}(?:工程师|经理|设计师)/im,
    /^(?:head of|director of|chief \w+ officer|co-?founder|founder|team lead|tech(?:nical)? lead)\b|^(?:创始人|技术负责人|总监)/im,
    /\b(?:led|managed|supervised|headed|directed|mentored) (?:an? |the )?(?:[\w-]+ ){0,3}(?:teams?|engineers|developers|employees|staff|reports)\b|(?:带领|管理).{0,8}团队/i,
    /\b(?:deployed|released|shipped|rolled out) (?:[\w-]+ ){0,5}(?:to|in|into) production\b|部署到生产环境/i
  ];
  // Look for distinctive employer names in a dated job heading or a legal
  // company name. Never echo employer names or dates in returned messages.
  function lostEmployer(source,revision) {
    const normal=v=>v.toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g,'');
    const revised=normal(revision);
    const role=/\b(?:engineer|developer|designer|manager|scientist|analyst|intern|associate|assistant|specialist|consultant|lead|director|officer|researcher)\b/i;
    for(const line of source.split(/\r?\n/)) {
      if(line.length>180)continue;
      const dated=/\b(?:19|20)\d{2}\b/.test(line);
      for(const entry of line.split(/\s+(?:at|[-–—])\s+|[|,]/)){
        const name=entry.replace(/\b(?:Ltd|Limited|Inc|LLC|PLC|Corp|GmbH|LLP)\.?$/i,'').trim();
        const company=/\b(?:Ltd|Limited|Inc|LLC|PLC|Corp|GmbH|LLP)\.?\s*$/i.test(entry);
        if(!company&&!(dated&&role.test(line)&&!role.test(name)))continue;
        if(!/^[A-Z][a-zA-Z&'.-]{2,}(?: [A-Z][a-zA-Z&'.-]*){0,4}$/.test(name))continue;
        if(/^(?:remote|hybrid|present|london|united kingdom|full-time|part-time|current|contract)$/i.test(name))continue;
        if(!revised.includes(normal(name)))return true;
      }
    }
    return false;
  }
  // Compare quantities including common units. A date, technology version or
  // count from the source must not be repurposed as a percentage in the draft.
  function quantities(cv) {
    const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    const source = cv.toLowerCase()
      .replace(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember|t)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+((?:19|20)\d{2})\b/g,
        (_,month,year) => (months.indexOf(month.slice(0,3))+1)+'/'+year)
      .replace(/((?:19|20)\d{2})[年./-](0?[1-9]|1[012])月?(?!\d)/g,'$2/$1')
      .replace(/\b(?:gbp|usd|eur)\s*(?=\d)/g, match=>({gbp:'£',usd:'$',eur:'€'})[match.trim()])
      .replace(/([£€$])[ \t]+(?=\d)/g,'$1')
      .replace(/\bper\s*cent\b/g, '%')
      .replace(/(\d)[, ](?=\d{3}(?!\d))/g,'$1');
    const keys = new Set();
    for (const [,currency,num,unit] of source.matchAll(/([£€$])?(\d+(?:\.\d+)?)(?:[ \t]*(%|×|倍|人|次|个|万|小时|天|分钟|毫?秒|(?:x|[kmb]|ms|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|users?|records?|entries|rows?|tickets?|teams?|clients?|customers?|participants?|students?|interviews?|requests?|projects?|reports?|sites?|tests?|devices?|people|transactions?)\b))?/g)) {
      const label=(unit||'').replace(/^(?:seconds?|secs?)$/,'sec').replace(/^(?:minutes?|mins?)$/,'min')
        .replace(/^(?:hours?|hrs?)$/,'hr').replace(/^(?:×|倍)$/,'x').replace(/([a-z]{2,})s$/,'$1');
      keys.add((currency||'')+Number(num)+label);
    }
    return keys;
  }

  // A rewrite may be useful as a suggestion even if it fails the automatic
  // replacement check. Always return its actual scores, including regressions.
  function compare({text='', draft='', role='', advert='', lang='en'}={}) {
    const zh=lang==='zh', t=(en,cn)=>zh?cn:en;
    const source=String(text).trim(), revision=String(draft).trim();
    const {report:before,signals:a}=assess({text:source,role,advert,lang});
    const {report:after,signals:b}=assess({text:revision,role,advert,lang});
    const reasons=[], issues=[];
    const diff=(x,y)=>x.filter(name=>!y.includes(name));
    const list=names=>names.join(zh?'、':', ');
    const positive=n=>n>0?'+'+n:String(n);
    const labels=t(['Profile','Experience','Projects','Education','Skills'],['简介','工作经历','项目','教育','技能']);
    const sectionsOf=m=>labels.filter((_,i)=>m.detected[i]);
    const change=(label,x,y)=>x===y?'':label+' '+x+' → '+y;
    function why(id) {
      if(id==='structure') {
        const lost=diff(sectionsOf(a),sectionsOf(b)), gained=diff(sectionsOf(b),sectionsOf(a));
        return [
          lost.length?t('Heading no longer recognised · ','未再识别到分区 · ')+list(lost):'',
          gained.length?t('New heading · ','新增分区 · ')+list(gained):'',
          change(t('Long sentences','长句'),a.long,b.long),
          change(t('Placeholder lines','占位符所在行'),a.unfinished,b.unfinished),
          (a.lines>=4)!==(b.lines>=4) && change(t('Distinct lines','有效行'),a.lines,b.lines),
          (!a.examples)!==(!b.examples) && change(t('Actions','个人行动'),a.examples,b.examples)
        ];
      }
      if(id==='fit')return [change(t('Skills mentioned','提及技能'),before.matched.length,after.matched.length),
        change(t('Skills in examples','经历支撑的技能'),before.applied.length,after.applied.length)];
      if(id==='opening')return [
        change(t('Role or key skill visible','开头有岗位或关键技能'),Number(a.title||!!a.early),Number(b.title||!!b.early)),
        change(t('Example visible','开头有具体经历'),Number(a.startsStrong),Number(b.startsStrong)),
        change(t('Early result or role with skill','开头有成果或岗位与技能'),Number(a.earlyResult||!!a.early&&a.title),Number(b.earlyResult||!!b.early&&b.title))
      ];
      return [
        id==='evidence' && change(t('Actions','个人行动'),a.examples,b.examples),
        id==='evidence' && change(t('Skills in examples','经历支撑的技能'),before.applied.length,after.applied.length),
        change(t('Results','实际成果'),a.effects,b.effects),
        change(t('Examples with results or scale (max 2)','含成果或规模的经历（最多计 2 条）'),a.specific,b.specific)
      ];
    }
    for(const current of after.dimensions) {
      const old=before.dimensions.find(d=>d.id===current.id);
      if(current.score===old.score)continue;
      const delta=current.score-old.score;
      const summary=change(current.label,old.score,current.score)+' ('+positive(delta)+')';
      const detail=why(current.id).filter(Boolean).join(zh?'，':', ');
      if(delta<0)issues.push(summary);
      reasons.push(summary+(detail?' · '+detail:''));
    }
    if(after.total<=before.total)issues.unshift(after.total===before.total
      ?t('Overall score unchanged.','总分持平。')
      :change(t('Overall score','总分'),before.total,after.total)+' ('+positive(after.total-before.total)+')');
    const lost=diff(before.matched,after.matched);
    const weakened=diff(before.applied,after.applied).filter(skill=>!lost.includes(skill));
    const added=diff(after.matched,before.matched);
    if(lost.length)issues.push(t('Missing skills · ','遗漏的技能 · ')+list(lost));
    if(weakened.length)issues.push(t('Examples lost for · ','缺少原有经历支撑 · ')+list(weakened));
    if(added.length)issues.push(t('Skills absent from the original · ','原简历未提及的技能 · ')+list(added));
    if(!source||!revision||revision.length>20000||source.length>20000)
      issues.push(t('Check both CV lengths.','请检查两份简历的长度。'));
    if(b.unfinished||/\{\{[^}]+\}\}|_{3,}/.test(revision))
      issues.push(t('Unresolved placeholders remain.','仍有未填的占位符。'));
    const oldEvidence=evidenceOnly(source), newEvidence=evidenceOnly(revision);
    if(newQualification(oldEvidence,newEvidence))
      issues.push(t('Verify the new degree, graduation or qualification claim.','请核实新出现的学位、毕业状态或资质。'));
    if(responsibilities.some(re=>re.test(newEvidence)&&!re.test(oldEvidence)))
      issues.push(t('Verify new seniority, team leadership or production responsibility.','请核实新出现的职级、团队管理或生产环境职责。'));
    const size=value=>value.replace(/\s/g,'').length;
    if(size(oldEvidence)>=400 && size(newEvidence)<size(oldEvidence)*0.55)
      issues.push(t('The rewrite omits too much of the original.','改稿大幅缩短，请核查遗漏的经历。'));
    if(a.detected.some((present,i)=>i>0&&present&&!b.detected[i]))
      issues.push(t('An original CV section may be missing.','可能遗漏原简历中的分区。'));
    if(lostEmployer(oldEvidence,newEvidence))
      issues.push(t('Check that each employer is still included.','请核实改稿是否保留了每一段雇主经历。'));
    if(b.effects<a.effects)
      issues.push(t('Fewer examples show an outcome.','能体现实际成果的经历减少了。'));
    const unsupportedTools=diff(toolsIn(newEvidence),toolsIn(oldEvidence)).filter(name=>!added.includes(name));
    if(unsupportedTools.length)
      issues.push(t('New technology claims · ','新增且未经核实的技术 · ')+list(unsupportedTools));
    if(plain(revision.slice(0,20000))!==newEvidence && plain(source.slice(0,20000))===oldEvidence)
      issues.push(t('Check newly added contact details.','请检查新增的联系方式。'));
    const originalNumbers=quantities(oldEvidence), nextNumbers=quantities(newEvidence);
    if(Array.from(nextNumbers).some(value=>!originalNumbers.has(value)))
      issues.push(t('Verify new numbers or units against your records.','请核实原简历中未出现的数字或单位。'));
    if(Array.from(originalNumbers).some(value=>!nextNumbers.has(value)))
      issues.push(t('Check missing figures, units or dates.','请核实改稿中遗漏的数据、单位或日期。'));
    return {before,after,improved:issues.length===0,reasons,issues};
  }
  // Return a range in the unmodified textarea string, never personal text.
  // A vague duty or unresolved prompt is more urgent than a style change.
  function editFocus(text, lang) {
    const t = (en, zh) => lang === 'zh' ? zh : en;
    const linked = new Set(statements(text).filter(row => row.impact).map(row=>row.line));
    const duty = /\b(?:responsible for|duties included|helped with|worked on|involved in|participated in|assisted with)\b|(?:负责|协助|参与)(?:了)?/i;
    let best;
    for (const m of text.matchAll(/[^\r\n•。！？!?]+?(?:[。！？!?]|\.(?=\s)|(?=[\r\n•]|$))/gu)) {
      const line = m[0].replace(/^\s*(?:[-*–]\s+)?/,'').trim();
      if (!line || /@|https?:\/\/|www\.|\d[\d ()-]{7,}\d/i.test(line)) continue;
      let rank, tip;
      if (placeholder.test(line)) {
        rank=1;
        tip=t('Replace the placeholder with a fact you can verify, or remove it.', '这里还有占位符。请填入能核实的事实，或删去这部分。');
      } else if (duty.test(line) && !outcome.test(line) && !example(line)) {
        rank=2;
        tip=t('What did you personally do? Replace the duty with your action, method and result.', '这句只写了职责。你具体做了什么，用了什么方法，结果如何？');
      } else if (example(line) && !outcome.test(line) && !linked.has(line)) {
        rank=3;
        tip=t('Who used your work? Add the change they saw or a result you verified.', '谁用到了你的成果？补上对方看到的变化，或你验证过的结果。');
      } else if (units(line) > (/[\u3400-\u9fff]/.test(line)?70:35)) {
        rank=4;
        tip=t('Split this into short points, each with a single action.', '这句偏长。试着拆成几个要点，每条只写一个行动。');
      } else continue;
      if (!best || rank < best.rank) {
        const start = m.index + m[0].indexOf(line);
        best={rank,start,end:start+line.length,tip};
        if(rank===1)break;
      }
    }
    return best||null;
  }
  const api = Object.freeze({evaluate,compare,editFocus,evidence});
  if (common) module.exports = api;
  else root.HTCvScore = api;
})(typeof window === 'object' ? window : globalThis);
