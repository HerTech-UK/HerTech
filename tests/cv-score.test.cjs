'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {evaluate, editFocus} = require('../cv-score.js');
const row = (r, id) => r.dimensions.find(d => d.id === id);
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
