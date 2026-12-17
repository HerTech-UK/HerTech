const { test } = require('node:test');
const assert = require('node:assert/strict');
const { analyse } = require('../proof-engine.js');
const ad = 'Use Python to clean sensor data. SQL is desirable.';
const evidence = '我用 Python 清理了传感器数据，删除了重复记录。';

test('explains the choice and lets the applicant select a different project without mixing facts', () => {
  const job = 'SQL is desirable. Python is required.';
  const notes = 'I queried 140,000 orders using SQL.\nI tested a prototype using Python.\nI designed a dashboard in Figma.';
  const r = analyse({ad:job, evidence:notes});
  assert.equal(r.focus, 'Python');
  assert.equal(r.selected,2);
  assert.deepEqual(r.optional,['SQL']);
  assert.deepEqual(r.alternatives.map(v=>v.matches),[['SQL'],['Python'],[]]);
  const other=analyse({ad:job, evidence:notes, example:1});
  assert.equal(other.focus,'SQL');
  assert.equal(other.bullet,'Queried 140,000 orders using SQL.');
  assert.equal(analyse({ad:job,evidence:notes,example:3}).focus,'Python');
  assert.equal(analyse({ad:job,evidence:notes,example:1,focus:'Python'}).selected,2);
  const same=analyse({ad:job,evidence:notes+'\nI collected survey data in Python.',example:4});
  assert.equal(same.source,'I collected survey data in Python.');
});

test('keeps the original quotes and translates only supported facts', () => {
  const result = analyse({ad, evidence, locale:'zh'});
  assert.equal(result.status, 'ready');
  assert.equal(result.source, evidence);
  assert.equal(result.requirement, 'Use Python to clean sensor data.');
  assert.equal(result.bullet, 'Cleaned sensor data using Python and removed duplicate records.');
  assert.match(result.question, /重复/);
  assert.deepEqual(result.matched, ['Python', '数据清洗']);
  assert.deepEqual(result.missing, ['SQL']);
  assert.equal(analyse({ad, evidence:'我用 Python 清理了 1,200 行销售数据。'}).bullet,
    'Cleaned 1,200 rows of sales data using Python.');
});

test('switching focus never attributes unrelated achievements to a skill', () => {
  const sql = 'I wrote SQL queries for a small pilot.';
  const text = sql + '\n' + evidence;
  const result = analyse({ad, evidence:text, focus:'SQL'});
  assert.equal(result.requirement,'SQL is desirable.');
  assert.equal(result.bullet,'Wrote SQL queries for a small pilot.');
  assert.equal(result.source,sql);
  assert.match(result.question,/SQL/);
  const noSql = analyse({ad, evidence, focus:'SQL'});
  assert.equal(noSql.status, 'clarify');
  assert.equal(noSql.bullet, '');
  assert.equal(noSql.source, '');
  assert.equal(analyse({ad, evidence:text}).focus,'Python');
});

test('a mention, team result, negative, future plan or different tool is insufficient', () => {
  for (const e of ['Python', 'I used Python in class.', 'I never used Python.', 'We used Python to automate tests.',
    'I am learning SQL.', 'I used NoSQL for a project.', '团队用 Python 清理了数据。',
    '我正在学习 Python。','我计划用 Python 清理数据。','我没有用 Python 清理数据。','']) {
    const r = analyse({ad, evidence:e});
    assert.equal(r.status,'clarify', e);
    assert.deepEqual(r.matched,[],e);
    assert.equal(r.bullet,'', e);
  }
});

test('does not drop conditions it cannot translate or truncate an English qualifier', () => {
  const r = analyse({ad, evidence:'我用 Python 清理了部分数据，仅供测试。'});
  assert.equal(r.status,'clarify');
  assert.equal(r.bullet,'');
  const text = 'I analysed 3.5 GB of data using Python; this was a pilot only.';
  assert.equal(analyse({ad, evidence:text}).bullet, 'Analysed 3.5 GB of data using Python; this was a pilot only.');
});

test('suppresses all drafting on a restricted advert', () => {
  for (const rule of ['Do not use AI for your application.', '禁止使用 AI 撰写简历。']) {
    const r = analyse({ad:ad + ' ' + rule, evidence});
    assert.equal(r.status,'restricted');
    assert.equal(r.restricted,true);
    assert.equal(r.bullet,'');
  }
  assert.equal(analyse({evidence}).status,'clarify');
});

test('Chinese personal projects produce grounded English drafts and relevant follow-ups', () => {
  for (const [skill, source, bullet, topic] of [
    ['Figma', '我用 Figma 设计了交互原型。', 'Designed an interactive prototype using Figma.', /用户/],
    ['React', '我用 React 开发了一个活动报名页面。', 'Developed an event registration page using React.', /报名/],
    ['Arduino', '我用 Arduino 采集了传感器数据。', 'Collected sensor data using Arduino.', /传感器/],
    ['SQL', '我用 SQL 查询了订单数据。', 'Queried order data using SQL.', /SQL/],
    ['Raspberry Pi', '我用树莓派采集了温度数据。', 'Collected temperature data using Raspberry Pi.', /硬件/],
    ['用户访谈', '我访谈了 5 位用户。', 'Interviewed 5 users.', /访谈/],
    ['线框图', '我使用 Figma 绘制了一张线框图。', 'Drew a wireframe using Figma.', /用户/]
  ]) {
    const requirement = 'Experience with ' + skill + '.';
    const result = analyse({ad:'Other requirements. ' + requirement, evidence:source, locale:'zh'});
    assert.equal(result.bullet, bullet);
    assert.equal(result.focus, skill);
    assert.equal(result.requirement, requirement);
    assert.equal(result.source, source);
    assert.match(result.question, topic);
  }
});

test('mixed attribution excludes the peer or denied tool in either order', () => {
  for (const text of [
    '我用 Python 分析了销售数据，队友用 SQL 查询了订单数据。',
    '队友用 SQL 查询了订单数据，我用 Python 分析了销售数据。',
    '我用 Python 分析了销售数据，但我没有用 SQL。',
    '我没用 SQL，但我用 Python 分析了销售数据。',
    'I analysed sales data using Python, while my colleague used SQL.',
    'I analysed sales data using Python, but I did not use SQL.'
  ]) {
    const result = analyse({ad:'SQL. Python.',evidence:text});
    assert.deepEqual(result.matched,['Python'],text);
    assert.equal(result.source,text);
    assert.equal(result.bullet,'Analysed sales data using Python.');
    assert.equal(analyse({ad:'SQL. Python.',evidence:text,focus:'SQL'}).status,'clarify');
  }
});

test('unknown, contradictory or qualified statements cannot generate a confident draft', () => {
  for (const text of [
    '我用 SQL 查询了订单数据，但我没有用 SQL。',
    '我用 Python 分析了销售数据，但我没有用真实数据。',
    '我用 React 开发了一个活动报名页面，仅限内部测试。',
    '同伴用 Arduino 采集了传感器数据。',
    '我准备使用 Figma 设计交互原型。'
  ]) {
    const result = analyse({ad:'Arduino. SQL. Python. React. Figma.',evidence:text});
    assert.equal(result.bullet, '', text);
    assert.equal(result.status,'clarify');
  }
  assert.deepEqual(analyse({ad:'No Arduino experience required.',evidence:'我用 Arduino 采集了传感器数据。'}).matched,[]);
});
