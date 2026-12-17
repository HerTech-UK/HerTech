// In-browser keyword checks. A mention is not proof of proficiency or visa eligibility.
(function (root) {
  'use strict';

  // Keep technologies distinct (e.g. Java/JavaScript, SQL/NoSQL, C++/C#).
  // The optional third field is a Chinese display label, never a translation of the advert.
  const terms = [
    ['SQL', /\bSQL\b/gi],
    ['NoSQL', /\bNoSQL\b/gi],
    ['Python', /\bPython(?:3(?:\.\d+)?)?\b/gi],
    ['R', /\bR(?:Studio)?\b(?!\s*&\s*D\b)/g],
    ['Excel', /\bExcel\b(?!\s+(?:in|at)\b)/gi],
    ['Power BI', /\bPower\s*BI\b/gi],
    ['Tableau', /\bTableau\b/gi],
    ['Looker', /\bLooker(?: Studio)?\b/gi],
    ['pandas', /\bpandas\b/gi],
    ['Spark', /\b(?:Py)?Spark\b/gi],
    ['Snowflake', /\bSnowflake\b/gi],
    ['Data cleaning', /\bdata (?:clean(?:ing|sing)|wrangling)\b|\bclean(?:ed|ing|se|sed|sing)? (?:\w+ ){0,2}data(?:sets?)?\b|数据清[洗理]|清洗数据/gi, '数据清洗'],
    ['Data quality', /\bdata (?:quality|validation|integrity)\b|数据(?:质量|校验|验证)/gi, '数据质量'],
    ['Data analysis', /\bdata analys(?:is|es)\b|\banaly[sz](?:e[ds]?|ing) (?:\w+ ){0,2}data(?:sets?)?\b|数据分析|分析数据/gi, '数据分析'],
    ['Data visualisation', /\bdata visuali[sz]ation\b|\bvisuali[sz](?:e[ds]?|ing) (?:\w+ ){0,2}data\b|数据可视化/gi, '数据可视化'],
    ['Dashboards', /\bdashboards?\b|仪表盘|数据看板/gi, '数据看板'],
    ['Statistics', /\b(?:statistics|statistical (?:analysis|modelling|modeling))\b|统计(?:学|分析|建模)/gi, '统计分析'],
    ['A/B testing', /\bA\s*\/\s*B test(?:s|ing)?\b|A\/B\s*测试/gi, 'A/B 测试'],
    ['Machine learning', /\b(?:machine learning|ML)\b|机器学习/gi, '机器学习'],
    ['LLMs', /\b(?:LLMs?|large language models?)\b|大语言模型/gi, '大语言模型'],
    ['JavaScript', /\bJavaScript\b|(?:^|[^.\w])JS\b/gi],
    ['TypeScript', /\bTypeScript\b/gi],
    ['Java', /\bJava\b/gi],
    ['C++', /\bC\+\+(?:\d+)?(?!\w)/gi],
    ['C#', /\bC#(?!\w)/gi],
    ['.NET', /\.NET\b/gi],
    ['React', /\bReact(?:\.?js)?\b(?!\s+to\b)/gi],
    ['Vue', /\bVue(?:\.?js)?\b/gi],
    ['Angular', /\bAngular(?:JS)?\b/gi],
    ['Node.js', /\bNode\.?js\b/gi],
    ['HTML', /\bHTML5?\b/gi],
    ['CSS', /\bCSS3?\b/gi],
    ['Git', /\bGit\b/gi],
    ['APIs', /\b(?:RESTful\s+)?APIs?\b|应用程序接口/gi],
    ['PostgreSQL', /\bPostgreSQL\b/gi],
    ['MySQL', /\bMySQL\b/gi],
    ['AWS', /\b(?:AWS|Amazon Web Services)\b/gi],
    ['Azure', /\bAzure\b/gi],
    ['Google Cloud', /\b(?:GCP|Google Cloud)\b/gi],
    ['Docker', /\bDocker\b/gi],
    ['Kubernetes', /\b(?:Kubernetes|k8s)\b/gi],
    ['CI/CD', /\bCI\s*\/\s*CD\b/gi],
    ['Cyber security', /\bcyber[ -]?security\b|网络安全/gi, '网络安全'],
    ['Figma', /\bFigma\b/gi],
    ['Sketch', /\bSketch\b/g],
    ['UX', /\b(?:UX|user experience design)\b|用户体验设计/gi],
    ['UI', /\b(?:UI|user interface design)\b|界面设计/gi],
    ['User research', /\b(?:user|UX|customer) research\b|用户(?:调研|研究)/gi, '用户研究'],
    ['Prototyping', /\bprototyp(?:e[ds]?|ing)\b|原型设计/gi, '原型设计'],
    ['Usability testing', /\busability test(?:s|ing)?\b|可用性测试/gi, '可用性测试'],
    ['Accessibility', /\b(?:WCAG|web accessibility|accessible design)\b|无障碍设计/gi, '无障碍设计'],
    ['Product management', /\bproduct management\b|产品管理/gi, '产品管理'],
    ['Project management', /\bproject management\b|项目管理/gi, '项目管理'],
    ['Market research', /\bmarket research\b|市场调研/gi, '市场调研'],
    ['Financial modelling', /\bfinancial modell?ing\b|财务建模/gi, '财务建模'],
    ['CRM', /\b(?:CRM|customer relationship management)\b|客户关系管理/gi],
    ['Salesforce', /\bSalesforce\b/gi],
    ['SEO', /\b(?:SEO|search engine optimi[sz]ation)\b|搜索引擎优化/gi],
    ['Agile', /\bAgile\b/gi],
    ['Scrum', /\bScrum\b/gi],
    ['Jira', /\bJira\b/gi],
    ['Stakeholder communication', /\bstakeholder (?:management|engagement|communication)\b|\b(?:present|communicat|work)\w* (?:[\w-]+ ){0,4}stakeholders?\b|利益相关[方者]沟通/gi, '利益相关方沟通'],
    ['Communication', /\b(?:communication skills|communicate (?:clearly|effectively)|written communication)\b|沟通能力/gi, '沟通能力'],
    ['Teamwork', /\b(?:teamwork|cross[- ]functional collaboration|team collaboration)\b|团队(?:合作|协作)|跨部门协作/gi, '团队协作'],
    ['Problem solving', /\bproblem[- ]solving\b|解决问题的能力/gi, '解决问题'],
  ];

  // Quotes are slices of the supplied vacancy, with no generated or translated text.
  function sentences(text) {
    const pieces = [];
    let start = 0;
    for (const match of text.matchAll(/[\r\n•。！？；;!?]|\.(?=\s|$)/g)) {
      const end = match.index + 1;
      if (match[0] === '.' && /\b(?:e\.g|i\.e|Mr|Ms|Dr)\.$/i.test(text.slice(Math.max(start, end - 5), end))) continue;
      const piece = text.slice(start, end).trim();
      if (piece) pieces.push(piece);
      start = end;
    }
    if (text.slice(start).trim()) pieces.push(text.slice(start).trim());
    return pieces;
  }

  function excerpt(text, at, limit = 220) {
    const start = Math.max(0, Math.min(at - 75, text.length - limit));
    return text.slice(start, start + limit).trim();
  }

  function positiveMention(line, pattern) {
    for (const match of line.matchAll(pattern)) {
      const before = line.slice(Math.max(0, match.index - 64), match.index)
        .split(/[,，。;；]|\b(?:but|however|although)\b|但是|但|不过/i).pop();
      const after = line.slice(match.index + match[0].length, match.index + match[0].length + 56);
      if (/\b(?:no|not(?! only)|never|without|lack(?:s|ing)?|can(?:not|['’]t)|(?:do|does|did|have|has)n['’]t)\b[^.]{0,52}$|(?:没有|不(?:会|懂|熟悉|掌握|需要|要求|具备)|未(?:曾|用|学|使|掌)|无(?:需|经验)|缺乏)[^，。]{0,18}$|无\s*$/i.test(before)) continue;
      if (/^\s*(?:(?:skills?|experience|knowledge|proficiency)\s+)?(?:(?:is|are|was|were)\s+)?(?:not (?:needed|required|necessary|used)|isn['’]t required)|^\s*(?:经验|技能)?(?:非必需|无需|不要求|不会|未掌握)/i.test(after)) continue;
      return match.index;
    }
    return -1;
  }

  function scanSkills(advert, evidence, zh) {
    const result = [];
    for (const [name, pattern, cn] of terms) {
      for (let i = 0; i < advert.length; i++) {
        const at = positiveMention(advert[i], pattern);
        if (at === -1) continue;
        result.push({
          line: i, at, name: zh && cn ? cn : name,
          matched: evidence.some(line => positiveMention(line, pattern) >= 0),
          excerpt: excerpt(advert[i], at),
        });
        break;
      }
    }
    return result.sort((a, b) => a.line - b.line || a.at - b.at)
      .map(({name, matched, excerpt}) => ({name, matched, excerpt}));
  }

  // Retrieve a source sentence only when the user views a match. Reuse the same
  // boundaries and negation checks across languages so SQL never points to NoSQL.
  function evidenceLine(name, confirmedEvidenceText) {
    const term = terms.find(([en, , zh]) => en === name || (zh && zh === name));
    if (!term) return '';
    for (const line of sentences(String(confirmedEvidenceText || ''))) {
      const at = positiveMention(line, term[1]);
      if (at >= 0) return excerpt(line, at);
    }
    return '';
  }

  // Company-level licences and an existing right-to-work requirement are not offers.
  const sponsorTerm = /\bsponsor(?:ship|ing|ed|s)?\b|\bwork visas?\b|签证担保|工签|工作签证|签证赞助/i;
  const rightToWork = /\bright to work\b|\b(?:work permit|work authori[sz]ation)\b|工作许可|合法工作权/i;
  const refusal = [
    /\bno (?:\w+ ){0,4}sponsorship\b/i,
    /\bwithout (?:\w+ ){0,7}sponsorship\b/i,
    /\b(?:cannot|can['’]t|unable to|(?:wo|do|does)n['’]t|not|never)\s+(?:(?:currently|unfortunately|be|able to|in a position to)\s+){0,4}(?:(?:offer|provide|support|arrange|allow|facilitate|grant|eligible for|qualify for)\s+(?:\w+ ){0,4})?sponsor(?:ship|ing)?\b/i,
    /\bmust (?:not|never) (?:need|require) (?:\w+ ){0,4}sponsorship\b/i,
    /\bsponsorship\b(?:\W+\w+){0,4}\W+(?:unavailable|(?:not|cannot|won['’]t|can['’]t) (?:be )?(?:currently )?(?:available|offered|provided|possible|supported|permitted|an option)|isn['’]t available)\b/i,
    /\b(?:applications?|applicants?|candidates?)\b.{0,65}\bsponsorship\b.{0,30}\bnot (?:be )?(?:considered|accepted|eligible)\b/i,
    /\bsponsorship\s*[:–-]\s*no\b/i,
    /\b(?:cannot|can['’]t|do not|does not|unable to)\s+(?:provide|support|offer)\s+(?:\w+ ){0,2}(?:work )?visas?\b/i,
    /(?:无法|不能|没有|不提供|不支持|不接受|恕不|不予|不办理|不具备|不涉及).{0,10}(?:签证担保|工签|工作签证|签证赞助)/,
    /(?:工签|工作签证|签证担保|签证赞助).{0,6}(?:不提供|不可用|不支持|无法办理|不适用)/,
  ];
  const offer = [
    /\b(?:can|may|will|willing to|happy to|able to|open to)\s+(?:only )?(?:(?:consider|offer|provide|support|arrange|facilitate)\s+(?:\w+ ){0,3})?sponsor(?:ship|ing)?\b/i,
    /\b(?:we|company|employer)\s+sponsors?\s+(?:\w+ ){0,3}(?:visas?|workers?|candidates?|applicants?)\b/i,
    /\b(?:we|employer|company|role|position|vacancy|programme)\s+(?:do )?(?:offer|provide|support)s?\s+(?:\w+ ){0,3}sponsorship\b/i,
    /\bsponsorship\b\s*(?:[:–-]\s*yes\b|(?:(?:is|may be|can be|will be)\s+)?(?:available|provided|offered|possible|considered|supported)\b)/i,
    /(?:可(?:以|能)?|支持|提供|接受|愿意|协助).{0,7}(?:签证担保|工签|工作签证|签证赞助)/,
    /(?:工签|工作签证|签证担保|签证赞助).{0,5}(?:提供|支持|可申请|可办理)/,
  ];

  function sponsorship(lines) {
    let yes, no, context, right;
    for (const line of lines) {
      const at = line.search(sponsorTerm);
      if (at < 0) {
        const i = line.search(rightToWork);
        if (i >= 0 && !right) right = excerpt(line, i);
        continue;
      }
      if (/\b(?:event|conference|brand|sports?|charity|marketing) sponsorship\b|\bsponsor(?:ing)? (?:an? |the )?(?:event|conference)\b/i.test(line)) continue;
      const quote = excerpt(line, at);
      if (!context) context = quote;
      if (/[?？]$/.test(line)) continue;
      for (const clause of line.split(/\b(?:but|however|whereas)\b|[，,]|但(?:是)?/i)) {
        if (refusal.some(re => re.test(clause))) no = quote;
        else if (offer.some(re => re.test(clause)) &&
          !/\b(?:not|no|cannot|unable|whether|if|guarantee|isn['’]t)\b|不能|无法|不保证|不确定|是否/i.test(clause)) yes = quote;
      }
    }
    if (no && yes) return {status: 'unclear', quote: no === yes ? no : no + ' … ' + yes};
    if (no) return {status: 'no', quote: no};
    if (yes) return {status: 'possible', quote: yes};
    return {status: 'unclear', quote: context || right || ''};
  }

  const aiTerm = /\b(?:AI|GenAI|artificial intelligence|ChatGPT|LLMs?|Copilot|Gemini|Claude)\b|人工智能|生成式AI/i;
  const aiRules = [
    /\b(?:do not|don['’]t|must not|mustn['’]t|may not|can(?:not|['’]t)|should not|shouldn['’]t|never|avoid|refrain from|not (?:permitted|allowed|authorised) to)\s+(?:use|using|rely|submit|generate|write|draft|prepare|include|employ|copy)\b/i,
    /\b(?:forbidden|prohibited|banned|disallowed|not (?:be )?(?:permitted|accepted|considered|allowed|used|tolerated|authorised)|isn['’]t (?:permitted|allowed)|(?:ban|prohibit|forbid|disallow|reject)(?:s|ed)?|disqualif(?:y|ied|ication))\b/i,
    /\b(?:we|employers?)\s+(?:will |do )?not\s+(?:permit|accept|allow|tolerate)\b/i,
    /\bno\s+(?:use of )?(?:generative )?(?:AI|ChatGPT|artificial intelligence)\b(?!\s+(?:skills?|experience|knowledge|expertise|training|background|degree)\b)/i,
    /\bwithout\s+(?:(?:using|the (?:use|help|assistance) of|(?:help|assistance) from|any|generative)\s+){0,4}(?:AI|ChatGPT|artificial intelligence)\b/i,
    /\b(?:only (?:use|permitted|allowed)|(?:proofreading|grammar|spelling)(?: checks?)? only|not (?:for |to )?(?:writ|draft|generat)\w*|never be used)\b/i,
    /不得|禁止|严禁|请勿|勿用|不能使用|不可使用|不允许|请不要|不接受|谢绝|不予考虑|仅限|只能用于/,
  ];
  function policy(lines) {
    for (const line of lines) {
      const at = line.search(aiTerm);
      if (at < 0) continue;
      // The employer's own screening disclosure is not an applicant writing rule.
      if (/\bwe (?:(?:do not|don['’]t|never) )?use\b/i.test(line) && !/\b(?:applicants?|candidates?|you) (?:may|must|should|can|are)\b/i.test(line)) continue;
      if (aiRules.some(re => re.test(line))) return {restricted: true, quote: excerpt(line, at)};
    }
    return {restricted: false, quote: ''};
  }

  function followUp(focus, zh, skills) {
    if (!focus) return zh ? '你遇到过什么困难，为什么选择当时的解决方法？' : 'What obstacle did you face and why did you choose that approach?';
    const field=focus==='Python'?skills.map(s=>s.name).join('|'):focus;
    if (/Robotics|机器人|Arduino|\bROS\b|Embedded systems|嵌入式系统|Firmware|固件|Microcontrollers|单片机|Raspberry Pi/i.test(field))
      return zh?'传感器读数偶尔异常，你会如何判断问题来自硬件、通信还是程序？':'If sensor readings became erratic, how would you isolate the cause across hardware, communication and code?';
    if (/TouchDesigner|p5\.js|Three\.js|Creative coding|Interactive installations|互动装置|创意编程/i.test(field))
      return zh?'观众没有发现装置可以互动。你会改哪个提示，怎样验证改动有效？':'Visitors miss the interactive part of an installation. Which cue would you change and how would you test it?';
    if (/Machine learning|Deep learning|PyTorch|TensorFlow|scikit-learn|LLMs|机器学习|深度学习|计算机视觉|Computer vision/i.test(field))
      return zh?'模型在测试集上表现很好，上线后效果变差。你会先检查哪些样本？':'Your model performs well on the test set but poorly after launch. Which examples would you examine first?';
    if (/Playwright|Cypress|Selenium|Test automation|自动化测试|软件测试|Software testing/i.test(field))
      return zh?'一条自动化测试时好时坏。你会如何区分测试问题和产品缺陷？':'One automated test fails intermittently. How would you distinguish a test issue from a product defect?';
    if (/Terraform|Kubernetes|DevOps|Site reliability|站点可靠性|可观测性|Observability/i.test(field))
      return zh?'发布后延迟突然升高。你会依据哪些指标决定是否回滚？':'Latency rises after a deployment. Which signals would guide your decision to roll it back?';
    if (/SIEM|Incident response|事件响应|网络安全|信息安全|Cyber security|Information security/i.test(field))
      return zh?'同时收到多条安全告警。你如何排查误报并确定处理顺序？':'Several security alerts arrive at once. How would you rule out false positives and prioritise the rest?';
    if (/IT support|技术支持|Technical demos|技术演示|Pre-sales|售前|Customer success|客户成功/i.test(field))
      return zh?'客户说系统无法使用。你会先问什么，之后如何确认客户可以继续工作？':'A customer says the system is unusable. What do you ask first, and how do you verify they can resume work?';
    if (focus === 'SQL') return zh ? '两张表关联后记录数增加。你会怎样用 SQL 检查是否重复计数？' : 'A join increased the row count. How would you check for double counting in SQL?';
    if (focus === 'Python') return zh ? '你如何验证这段 Python 代码能正确处理异常输入？' : 'How would you check that your Python code handles unexpected inputs correctly?';
    if (focus === 'Excel') return zh ? 'Excel 数据透视表与原始数据的总数不一致。你会从哪一步排查？' : 'Your Excel pivot table and source data disagree. What would you check first?';
    if (/^(Power BI|Tableau|Looker|Dashboards|数据看板)$/.test(focus)) return zh ? '用户调整筛选条件后，怎样判断看板上的百分比仍然正确？' : 'How would you check that a dashboard percentage stays accurate when the user changes a filter?';
    if (/^(Figma|UX|UI|User research|用户研究|Prototyping|原型设计|Usability testing|可用性测试)$/.test(focus)) return zh ? '如果访谈反馈和用户的实际操作不一致，你会如何验证设计？' : 'If what people say conflicts with what they do in a test, how would you validate the design?';
    if (/^(React|Node\.js|TypeScript|JavaScript|Angular|Vue|Java|C\+\+|C#|\.NET|APIs)$/.test(focus)) return zh ? '服务上线后偶尔出现错误。如何复现问题，并证明修复有效？' : 'An intermittent bug appears after release. How would you reproduce it and verify the fix?';
    if (/^(Market research|市场调研|CRM|Salesforce|SEO|Product management|产品管理)$/.test(focus)) return zh ? '如果注册人数上升而付费人数下降，你会查哪些数据？' : 'If registrations rise but paying customer numbers fall, what data would you inspect first?';
    return zh ? '在涉及“' + focus + '”的任务中，如何检验结果是否可靠？' : 'How would you check the reliability of a result involving ' + focus + '?';
  }

  function coaching(skills, zh) {
    const known = skills.find(skill => skill.matched)?.name;
    const gap = skills.find(skill => !skill.matched)?.name;
    const focus = known || gap;
    const questions = zh ? [
      known ? '请举一个与“' + known + '”相关的例子。你本人做了什么决定？'
        : gap ? '如果岗位需要“' + gap + '”，你会怎样着手处理第一项任务？' : '哪一段项目经历最能说明你能胜任这份工作？',
      followUp(focus, true, skills),
      gap && known ? '岗位还提到“' + gap + '”。哪些已有经验可以迁移，哪些部分需要学习？' : '如何向同事解释成果和局限？如果重做一次，你会改进什么？',
    ] : [
      known ? 'Tell me about a time you used ' + known + '. Which decision was yours?'
        : gap ? 'How would you approach your first task involving ' + gap + ' in this role?' : 'Which project best demonstrates that you can do this job?',
      followUp(focus, false, skills),
      gap && known ? 'This role also mentions ' + gap + '. What knowledge would transfer, and what would you need to learn?' : 'How would you explain the outcome and its limitations to a colleague? What would you change next time?',
    ];
    const prompts = zh ? [
      gap ? '有能证明“' + gap + '”的真实经历吗？如果没有，请保留这个缺口。' : '选一项与岗位相关的要求，你能举出哪个具体例子？',
      known ? '在涉及“' + known + '”的任务中，你独立负责了哪一步？' : '哪些工作由你亲自完成，哪些由团队完成？',
      '你交付了什么？如果没有可核实的数字，就描述产出及其用途。',
    ] : [
      gap ? 'Do you have a genuine example involving ' + gap + '? Leave the gap open if you do not.' : 'What specific example supports one requirement from the advert?',
      known ? 'Which step did you personally own when using ' + known + '?' : 'What did you do yourself, and what did the team do?',
      'What did you deliver? If you cannot verify a figure, describe the output and how it was used.',
    ];
    return {questions, prompts};
  }

  function analyse(jdText, confirmedEvidenceText, lang, specialistSkills = []) {
    const advert = sentences(String(jdText || ''));
    const evidence = sentences(String(confirmedEvidenceText || ''));
    const skills = scanSkills(advert, evidence, lang === 'zh');
    if (specialistSkills.length) {
      const known = new Set(skills.map(s=>s.name));
      skills.push(...specialistSkills.filter(s=>!known.has(s.name)));
      const position = s => {
        const i = jdText.indexOf(s.excerpt);
        return i<0 ? Infinity : i;
      };
      skills.sort((a,b)=>position(a)-position(b));
    }
    return {skills, sponsorship: sponsorship(advert), policy: policy(advert), ...coaching(skills, lang === 'zh')};
  }

  const api = Object.freeze({analyse, evidenceLine});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HTCareer = api;
})(typeof window === 'object' ? window : globalThis);
