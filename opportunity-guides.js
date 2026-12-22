// Evergreen directories and original preparation briefs. No availability or award is implied.
// The estimated minutes cover preparation, not the commitment to a project or event.
(function (root) {
  'use strict';
  const catalogue = new Map();
  function add(id, kind, title, hostPath, minutes, why, task, proof) {
    catalogue.set(id, {id,kind,title,url:'https://'+hostPath,minutes,why,task,proof});
  }

  // Retrieval, machine learning and analytics
  add('beir', 'research', 'BEIR', 'github.com/beir-cellar/beir', 60,
    ['Compare retrieval methods on the same queries.', '用同一组查询对比不同检索方法。'],
    ['Check the dataset licence. Run a small baseline and inspect the top ten results for five queries.', '核对数据集许可，运行小规模基线测试，检查五个查询的前十条结果。'],
    ['Save the configuration, ranking metric and two retrieval errors.', '保留配置、排序指标和两例检索错误。']);
  add('spaces', 'portfolio', 'Hugging Face Spaces', 'huggingface.co/docs/hub/spaces-overview', 45,
    ['A working search interface makes model limitations visible.', '用可操作的搜索界面说明模型局限。'],
    ['Check visibility and compute costs. Prototype a search box over fictional vacancies with a no-match state.', '核对可见范围和算力费用，用虚构职位制作搜索框并设计无结果状态。'],
    ['Keep a demo, five test queries and one failure analysis.', '保存演示、五条测试查询和一次失败分析。']);
  add('kaggle', 'competition', 'Kaggle Competitions', 'www.kaggle.com/competitions', 40,
    ['Practise validating a model against a published metric.', '按公开指标练习模型验证。'],
    ['Find a relevant challenge. Check entry rules and dates, then define a validation split.', '选择相关赛题，核对参赛资格和日期，设计验证集划分。'],
    ['Keep a baseline notebook with validation results. Cite a ranking only if published.', '保留含验证结果的基线笔记本，只有公布的名次才写入简历。']);
  add('driven', 'competition', 'DrivenData', 'www.drivendata.org/competitions/', 45,
    ['Public-interest datasets connect modelling decisions to costs of errors.', '用公益数据分析预测错误的实际代价。'],
    ['Check eligibility, dates and data rules. Identify two costly mistakes for one challenge.', '核对资格、日期和数据规则，找出一道赛题中代价较大的两类错误。'],
    ['Document a baseline and error breakdown with permitted examples.', '记录基线和错误分布，只展示允许公开的案例。']);
  add('datakind', 'volunteer', 'DataKind UK', 'www.datakind.org.uk/volunteer', 30,
    ['Charity analytics calls for clear decisions and careful data handling.', '公益分析需要清晰的决策依据和谨慎的数据处理。'],
    ['Check volunteer requirements and time commitments. Prepare a short data quality example with invented records.', '查看志愿者要求和时间投入，用虚构记录准备一份数据质量案例。'],
    ['Show missing values, duplicates and fixes. Keep any charity data private.', '展示缺失值、重复项和修正过程，保护公益机构的数据。']);
  add('uk-data', 'portfolio', 'data.gov.uk', 'data.gov.uk/', 30,
    ['Build a reproducible UK data pipeline and chart.', '制作可复现的英国数据处理流程和图表。'],
    ['Check licence and update dates. Clean a public table and compare two regions using consistent units.', '核对许可和更新日期，清洗一张公开数据表，用统一单位比较两个地区。'],
    ['Include the source, transformation script and one chart with a caveat.', '附上来源、转换脚本和一张注明局限的图表。']);

  // Robotics and physical computing
  add('robocup', 'competition', 'RoboCup', 'www.robocup.org/', 45,
    ['Simulation leagues offer a concrete robotics control problem.', '仿真联赛提供具体的机器人控制场景。'],
    ['Check league rules, team eligibility and dates. Sketch a simulated obstacle-avoidance test.', '查看组别规则、组队资格和日期，设计一项仿真避障测试。'],
    ['Record the scenario, control logic and collision count in simulation.', '记录仿真场景、控制逻辑和碰撞次数。']);
  add('nav2', 'open', 'ROS 2 Navigation2', 'github.com/ros-navigation/navigation2', 60,
    ['Investigate navigation behaviour through reproducible simulations.', '通过可复现的仿真实验研究导航行为。'],
    ['Check the supported version and contribution guide. Reproduce one path-planning case in simulation.', '核对支持的版本及贡献指南，在模拟器中复现一个路径规划场景。'],
    ['Keep the map, parameters and route trace. Label any patch with its actual review status.', '保留地图、参数和轨迹，如有补丁请注明实际评审状态。']);
  add('student-robotics', 'volunteer', 'Student Robotics', 'studentrobotics.org/volunteer/', 30,
    ['Supporting student teams develops hardware troubleshooting and mentoring skills.', '帮助学生团队可练习硬件排错和技术指导。'],
    ['Check current roles, location and safeguarding requirements. Prepare a simulator-based sensor debugging exercise.', '核对志愿岗位、地点及未成年人保护要求，准备一项传感器仿真排错练习。'],
    ['Keep the exercise and debugging checklist. Describe mentoring only after volunteering.', '保存练习及排错清单，实际参与后再写指导经历。']);
  add('arduino', 'portfolio', 'Arduino Project Hub', 'projecthub.arduino.cc/', 45,
    ['Connect firmware behaviour with measured output.', '将固件行为和实测输出联系起来。'],
    ['Check component requirements. Prototype a simulated sensor logger and vary the sampling interval.', '核对元件要求，在仿真环境搭建传感器日志原型，调整采样间隔。'],
    ['Show the circuit, code and timing plot. Mark simulated results clearly.', '展示电路、代码和时序图，清楚标明仿真结果。']);
  add('kicad', 'open', 'KiCad', 'www.kicad.org/contribute/', 40,
    ['PCB library work rewards precise engineering documentation.', '电路板元件库工作能体现工程文档的准确性。'],
    ['Read the current library rules. Compare a public footprint with its component datasheet.', '阅读当前元件库规范，对照器件手册核查一个公开封装。'],
    ['Annotate dimensions and checks. Link a contribution only if submitted.', '标注尺寸和核查项，实际提交后再附贡献链接。']);

  // Software, mobile, testing and reliability
  add('frontend', 'portfolio', 'Frontend Mentor', 'www.frontendmentor.io/challenges', 30,
    ['Turn a layout brief into a responsive interface.', '把设计要求转为响应式界面。'],
    ['Check challenge access and asset terms. Build one screen for narrow and wide windows.', '核对题目权限和素材条款，制作适配窄屏与宽屏的页面。'],
    ['Show both layouts, a keyboard walkthrough and one trade-off.', '展示两种布局、键盘操作录屏和一次设计取舍。']);
  add('mdn', 'open', 'MDN Web Docs', 'developer.mozilla.org/en-US/docs/MDN/Community', 30,
    ['Explain browser behaviour with a reproducible example.', '用可复现的案例解释浏览器行为。'],
    ['Check contribution rules and existing issues. Verify a code sample in two browsers.', '查看贡献规则和已有问题，在两款浏览器中验证一段代码。'],
    ['Save a minimal example, version numbers and any correction proposed.', '保留最小示例、版本号和提出的修订建议。']);
  add('django', 'open', 'Django', 'docs.djangoproject.com/en/stable/internals/contributing/', 45,
    ['Practise changing server behaviour with a regression test.', '用回归测试验证后端行为的变更。'],
    ['Check ticket ownership and contribution rules. Reproduce a small issue in a local test app.', '核实工单是否已被认领并查看贡献规则，在本地测试应用复现一个小问题。'],
    ['Keep a failing test, the local fix and its passing result.', '保留失败用例、本地修复和通过结果。']);
  add('python', 'community', 'Python Developer’s Guide', 'www.python.org/dev/', 35,
    ['Trace a language feature from a reported issue to a test.', '从问题记录追踪一项语言特性及其测试。'],
    ['Read the contribution process and check the issue status. Reproduce one documentation example locally.', '阅读贡献流程并核对问题状态，在本地复现一个文档示例。'],
    ['Record your Python version, expected output and actual output.', '记录 Python 版本、预期和实际输出。']);
  add('flutter', 'open', 'Flutter', 'github.com/flutter/flutter/blob/master/CONTRIBUTING.md', 45,
    ['Isolate a mobile layout problem across screen sizes.', '定位不同屏幕尺寸下的移动布局问题。'],
    ['Check current issue guidance. Recreate a text overflow case in a local sample widget.', '查看当前问题反馈规范，用本地组件复现文本溢出。'],
    ['Keep the minimal widget, device settings and before-and-after screenshots.', '保留最小组件、设备设置及修复前后的截图。']);
  add('android', 'portfolio', 'Android Codelabs', 'developer.android.com/codelabs/', 45,
    ['A working mobile flow shows how you handle state changes.', '可操作的移动流程能展示状态管理能力。'],
    ['Check SDK prerequisites. Adapt a sample screen to preserve a filter across rotation.', '核对 SDK 要求，改写示例页面，让旋转屏幕后保留筛选条件。'],
    ['Record a screen rotation and the state-restoration test.', '保留旋转屏幕的录屏和状态恢复测试。']);
  add('wpt', 'open', 'Web Platform Tests', 'web-platform-tests.org/writing-tests/', 40,
    ['Turn a browser requirement into a repeatable test.', '把浏览器规范转为可重复的测试。'],
    ['Read the test conventions. Write a small local test for a web form and compare two browser engines.', '阅读测试规范，在本地为网页表单编写小测试，对比两个浏览器引擎。'],
    ['Keep the test, version matrix and expected behaviour.', '保留用例、版本对照表和预期行为。']);
  add('mozilla', 'volunteer', 'Mozilla', 'www.mozilla.org/en-GB/contribute/', 30,
    ['Product testing relies on reproducible issue reports.', '产品测试需要可复现的问题报告。'],
    ['Check the available volunteer routes. Document a harmless display issue using a test profile.', '核对当前志愿参与方式，用测试配置记录一个普通显示问题。'],
    ['Show exact steps, browser version and sanitised screenshots.', '展示准确步骤、浏览器版本和脱敏截图。']);
  add('cncf', 'community', 'CNCF Contributors', 'contribute.cncf.io/', 30,
    ['Cloud projects need operators who can explain deployment choices.', '云原生项目需要能解释部署取舍的工程师。'],
    ['Check project meetings and newcomer guidance. Trace the deployment steps of one service.', '核对项目会议时间和新人指南，梳理一个服务的部署步骤。'],
    ['Draw a service map and list the checks needed before a rollback.', '绘制服务关系图，列出回滚前的检查项。']);
  add('k8s', 'open', 'Kubernetes', 'kubernetes.io/docs/contribute/', 40,
    ['Reproducible examples make deployment documentation useful.', '可复现的示例有助于完善部署文档。'],
    ['Check the contribution process and supported versions. Validate a deployment example on a local cluster.', '核对贡献流程与支持版本，在本地集群验证一个部署示例。'],
    ['Keep the manifest, release version and observed rollout state.', '保存配置清单、版本及实际发布状态。']);
  add('sre', 'portfolio', 'Google SRE Workbook', 'sre.google/workbook/monitoring/', 35,
    ['A service dashboard connects reliability goals to user experience.', '服务仪表盘能把可靠性目标与用户体验联系起来。'],
    ['Review monitoring guidance. Chart synthetic API latency and failure rates during a mock launch.', '阅读监控指南，用模拟上线数据绘制接口延迟和失败率。'],
    ['Annotate an alert threshold and explain a false alarm.', '标出告警阈值，解释一次误报。']);

  // User experience, product and community projects
  add('osdesign', 'open', 'Open Source Design', 'opensourcedesign.net/jobs/', 30,
    ['Open briefs help you explain design decisions to maintainers.', '公开需求可用来练习向维护者解释设计决定。'],
    ['Check listing status, dates and paid or volunteer terms. Sketch one improvement to a listed user flow.', '核查需求状态、日期和报酬或志愿条款，画出一项流程改进。'],
    ['Show the original friction and revised wireframe. Identify unsolicited concepts clearly.', '展示原有障碍及改进线框图，自主概念稿请注明。']);
  add('gov-design', 'community', 'GOV.UK Design System', 'design-system.service.gov.uk/community/', 25,
    ['Component discussions connect design evidence to public services.', '组件讨论将设计依据与公共服务联系起来。'],
    ['Read a public component discussion and participation rules. Test an error state on your own mock form.', '阅读公开组件讨论及参与规则，在自制表单中测试报错状态。'],
    ['Explain the user need, interaction and one accessibility check.', '说明用户需求、交互设计和一项无障碍检查。']);
  add('access', 'portfolio', 'W3C WAI Easy Checks', 'www.w3.org/WAI/test-evaluate/preliminary/', 25,
    ['Practise accessibility checks that span design and testing.', '练习贯穿设计与测试的无障碍检查。'],
    ['Try keyboard navigation, zoom and field labels on your own prototype.', '在自己的原型上检查键盘导航、缩放和输入框标签。'],
    ['Document issues and retests as a preliminary review. Avoid claiming full conformance.', '记录问题和复测结果，注明初步检查的范围，避免声称全面合规。']);
  add('research', 'research', 'GOV.UK Service Manual', 'www.gov.uk/service-manual/user-research', 35,
    ['Turn an uncertain user need into a research question.', '把尚未确认的用户需求转化为研究问题。'],
    ['Review consent guidance. Plan a usability session with a willing peer on a prototype you own.', '阅读知情同意指引，用自制原型为自愿参加的同伴设计可用性测试。'],
    ['Keep the script and anonymised observations. Distinguish assumptions from findings.', '保存脚本和匿名观察，区分假设与实测发现。']);
  add('stories', 'portfolio', 'GOV.UK Agile Delivery', 'www.gov.uk/service-manual/agile-delivery/writing-user-stories', 30,
    ['Scope a product release with testable acceptance criteria.', '用可检验的验收标准界定产品发布范围。'],
    ['Draft three stories for an event waiting list. Rank them and explain what can wait.', '为活动候补名单写三个用户故事，排出优先级并说明哪些可以延后。'],
    ['Save the backlog, acceptance criteria and one edge case.', '保存需求清单、验收标准和一个边界案例。']);
  add('reach', 'volunteer', 'Reach Volunteering', 'reachvolunteering.org.uk/', 25,
    ['Charity briefs offer experience in scoping services with stakeholders.', '公益需求可用来练习与相关方界定服务范围。'],
    ['Check UK residency, three years of professional experience and role dates. Draft a scope for a suitable brief.', '核对在英国居住、三年专业经验的要求及岗位日期，为合适的需求起草范围说明。'],
    ['Keep your proposed deliverables and milestones. Record work only once undertaken.', '保留拟交付成果和里程碑，实际参与后再记录经历。']);

  // Games, creative computing and general project work
  add('jam', 'community', 'Global Game Jam', 'globalgamejam.org/', 30,
    ['A short team build helps you show ownership of one game mechanic.', '短期组队开发能展示你对一项游戏机制的具体贡献。'],
    ['Check host dates, age and location rules. Draft one mechanic and divide the team tasks.', '核对主办方日期、年龄和地点要求，设计一个机制并拆分任务。'],
    ['Keep a playable build and credit each contributor accurately.', '保存可玩版本，准确标注各成员的贡献。']);
  add('itch', 'portfolio', 'itch.io Game Jams', 'itch.io/jams', 20,
    ['A themed prototype demonstrates rapid iteration.', '主题原型能体现快速迭代能力。'],
    ['Check jam rules, dates and asset licences. Sketch a game loop that can fit the time limit.', '查看活动规则、日期及素材许可，设计可在时限内完成的游戏循环。'],
    ['Record gameplay, a tester observation and your revision.', '保留试玩录屏、一条测试观察和改动。']);
  add('godot', 'open', 'Godot Engine', 'github.com/godotengine/godot/blob/master/CONTRIBUTING.md', 45,
    ['A small reproducible scene can clarify an engine issue.', '精简的复现场景有助于说明游戏引擎问题。'],
    ['Check the contribution guide and existing reports. Isolate a physics or rendering behaviour locally.', '核对贡献说明和已有报告，在本地复现一项物理或渲染行为。'],
    ['Keep the scene, engine build and a comparison clip.', '保留场景、引擎版本和对照短片。']);
  add('creative', 'open', 'p5.js', 'p5js.org/contribute/', 30,
    ['Creative coding projects can make complex interactions easier to understand.', '创意编程项目可让复杂交互更易理解。'],
    ['Read the contribution options. Adapt a local sketch for keyboard and touch input.', '查看贡献方式，将本地交互作品改为支持键盘和触摸输入。'],
    ['Keep both input recordings, code and a short accessibility note.', '保留两种输入的录屏、代码和简短的无障碍说明。']);
  add('hack', 'competition', 'Devpost Hackathons', 'devpost.com/hackathons', 30,
    ['A short build tests your ability to deliver a working demo.', '限时开发能检验交付可操作演示的能力。'],
    ['Filter events by topic. Check country, eligibility, dates and team rules before planning one feature.', '按主题筛选活动，核对地区、资格、日期和组队规则，再规划一个功能。'],
    ['Document your own contribution, demo and tests. Only list events you entered.', '记录个人贡献、演示和测试，只列实际参加的活动。']);
  add('docs', 'community', 'Write the Docs', 'www.writethedocs.org/guide/', 25,
    ['Clear instructions make prototypes easier to evaluate.', '清晰的说明能让他人更容易评估原型。'],
    ['Use the guide to draft a quickstart for your project. Have a peer try it without help.', '参照指南为自己的项目撰写入门文档，请同伴独立试用。'],
    ['Keep the original instructions, one point of confusion and the revision.', '保留原始说明、一处使用障碍及修订稿。']);
  add('first', 'open', 'First Contributions', 'github.com/firstcontributions/first-contributions', 20,
    ['Practise the public review workflow for a small change.', '练习小改动的公开评审流程。'],
    ['Read the project rules and check public profile visibility before preparing a first pull request.', '准备首个拉取请求前，阅读项目规则并核对个人资料可见范围。'],
    ['Describe it as workflow practice and record the actual review status.', '标明这是流程练习并记录真实评审状态。']);

  // Defensive practice only, using fictitious organisations and synthetic logs.
  add('ncsc', 'portfolio', 'NCSC Small Business Guide', 'www.ncsc.gov.uk/collection/small-business-guide', 30,
    ['Translate security advice into actions for a small UK organisation.', '将安全建议转为英国小型机构可以执行的任务。'],
    ['Use a fictional charity. Prioritise backup, update and account access checks.', '以虚构慈善机构为例，为备份、更新和账户访问检查排序。'],
    ['Record owners, review dates and how each safeguard could be verified.', '记录负责人、复查时间和每项防护的验证方法。']);
  add('sigma', 'research', 'Sigma Detection Format', 'sigmahq.io/docs/', 35,
    ['A clear incident timeline helps analysts explain defensive alerts.', '清晰的时间线有助于分析人员解释防御告警。'],
    ['Read the rule format. Map fields in five invented alert records to a mock triage sheet.', '阅读规则格式，将五条虚构告警的字段整理到模拟研判表。'],
    ['Keep the field map and a short handover identifying uncertain observations.', '保留字段映射和简短交接说明，指出尚待核实的观察。']);
  add('ossf', 'open', 'OpenSSF Scorecard', 'github.com/ossf/scorecard', 35,
    ['Document how a team maintains the software it publishes.', '记录团队如何维护自己发布的软件。'],
    ['Check contribution rules. Apply documentation and maintenance criteria to your own local sample project.', '核对贡献规则，用文档及维护标准检查自己的本地示范项目。'],
    ['Show a maintenance checklist and your revised support notes.', '展示维护清单及修订的支持说明。']);

  function get(id, lang = 'en') {
    const entry = catalogue.get(id);
    if (!entry) return null;
    const {kind,title,url,why,task,proof,minutes} = entry;
    const i = /^zh(?:$|[-_])/i.test(lang) ? 1 : 0;
    return {id,kind,title,url,why:why[i],task:task[i],proof:proof[i],minutes};
  }

  // Specialist paths precede broad ones when signals tie. General programming
  // languages alone should not turn a robotics or ML role into a backend job.
  const paths = [
    [/\b(?:search|retrieval|ranking|recommenders?|recommendation systems?|nlp|natural language processing|llms?|large language models?|rag)\b|检索|搜索|排序|推荐系统|自然语言|大语言模型/i, 'beir spaces kaggle driven'],
    [/\b(?:robotics?|ros[ -]?2?|mechatronics|autonomous systems?|matlab|simulink)\b|机器人|自动驾驶|机电一体化/i, 'nav2 robocup student-robotics arduino'],
    [/\b(?:embedded|firmware|electronics?|hardware|fpga|circuits?|arduino|raspberry pi|verilog|pcb|microcontrollers?|rtos|cad)\b|嵌入式|电子|硬件|固件|电路|单片机/i, 'arduino kicad student-robotics robocup'],
    [/\b(?:cyber[ -]?security|cyber|security|siem|soc analyst|incident response|infosec|risk management)\b|网络安全|信息安全|安全运营|应急响应/i, 'ncsc sigma ossf'],
    [/\b(?:games?|gaming|gameplay|unity|unreal|godot|3d modelling)\b|游戏|三维建模/i, 'jam itch godot hack'],
    [/\b(?:creative (?:cod\w+|technolog\w+|computing)|interactive installations?|touchdesigner|p5\.js|three\.js)\b|创意编程|创意技术|交互装置/i, 'creative itch jam hack'],
    [/\b(?:qa|sdet|test(?:ing)?|quality assurance|playwright|cypress|selenium)\b|测试|质量保证/i, 'wpt mozilla access django'],
    [/\b(?:ux|ui|figma|sketch|product design\w*|user (?:research\w*|interviews?)|wireframing|prototyping|usability|accessibility|design systems?|qualitative research|survey design)\b|用户研究|用户体验|交互设计|产品设计|可用性|无障碍/i, 'osdesign gov-design research access'],
    [/\b(?:product|project|programme|pm|delivery manager|agile|scrum|jira|business analy\w+|requirements gathering|process mapping|user stories|roadmapping|market research)\b|项目管理|产品|敏捷|需求分析|业务分析|市场调研/i, 'stories research gov-design reach hack'],
    [/\b(?:mobile|ios|swift|android|react native|kotlin|flutter)\b|移动开发|移动端|安卓/i, 'flutter android hack access'],
    [/\b(?:platform|cloud|devops|sre|kubernetes|docker|ci\/cd|jenkins|terraform|ansible|site reliability|observability|aws|azure|infrastructure|routing|network|tcp\/ip|cisco|vlan|dns|linux)\b|基础设施|云平台|云计算|运维|网络管理|网络工程/i, 'cncf k8s sre ossf'],
    [/\b(?:front[ -]?end|web|react|vue|angular|html|css|javascript|typescript)\b|前端|网页开发/i, 'frontend mdn wpt access hack'],
    [/\b(?:back[ -]?end|django|node\.js|fastapi|express\.js|spring boot|microservices|graphql|apis?)\b|后端|服务端|微服务/i, 'django sre hack cncf'],
    [/\b(?:full[ -]?stack|software (?:engineer\w*|develop\w*))\b|全栈|软件开发|软件工程/i, 'hack frontend django mdn'],
    [/\b(?:ai|ml|machine learning|deep learning|tensorflow|pytorch|scikit-learn|computer vision|data scien\w+|predictive modelling|research publications)\b|人工智能|机器学习|深度学习|计算机视觉|数据科学|算法工程/i, 'kaggle spaces driven datakind beir'],
    [/\b(?:data|analytics|sql|postgresql|mysql|nosql|excel|power bi|tableau|looker|dashboards?|pandas|statistics|a\/b testing|experiment design|airflow|etl|spark|snowflake|financial modelling)\b|^r$|数据|统计|商业智能|财务建模/i, 'uk-data datakind driven kaggle'],
    [/\b(?:support|ticket management|troubleshooting|sales|crm|salesforce|customer|stakeholder|communication|seo|solution\w*|pre-sales|proof of concept|technical demos?|windows server|active directory)\b|售前|客户|技术支持|解决方案|销售|沟通/i, 'reach docs stories ncsc'],
    [/\b(?:technical writ\w+|documentation|user guides?|docs as code)\b|技术写作|文档|用户指南/i, 'docs mdn stories mozilla'],
    [/\bpython\b/i, 'python django uk-data hack', true],
    [/\b(?:git|java|rust|go|programming|software|teamwork|problem solving)\b|(?:^|\s)(?:c\+\+|c#|\.net)(?=\s|$)/i, 'first hack docs', true]
  ].map(([pattern,ids,broad])=>({pattern,ids:ids.split(' '),broad}));

  function suggest(options) {
    const {skill,role,advert,lang} = options || {};
    const input = (s,n) => typeof s==='string'?s.slice(0,n):'';
    const focus=input(skill,80), title=input(role,240), description=input(advert,8000);
    const ranked=[];
    for (const {pattern,ids,broad} of paths) {
      const weight = (pattern.test(focus)?12:0)+(pattern.test(title)?7:0)+(pattern.test(description)?2:0);
      if(weight) ranked.push({ids,score:broad?weight/25:weight});
    }
    ranked.sort((a,b)=>b.score-a.score);
    const main=ranked[0]?.ids||['hack','first','docs','stories'];
    const other=ranked[1];
    const candidates=[...main];
    // Include a second specialism for mixed roles. Never let a single passing
    // mention in a long advert crowd out the caller's explicit focus.
    if(other && (other.score>=7 || ranked[0].score<=2)) candidates.splice(2,0,...other.ids.slice(0,2));
    const result=[], seen=new Set();
    for(const id of new Set(candidates)) {
      const item=get(id,lang);
      if(!item||seen.has(item.kind))continue;
      seen.add(item.kind);
      result.push(item);
      if(result.length===5)break;
    }
    return result;
  }

  const api=Object.freeze({suggest,get});
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.HTOpportunities=api;
})(typeof window==='object'?window:globalThis);
