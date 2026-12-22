'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {items, guide, schedule, bullet, insert} = require('../plan-engine.js');
const {evaluate} = require('../cv-score.js');

const role = 'Robotics Engineer';
const advert = 'Python and C++ are essential. ROS 2 is required. MATLAB is desirable. Java is not required.';
const text = [
  role, 'Skills', 'C++, Python', 'Projects',
  '- Built a Python calibration tool for a robotics lab, cutting drift by 15%.',
  'Education', 'Computer Science'
].join('\n');
const facts = {
  project:'Calibration test',
  action:'Built a test rig using ROS 2',
  outcome:'The team reproduced sensor readings.'
};

test('skills with evidence, mentions and gaps match the CV report and are prioritised by need', () => {
  const input = {text, role, advert};
  const rows = items(input);
  const report = evaluate(input);
  const lookup = key => rows.find(x => x.key === key);
  assert.equal(lookup('C++').kind,'show');
  assert.equal(lookup('ROS').kind,'learn');
  assert.equal(lookup('Python').kind,'practise');
  assert.match(lookup('ROS').excerpt,/ROS 2 is required/);
  assert.equal(lookup('Java'),undefined);
  for (const key of report.missing) assert.equal(lookup(key).kind,'learn');
  for (const key of report.applied) assert.equal(lookup(key).kind,'practise');
  const index = key => rows.findIndex(x => x.key === key);
  assert.ok(index('ROS') < index('MATLAB'));
  assert.ok(index('MATLAB') < index('Python'));
  assert.equal(lookup('@structure'),undefined);
});

test('no advert produces only CV checks, even with a role containing a skill name', () => {
  for (const missing of [undefined, '', '   ', role, '  ROBOTICS ENGINEER  ']) {
    const rows = items({text:'Responsible for analysis',role,advert:missing});
    assert.ok(rows.some(x => x.key === '@structure'));
    assert.ok(rows.some(x => x.key === '@impact'));
    assert.ok(rows.every(x => x.kind === 'review' && x.excerpt === ''));
    for (const row of rows) {
      const g = guide(row.key,'en');
      assert.ok(g.learn && g.project && g.check);
      assert.match(g.url,/^https:\/\//);
      assert.equal(g.minutes.length,3);
    }
  }
});

test('one skill can guide practice without changing the role fit threshold', () => {
  const input = {text,role,advert:'Python'};
  assert.equal(evaluate(input).hasFit,false);
  const kind = value => items({...input,text:value}).find(x => x.key === 'Python').kind;
  assert.equal(kind(text),'practise');
  assert.equal(kind('Technical Skills\nPython'),'show');
  assert.equal(kind('Skills\nC++'),'learn');
  assert.equal(kind('Built a Python report with [add metric]'),'learn');
  assert.equal(evaluate(input).hasFit,false);
});

test('review keywords cannot impersonate advertised requirements or become external links', () => {
  const keywords = ['SQL','SQL',null,42,'','Python','https://private.invalid/abc','x'.repeat(80)];
  const extra = items({text,role,keywords}).filter(x => x.kind === 'extra');
  assert.deepEqual(extra.map(x => [x.key,x.excerpt]),[['SQL','']]);
  const combined = items({text,role,advert:'SQL and Python are essential.',keywords});
  assert.deepEqual(combined.filter(x => x.key === 'SQL').map(x => x.kind),['learn']);
  assert.equal(guide('https://private.invalid/abc','en').url,guide('@evidence','en').url);
});

test('changing language keeps progress keys, task types and order stable', () => {
  const input = {text,role,advert:'Machine learning and computer vision required. Data analysis is desirable.'};
  const en = items(input), zh = items({...input,lang:'zh'});
  const keys = rows => rows.map(({key,kind}) => [key,kind]);
  assert.deepEqual(keys(zh),keys(en));
  assert.equal(zh.find(x => x.key === 'Machine learning').label,'机器学习');
  assert.notEqual(guide('@structure','en').learn,guide('@structure','zh').learn);
});

test('pacing shares remaining minutes, handles exact day boundaries and keeps effort constant', () => {
  const minutes = [15,45,20];
  const ranges = pace => schedule(minutes,pace).map(x => [x.start,x.end,x.length]);
  assert.deepEqual(ranges(15),[[1,1,15],[2,4,45],[5,6,20]]);
  assert.deepEqual(ranges(30),[[1,1,15],[1,2,45],[3,3,20]]);
  assert.deepEqual(ranges(60),[[1,1,15],[1,1,45],[2,2,20]]);
  assert.deepEqual(ranges(0),ranges(30));
  assert.deepEqual(ranges(undefined),ranges(30));
});

test('an incomplete or unverified placeholder cannot become a CV bullet', () => {
  for (const field of Object.keys(facts)) {
    for (const value of [undefined, '   ', 'TODO', 'TBD', 'XX%', '[add figure]', '___', '【待补充】',
      'N/A','???','Not sure','待核实','Reduced failures by 10%?', '提升了 X%']) {
      assert.equal(bullet({...facts,[field]:value}),'',field + ' ' + value);
    }
  }
  assert.equal(insert(text,''),'');
  for (const [field,max] of [['project',100],['action',500],['outcome',360]]) {
    assert.equal(bullet({...facts,[field]:'A'.repeat(max+1)}),'');
    assert.ok(bullet({...facts,[field]:'A'.repeat(max)}));
  }
  assert.ok(bullet({...facts,outcome:'Flagged unknown sensor readings for review.'}));
});

test('a real, unquantified example becomes a draft with evidence, leaving the source unchanged', () => {
  const block = bullet({...facts,action:' Built a test rig\nusing ROS 2. '});
  assert.equal(block,'Calibration test\n- Built a test rig using ROS 2. The team reproduced sensor readings.');
  const draft = insert(text,block);
  assert.equal(draft.replace(block,'').replace(/\n+/g,'\n'),text);
  assert.equal(insert(draft,block),'');
  const ros = cv => items({role,advert,text:cv}).find(x => x.key === 'ROS').kind;
  assert.equal(ros(text),'learn');
  assert.equal(ros(draft),'practise');
  assert.equal(ros(text),'learn');
});

test('draft insertion recognises project headings and respects the CV length limit', () => {
  const block = bullet(facts);
  for (const header of ['## Selected Projects','RESEARCH PROJECTS:','项目经历：','**Projects**','### **Selected Projects:**','__项目经历__：']) {
    const draft = insert('Profile\n'+header+'\nPrevious project',block);
    assert.ok(draft.startsWith('Profile\n'+header+'\n'+block));
    assert.ok(draft.endsWith('Previous project'));
  }
  const chinese = bullet({project:'温度传感器', action:'编写了校准程序', outcome:'团队复现了测试结果。'});
  assert.equal(insert('个人简介',chinese),'个人简介\n\n项目经历\n温度传感器\n- 编写了校准程序。团队复现了测试结果。');
  assert.equal(insert('A'.repeat(20000),block),'');
});
