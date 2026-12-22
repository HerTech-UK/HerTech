'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {evaluate, compare, editFocus, evidence} = require('../cv-score.js');
const row = (r, id) => r.dimensions.find(d => d.id === id);

test('active, passive and adjacent statements of adoption refer to one deployment',()=>{
  const advert='Python and REST APIs';
  const summary='Connected a REST API to an inspection station dashboard that workshop supervisors use to check alignment before each shift.';
  for(const restatement of [
    'Connected the REST API to the station dashboard, which workshop supervisors use when checking alignment before each shift.',
    'Connected the REST API to the station dashboard used by workshop supervisors for alignment checks.',
    'Connected the REST API to the station dashboard, which was adopted by workshop supervisors.',
    'Connected the REST API to the station dashboard. Workshop supervisors use the dashboard to verify alignment.'
  ]){
    const text='## Profile\n'+summary+'\n## Projects\nInspection station\n- '+restatement;
    for(const form of [summary,restatement,text]){
      const r=evaluate({advert,text:form});
      assert.equal(row(r,'impact').score,50,form);
      assert.equal(row(r,'evidence').score,45,form);
      assert.equal(evidence(form).filter(item=>item.impact).length,1);
      assert.deepEqual(r.applied,['APIs']);
    }
    assert.equal(compare({text:text.replace('- '+restatement,''),draft:text,advert}).improved,false);
  }
  const other='Built a maintenance dashboard that workshop supervisors use for scheduling repairs.';
  assert.equal(row(evaluate({text:summary+'\n'+other,advert}),'impact').score,100);
});

test('an intended, hypothetical or denied use is not an adoption result',()=>{
  for(const ending of ['that supervisors may use','that supervisors hope to use','that users have never used',
    'that operators cannot use','that operators use another dashboard instead','that operators might use',
    'planned to be used by supervisors','to be used by technicians','which may be used by operators',
    'that was not adopted by users','which supervisors plan to use','which supervisors used to ignore']){
    const line='Built a dashboard '+ending+'.';
    assert.equal(row(evaluate({text:line}),'impact').score,0,line);
  }
});

test('personal technical actions and an adjacent user outcome count once in either language',()=>{
  const advert='Python, REST APIs and ROS';
  const use='Workshop supervisors use the dashboard when checking alignment before each shift.';
  for(const action of ['My part was connecting the REST API to the station dashboard.',
    'Connected the REST API to the station dashboard.', 'Integrated the REST API into the station dashboard.']){
    for(const separator of [' ', '\n- ', '\r\n']){
      const text=action+separator+use;
      assert.deepEqual(evidence(text),[{line:action,action:true,impact:true,scale:false,related:use}]);
      for(const lang of ['zh','en']){
        const r=evaluate({text,advert,lang});
        assert.equal(r.applied.length,1);
        assert.equal(row(r,'impact').score,50);
        assert.equal(row(r,'evidence').score,45);
        assert.equal(row(evaluate({text:text+'\n'+text,advert,lang}),'impact').score,50);
      }
    }
  }
  const repeated='Built a dashboard used by line managers. '+use;
  assert.equal(evidence(repeated).length,1);
  assert.equal(evidence(repeated)[0].related,undefined);
  assert.equal(row(evaluate({text:repeated,advert}),'impact').score,50);
});

test('do not infer a result across projects, employers, artefacts, or inactive users',()=>{
  const action='Built a dashboard for the assembly line.';
  const use='Workshop supervisors used the dashboard to check alignment.';
  for(const link of ['\n\n','\nAnother project\n','\nEngineer | Another Ltd | 2025\n','\nExperience\n']){
    const text=action+link+use;
    assert.equal(evidence(text).length,1,text);
    assert.equal(evidence(text)[0].impact,false,text);
  }
  for(const line of ['Workshop supervisors use the payroll dashboard.', 'Operators use another dashboard.',
    'Operators never used the dashboard.', 'Managers plan to use the dashboard.',
    'The engineering team used the dashboard to review attendance.', 'Users use the checklist.']){
    assert.equal(evidence(action+' '+line).filter(x=>x.impact).length,0,line);
  }
  assert.equal(evidence('Reviewed the station dashboard. '+use)[0].impact,false);
});

test('redact contact details and distinguish completed work from lists, negations and team attribution',()=>{
  const rows=evidence('Jamie Example\n+44 7700 900123\nexample@example.com\n99 Example Road, London\n'+
    'Configured a Python test harness on 12 devices. https://example.com\nDebugged a controller in ROS.');
  assert.equal(rows.length,2);
  assert.equal(rows[0].scale,true);
  assert.equal(rows[1].scale,false);
  assert.doesNotMatch(JSON.stringify(rows),/Jamie|900123|example\.com|Road/i);
  for(const text of ['Our team connected the REST API to a dashboard.',
    'The engineering team configured a test service in Python.', 'My part was not connecting the REST API.',
    'We debugged the Python pipeline.', 'My part was connecting the REST API to the dashboard (in progress).',
    'I planned to have configured a test harness.', 'Configured Python, SQL and Git.',
    'Technical skills: configured the dashboard with Python.', 'Connected systems engineer']){
    assert.deepEqual(evidence(text),[],text);
    assert.deepEqual(evaluate({text,advert:'Python, REST APIs and SQL'}).applied,[],text);
  }
});
const robotics = {
  role: 'Robotics Engineer',
  advert: 'Develop control systems with ROS 2, Python and C++. Java is not required.',
  text: 'Robotics Engineer\nTechnical skills\nPython, ROS 2, C++\nProjects\nResponsible for control systems.'
};
const revision = [
  '## Robotics Engineer',
  '## Projects',
  '- Built a Python calibration tool for a robotics lab, cutting drift by 15%.',
  '- Integrated ROS 2 telemetry into a test rig used by the maintenance team.',
  '- Implemented a C++ controller for a prototype gripper.',
  '## Education',
  'BEng Robotics',
  '## Skills',
  'C++, ROS 2, Python'
].join('\n');

test('the same CV and advert have repeatable, bounded scores across locales', () => {
  for (const advert of ['', robotics.advert]) {
    const input = {...robotics, advert, text: revision};
    const r = evaluate(input);
    assert.deepEqual(evaluate(input), r);
    assert.equal(r.total, evaluate({...input, lang: 'zh'}).total);
    assert.equal(r.dimensions.reduce((s, d) => s + d.weight, 0), 100);
    assert.equal(r.total, Math.round(r.dimensions.reduce((s, d) => s + d.weight * d.score, 0) / 100));
    for (const d of r.dimensions) {
      assert(d.detail && d.tip && d.label);
      if (d.weight) assert(Number.isInteger(d.score) && d.score >= 0 && d.score <= 100);
      else assert.equal(d.score, null);
    }
  }
  assert.equal(evaluate().total, 0);
});

test('a title or unrecognised advert yields a general review without fabricated fit', () => {
  for (const advert of ['', 'Robotics Engineer', 'Come join our friendly team.', 'Please visit our careers page.']) {
    const r = evaluate({...robotics, advert});
    assert.equal(r.hasFit, false);
    assert.equal(row(r, 'fit').score, null);
    assert.equal(row(r, 'fit').weight, 0);
  }
});

test('applying a skill in relevant work beats a list, removing an example can lower the score', () => {
  const before = evaluate(robotics);
  const after = evaluate({...robotics, text: revision});
  assert.deepEqual(before.matched.slice().sort(), ['C++', 'Python', 'ROS']);
  assert.deepEqual(before.missing, []);
  assert.equal(row(before, 'fit').score, 60);
  assert.equal(row(after, 'fit').score, 100);
  for (const id of ['fit', 'evidence', 'impact']) assert(row(after, id).score > row(before, id).score);
  assert(after.total > before.total);
  const removed = evaluate({...robotics, text: revision.replace(/^- Built.*$/m, '')});
  assert(removed.total < after.total);
  assert.deepEqual(removed.matched, after.matched);
});

test('non-engineering roles, translated labels and qualitative outcomes count', () => {
  const input = {
    role:'UX Researcher',
    advert:'Plan user interviews, lead usability testing and work in Figma.',
    text:'UX Researcher\nProjects\nInterviewed 15 users to understand access barriers.\nDesigned a prototype in Figma adopted by the product team.'
  };
  const r = evaluate({...input, lang:'zh'});
  assert.deepEqual(r.missing, ['可用性测试']);
  assert(r.matched.includes('用户访谈'));
  assert(row(r,'impact').score > 0);
  assert.equal(r.total, evaluate(input).total);
  const cn = evaluate({lang:'zh', advert:'岗位要求用户访谈与原型设计', text:'我开展了用户访谈，访谈结果被产品团队采纳。'});
  assert.deepEqual(cn.missing, ['原型设计']);
  assert(row(cn, 'impact').score > 0);
  assert.equal(row(cn, 'evidence').label, '市场竞争力');
});

test('repetition, dates, contact information, placeholders and disclaimed experience do not establish results', () => {
  const r = evaluate({...robotics,text:revision});
  assert.deepEqual(evaluate({...robotics,text:revision + '\n' + revision}), r);
  const no = evaluate({...robotics,text:[
    '2020 – 2024',
    'I have never used Python. I want to learn ROS.',
    'Built an application with C++ reducing latency by [X%].',
    'python@example.com +44 7788 234567 https://example.org/ROS',
    'My teammate used C++ to reduce delays by 12%.'
  ].join('\n')});
  assert.deepEqual(no.matched, []);
  assert.equal(row(no,'impact').score,0);
  assert.equal(row(no,'evidence').score,0);
  assert.doesNotMatch(JSON.stringify(no), /example\.com|7788|example\.org/);
  const listed = evaluate({...robotics,text:'Python ROS C++ '.repeat(100)});
  assert.equal(row(listed,'evidence').score,0);
  assert.equal(row(listed,'fit').score,60);
});

test('changing the target advert changes the skill comparison and resets the gaps', () => {
  const r = evaluate({...robotics, text:revision, advert:'Use Terraform to deploy Kubernetes workloads to AWS.'});
  assert.deepEqual(r.matched, []);
  assert.equal(row(r,'fit').score,0);
  assert.equal(r.missing.length,3);
  assert(row(r,'fit').tip.includes(r.missing[0]));
});

test('tool lists and role titles alone are not practical applications', () => {
  for (const text of ['Built Python, SQL, Tableau', '数据分析师 熟悉 SQL 和 业务分析', '前端开发工程师 使用 Vue 和 React']) {
    const r = evaluate({text, role:'Data Analyst', advert:'Wrote SQL and Python for dashboards.'});
    assert.equal(row(r,'evidence').score, 0);
  }
  const titleOnly = 'Python Robotics Engineer';
  assert.equal(evaluate({role:titleOnly, advert:titleOnly, text:revision}).hasFit, false);
});

test('only an explicit single skill is enough to compare one requirement', () => {
  const r = evaluate({role:'Developer', advert:'Experience with Python is essential.', text:'Built a Python service used by the entire team.'});
  assert.equal(row(r, 'fit').score,100);
  assert.deepEqual(r.matched, ['Python']);
});

test('the rewrite hint selects an actual sentence, even after bullets and multibyte characters', () => {
  const source = '💻 Projects\n• Built an API for internal testing.\n- Responsible for the mobile dashboard.';
  const first = editFocus(source, 'en');
  assert.equal(source.slice(first.start, first.end), 'Responsible for the mobile dashboard.');
  const revised=source+'\n优化了 [填写结果]。';
  const hint=editFocus(revised,'zh');
  assert.equal(revised.slice(hint.start,hint.end),'优化了 [填写结果]。');
  assert.equal(editFocus('no@example.com\nEducation\nSkills'),null);
  assert.equal(hint.tip.includes('占位符'),true);
});

test('a keyword used in an example and a keyword only listed are distinguished',()=>{
  const {matched,applied}=evaluate({...robotics,text:'Skills\nC++, Python\nBuilt a tool to measure drift in Python.'});
  assert(matched.includes('C++'));
  assert.deepEqual(applied,['Python']);
});

// Synthetic regression fixture. None of the content comes from an applicant.
const ml={
  role:'Staff Machine Learning Engineer - Search',
  advert:'Machine learning, Python, NLP and LLMs',
  text:[
    'Skills','Python, Machine Learning','Education','Computer Science',
    'An individual project to help a university team examine result quality and use feedback from their own tests to decide which examples to focus on next.',
    'Work on practical search quality in personal projects and specialist course work, with academic study of a range of text search methods.',
    'Projects','Built a Python tool for search analysis.','Tested the report with an internal user group.',
    'Analysed their feedback on search performance.'
  ].join('\n')
};
const stronger=ml.text.split('\n').slice(-4).concat(ml.text.split('\n').slice(0,-4)).join('\n');

test('41 → 39 keeps the actual lower score and identifies the lost heading',()=>{
  const draft=ml.text.replace('Education','Study');
  for(const lang of ['en','zh']){
    const r=compare({...ml,draft,lang});
    assert.deepEqual(r.before,evaluate({...ml,lang}));
    assert.deepEqual(r.after,evaluate({...ml,text:draft,lang}));
    assert.deepEqual([r.before.total,r.after.total,r.improved],[41,39,false]);
    assert.deepEqual(r.before.dimensions.map(d=>d.score),[40,50,0,100,45]);
    assert.deepEqual(r.after.dimensions.map(d=>d.score),[40,50,0,80,45]);
    assert.equal(r.reasons.length,1);
    assert.match(r.reasons[0],/100 → 80 \(-20\)/);
    assert.match(r.reasons[0],lang==='zh'?/教育/:/Education/);
    assert.match(r.issues[0],/41 → 39 \(-2\)/);
    const html=require('../cv-score-ui.js').render({...r,lang});
    assert.match(html,lang==='zh'?/结构与可读性 100 → 80 · 10% 权重 · 加权 -2 分/:/Structure 100 → 80 · 10% weight · weighted change -2/);
  }
});

test('a stronger opening can pass with the same facts, but cannot conceal a regression',()=>{
  const ok=compare({...ml,draft:stronger});
  assert.deepEqual([ok.before.total,ok.after.total,ok.improved],[41,45,true]);
  assert.deepEqual(ok.issues,[]);
  assert.match(ok.reasons[0],/First impression/);
  const no=compare({...ml,draft:stronger.replace('Education','Study')});
  assert(no.after.total>no.before.total);
  assert(!no.improved);
  assert.match(no.issues.join(' '),/Structure/);
  const long=compare({...ml,draft:stronger.replace('project to','project to '+('help the team '.repeat(10)))});
  assert(!long.improved);
  assert.match(long.reasons.join(' '),/Long sentences 0 → 1/);
});

test('loss of an existing skill or example and unsupported new matches block AI replacement',()=>{
  const noSkill=compare({...ml,draft:stronger.replace(', Machine Learning','')});
  assert(!noSkill.improved);
  assert.match(noSkill.issues.join(' '),/Missing skills.*machine learning/i);
  const noApplied=compare({...ml,draft:stronger.replace('Python tool','tool')});
  assert(!noApplied.improved);
  assert.match(noApplied.issues.join(' '),/Examples lost.*Python/);
  const invented=compare({...ml,draft:ml.text.replace('Python, Machine Learning','Python, Machine Learning, NLP')});
  assert(invented.after.total>invented.before.total);
  assert(!invented.improved);
  assert.match(invented.issues.join(' '),/absent.*NLP/);
});

test('reject fabricated metrics and unfilled prompts even if overall score would increase',()=>{
  for(const phrase of ['Reduced runtime by 48%.','Reduced runtime by 48 per cent.','Served 30 users.']){
    const r=compare({...ml,draft:stronger+'\n'+phrase});
    assert(r.after.total>r.before.total);
    assert(!r.improved);
    assert.match(r.issues.join(' '),/numbers/);
  }
  for(const item of ['[insert outcome]', 'TODO', '{{metric}}','___','待补充']){
    const r=compare({...ml,draft:stronger+'\n'+item,lang:'zh'});
    assert(!r.improved);
    assert.match(r.issues.join(' '),/占位符/);
  }
  const tricky=compare({...ml,text:ml.text+'\n15 users',draft:stronger+'\nReduced runtime by 15%.'});
  assert.match(tricky.issues.join(' '),/numbers/);
});

test('formatting and date presentation alone do not change qualification or create new metrics',()=>{
  const plain=ml.text+'\nJan 2023 – May 2025\nValues of £1,500 and 20%.';
  const formatted=stronger.replace('Skills','## **Skills**').replace('Projects','## Projects')
    .replace('Built a','1. Built a').replace('Tested the','2) Tested the')
    .replace('Python tool','**Python** tool')+'\n01/2023 – 05/2025\nValues of GBP 1500 and 20 per cent.';
  const result=compare({...ml,text:plain,draft:formatted});
  assert.deepEqual(result.issues,[]);
  assert(result.improved);
  const tied=compare({...ml,draft:ml.text.replace('Education','## **Education**').replace('Skills','## Skills')});
  assert(!tied.improved);
  assert.deepEqual(tied.reasons,[]);
  assert.deepEqual(tied.before,tied.after);
  assert.match(tied.issues[0],/unchanged/);
});

test('guard against abridged CVs and loss of sections or employers even above the score cap',()=>{
  const shortened=compare({...ml,text:ml.text+'\n'+('Quality assurance and search reliability. '.repeat(22)),draft:stronger});
  assert.match(shortened.issues.join(' '),/too much/);
  const section=compare({...ml,text:ml.text+'\nWork Experience\nAcademic Tutor',draft:stronger});
  assert.match(section.issues.join(' '),/section/);
  const employer=compare({...ml,text:ml.text+'\nSoftware Engineer | Example Robotics | 2020 – 2024',draft:stronger+'\nEngineer | 2020 – 2024'});
  assert.match(employer.issues.join(' '),/employer/);
  assert(!JSON.stringify(employer).includes('Example Robotics'));
  const compact=compare({...ml,text:ml.text+'\n'+('Quality assurance and search reliability. '.repeat(4)),draft:stronger});
  assert(compact.improved);
});

test('guard achievements, dates and technologies beyond advert keyword matches',()=>{
  for (const claim of ['Measured response times for 500 users.','2021 – 2024','Reduced runtime by 18%.']){
    const r=compare({...ml,text:ml.text+'\n'+claim,draft:stronger});
    assert.match(r.issues.join(' '),/missing figures/);
  }
  const lost=compare({...ml,text:ml.text+'\nBuilt a prototype adopted by our partners.',draft:stronger});
  assert.match(lost.issues.join(' '),/outcome/);
  const invented=compare({...ml,draft:stronger+'\nKubernetes and AWS'});
  assert.match(invented.issues.join(' '),/New technology claims.*AWS/);
  const privacy=compare({...ml,text:ml.text+'\n+44 7700 900123\n99 Example Road, London\nme@example.com',draft:stronger});
  assert.deepEqual(privacy.issues,[]);
  assert(!JSON.stringify(privacy).includes('900123'));
});

test('a subject, a pending degree and the target title cannot create credentials',()=>{
  for(const claim of ['Computer Science graduate with Python skills.', 'BSc Computer Science',
    'MSc Computer Science', 'Ph.D. in Computer Science', 'AWS Certified Developer']){
    const r=compare({...ml,draft:stronger+'\n'+claim});
    assert.match(r.issues.join(' '),/qualification/);
    assert(!r.improved);
  }
  const graduate='Computer Science graduate with Python skills.';
  const actual=compare({...ml,text:ml.text+'\nBSc Computer Science',draft:stronger+'\n'+graduate+'\nB.Sc. Computer Science'});
  assert(actual.improved);
  const ongoing=compare({...ml,text:ml.text+'\nBSc Computer Science (in progress)',draft:stronger+'\n'+graduate});
  assert.match(ongoing.issues.join(' '),/qualification/);
  for(const claim of [ml.role,'Senior Software Engineer','Led a team of developers.','Deployed a model to production.']){
    const r=compare({...ml,draft:stronger+'\n'+claim});
    assert.match(r.issues.join(' '),/seniority/);
  }
  const team=compare({...ml,draft:stronger+'\nWorked with senior engineers on a graduate programme.'});
  assert.doesNotMatch(team.issues.join(' '),/seniority|qualification/);
});
