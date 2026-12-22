'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {compare}=require('../cv-diff.js');

test('newlines and padding are ignored and do not shift physical source locations',()=>{
  assert.deepEqual(compare('  Skills \r\n  REST APIs \r\n','Skills\n\nREST APIs'),[]);
  assert.deepEqual(compare('Skills\r\n\r\nPython','Skills\nSQL\nPython'),[
    {type:'add',before:'',after:'SQL',from:null,to:2,section:'Skills'}
  ]);
  assert.deepEqual(compare('Skills\r\n\r\nPython','Skills'),[
    {type:'remove',before:'Python',after:'',from:3,to:null,section:'Skills'}
  ]);
});

test('bullet and Markdown changes retain both quotations without claiming a rewrite',()=>{
  const changes=compare('## Projects\n- Built a Python tool.\n•REST  API','Projects\n* Built a **Python** tool.\nREST API');
  assert.deepEqual(changes.map(c=>c.type),['format','format','format']);
  assert.equal(changes[1].before,'- Built a Python tool.');
  assert.equal(changes[1].after,'* Built a **Python** tool.');
  assert.equal(changes[1].section,'Projects');
});

test('rewriting a responsibility as a concrete contribution pairs it with its evidence',()=>{
  const before='- My part was connecting the REST API to the station dashboard.';
  const after='- Connected the REST API to the station dashboard used by supervisors.';
  const prefix='Education\nBEng Engineering\n\nProjects\nInspection dashboard\n';
  assert.deepEqual(compare(prefix+before,prefix+after),[
    {type:'edit',before,after,from:6,to:6,section:'Projects'}
  ]);
  assert.deepEqual(compare('Skills\nPython','Skills\nPython, SQL').map(c=>c.type),['edit']);
});

test('mixed Chinese and English bullets can be paired even without spaces',()=>{
  const before='负责用Python分析传感器数据，核对每次测量的结果。';
  const after='用Python分析传感器数据，核对了12台设备的测量结果。';
  assert.deepEqual(compare('项目经历\n'+before,'项目经历\n'+after),[
    {type:'edit',before,after,from:2,to:2,section:'项目经历'}
  ]);
});

test('order changes are separated from both edits and shifted positions',()=>{
  const a='Built a prototype for membership renewals.', b='Tested error states with users.';
  const c='Designed a reservation flow.';
  const changes=compare(['Experience',a,b,c].join('\n'),['Experience',c,a,b].join('\n'));
  assert.deepEqual(changes,[{type:'move',before:c,after:c,from:4,to:2,section:'Experience'}]);
  assert.deepEqual(compare(['Experience',a,b,c].join('\n'),['Experience',a,c].join('\n')).map(c=>c.type),['remove']);
});

test('a whole section moving to the top is reported once even if it is the longest',()=>{
  const projects='Selected Projects\nTested a robot arm.\nCalculated the joint angle.\nCompared positions.';
  const rest='Education\nBEng Engineering\nSkills\nPython';
  assert.deepEqual(compare(rest+'\n\n'+projects,projects+'\n\n'+rest),[
    {type:'move',before:projects,after:projects,from:6,to:1,section:'Selected Projects'}
  ]);
});

test('joining or splitting a paragraph does not consume adjacent independent edits',()=>{
  const words='Built a prototype. Tested it with users.';
  const bullets='- Built a prototype.\n- Tested it with users.';
  const before='Projects\n'+words+'\nTested six robot parts.';
  const after='Projects\n'+bullets+'\nTested seven robot parts.';
  for(const changes of [compare(before,after),compare(after,before)]){
    assert.deepEqual(changes.map(c=>c.type),['format','edit']);
    assert.deepEqual([changes[0].before,changes[0].after].sort(),[words,bullets].sort());
  }
});

test('a longer profile combines two sourced lines, leaving separate content unpaired',()=>{
  const lines='Graduate engineer focused on sensor calibration and power management.\nInterested in building reliable inspection tools for manufacturers.';
  const profile='Engineering graduate focused on sensor calibration and power management. Wrote a device driver and integrated the API. Interested in reliable inspection tools for manufacturers.';
  const before='Summary\n'+lines+'\nWeekend badminton club';
  const after='## Profile\n'+profile;
  for(const [source,draft,type] of [[before,after,'remove'],[after,before,'add']]){
    const changed=compare(source,draft);
    assert.deepEqual(changed.map(c=>c.type),['format','edit',type]);
    assert.deepEqual([changed[1].before,changed[1].after].sort(),[lines,profile].sort());
  }
});

test('a changed number in a short claim remains visible as an edit',()=>{
  assert.deepEqual(compare('Built 2 dashboards','Built 3 dashboards'),[
    {type:'edit',before:'Built 2 dashboards',after:'Built 3 dashboards',from:1,to:1,section:''}
  ]);
});

test('unrelated lines in the same position are separate and never fabricate a replacement',()=>{
  const a='Built a dashboard for finance.',b='Built a prototype for healthcare.';
  const changes=compare('Projects\n'+a,'Projects\n'+b);
  assert.deepEqual(changes.map(c=>c.type).sort(),['add','remove']);
  assert.equal(changes.find(c=>c.type==='remove').before,a);
  assert.equal(changes.find(c=>c.type==='add').after,b);
  assert.deepEqual(compare('Experience\nResearcher 2024','Experience\nAnalyst 2024').map(c=>c.type).sort(),['add','remove']);
});

test('duplicate lines are used once and prefer the right section and matching original form',()=>{
  const repeated='Reviewed the weekly dashboard.';
  const before=['Experience','- '+repeated,repeated,'Projects',repeated].join('\n');
  const after=['Experience',repeated,'Projects',repeated].join('\n');
  assert.deepEqual(compare(before,after),[
    {type:'remove',before:'- '+repeated,after:'',from:2,to:null,section:'Experience'}
  ]);
  assert.deepEqual(compare('SQL\nSQL','SQL\nSQL\nSQL'),[
    {type:'add',before:'',after:'SQL',from:null,to:3,section:''}
  ]);
  assert.deepEqual(compare('UX\nTesting\nSQL','SQL\nUX\nTesting\nSQL'),[
    {type:'add',before:'',after:'SQL',from:null,to:1,section:''}
  ]);
});

test('20k character inputs need no quadratic matrix or recursive traversal',()=>{
  const example='X\n'.repeat(9999);
  const changes=compare(example+'Y','Z\n'+example);
  assert.equal(changes.length,2);
  assert.deepEqual(changes.map(c=>c.type).sort(),['add','remove']);
  const long='校准'.repeat(9997);
  assert.equal(compare(long+'装置',long+'设备')[0].type,'edit');
});
