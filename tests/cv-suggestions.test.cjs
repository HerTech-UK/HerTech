'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {propose}=require('../cv-suggestions.js');
const rubric=require('../cv-score.js');
const job={role:'Robotics Engineer',advert:'Experience with Python and REST APIs required.'};

test('move an explicit task before its tool without inventing an outcome or elevating a group task',()=>{
  const text='- Used Python to test sensor calibration on 12 devices.';
  const [edit]=propose({...job,text});
  assert.equal(edit.after,'- Tested sensor calibration on 12 devices using Python.');
  assert.match(edit.why,/Python/);
  for(const invalid of ['We used Python to test sensor calibration.','Used Python to plan a test.',
    'Used Python to test the programme and compare two options.','Used Python to help engineers test a new controller.']){
    assert.deepEqual(propose({...job,text:invalid}),[]);
  }
});

test('split two explicit actions inside a wrapped bullet without changing its context or numbers',()=>{
  const before='• Developed the launch plan for a robotics competition; led a 13-person logistics group and coordinated\r\nthe delivery of 3 devices to the school.';
  const text='PROJECTS\r\nRobotics weekend | Operations | 2022\r\n'+before+'\r\n\r\nSKILLS\r\nPython';
  const [item]=propose({...job,text,lang:'zh'});
  assert.equal(item.before,before);
  assert.equal(item.after,before.replace('; led','.\r\n• Led'));
  assert.equal(item.draft,text.replace(before,item.after));
  assert.match(item.why,/两个行动/);
});

test('address independently verified actions first without inventing skills from the job advert',()=>{
  const text=['Projects','- I tested a traffic light controller.',
    '- I developed a Python dashboard for hardware diagnostics.',
    '- I designed a mould for the signal cover.',
    '- I documented the mounting procedure.'].join('\n');
  const suggestions=propose({...job,text});
  assert.equal(suggestions.length,3);
  assert.match(suggestions[0].after,/^- Developed a Python/);
  for(const {before,after,draft,why} of suggestions){
    assert.equal(draft,text.replace(before,after));
    assert.doesNotMatch(draft,/REST APIs/);
    assert.match(why,/action/);
    const check=rubric.compare({...job,text,draft});
    assert.ok(check.before.total<=check.after.total);
    assert.ok(check.after.dimensions.every((d,i)=>d.score>=check.before.dimensions[i].score));
  }
});

test('an assigned responsibility stays a responsibility and explicit personal work stays personal',()=>{
  const duty='I was responsible for checking sensor calibration.';
  assert.equal(propose({text:duty})[0].after,'Responsible for checking sensor calibration.');
  const work='My contribution was writing the dashboard documentation.';
  assert.equal(propose({text:work})[0].after,'Wrote the dashboard documentation.');
  assert.deepEqual(propose({text:'My contribution was writing a guide and reviewing user feedback.'}),[]);
  assert.deepEqual(propose({text:'I was responsible for deliveries but never completed them.'}),[]);
});

test('Chinese edits preserve the input language regardless of UI language',()=>{
  const text='项目经历\n- 编写了订单处理脚本；验证了 24 个测试用例。\n- 我设计了销售数据可视化仪表板。';
  const items=propose({text,lang:'en'});
  assert.equal(items[0].after,'- 编写了订单处理脚本。\n- 验证了 24 个测试用例。');
  assert.equal(items[1].after,'- 设计了销售数据可视化仪表板。');
  assert.match(items[1].why,/action/);
});

test('no suggestions on restricted adverts, unsafe passages or unchanged text',()=>{
  const text='- I tested a warehouse barcode scanner.';
  assert.deepEqual(propose({text,advert:'Candidates must not use AI tools for their CV.'}),[]);
  for(const input of ['',text+'\n'+text,'- I tested an email service for member@example.com.',
      '- We built a tool; led a workshop as a team.','- I developed this tool with my teammates.',
      '- Assisted in running a trial; led a demonstration.','Skills\nPython, C++, APIs','x'.repeat(20001)])
    assert.deepEqual(propose({text:input}),[]);
});
