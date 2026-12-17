// Offline evidence coach. Only format supplied English or translate a complete known pattern.
(function (root) {
  'use strict';
  const common = typeof module === 'object' && module.exports;
  const career = common ? require('./career-engine.js') : root.HTCareer;
  const directions = () => common ? require('./agent-engine.js') : root.HTDirections;

  function sentences(text) {
    // Keep semicolon qualifications with their claim, decimals and Node.js intact.
    return text.split(/[\r\n]+|(?<=[。！？!?])|(?<=\.)\s+/u).map(s => s.trim()).filter(Boolean);
  }

  // These project-specific terms are absent from the general career vocabulary.
  const terms = [
    ['Arduino', /\bArduino\b/i],
    ['Raspberry Pi', /\bRaspberry\s*Pi\b|树莓派/i],
    ['ROS 2', /\bROS\s*2\b/i],
    ['MATLAB', /\bMATLAB\b/i],
    ['User interviews', /\b(?:user interviews?|interviewed (?:\d+ )?users?)\b|用户访谈|访谈了?\s*\d*\s*[位名个]?用户/i, '用户访谈'],
    ['Wireframing', /\bwirefram(?:es?|ing)\b|线框图/i, '线框图']
  ];

  function requirements(ad, scan, zh) {
    const result = scan.skills.slice();
    const lines = sentences(ad);
    for (const [label, re, cn] of terms) {
      const excerpt = lines.find(line => {
        const i = line.search(re);
        if (i < 0) return false;
        const before = line.slice(0, i).split(/[,;，；]/).pop();
        const after = line.slice(i).replace(re, '');
        return !/\b(?:no|not|without|never)\b|不(?:要求|用|需要)|无需|没有/i.test(before) &&
          !/^\s*(?:(?:experience|skills?)\s+)?(?:is\s+)?(?:not (?:required|needed)|isn['’]t required|不要求|非必需)/i.test(after);
      });
      const name=zh && cn ? cn : label;
      if (excerpt && !result.some(entry=>entry.name===name)) {
        if(name==='ROS 2') {
          const general=result.findIndex(entry=>entry.name==='ROS');
          if(general>=0)result.splice(general,1);
        }
        result.push({name,excerpt,re});
      }
    }
    // Preserve the original engine's ordering for terms in the same sentence.
    return result.sort((a,b) => ad.indexOf(a.excerpt) - ad.indexOf(b.excerpt));
  }

  const objects = {
    '传感器数据': 'sensor data', '销售数据': 'sales data', '客户数据': 'customer data',
    '用户数据': 'user data', '订单数据': 'order data', '问卷数据': 'survey data',
    '实验数据': 'experimental data', '数据': 'data', '交易数据': 'transaction data',
    '温度数据': 'temperature data', '温湿度数据': 'temperature and humidity data',
    '传感器读数': 'sensor readings', '用户行为数据': 'user behaviour data',
    '重复记录': 'duplicate records', '重复数据': 'duplicate data',
    '交互原型': 'an interactive prototype', '原型': 'a prototype',
    '可交互原型': 'an interactive prototype', '高保真原型': 'a high-fidelity prototype',
    '低保真原型': 'a low-fidelity prototype', '产品原型': 'a product prototype',
    '交互式原型': 'an interactive prototype', '线框图': 'a wireframe',
    '用户流程图': 'a user flow diagram', '用户画像': 'a user persona',
    '用户界面': 'a user interface', '首页': 'a home page', '落地页': 'a landing page',
    '活动报名页': 'an event registration page', '活动报名页面': 'an event registration page',
    '活动报名表单': 'an event registration form', '登录页': 'a login page',
    '登录页面': 'a login page', '注册页面': 'a registration page',
    '个人网站': 'a personal website', '作品集网站': 'a portfolio website',
    '响应式网页': 'a responsive web page', '机器人原型': 'a robot prototype',
    '避障小车': 'an obstacle-avoiding robot car', '机械臂': 'a robotic arm',
    '需求文档': 'a requirements document', '产品需求文档': 'a product requirements document',
    '用户访谈': 'user interviews', '可用性测试': 'usability testing',
    '数据看板': 'a dashboard', '仪表盘': 'a dashboard', '销售看板': 'a sales dashboard'
  };
  const actions = {
    '清洗': 'Cleaned', '清理': 'Cleaned', '分析': 'Analysed', '整理': 'Organised',
    '处理': 'Processed', '可视化': 'Visualised', '删除': 'Deleted', '去除': 'Removed',
    '设计': 'Designed', '制作': 'Created', '创建': 'Created', '搭建': 'Built',
    '开发': 'Developed', '实现': 'Implemented', '构建': 'Built', '绘制': 'Drew',
    '查询': 'Queried', '提取': 'Extracted', '采集': 'Collected', '收集': 'Collected',
    '控制': 'Controlled', '测试': 'Tested', '记录': 'Recorded', '读取': 'Read',
    '撰写': 'Wrote', '编写': 'Wrote', '开展': 'Conducted', '进行': 'Conducted'
  };

  function translate(line) {
    const interviews = line.match(/^我?(?:访谈|采访)了?\s*([1-9]\d*)\s*[位名个]用户[。.]?$/);
    if (interviews) return 'Interviewed ' + interviews[1] + (interviews[1] === '1' ? ' user.' : ' users.');
    const m = line.match(/^我?\s*(?:(?:用|使用|通过|利用)了?\s*(Python|SQL|Excel|Power BI|Tableau|pandas|Figma|R|React(?:\.js)?|Vue(?:\.js)?|JavaScript|TypeScript|HTML|CSS|Node\.js|Arduino|Raspberry Pi|树莓派|ROS 2|MATLAB|C\+\+|Jira)\s*)?([\u4e00-\u9fff]{2,3}?)了?\s*(?:([1-9]\d*(?:,\d{3})*)\s*([行条])\s*|(一[个张份]))?([\u4e00-\u9fff]+?)((?:[，,]\s*并?|并且?)(?:删除|去除|移除)了?重复记录)?[。.]?$/i);
    if (!m) return '';
    const [, tool, verb, count, unit, one, noun, deduplicated] = m;
    if (!actions[verb] || !objects[noun] || (count && !noun.endsWith('数据')) ||
      (one && !/^an? /.test(objects[noun]))) return '';
    const kind = unit === '行' ? 'row' : 'record';
    const quantity = count ? count + ' ' + kind + (count === '1' ? ' of ' : 's of ') : '';
    const tail = deduplicated ? ' and removed duplicate records' : '';
    const using = tool ? ' using ' + (tool === '树莓派' ? 'Raspberry Pi' : tool) : '';
    return actions[verb] + ' ' + quantity + objects[noun] + using + tail + '.';
  }

  const englishAction = /^(?:analysed|analyzed|applied|automated|built|checked|cleaned|collected|combined|compared|conducted|configured|created|debugged|delivered|deployed|designed|developed|documented|evaluated|extracted|fixed|generated|implemented|improved|increased|integrated|interviewed|joined|launched|led|maintained|managed|measured|migrated|modelled|modeled|monitored|optimised|optimized|performed|prepared|presented|processed|produced|prototyped|published|queried|ran|reduced|refactored|removed|reported|researched|reviewed|shipped|tested|trained|transformed|updated|used|validated|verified|visualised|visualized|worked|wrote)\s+/i;
  const uncertain = /\b(?:we|our|they|team|teammates?|colleagues?|classmates?|partners?|someone else|helped|assisted|observed|watched|learning|learned|studied|plan(?:ned)?|hope|wanted|trying|tried|attempted|would|could|might|will|if|without|no|never|not|cannot|instead of|rather than)\b|n['’]t\b|我们|团队|队友|同学|同事|同伴|组员|小组|伙伴|他人|别人|协助|参与|尝试|计划|准备|打算|学习|还在|想用|预计|希望|没|未|不(?:曾|会|是|使用|用|熟悉|擅长)|并非|而非|尚未|[?？]/i;

  // Only separate a second person's contribution or an explicit denial. An
  // arbitrary qualifier ("仅用于课堂练习") must stay attached to the claim.
  function ownStep(source) {
    const clauses = source.split(/\s*[,，;；]\s*/);
    if (clauses.length !== 2) return source;
    const others = /^(?:但(?:是)?|而|并|不过)?(?:我的?)?(?:队友|同伴|同事|同学|组员|伙伴)(?:负责|用|使用|编写|写|设计|开发|制作|完成|搭建|实现)|^(?:(?:while|but|and|whereas)\s+)?(?:my|a|another|the)\s+(?:team(?:mate)?|colleague|classmate|partner)\s+(?:used|built|wrote|designed|developed|implemented|created|worked)\b/i;
    const denial = /^(?:(?:但(?:是)?|而|并|不过)?我?(?:没(?:有)?|未曾?|不会)(?:用|使用)\s*|(?:(?:but|and)\s+)?I (?:never used|did not use|didn['’]t use)\s+)([a-z][a-z0-9#+.-]*)[。.]?$/i;
    function separate(side) {
      if (others.test(clauses[side])) return true;
      const m = clauses[side].match(denial);
      if (!m) return false;
      const denied = m[1].replace(/\.$/, '').toLowerCase();
      const other = clauses[1 - side].toLowerCase();
      return !other.includes(denied) && (career.analyse(denied).skills.length || terms.some(([, re]) => re.test(denied)));
    }
    if (separate(1)) return clauses[0];
    if (separate(0) && /^(?:而|但(?:是)?|while |and |but )?(?:我|I )/i.test(clauses[1])) {
      return clauses[1].replace(/^(?:而|但(?:是)?|while |and |but )/i, '');
    }
    return source;
  }

  function candidate(source) {
    if (source.length > 450) return null;
    const line = ownStep(source.replace(/^(?:[-•*]|\d+[.)])\s*/, ''));
    if (uncertain.test(line)) return null;
    let bullet = '';
    if (/[\u4e00-\u9fff]/.test(line)) {
      bullet = translate(line);
      if (!bullet && !/^(?:我)?(?:用|使用|利用|通过|在|负责|开发|设计|编写|完成|搭建|创建|制作).*(?:清理|清洗|设计|分析|实现|开发|创建|制作|搭建|编写|验证|完成|构建|处理|测试)了?.+/.test(line)) return null;
    } else {
      const action = line.replace(/^I\s+/i, '');
      if (!englishAction.test(action) || action.split(/\s+/).length < 4 || /[<>]|\.{3}|…/.test(action)) return null;
      if (/^(?:used|worked)\b/i.test(action) && !/\b(?:to|for|by|building|designing|creating|analysing|analyzing|testing|cleaning)\b/i.test(action)) return null;
      bullet = action[0].toUpperCase() + action.slice(1) + (/[.!]$/.test(action) ? '' : '.');
    }
    const specific = /\d|duplicate|重复|验证|测试|validated|verified|tested|reduced|improved/i.test(line);
    return {source, line, bullet, score: (bullet ? 4 : 0) + (specific ? 2 : 0) + (line.length >= 40 ? 1 : 0)};
  }

  function analyse({ad = '', evidence = '', locale = 'en', focus = '', example = 0} = {}) {
    const zh = locale === 'zh';
    const scan = (directions()?.review || career.analyse)(ad, '', locale);
    const findEvidence = directions()?.evidenceLine || career.evidenceLine;
    const criteria = requirements(String(ad), scan, zh);
    const skills = criteria.map(s => s.name);
    const restricted = scan.policy.restricted;
    // Prefer explicit requirements over optional skills. Never infer a hiring
    // probability or equate a missing keyword with a missing qualification.
    const priority = new Map(criteria.map(({name,excerpt}) => {
      const extra = /\b(?:desirable|preferred|optional|nice[- ]to[- ]have|a plus|a bonus)\b|优先考虑|加分|非必需/i.test(excerpt);
      const core = /\b(?:required|must|essential|mandatory)\b|必须|必需|必备/i.test(excerpt);
      return [name, core === extra ? 1 : core ? 2 : 0];
    }));
    const compare = (a,b) => priority.get(b) - priority.get(a);
    const examples = [...new Set(sentences(String(evidence)))].map(candidate).filter(Boolean);
    const ranked = examples.map((item,i) => {
      const matches = criteria.filter(({name,re}) => {
        const mentions = line => re ? re.test(line) : findEvidence(name, line);
        return mentions(item.line) || (item.bullet && mentions(item.bullet));
      }).map(s => s.name).sort(compare);
      return {...item, id:i+1, matches, level:priority.get(matches[0]) ?? -1};
    });
    const alternatives = restricted ? [] : ranked.map(({id,source,matches}) => ({id,source,matches}));
    ranked.sort((a,b) => b.level - a.level || b.matches.length - a.matches.length || b.score - a.score);
    const matched = skills.filter(name => ranked.some(e => e.matches.includes(name)));
    const missing = skills.filter(name => !matched.includes(name));
    const chosen = ranked.find(e => e.id===example && e.matches.length);
    if (!skills.includes(focus)) focus = (chosen || ranked[0])?.matches[0] || skills[0] || '';
    const excerpt = criteria.find(s => s.name === focus)?.excerpt;
    const requirement = excerpt ? sentences(String(ad)).find(s => s.includes(excerpt)) || excerpt : '';
    const proof = chosen?.matches.includes(focus) ? chosen : ranked.find(e => e.matches.includes(focus));
    const source = proof?.source || '';
    const bullet = restricted ? '' : proof?.bullet || '';
    const status = restricted ? 'restricted' : bullet ? 'ready' : 'clarify';
    let question = career.analyse(focus, focus, locale).questions[1];
    const step = proof?.line || '';
    if (/duplicate|重复记录/i.test(step)) {
      question = zh ? '你用哪些字段判断记录重复，又如何确认没有误删有效记录？'
        : 'Which fields identified a duplicate, and how did you check you kept all valid records?';
    } else if (/报名|registration (?:page|form)/i.test(step)) {
      question = zh ? '如果用户重复点击报名按钮，你怎样验证只会产生一条报名记录？' : 'How would you test that clicking twice creates only one registration?';
    } else if (/Arduino|Raspberry Pi|树莓派|ROS 2/i.test(step + focus)) {
      question = zh ? '你会怎样用已知输入测试硬件，区分传感器误差和代码问题？' : 'How would you use a known input to distinguish sensor error from a software problem?';
    } else if (/访谈|user interviews?|interviewed/i.test(step + focus)) {
      question = zh ? '你怎样区分个别用户的偏好和多次访谈中反复出现的问题？' : 'How did you distinguish one person’s preference from a recurring problem across interviews?';
    } else if (/原型|线框图|prototype|wireframe/i.test(step)) {
      question = zh ? '你会请用户完成什么任务，怎样判断这版设计是否容易使用？' : 'What task would you ask a user to complete, and how would you assess usability?';
    } else if (focus === 'Python' && /分析|analy[sz]/i.test(step)) {
      question = zh ? '你怎样验证 Python 分析结果能与原始数据对应，哪些情况会导致偏差？' : 'How did you reconcile your Python results with the source data and check for bias?';
    } else if (focus === 'Python' && !/data|clean|数据|清洗|清理/i.test(step + requirement)) {
      question = zh ? '你会怎样测试这段 Python 代码，确认边界情况也能正确处理？' : 'How would you test the Python code to make sure it handles edge cases correctly?';
    } else if (focus && !question.includes(focus) && !career.evidenceLine(focus, focus)) {
      question = zh ? '你会如何验证“' + focus + '”这项工作的结果？' : 'How would you verify the result of your work on ' + focus + '?';
    }
    let prompt;
    if (restricted) prompt = zh ? '岗位对 AI 的使用有限制。请查看原文并按要求自行撰写。' : 'The advert restricts AI use. Review the wording and write your own application.';
    else if (!focus) prompt = zh ? '请贴出包含具体工具或技能要求的岗位原文。' : 'Paste the part of the advert that names a tool or skill.';
    else if (!source) prompt = zh ? '请写一句你亲自使用 ' + focus + ' 完成了什么、怎样检查结果。没有做过就保留缺口。' : 'Describe what you personally did with ' + focus + ' and how you checked it. Leave the gap open if you have no example.';
    else if (!bullet) prompt = zh ? '这句的细节无法可靠转成英文。请用英文写出你亲自完成的步骤，保留所有限定条件。' : 'Please restate this step in English, retaining all qualifications. It could not be translated reliably.';
    else prompt = zh ? '对照经历原句核实你的职责、范围和结果。只补充能举证的细节。' : 'Check the draft against your original role, scope and results. Add only details you can substantiate.';
    return {skills, matched, missing, focus, requirement, source, bullet, question, prompt, restricted, status,
      alternatives, selected:proof?.id || 0, optional:skills.filter(s => priority.get(s)===0)};
  }

  const api = Object.freeze({analyse});
  if (common) module.exports = api;
  else root.HTProof = api;
})(typeof window === 'object' ? window : globalThis);
