'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {assess, refocus, difference} = require('../cv-agent.js');

const job = {role:'Backend Engineer', advert:'Required skills:\nREST APIs\nPython\nPreferred:\nSQL\nDocker'};
const profile = [
  'Taylor Lin', 'Education', 'BEng, Signal Institute',
  'Current studies in electronic engineering and control theory.',
  'Coursework in circuit design, control systems, electronics and manufacturing processes.',
  'Final project in mobile robotics for precision manufacturing.',
  'Skills', 'Python, REST APIs'
];
const action = 'Connected the inspection REST API to the production dashboard.';
const use = 'Workshop supervisors use the dashboard to check alignment.';
const project = ['Projects','Inspection dashboard','- '+action,'- '+use,'- Wrote a Python script to validate sensor readings.'];
const text = [...profile,...project].join('\n');

test('a project can substantiate an API mention without supplying another skill from the advert',()=>{
  const api = cv => assess({...job,text:cv}).rows.find(r=>r.key==='APIs');
  const listed = api(profile.join('\n'));
  assert.equal(listed.kind,'listed');
  assert.match(listed.question,/API/);
  const shown = api(text);
  assert.equal(shown.kind,'shown');
  assert.equal(shown.line,action);
  assert.equal(shown.related,use);
  const sql = assess({...job,text}).rows.find(r=>r.key==='SQL');
  assert.equal(sql.kind,'missing');
  assert.equal(sql.line,'');
});

test('requirements inherit their section headings, never a job title alone',()=>{
  const {rows} = assess({...job,text});
  assert.deepEqual(Object.fromEntries(rows.map(r=>[r.key,r.level])),
    {Python:'must',APIs:'must',SQL:'bonus',Docker:'bonus'});
  const role = 'Python Engineer';
  assert.deepEqual(assess({text,role,advert:role}).rows,[]);
});

test('refocus moves a complete project only when it improves the opening',()=>{
  const result = refocus({...job,text});
  assert.equal(result.section,'Projects');
  assert.ok(result.total>result.before);
  assert.deepEqual(result.draft.split('\n').filter(Boolean),[profile[0],...project,...profile.slice(1)]);
  assert.equal(refocus({...job,text:result.draft}),null);
  const alreadyStrong = ['Taylor Lin','Experience',action,use,...project].join('\n');
  assert.equal(refocus({...job,text:alreadyStrong}),null);
});

test('change previews ignore contacts and formatting-only changes',()=>{
  const draft = ['Email taylor.lin@example.invalid','Call +44 (0) 7700 900000',
    'Portfolio https://example.invalid/profile','- '+action,use].join('\r\n');
  assert.deepEqual(difference(action,draft),[use]);
});
