// Run from the repository with node --test tests/career-engine.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {analyse, evidenceLine} = require('../career-engine.js');

test('the classic script exposes the same API in browsers, with no DOM or network', () => {
  const window = {};
  runInNewContext(readFileSync(require.resolve('../career-engine.js'), 'utf8'), {window});
  assert.equal(typeof window.HTCareer.analyse, 'function');
  assert.equal(window.HTCareer.analyse('SQL', 'SQL').skills[0].matched, true);
});

test('an empty advert and profile cannot create matches or sponsorship claims', () => {
  const r = analyse();
  assert.deepEqual(r.skills, []);
  assert.deepEqual(r.sponsorship, {status: 'unclear', quote: ''});
  assert.deepEqual(r.policy, {restricted: false, quote: ''});
  assert.equal(r.questions.length, 3);
  assert.equal(r.prompts.length, 3);
});

test('skills are unique, in advert order and traceable to a literal excerpt', () => {
  const ad = 'Data role\nUse Python and SQL to prepare data.\nBuild Power BI dashboards using SQL.';
  const profile = 'I used Python, Excel and PowerBI, but not SQL.';
  const {skills} = analyse(ad, profile);
  assert.deepEqual(skills.map(s => [s.name, s.matched]), [
    ['Python', true], ['SQL', false], ['Power BI', true], ['Dashboards', false],
  ]);
  for (const s of skills) assert.ok(ad.includes(s.excerpt));
  assert.deepEqual(analyse(ad, profile).skills, skills);
});

test('technology names do not imply unrelated or unmentioned technologies', () => {
  const ad = 'We need SQL, Java, C++, C#, R, and JavaScript.';
  const r = analyse(ad, 'NoSQL, MySQL, PostgreSQL, C#, R&D, Node.js and JavaScript.');
  assert.deepEqual(r.skills.filter(s => s.matched).map(s => s.name), ['C#', 'JavaScript']);
  assert.deepEqual(analyse('R&D uses NoSQL, Node.js and C++.').skills.map(s => s.name),
    ['NoSQL', 'Node.js', 'C++']);
});

test('negative mentions do not count as a requirement or confirmed evidence', () => {
  assert.deepEqual(analyse('No SQL experience required. Python is not needed.').skills, []);
  const result = analyse('We use Figma, Tableau, Python and Excel.', 'Never used Figma or Tableau. I do not know Python but I use Excel.');
  assert.deepEqual(result.skills.map(s => s.matched), [false, false, false, true]);
  assert.ok(analyse('Python', 'I had no knowledge of Python. Last year I used Python for a project.').skills[0].matched);
});

test('the private evidence lookup uses the same rules as the skill list', () => {
  const work = 'NoSQL project. No experience with SQL. Used SQL to join monthly data. 我做过用户调研。';
  assert.equal(evidenceLine('SQL', work), 'Used SQL to join monthly data.');
  assert.equal(evidenceLine('User research', work), '我做过用户调研。');
  assert.equal(evidenceLine('用户研究', work), '我做过用户调研。');
  assert.equal(evidenceLine('R', work), '');
  assert.equal(evidenceLine('Not a recognised term', work), '');
});

test('a bilingual portfolio can support a skill without inventing any others', () => {
  const ad = '使用 SQL 分析数据，设计仪表盘。参与用户研究。';
  const result = analyse(ad, '我不会 SQL，但用 Python 做数据分析。Conducted user research.', 'zh');
  assert.deepEqual(result.skills.map(s => [s.name, s.matched]), [
    ['SQL', false], ['数据分析', true], ['数据看板', false], ['用户研究', true],
  ]);
  assert.ok(result.questions.every(q => q.includes('？')));
  assert.ok(result.questions[0].includes('数据分析'));
  assert.ok(result.prompts[0].includes('SQL'));
  assert.ok(analyse('SQL', 'Python', 'fr').questions[0].includes('How'));
});

test('interview questions distinguish demonstrated skills from gaps', () => {
  const r = analyse('Required skills: Excel, Power BI and communication skills.', 'I made a report using Excel.');
  assert.ok(r.questions[0].includes('Excel'));
  assert.ok(r.questions[1].includes('pivot table'));
  assert.ok(r.questions[2].includes('Power BI'));
  assert.ok(r.prompts[0].includes('Power BI'));
  assert.ok(analyse('Figma').questions[0].includes('would'));
  assert.ok(analyse('SQL', 'SQL', 'zh').questions[1].includes('重复计数'));
});

test('explicit lack of sponsorship is surfaced with the original quote', () => {
  for (const sentence of [
    'No visa sponsorship is offered.',
    'We are unable to sponsor applicants for this programme.',
    'You must have the right to work without requiring sponsorship.',
    'We do not currently offer Skilled Worker visa sponsorship.',
    'Unfortunately we don’t sponsor work visas.',
    'Visa sponsorship will not be available for this position.',
    'Sponsorship cannot be provided.',
    'Applicants who need sponsorship will not be considered.',
    'Applicants must not require sponsorship.',
    'We won’t be able to sponsor candidates.',
    'Visa sponsorship: No',
    '本岗位暂不提供工签担保。',
    '无法提供签证担保。',
  ]) assert.deepEqual(analyse('About us. ' + sentence).sponsorship, {status: 'no', quote: sentence}, sentence);
});

test('possible sponsorship is conditional, never a personal eligibility decision', () => {
  for (const sentence of [
    'Visa sponsorship may be available.',
    'This role offers Skilled Worker visa sponsorship.',
    'We can sponsor candidates on a case-by-case basis.',
    'We sponsor Skilled Worker visas.',
    'We may consider sponsorship for the right candidate.',
    'Visa sponsorship: yes',
    '符合要求的应聘者可申请工签担保。',
  ]) assert.deepEqual(analyse(sentence).sponsorship, {status: 'possible', quote: sentence}, sentence);
});

test('a question, licence, right to work or unclear statement is not an offer', () => {
  for (const sentence of [
    'We hold a sponsor licence.',
    'Candidates must have the right to work in the UK.',
    'We cannot guarantee visa sponsorship.',
    'Is visa sponsorship available?',
    'We can sponsor an event at your university.',
    '签证担保政策待确认。',
  ]) assert.equal(analyse(sentence).sponsorship.status, 'unclear', sentence);
  assert.equal(analyse('We have a sponsor licence. Our graduate scheme cannot sponsor candidates.').sponsorship.status, 'no');
});

test('conflicting clauses are flagged as unclear with both quotes available', () => {
  for (const ad of [
    'Sponsorship is available for engineers. No sponsorship for interns.',
    'We can sponsor developers but cannot sponsor designers.',
    '支持签证担保。但本岗位不提供签证担保。',
  ]) {
    const {sponsorship} = analyse(ad);
    assert.equal(sponsorship.status, 'unclear', ad);
    for (const part of sponsorship.quote.split(' … ')) assert.ok(ad.includes(part));
    assert.match(sponsorship.quote, /available|can sponsor|支持/);
    assert.match(sponsorship.quote, /No sponsorship|cannot sponsor|不提供/);
  }
});

test('written restrictions on AI are detected and attributable to the advert', () => {
  for (const sentence of [
    'Please do not use AI to prepare your answers.',
    'You must not use AI tools (e.g. ChatGPT) to write your application.',
    'Use of generative AI is not permitted.',
    'We do not allow the use of GenAI for applications.',
    'AI-generated applications will not be considered.',
    'AI tools may be used for proofreading only.',
    'Complete this application without assistance from AI.',
    'We allow AI for brainstorming but not for writing the answers.',
    '禁止使用生成式人工智能撰写申请材料。',
    '请勿使用 ChatGPT 生成求职信。',
  ]) assert.deepEqual(analyse('Application. ' + sentence).policy, {restricted: true, quote: sentence}, sentence);
});

test('AI skill requirements and the employer’s own practices are not bans', () => {
  for (const ad of [
    'AI engineering internship. No AI experience is required.',
    'We do not use AI to screen applicants.',
    'We use AI to reject fraudulent applications.',
    'We welcome applications written using AI tools.',
    '本岗位需要人工智能开发经验。',
  ]) assert.deepEqual(analyse(ad).policy, {restricted: false, quote: ''}, ad);
});

test('long excerpts are bounded and quote original text, not the private profile', () => {
  const ad = 'Data '.repeat(200) + 'Use SQL to analyse data. No visa sponsorship.';
  const r = analyse(ad, 'Private Candidate, personally used SQL.');
  assert.ok(r.skills[0].excerpt.length <= 220);
  assert.ok(ad.includes(r.skills[0].excerpt));
  assert.ok(r.skills[0].excerpt.includes('SQL'));
  assert.ok(!JSON.stringify(r).includes('Private Candidate'));
});
