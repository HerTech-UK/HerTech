'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {analyse,match,titles,resolveTitle} = require('../agent-engine.js');

test('specialist evidence follows the job into the project matcher, workspace and interview',()=>{
  const {review,evidenceLine}=require('../agent-engine.js');
  const proof=require('../proof-engine.js');
  for(const [skill,cv,question] of [
    ['TouchDesigner','I built a working exhibit using TouchDesigner.',/installation/],
    ['Terraform','I created a staging environment with Terraform.',/deployment/],
    ['Playwright','I wrote regression tests using Playwright.',/intermittently/]
  ]){
    const ad=skill+' is required.';
    const checked=review(ad,cv,'en');
    assert.ok(checked.skills.some(s=>s.name===skill&&s.matched));
    assert.match(checked.questions[1],question);
    assert.match(evidenceLine(skill,cv),new RegExp(skill));
    assert.equal(proof.analyse({ad,evidence:cv}).source,cv);
    assert.equal(evidenceLine(skill,'I hope to learn '+skill+'.'),'');
  }
  assert.match(review('Python is essential. ROS 2 is desirable.','I used Python to test a motor.','en').questions[1],/sensor/);
});

test('works offline in the browser with the original career engine',()=>{
  const window={};
  for(const file of ['career-engine.js','agent-engine.js']){
    runInNewContext(readFileSync(require.resolve('../'+file),'utf8'),{window});
  }
  const cv='I cleaned survey data using Python and SQL.';
  assert.deepEqual(JSON.parse(JSON.stringify(window.HTDirections.analyse({cv}))),analyse({cv}));
  assert.equal(window.HTDirections.match({cv,ad:'Use SQL.'}).matched[0],'SQL');
  assert.ok(window.HTDirections.titles.includes('Creative Technologist'));
  assert.equal(window.HTDirections.resolveTitle('技术支持'),'IT Support Engineer');
});

test('search titles cover common Chinese and English roles without overwriting custom search terms',()=>{
  assert.equal(new Set(titles).size,titles.length);
  for(const title of titles){
    assert.equal(resolveTitle(title),title);
    assert.doesNotMatch(title,/^(junior|graduate|senior) /i);
  }
  for(const [raw,title] of [
    ['前端开发','Frontend Developer'],['初级后端工程师','Backend Developer'],['全栈','Full Stack Developer'],
    ['移动端开发工程师','Mobile Developer'],['iOS 开发','iOS Developer'],['QA','QA Engineer'],
    ['软件测试工程师','QA Engineer'],['游戏开发','Game Developer'],['硬件工程师','Hardware Engineer'],
    ['电子工程师','Electronics Engineer'],['嵌入式软件工程师','Embedded Software Engineer'],
    ['机器人','Robotics Engineer'],['创意技术','Creative Technologist'],['网络工程师','Network Engineer'],
    ['网络安全','Cyber Security Analyst'],['运维工程师','DevOps Engineer'],['SRE','Site Reliability Engineer'],
    ['IT 支持','IT Support Engineer'],['AI 研究员','AI Research Scientist'],['数据科学家','Data Scientist'],
    ['产品设计师','Product Designer'],['产品经理','Product Manager'],['用户研究','User Researcher'],
    ['UX 设计师','UX Designer'],['商业分析','Business Analyst'],['项目经理','Project Manager'],
    ['交付经理','Delivery Manager'],['技术写作','Technical Writer'],['解决方案工程师','Solutions Engineer'],
    ['技术销售','Sales Engineer'],['客户成功经理','Customer Success Manager']
  ]){
    assert.equal(resolveTitle(raw),title,raw);
    assert.ok(titles.includes(title));
  }
  for(const title of ['Lead Applied AI Research Engineer','Game Economy Analyst','C++ Developer (Low Latency)','Junior UX Designer','Cloud Security Architect','Front-end Engineer','AI Product Designer'])
    assert.equal(resolveTitle(' '+title+' '),title);
  for(const input of [null,'','观星者','AI 相关的我都想找','产品经理或机器人','my@example.test','https://example.test/role'])assert.equal(resolveTitle(input),'');
});

test('engineering, creative, research, customer-facing and delivery paths require actual CV evidence',()=>{
  for(const [cv,title] of [
    ['I developed backend services using Spring Boot, Java and PostgreSQL.','Backend Developer'],
    ['I built a React site with a Node.js API and PostgreSQL.','Full Stack Developer'],
    ['I wrote a Flutter app for Android and iOS.','Mobile Developer'],
    ['I wrote test cases for our test automation suite in Playwright and TypeScript.','QA Engineer'],
    ['I developed game mechanics using Unity and C#.','Game Developer'],
    ['I worked on FPGA hardware design with Verilog.','Hardware Engineer'],
    ['我用 KiCad 完成电路设计以及 PCB 布局。','Electronics Engineer'],
    ['I wrote ESP32 firmware using C++ and FreeRTOS.','Embedded Software Engineer'],
    ['I built an interactive installation using TouchDesigner and creative coding in p5.js.','Creative Technologist'],
    ['Configured Cisco routers and VLANs, including TCP/IP routing and switching.','Network Engineer'],
    ['DevOps on AWS with Docker, Kubernetes, CI/CD and Terraform.','DevOps Engineer'],
    ['Coordinated incident response and improved SLOs using Grafana.','Site Reliability Engineer'],
    ['I provided technical support for the IT help desk and handled service desk tickets.','IT Support Engineer'],
    ['AI research on NLP and machine learning. Published papers on deep learning and PyTorch.','AI Research Scientist'],
    ['I worked on predictive modelling, experiment design and statistics in data science.','Data Scientist'],
    ['I conducted user interviews, survey design and qualitative research.','User Researcher'],
    ['产品设计项目中，我用 Figma 搭建了设计系统。','Product Designer'],
    ['I documented business requirements and performed process mapping with BPMN.','Business Analyst'],
    ['I managed project schedules and the risk register in Jira.','Project Manager'],
    ['I facilitated sprint planning and agile delivery using Scrum.','Delivery Manager'],
    ['I wrote API documentation and developer guides in Docusaurus.','Technical Writer'],
    ['Solution architecture on AWS. I presented technical demos of REST APIs.','Solutions Engineer'],
    ['I managed pre-sales technical demos and a B2B sales pipeline in Salesforce.','Sales Engineer'],
    ['I managed customer onboarding, contract renewals and customer retention.','Customer Success Manager']
  ]){
    const result=analyse({cv,locale:'zh'});
    assert.equal(result.roles[0]?.title,title,cv);
    for(const role of result.roles){
      assert.ok(role.matched.length&&role.matched.every(s=>result.skills.includes(s)));
      assert.ok(role.evidence&&cv.includes(role.evidence));
    }
  }
});

test('aspirations, general office skills and a target alone cannot stand in for experience',()=>{
  for(const cv of [
    'Interested in AI research, PyTorch and NLP.','Aspiring Game Developer with Unity.',
    'I want to work in technical sales and customer success.','Objective: UX research and product design',
    '我想从事嵌入式开发，想学习单片机。','求职目标：前端开发。','我对技术写作和用户研究感兴趣。'
  ]){
    assert.deepEqual(analyse({cv,target:'QA Engineer'}),{skills:[],roles:[]},cv);
  }
  for(const cv of ['SQL','Excel, communication skills, SQL and Python.','Jira, Scrum, teamwork and communication skills.','CRM and Salesforce.','Research publications and a PhD.','I used MATLAB and Raspberry Pi.'])
    assert.deepEqual(analyse({cv,target:'Data Analyst'}).roles,[],cv);
  assert.deepEqual(analyse({cv:'I built firmware for an STM32. I hope to study data analysis.',target:'数据分析'}).roles.map(r=>r.title),['Embedded Software Engineer']);
  const ad='Experience with firmware, FreeRTOS, Playwright and test automation.';
  assert.deepEqual(match({ad,cv:'I maintained firmware. I intend to learn FreeRTOS and Playwright.'}).matched,['Firmware']);
});

test('search ideas are evidence-backed, bounded, and explicitly targeted',()=>{
  const cv='Built dashboards in Power BI using SQL and Excel. I used Figma and prototyping. Wrote React components with JavaScript. Built a robot using Arduino.';
  const auto=analyse({cv,level:'graduate'});
  assert.equal(auto.roles[0].title,'Graduate Data Analyst');
  assert.equal(auto.roles.length,3);
  assert.ok(auto.roles[0].gaps.includes('Data cleaning'));
  for(const role of auto.roles){
    assert.ok(role.matched.length&&role.matched.every(name=>auto.skills.includes(name)));
    assert.ok(role.gaps.every(name=>!auto.skills.includes(name)));
    assert.ok(role.evidence&&cv.includes(role.evidence));
    assert(!('score' in role));
  }
  const chosen=analyse({cv,target:'Junior UX Designer',level:'junior',locale:'zh'});
  assert.equal(chosen.roles[0].title,'Junior UX Designer');
  assert.ok(chosen.roles[0].matched.includes('原型设计'));
  assert.ok(chosen.roles[0].gaps.includes('用户研究'));
  assert.equal(analyse({cv,target:'robotics',level:'experienced'}).roles[0].title,'Robotics Engineer');
});

test('matches specialist projects without inferring one technology from another',()=>{
  for (const [cv,id] of [
    ['MSc Creative Robotics. Built a prototype with C++, Arduino and Raspberry Pi. Python.','robotics'],
    ['Wrote unit tests in Java and developed REST APIs. Git and CI/CD.','software'],
    ['Built interactive dashboards in Tableau, analysed CSV data in R.','data'],
    ['Deployed ETL data pipelines using Airflow and SQL.','data-engineering'],
    ['I configured SIEM alerts for incident response. Linux.','security'],
    ['Worked on product management and product discovery. Agile and Jira.','product'],
    ['I trained neural networks with PyTorch, scikit-learn and Python.','ml'],
    ['Built a React website using TypeScript and CSS.','frontend'],
    ['我负责用户研究、原型设计和可用性测试。','design'],
    ['Built a Kubernetes cluster using Terraform and AWS.','cloud']
  ]) assert.equal(analyse({cv}).roles[0]?.id,id,cv);
  const m=match({ad:'Python, SQL, Java, JavaScript, ROS and C++.',cv:'NoSQL, JavaScript, ROS 2, C#. I have never used Python.'});
  assert.deepEqual(m.matched,['JavaScript','ROS']);
  assert.deepEqual(m.missing,['Python','SQL','Java','C++']);
});

test('unrecognised work, identity fields, contact handles, other people and plans do not invent directions',()=>{
  for (const cv of [
    '', 'Painter, volunteer and librarian.', 'Friendly and motivated. Teamwork and communication skills.',
    'London, female graduate. Full right to work. Needs sponsorship in future.',
    'java@react.co.uk | https://python.example.org/figma',
    'Seeking a role in UX with Figma.', 'I plan to learn React.',
    'No experience with SQL, Python or Figma. I never used PyTorch, MATLAB or ROS.',
    '求职意向：网络安全。', '我没有使用过 ROS 或 Arduino。'
  ])assert.deepEqual(analyse({cv,target:'Software Engineer'}).roles,[],cv);
  const cv='My teammate built a React app and I designed a prototype in Figma.';
  assert.deepEqual(analyse({cv}).roles.map(r=>r.id),['design']);
  assert.deepEqual(analyse({cv,gender:'female',rightToWork:'unknown',nationality:'CN'}),analyse({cv}));
  assert.deepEqual(analyse(),{skills:[],roles:[]});
});

test('advert-level support and conditions quote only supplied wording',()=>{
  for(const [kind,quotes] of Object.entries({
    no:['We cannot provide visa sponsorship for this role.','Visa sponsorship: no','无法提供签证担保。','You must have the right to work without sponsorship.'],
    yes:['We offer visa sponsorship.','This role offers Skilled Worker visa sponsorship.','Visa sponsorship: Yes','本岗位提供签证担保。'],
    conditional:['Visa sponsorship may be available.','Visa sponsorship only for eligible candidates.','Sponsorship is available if required.','We can sponsor applicants on a case-by-case basis.','Sponsorship available for some roles.','Visa sponsorship might be available.','符合要求的应聘者可申请工签担保。'],
    unknown:['We hold a sponsor licence.','Are you eligible for visa sponsorship?','Applicants must have the right to work.','Sponsorship is available, but not for this post.','Visa sponsorship is not guaranteed.','We offer sponsorship for conferences.']
  })){
    for(const ad of quotes){
      const result=match({ad,cv:'Private data. No visa sponsorship. Would accept relocation.'});
      assert.equal(result.sponsorship.kind,kind,ad);
      if(kind!=='unknown')assert.equal(result.sponsorship.quote,ad);
      assert(!JSON.stringify(result).includes('Private data'));
    }
  }
  assert.equal(match({ad:'Sponsorship is available. No sponsorship for interns.'}).sponsorship.kind,'unknown');
  assert.deepEqual(match({cv:'We offer sponsorship.'}).sponsorship,{kind:'unknown',quote:''});
});

test('job requirements are separate from role examples, skills are localised, AI rules are independent',()=>{
  const cv='Built a robot with ROS 2. I worked on data analysis. Never used SQL.';
  const ad='Use ROS, MATLAB and SQL. Data analysis is useful. Do not use AI to prepare your application.';
  const m=match({ad,cv,locale:'zh'});
  assert.deepEqual(new Set(m.matched),new Set(['ROS','数据分析']));
  assert.deepEqual(new Set(m.missing),new Set(['SQL','MATLAB']));
  assert.equal(m.restricted,true);
  assert.equal(match({ad:'Train AI models using Python. No TensorFlow experience required.'}).restricted,false);
  assert.deepEqual(match({ad:'Train AI models using Python. No TensorFlow experience required.'}).missing,['Python']);
  assert.deepEqual(match(),{matched:[],missing:[],sponsorship:{kind:'unknown',quote:''},restricted:false});
});
