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

  function linesOf(text) {
    const seen = new Set();
    return text.normalize('NFKC')
      .replace(/(?:https?:\/\/|www\.)\S+|(?<!\S)\S+@\S+|(?:\+?\d[\d ()-]{7,}\d)/gi, ' ')
      .split(/[\r\n•]+|(?<=[。！？!?])|(?<=\.)\s+/u)
      .map(line => line.replace(/^\s*(?:#{1,6}|[-*–])\s+|\*\*/g, '').replace(/\s+/g, ' ').trim())
      .filter(line => {
        const key = line.toLowerCase().replace(/[.,;。；]+$/, '');
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }
  const units = line => (line.match(/[\u3400-\u9fff]|[a-z0-9+#]+/gi) || []).length;
  function example(line) {
    if (line.length < 10 || line.length > 600 || placeholder.test(line) || unsupported.test(line)) return false;
    // Disambiguate common job titles and skill names from actual actions.
    const content = line.replace(/(?:数据|业务|需求|市场|商业|系统|定性|主题)分析|(?:产品|用户体验|交互|界面|原型|视觉)设计|(?:软件|后端|前端|全栈|游戏|移动端)开发|(?:项目|产品|风险)管理|(?:设计|分析)师|(?:开发|测试|设计)工程师|(?:可用性|自动化|单元)测试/g,'');
    if (!action.test(content) && !/\bused\b.{1,80}\b(?:to|for)\b/i.test(content)) return false;
    if (/^(?:(?:technical|core) )?(?:skills|technologies|(?:专业|技术)?技能)\s*[:：]/i.test(line)) return false;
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

  function evaluate({text = '', role = '', advert = '', lang = 'en'} = {}) {
    const zh = lang === 'zh';
    const t = (en, cn) => zh ? cn : en;
    const lines = linesOf(String(text).slice(0, 20000));
    const source = lines.filter(line => !placeholder.test(line)).join('\n');
    const job = String(advert).slice(0, 8000).trim();
    const examples = lines.filter(example);
    const effects = examples.filter(line => outcome.test(line));
    const scoped = examples.filter(line => scale.test(line));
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

    const headings = sections.filter(pattern => lines.some(line => line.length < 100 && pattern.test(line))).length;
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
    const openingScore = (title || early ? 45 : 0) + (startsStrong ? 40 : 0) +
      ((early && title) || effects.some(line => opening.includes(line)) ? 15 : 0);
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
    return {total, dimensions, matched, applied, missing, hasFit};
  }
  // Return a range in the unmodified textarea string, never personal text.
  // A vague duty or unresolved prompt is more urgent than a style change.
  function editFocus(text, lang) {
    const t = (en, zh) => lang === 'zh' ? zh : en;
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
      } else if (example(line) && !outcome.test(line)) {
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
  const api = Object.freeze({evaluate,editFocus});
  if (common) module.exports = api;
  else root.HTCvScore = api;
})(typeof window === 'object' ? window : globalThis);
