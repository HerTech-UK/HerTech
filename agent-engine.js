// Local, read-only career exploration. These are search ideas derived from
// mentions in a CV. Neither proficiency nor eligibility can be inferred here.
(function (root) {
  'use strict';
  const common = typeof module === 'object' && module.exports;
  const career = common ? require('./career-engine.js') : root.HTCareer;
  const text = value => typeof value === 'string' ? value.trim() : '';

  // The general skills, AI rules and sponsor wording live in HTCareer.
  // Additional vocabulary covers specialist roles and project examples.
  const extra = [
    ['Robotics', /\brobot(?:s|ic|ics)?\b|机器人/i, '机器人'],
    ['ROS', /\b(?:ROS(?:\s*[12])?|Robot Operating System)\b/i],
    ['Arduino', /\bArduino\b/i],
    ['Raspberry Pi', /\bRaspberry\s*Pi\b|树莓派/i],
    ['MATLAB', /\bMATLAB\b/i],
    ['Embedded systems', /\bembedded (?:systems?|software|electronics)\b|嵌入式/i, '嵌入式系统'],
    ['Computer vision', /\bcomputer vision\b|计算机视觉/i, '计算机视觉'],
    ['PyTorch', /\bPyTorch\b/i],
    ['TensorFlow', /\bTensorFlow\b/i],
    ['scikit-learn', /\b(?:scikit[ -]?learn|sklearn)\b/i],
    ['Deep learning', /\b(?:deep learning|neural networks?)\b|深度学习|神经网络/i, '深度学习'],
    ['NLP', /\b(?:NLP|natural language processing)\b|自然语言处理/i],
    ['ETL', /\bETL\b/i],
    ['Data pipelines', /\bdata pipelines?\b|数据管道/i, '数据管道'],
    ['Airflow', /\bAirflow\b/i],
    ['Terraform', /\bTerraform\b/i],
    ['Linux', /\bLinux\b/i],
    ['SIEM', /\bSIEM\b/i],
    ['Incident response', /\bincident response\b|安全事件响应/i, '事件响应'],
    ['Network security', /\bnetwork security\b|网络安全防护/i, '网络安全防护'],
    ['Information security', /\binformation security\b|信息安全/i, '信息安全'],
    ['Software testing', /\b(?:unit|integration|software|automated|regression) tests?(?:ing)?\b|软件测试|单元测试/i, '软件测试'],
    ['Software development', /\bsoftware (?:development|engineering)\b|软件开发|软件工程/i, '软件开发'],
    ['Django', /\bDjango\b/i],
    ['FastAPI', /\bFastAPI\b/i],
    ['Kotlin', /\bKotlin\b/i],
    ['Swift', /\bSwift(?:UI)?\b(?!\s+(?:action|response|decision)\b)/],
    ['Wireframing', /\bwirefram(?:es?|ing)\b|线框图/i, '线框图'],
    ['User interviews', /\b(?:user interviews?|interviewed (?:\d+ )?users?)\b|用户访谈|访谈了?\s*\d*\s*[位名个]?用户/i, '用户访谈'],
    ['Product discovery', /\bproduct discovery\b|产品探索/i, '产品探索'],
    ['Product strategy', /\bproduct strategy\b|产品战略/i, '产品战略'],
    ['Roadmapping', /\b(?:product roadmaps?|roadmapping)\b|产品路线图/i, '产品路线图'],
    ['User stories', /\buser stories\b|\buser story\b|用户故事/i, '用户故事'],
    ['Backend development', /\b(?:back[ -]?end|server[ -]?side) (?:development|services?|systems?|APIs?)\b|后端开发|服务端开发/i, '后端开发'],
    ['Frontend development', /\bfront[ -]?end development\b|前端开发/i, '前端开发'],
    ['Full stack development', /\bfull[ -]?stack (?:development|applications?|apps?)\b|全栈开发/i, '全栈开发'],
    ['Spring Boot', /\bSpring\s*Boot\b/i],
    ['Express.js', /\bExpress\.?js\b|\bExpress (?:(?:web )?framework|middleware|server)\b/i],
    ['Go', /\bGolang\b|\bGo (?:programming|services?|backend)\b/i],
    ['Rust', /\bRust\b/],
    ['GraphQL', /\bGraphQL\b/i],
    ['Microservices', /\bmicro[ -]?services?\b|微服务/i, '微服务'],
    ['iOS', /\biOS\b/i],
    ['Android', /\bAndroid\b|安卓/i],
    ['React Native', /\bReact Native\b/i],
    ['Flutter', /\bFlutter\b/],
    ['Mobile development', /\bmobile (?:app(?:lication)? )?development\b|移动端开发|移动应用开发/i, '移动端开发'],
    ['Test automation', /\b(?:test automation|automated testing|automated (?:end-to-end |UI )?tests?|automation testing)\b|自动化测试|测试自动化/i, '自动化测试'],
    ['Test cases', /\btest (?:cases?|plans?|scripts?|scenarios?)\b|测试(?:用例|计划|脚本)/i, '测试用例'],
    ['Selenium', /\bSelenium\b/i],
    ['Playwright', /\bPlaywright\b/],
    ['Cypress', /\bCypress\b/],
    ['Game development', /\bgame(?:s|play)? (?:development|programming|mechanics)\b|游戏开发|游戏编程/i, '游戏开发'],
    ['Unity', /\bUnity(?:3D)?\b/],
    ['Unreal Engine', /\b(?:Unreal(?: Engine)?|UE[45])\b/],
    ['Godot', /\bGodot\b/i],
    ['3D modelling', /\b3D modell?ing\b|三维建模|3D建模/i, '三维建模'],
    ['CAD', /\b(?:CAD|SolidWorks|AutoCAD|Fusion 360)\b/i],
    ['Hardware design', /\bhardware (?:design|engineering|prototyping|development)\b|硬件(?:设计|开发|原型)/i, '硬件设计'],
    ['FPGA', /\bFPGAs?\b/i],
    ['Verilog', /\b(?:System)?Verilog\b/i],
    ['PCB', /\b(?:PCBs?|printed circuit boards?|KiCad|Altium)\b|印刷电路板/i],
    ['Circuit design', /\b(?:circuit design|circuit simulation|designed (?:\w+ ){0,2}circuits?)\b|电路设计|设计电路/i, '电路设计'],
    ['Electronics', /\b(?:electronics|electronic engineering)\b|电子工程/i, '电子工程'],
    ['Microcontrollers', /\b(?:microcontrollers?|MCUs?|STM32|ESP32)\b|单片机|微控制器/i, '微控制器'],
    ['Firmware', /\bfirmware\b|固件/i, '固件'],
    ['RTOS', /\b(?:FreeRTOS|RTOS|real[ -]time operating systems?)\b|实时操作系统/i],
    ['Creative coding', /\bcreative (?:coding|programming|technology)\b|创意编程|创意科技/i, '创意编程'],
    ['TouchDesigner', /\bTouchDesigner\b/i],
    ['p5.js', /\bp5\.?js\b/i],
    ['Three.js', /\bthree\.?js\b/i],
    ['Interactive installations', /\binteractive (?:art |media )?installations?\b|互动装置|交互装置/i, '互动装置'],
    ['TCP/IP', /\bTCP\/IP\b/i],
    ['Routing', /\b(?:routing and switching|BGP|OSPF|network routing|configured routers?)\b|路由交换|网络路由/i, '网络路由'],
    ['VLAN', /\bVLANs?\b/i],
    ['Cisco', /\b(?:Cisco|CCNA|CCNP)\b/i],
    ['DNS', /\bDNS\b/i],
    ['Network administration', /\bnetwork (?:administration|configuration|engineering|infrastructure)\b|网络(?:管理|配置|运维)/i, '网络管理'],
    ['DevOps', /\bDevOps\b|开发运维/i],
    ['Ansible', /\bAnsible\b/i],
    ['Jenkins', /\bJenkins\b/i],
    ['Site reliability', /\b(?:site reliability|SRE|SLOs?|SLIs?)\b|站点可靠性/i, '站点可靠性'],
    ['Observability', /\b(?:observability|Prometheus|Grafana)\b|可观测性/i, '可观测性'],
    ['IT support', /\b(?:IT support|technical support|help ?desk|service desk|desktop support)\b|技术支持|桌面支持|IT支持/i, '技术支持'],
    ['Ticket management', /\b(?:ticketing systems?|(?:support|service desk) tickets?|ServiceNow|Zendesk)\b|工单处理|处理工单/i, '工单管理'],
    ['Active Directory', /\bActive Directory\b/i],
    ['Windows Server', /\bWindows Server\b/i],
    ['Troubleshooting', /\btroubleshoot(?:ing)?\b|故障排查/i, '故障排查'],
    ['AI research', /\b(?:AI|machine learning|ML|deep learning|artificial intelligence) research\b|人工智能研究|机器学习研究|AI研究/i, '人工智能研究'],
    ['Research publications', /\b(?:peer[ -]reviewed (?:papers?|publications?)|published (?:\w+ ){0,2}papers?|NeurIPS|ICML|ICLR)\b|发表论文|同行评审论文/i, '研究论文'],
    ['Data science', /\bdata science\b|数据科学/i, '数据科学'],
    ['Predictive modelling', /\bpredictive modell?(?:ing|s?)\b|预测建模|预测模型/i, '预测建模'],
    ['Experiment design', /\b(?:experiment(?:al)? design|design of experiments)\b|实验设计/i, '实验设计'],
    ['Product design', /\bproduct design\b|产品设计/i, '产品设计'],
    ['Design systems', /\bdesign systems?\b|设计系统/i, '设计系统'],
    ['Qualitative research', /\b(?:qualitative research|thematic analysis|ethnographic research)\b|定性研究|质性研究/i, '定性研究'],
    ['Survey design', /\b(?:survey design|designed (?:\w+ )?surveys?)\b|问卷设计|设计问卷/i, '问卷设计'],
    ['Business analysis', /\bbusiness analysis\b|业务分析|商业分析/i, '业务分析'],
    ['Requirements gathering', /\b(?:requirements? (?:gathering|elicitation|analysis)|(?:gathered|elicited|documented) (?:\w+ )?requirements)\b|需求(?:收集|分析|调研)|收集需求/i, '需求分析'],
    ['Process mapping', /\b(?:process (?:mapping|modelling|modeling)|BPMN)\b|流程(?:梳理|建模)|业务流程图/i, '流程建模'],
    ['Project planning', /\bproject (?:plans?|planning|schedules?|coordination)\b|项目(?:计划|排期|协调)/i, '项目计划'],
    ['Risk management', /\brisk (?:management|registers?)\b|风险管理/i, '风险管理'],
    ['Agile delivery', /\b(?:agile delivery|delivery management|programme delivery|sprint planning|sprint retrospectives?)\b|敏捷交付|迭代计划|交付管理/i, '敏捷交付'],
    ['Technical writing', /\btechnical (?:writing|documentation|authoring)\b|技术写作|技术文档/i, '技术写作'],
    ['API documentation', /\b(?:API (?:documentation|docs?|references?)|documented (?:REST )?APIs?)\b|接口文档|API文档/i, '接口文档'],
    ['User guides', /\b(?:user (?:guides?|manuals?)|developer guides?)\b|用户手册|开发者指南/i, '用户手册'],
    ['Docs as code', /\b(?:docs[ -]as[ -]code|Docusaurus|MkDocs)\b/i],
    ['Solution architecture', /\bsolutions? (?:architecture|design|engineering)\b|解决方案(?:架构|设计)/i, '解决方案架构'],
    ['Proof of concept', /\bproofs?[ -]of[ -]concepts?\b|概念验证/i, '概念验证'],
    ['Technical demos', /\b(?:technical|product|software) demos?(?:nstrations?)?\b|技术演示|产品演示/i, '技术演示'],
    ['Pre-sales', /\b(?:pre[ -]?sales|technical sales|sales engineering)\b|售前|技术销售/i, '售前'],
    ['Sales pipeline', /\b(?:sales pipelines?|SaaS sales|B2B sales)\b|销售管道|销售漏斗|软件销售/i, '销售管道'],
    ['Customer success', /\bcustomer success\b|客户成功/i, '客户成功'],
    ['Customer onboarding', /\b(?:(?:customer|client) onboarding|onboarded (?:\d+ )?(?:clients?|customers?))\b|客户入驻|客户导入/i, '客户入驻'],
    ['Customer retention', /\b(?:(?:customer|client) retention|(?:subscription|contract) renewals?|churn reduction)\b|客户留存|续约管理/i, '客户留存']
  ];

  // Strong signals can stand alone. General skills count only in combinations,
  // or as supporting evidence for a field already present in the CV.
  function path(id,title,aliases,anchors,related,check,pairs=[]) {
    return {id,title,aliases,anchors,related,check,pairs};
  }
  const paths = [
    path('data','Data Analyst',/data analysis|data analytics|bi|数据分析(?:师)?|商业智能分析师/,
      ['Data analysis','Data visualisation','Data cleaning','Power BI','Tableau','Looker'],
      ['SQL','Excel','Python','R','pandas','Dashboards','Data quality','Statistics','A/B testing','Snowflake'],
      ['SQL','Excel','Data visualisation','Data cleaning'],[['SQL','Dashboards'],['SQL','Statistics'],['SQL','pandas']]),
    path('data-engineering','Data Engineer',/data engineering|数据工程(?:师)?|数据开发(?:工程师)?|大数据工程师/,
      ['Data pipelines','ETL','Airflow'],
      ['SQL','Python','Spark','Snowflake','PostgreSQL','Data quality','AWS','Google Cloud','Azure'],
      ['SQL','Python','Data pipelines','Data quality'],[['Spark','SQL'],['Snowflake','SQL']]),
    path('data-science','Data Scientist',/data science|数据科学(?:家)?/,
      ['Data science','Predictive modelling'],
      ['Machine learning','Statistics','Python','pandas','R','SQL','Experiment design','scikit-learn'],
      ['Statistics','Python','Machine learning','Experiment design'],[['Statistics','Machine learning'],['Statistics','pandas']]),
    path('ai-research','AI Research Scientist',/ai research|ml research|ai研究(?:员|科学家)?|(?:人工智能|机器学习)研究(?:员|科学家)?|算法研究员/,
      ['AI research'],['Research publications','PyTorch','NLP','Machine learning','Deep learning','Computer vision','LLMs','Experiment design'],
      ['Experiment design','Machine learning','PyTorch','Research publications'],
      ['Machine learning','PyTorch','Deep learning','NLP','LLMs','Computer vision'].map(s=>['Research publications',s])),
    path('ml','Machine Learning Engineer',/ml|machine learning|机器学习(?:工程师)?|算法工程师/,
      ['Machine learning','PyTorch','TensorFlow','scikit-learn','NLP','Deep learning','Computer vision'],
      ['Python','Statistics','pandas','R','Docker','Git','Data cleaning','LLMs'],
      ['Python','Machine learning','Statistics','Git'],[['LLMs','Python']]),
    path('frontend','Frontend Developer',/front[ -]?end|web development|(?:web)?前端(?:开发)?(?:工程师)?/,
      ['React','Vue','Angular','Frontend development'],
      ['JavaScript','TypeScript','HTML','CSS','Git','Accessibility','APIs','UI','Software testing'],
      ['JavaScript','HTML','CSS','Accessibility'],[['HTML','CSS'],['JavaScript','CSS'],['TypeScript','HTML']]),
    path('backend','Backend Developer',/back[ -]?end|(?:后端|服务端)(?:开发)?(?:工程师)?/,
      ['Backend development','Node.js','Django','FastAPI','Express.js','Spring Boot','Microservices'],
      ['Python','Java','TypeScript','Go','Rust','APIs','GraphQL','SQL','PostgreSQL','MySQL','Docker','Git'],
      ['APIs','SQL','Software testing','Docker'],[['APIs','PostgreSQL'],['APIs','MySQL'],['GraphQL','SQL']]),
    path('fullstack','Full Stack Developer',/full[ -]?stack|全栈(?:开发)?(?:工程师)?/,
      ['Full stack development'],['Frontend development','React','Vue','Angular','Backend development','Node.js','Django','FastAPI','Spring Boot','TypeScript','APIs','SQL','Git'],
      ['JavaScript','APIs','SQL','Software testing'],
      ['React','Vue','Angular','Frontend development'].flatMap(front=>['Node.js','Django','FastAPI','Spring Boot','Backend development'].map(back=>[front,back]))),
    path('mobile','Mobile Developer',/mobile development|mobile|移动(?:端|应用)?(?:开发)?(?:工程师)?|(?:安卓|android|ios|app)开发(?:工程师)?/,
      ['Mobile development','Kotlin','Swift','React Native','Flutter'],['iOS','Android','Java','TypeScript','APIs','Git','Software testing'],
      ['Mobile development','APIs','Git','Software testing'],[['Android','Java'],['Android','iOS']]),
    path('qa','QA Engineer',/qa|sdet|quality assurance|(?:qa|软件|自动化)?测试(?:开发)?(?:工程师)?|质量保证工程师/,
      ['Test automation','Test cases','Selenium','Playwright','Cypress'],['Software testing','Jira','CI/CD','Python','TypeScript','Git'],
      ['Test cases','Test automation','Software testing','CI/CD'],[['Software testing','Jira']]),
    path('game','Game Developer',/games? development|游戏(?:开发|程序|编程)(?:工程师|员)?/,
      ['Game development','Unity','Unreal Engine','Godot'],['C#','C++','3D modelling','Git','Prototyping','Software testing'],
      ['Game development','Git','Software testing']),
    path('software','Software Engineer',/swe|software development|software engineering|软件(?:工程|开发)(?:工程)?师?|程序员/,
      ['Software development'],['Java','C++','C#','.NET','Rust','Go','APIs','Software testing','Python','Git','JavaScript','TypeScript','SQL','CI/CD'],
      ['Git','APIs','Software testing','CI/CD'],
      ['Java','C++','C#','.NET','Rust','Go','Python','JavaScript','TypeScript'].flatMap(lang=>['Software testing','Git','APIs'].map(tool=>[lang,tool]))),
    path('hardware','Hardware Engineer',/hardware|硬件(?:开发|设计)?(?:工程师)?|芯片设计(?:工程师)?/,
      ['Hardware design','FPGA','Verilog'],['PCB','CAD','Circuit design','Prototyping','Electronics','C++'],
      ['Hardware design','Prototyping','Circuit design']),
    path('electronics','Electronics Engineer',/electronics|电子(?:工程|设计|电路)?(?:师|工程师)?/,
      ['PCB','Circuit design','Electronics'],['Microcontrollers','Hardware design','MATLAB','FPGA','CAD'],
      ['Circuit design','PCB','Microcontrollers']),
    path('embedded','Embedded Software Engineer',/embedded|embedded systems|(?:嵌入式(?:软件|系统)?|固件)(?:开发)?(?:工程师)?/,
      ['Embedded systems','Microcontrollers','Firmware','RTOS'],['Arduino','Raspberry Pi','C++','Linux','Git','Electronics'],
      ['C++','Embedded systems','Microcontrollers','Software testing']),
    path('robotics','Robotics Engineer',/robotics|mechatronics|(?:机器人|机电一体化)(?:开发|软件)?(?:工程师)?/,
      ['Robotics','ROS'],['Arduino','Raspberry Pi','MATLAB','Embedded systems','Python','C++','Computer vision','Prototyping','Linux','Git'],
      ['Python','C++','ROS','Embedded systems']),
    path('creative','Creative Technologist',/creative tech(?:nology)?|创意(?:技术|科技|编程)(?:师|工程师)?|互动装置设计师/,
      ['Creative coding','TouchDesigner','p5.js','Three.js','Interactive installations'],
      ['Arduino','Raspberry Pi','3D modelling','Unity','JavaScript','Prototyping'],
      ['Creative coding','Prototyping','Interactive installations']),
    path('security','Cyber Security Analyst',/cyber[ -]?security|information security|(?:网络|信息|数据)安全(?:分析师|工程师)?|安全分析师/,
      ['Cyber security','Network security','Information security','SIEM','Incident response'],
      ['Python','Linux','AWS','Azure','TCP/IP'],['Network security','Incident response','SIEM','Linux']),
    path('network','Network Engineer',/network engineering|网络(?:工程师|运维(?:工程师)?|管理员)/,
      ['Network administration','Routing','VLAN','Cisco'],['TCP/IP','DNS','Linux','Network security','Troubleshooting'],
      ['TCP/IP','Routing','Network security','Troubleshooting'],[['TCP/IP','DNS']]),
    path('cloud','Cloud Engineer',/cloud|云(?:计算|服务|平台)?(?:开发)?工程师|云计算/,
      ['AWS','Azure','Google Cloud','Kubernetes','Terraform'],['Linux','Python','Git','Docker','Network security','CI/CD'],
      ['Linux','CI/CD','Docker','Terraform']),
    path('devops','DevOps Engineer',/devops|(?:开发|云|系统|devops)?运维(?:开发)?(?:工程师)?|devops工程师/,
      ['DevOps','Ansible','Jenkins'],['CI/CD','Linux','Docker','Kubernetes','Git','Terraform','Observability'],
      ['CI/CD','Linux','Docker','Terraform'],[['CI/CD','Docker'],['CI/CD','Kubernetes']]),
    path('sre','Site Reliability Engineer',/sre|(?:站点|网站|服务)可靠性(?:工程师)?/,
      ['Site reliability'],['Observability','Incident response','Linux','Kubernetes','Terraform','Python'],
      ['Observability','Incident response','Linux'],[['Observability','Incident response']]),
    path('support','IT Support Engineer',/it support|help ?desk|service desk|(?:技术|it|桌面)支持(?:工程师|专员)?/,
      ['IT support','Ticket management'],['Active Directory','Windows Server','DNS','Linux','Troubleshooting','Communication'],
      ['Troubleshooting','Ticket management','Active Directory'],[['Active Directory','Troubleshooting']]),
    path('product-design','Product Designer',/product design|产品设计(?:师)?/,
      ['Product design','Design systems'],['UI','UX','Figma','User research','Prototyping','Wireframing','Usability testing'],
      ['Prototyping','User research','Design systems','Accessibility']),
    path('design','UX Designer',/ux|ui|ui[ /]?ux|ux[ /]?ui|user experience|(?:ux|ui|ux\/ui|ui\/ux|交互|用户体验|界面)(?:设计)?师?/,
      ['UI','Figma','Sketch','Wireframing','Usability testing'],['UX','User research','User interviews','Prototyping','Accessibility','A/B testing','HTML','CSS'],
      ['User research','Prototyping','Usability testing','Accessibility'],[['UX','Prototyping']]),
    path('research','User Researcher',/ux research|user research|(?:用户|用户体验|ux)(?:研究|调研)(?:员|师)?|用研/,
      ['User research','User interviews'],['Qualitative research','Survey design','Usability testing','Experiment design','Stakeholder communication'],
      ['User interviews','Usability testing','Qualitative research','Survey design'],[['Qualitative research','Survey design']]),
    path('product','Product Manager',/product management|产品(?:经理|管理|负责人)/,
      ['Product management','Product discovery','Product strategy','Roadmapping'],['User stories','User interviews','Market research','Stakeholder communication','A/B testing','Jira','Agile','User research','Scrum'],
      ['User research','Roadmapping','Stakeholder communication','A/B testing']),
    path('business','Business Analyst',/business analysis|(?:商业|业务|需求)分析(?:师)?/,
      ['Business analysis','Process mapping','Requirements gathering'],['User stories','Stakeholder communication','Excel','SQL','Jira','Agile'],
      ['Requirements gathering','Process mapping','Stakeholder communication']),
    path('project','Project Manager',/project management|(?:技术|it)?项目(?:经理|管理|主管|协调员)/,
      ['Project management','Project planning'],['Risk management','Stakeholder communication','Jira','Agile','Scrum'],
      ['Project planning','Risk management','Stakeholder communication']),
    path('delivery','Delivery Manager',/agile delivery|(?:项目|技术|敏捷)?交付(?:管理|经理|负责人)?/,
      ['Agile delivery'],['Scrum','Agile','Jira','Stakeholder communication','Risk management','Project management'],
      ['Agile delivery','Scrum','Stakeholder communication']),
    path('writing','Technical Writer',/technical writing|技术(?:写作|文档|撰稿)(?:工程师|专员|作者|撰写)?/,
      ['Technical writing','API documentation','User guides','Docs as code'],['APIs','Git','Communication'],
      ['Technical writing','User guides','Git']),
    path('solutions','Solutions Engineer',/solutions engineering|解决方案(?:顾问|工程师|架构师)?|技术顾问/,
      ['Solution architecture'],['Technical demos','Proof of concept','APIs','AWS','Azure','Requirements gathering','Pre-sales'],
      ['Solution architecture','Technical demos','Requirements gathering'],[['Technical demos','APIs'],['Proof of concept','Requirements gathering']]),
    path('sales','Sales Engineer',/technical sales|pre[ -]?sales|(?:技术销售|售前(?:技术)?|销售)(?:顾问|工程师|经理)?/,
      ['Pre-sales','Sales pipeline'],['Technical demos','CRM','Salesforce','Proof of concept','Stakeholder communication'],
      ['Technical demos','CRM','Requirements gathering'],[['Technical demos','CRM']]),
    path('success','Customer Success Manager',/customer success|客户成功(?:经理|顾问|专员)?/,
      ['Customer success','Customer onboarding','Customer retention'],['CRM','Salesforce','Technical demos','Ticket management','Communication'],
      ['Customer onboarding','Customer retention','CRM'])
  ];

  // Preserve specialisms when a search is narrower than a direction. Never
  // substitute a title on a partial match (e.g. "AI Product Designer").
  const specialisms = [
    ['AI Engineer','ml',/ai|人工智能(?:工程师)?|ai工程师/],
    ['iOS Developer','mobile',/ios开发(?:工程师)?/],
    ['Android Developer','mobile',/(?:安卓|android)开发(?:工程师)?/],
    ['UI Designer','design',/(?:ui|界面)(?:设计)?师?/],
    ['Solutions Architect','solutions',/解决方案架构师/],
    ['Platform Engineer','cloud',/平台工程师/],
    ['Software Developer','software',/软件开发人员/],
    ['Product Owner','product',/产品负责人/],
    ['UX Researcher','research',/ux研究(?:员)?/]
  ];
  const catalogue = [...specialisms,...paths.map(p=>[p.title,p.id,p.aliases])]
    .map(([title,id,alias])=>({title,id,alias:new RegExp('^(?:'+alias.source+')$','i')}));
  const titles=Object.freeze(catalogue.map(r=>r.title).sort());
  const han=/[\u3400-\u9fff]/;
  // Explicit descriptions of work are more specific than overlapping tools.
  const fields=new Set([
    'Data science','AI research','Frontend development','Backend development','Full stack development',
    'Mobile development','Test automation','Game development','Hardware design','Embedded systems',
    'ROS','Creative coding','Network administration','DevOps','Site reliability','IT support',
    'Product design','Product management','Business analysis','Solution architecture','Customer success'
  ]);
  function lookup(raw) {
    const key=text(raw).replace(/^(?:junior|graduate|senior|entry[- ]level|lead|staff|principal)\s+/i,'')
      .replace(/^(?:初级|高级|应届生?|资深|中级)\s*/,'').replace(/(?:实习生?|岗位|方向)$/,'').trim();
    const name=han.test(key)?key.replace(/\s+/g,''):key;
    return catalogue.find(r=>r.title.toLowerCase()===name.toLowerCase()||r.alias.test(name));
  }
  function resolveTitle(raw) {
    const value=text(raw);
    if (!value || /[@<>]|https?:|\d[\d ()-]{7,}|[\r\n]/i.test(value)) return '';
    const entry=lookup(value);
    if (han.test(value)) return entry?.title||'';
    if (!/[a-z]/i.test(value)) return '';
    if (entry && (entry.alias.test(value)||entry.title.toLowerCase()===value.toLowerCase())) return entry.title;
    return value;
  }

  function findExtra(source,vocabulary=extra) {
    const result = new Map();
    const lines = source.split(/[\r\n;；•]+|(?<=[。！？!?])|(?<=\.)\s+/).map(s => s.trim()).filter(Boolean);
    for (const [name, pattern] of vocabulary) {
      for (const line of lines) {
        const at = line.search(pattern);
        if (at < 0) continue;
        const before = line.slice(Math.max(0,at-70),at).split(/\b(?:but|however)\b|但是|但/i).pop();
        const after = line.slice(at).replace(pattern,'').slice(0,50);
        if (/\b(?:no|not(?! only)|never|without|lack(?:s|ing)?|cannot|haven['’]t|didn['’]t)\b|没有|不(?:曾|会|用|需要|要求|懂|熟悉|掌握)|未(?:使用|学过|用过)|无需|没用|缺乏/i.test(before)) continue;
        if (/^\s*(?:(?:experience|skills?)\s+)?(?:is\s+)?(?:not (?:required|needed|used|necessary)|isn['’]t required)|^\s*(?:经验|技能)?(?:非必需|无需|不要求|不会|未掌握)/i.test(after)) continue;
        const start = Math.max(0,at-70);
        result.set(name,line.slice(start,start+190).trim());
        break;
      }
    }
    return result;
  }
  const chinese = new Map(extra.map(([name,,zh])=>[name,zh||name]));
  // Derive the app's existing labels for shared terms rather than maintaining
  // separate translations. The order in the English and Chinese scans is fixed.
  const shared = [...new Set(paths.flatMap(p=>[...p.anchors,...p.related,...p.check]))]
    .filter(s=>!chinese.has(s)).map(s=>s==='Accessibility'?'web accessibility':s).join('\n');
  const sharedNames=career.analyse(shared,'','en').skills;
  career.analyse(shared,'','zh').skills.forEach((entry,i)=>chinese.set(sharedNames[i].name,entry.name));
  const labelFor=locale=>name=>locale==='zh' ? chinese.get(name)||name : name;

  function notes(cv) {
    // Break at contact details and at changes of speaker. A list of things
    // someone wants to learn (or explicitly disclaims) is not their experience.
    const future=/\b(?:target (?:role|job|position)|seeking|looking (?:for|to)|aspiring|career (?:objective|goal)|interested in|aiming to|(?:plan(?:ning)?|want|would like|hope|intend|keen|eager|wish) to|(?:my|a) (?:team[- ]?mate|colleague|classmate) (?:used|built|worked|created|developed))\b|求职意向|目标岗位|希望|求职目标|计划学习|想(?:要|学|转|做|找|成为|从事|申请|应聘)|打算|准备学习|意向岗位|目标职位|队友(?:使用|用|负责)|同学(?:使用|用|负责)/i;
    const denial=/\b(?:no (?:prior )?(?:experience|knowledge)|never used|have not (?:used|worked)|unfamiliar with|(?:have|do|did)n['’]t (?:use|know|work)|do not know|did not use)\b|没有使用|没用过|不会使用|不熟悉/i;
    return text(cv).slice(0,20000)
      .replace(/(?:https?:\/\/|www\.)\S+|(?<!\S)[^\s@]+@[^\s@]+|(?:\+?\d[\d ()-]{7,}\d)/gi,'\n')
      .replace(/(?:^|\n)\s*(?:objective|target|interests?|goals?|skills to learn|求职方向|兴趣|目标|意向)\s*[:：]\s*[^\r\n]*/gi,'\n')
      .split(/[\r\n;；]+|(?<=[。！？!?])|(?<=\.)\s+|\b(?:but|whereas|however)\b|(?:,\s*|\band\s+)(?=(?:I|my)\b)|但(?:是)?|[，,](?=我)/i)
      .map(line=>{
        if (/对.{1,50}(?:很|非常)?感兴趣/.test(line)) return '';
        const stop=[line.search(future),line.search(denial)].filter(at=>at>=0);
        return stop.length?line.slice(0,Math.min(...stop)):line;
      }).filter(line=>line.trim()).join('\n');
  }
  function analyse({cv,target,level,locale}={}) {
    const source=notes(cv);
    const evidence=new Map(career.analyse(source,'','en').skills.map(s=>[s.name,s.excerpt]));
    for(const [key,excerpt] of findExtra(source))evidence.set(key,excerpt);
    const label=labelFor(locale), skills=[...evidence.keys()].map(label);
    const prefix=level==='graduate'?'Graduate ':level==='junior'?'Junior ':'';
    const roles=[],selected=lookup(target)?.id||text(target);
    for (const path of paths) {
      const chosen=path.id===selected;
      const anchors=path.anchors.filter(name=>evidence.has(name));
      const pair=path.pairs.some(group=>group.every(name=>evidence.has(name)));
      if(!anchors.length&&!pair) continue;
      const related=path.related.filter(name=>evidence.has(name));
      const matched=[...anchors,...related];
      const gaps=path.check.filter(name=>!evidence.has(name)).slice(0,3);
      const role={id:path.id,title:prefix+path.title,matched:matched.map(label),gaps:gaps.map(label),evidence:evidence.get(matched[0])};
      const specific=anchors.some(s=>fields.has(s))||(path.id==='fullstack'&&pair);
      const strength=Math.min(3,anchors.length+Number(pair))+Number(specific);
      roles.push({role,chosen,specific,strength});
    }
    roles.sort((a,b)=>Number(b.chosen)-Number(a.chosen)||b.strength-a.strength||
      Number(b.specific)-Number(a.specific)||b.role.matched.length-a.role.matched.length);
    return {skills,roles:roles.slice(0,3).map(r=>r.role)};
  }

  // Report only what the advert actually says. A licence, a generic
  // right-to-work statement or a sponsor question is not an offer.
  function wording({status,quote}) {
    const unknown={kind:'unknown',quote};
    if (!quote||quote.includes(' … ')||/[?？]$/.test(quote)) return unknown;
    if (/\bsponsor(?:ing|ship)? (?:for |to )?(?:(?:our|the|an?) )?(?:events?|conferences?|sports?|charit(?:y|ies)|hackathons?)\b/i.test(quote)) return unknown;
    if (/\b(?:not guaranteed|cannot guarantee|whether|may not|might not|not confirmed|not yet decided|not sure)\b|不保证|是否|不确定/i.test(quote)) return unknown;
    if (status==='no') return {kind:'no',quote};
    if (/\b(?:unavailable|not|unable|except|excluding|but|unless)\b|但|不可|仅限于其他/i.test(quote)) return unknown;
    const limited=/\b(?:may|might|possibly|possible|if|only|consider\w*|case[ -]by[ -]case|subject to|eligible|suitable|qualified|exceptional|depending|limited to|on request|for (?:certain|some|select|specific)|where applicable|conditional)\b|可能|符合|视情况|仅|可申请|考虑|酌情|有条件/i.test(quote);
    if (status==='possible') return {kind:limited?'conditional':'yes',quote};
    if (limited && /\bsponsorship (?:(?:is|may be|might be) )?(?:available|only for)\b|(?:offer|provide|support) (?:visa )?sponsorship|eligible for (?:visa )?sponsorship|提供签证担保/i.test(quote)) return {kind:'conditional',quote};
    return unknown;
  }
  // Keep specialist terms available when a listing moves into project
  // matching or the workspace. Only the confirmed text is used there.
  const extraByName=new Map(extra.flatMap(row=>[[row[0],row],...(row[2]?[[row[2],row]]:[])]));
  function evidenceLine(name,cv){
    const row=extraByName.get(name);
    return row?findExtra(notes(cv),[row]).get(row[0])||'':career.evidenceLine(name,cv);
  }
  function review(ad,cv,locale) {
    const source=notes(cv),advert=text(ad);
    const extras=findExtra(advert),label=labelFor(locale);
    const known=extras.size?findExtra(source):new Map();
    const specialistSkills=Array.from(extras,([name,excerpt])=>({name:label(name),excerpt,matched:known.has(name)}));
    return career.analyse(advert,source,locale,specialistSkills);
  }
  function match({cv,ad,locale}={}) {
    const scan=review(ad,cv,locale);
    const matched=[],missing=[];
    for (const entry of scan.skills) (entry.matched?matched:missing).push(entry.name);
    return {matched,missing,sponsorship:wording(scan.sponsorship),restricted:scan.policy.restricted};
  }
  const api=Object.freeze({analyse,match,titles,resolveTitle,review,evidenceLine});
  if (common) module.exports=api;
  else root.HTDirections=api;
})(typeof window==='object'?window:globalThis);
