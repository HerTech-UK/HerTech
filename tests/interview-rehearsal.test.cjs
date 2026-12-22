'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vi=require('../interview-review.js');
test('post-interview review highlights the candidate’s actual words and suggests missing evidence',()=>{
  const q='Tell me about an unexpected fault.';
  const first=vi.review({question:q,answer:'We had a difficult deadline.'});
  assert.equal(first.checks.filter(c=>c.quote).length,0);
  assert.match(first.tip,/you made/);
  const a='I tested the sensor because the readings drifted. I found that a loose wire was the cause.';
  const next=vi.review({question:q,answer:a});
  for(const c of next.checks)assert(c.quote&&a.includes(c.quote));
  const hypothetical=vi.review({question:'What would you do?',answer:'I would clarify the risks.'});
  assert.equal(hypothetical.checks[0].label,'First step');
  assert.match(vi.review({question:'What draws you to this role?',answer:''}).tip,/responsibility/);
});
test('targeted plans keep the feedback, missing cues and interview priorities available in both languages',()=>{
  const turn={question:'Tell me about your project.',answer:'I built the interface.',feedback:'Explain the trade-off and show the impact.'};
  for(const lang of ['en','zh']){
    const list=vi.targets(turn,'Practise stakeholder communication.',lang);
    assert.deepEqual(list.map(g=>g.key),['reason','outcome','teamwork']);
    for(const g of list){
      assert.equal(g.minutes.length,3);
      assert(g.minutes.every(n=>n>0));
      assert(g.learn&&g.project&&g.check);
      assert.equal(new URL(g.url).host,'nationalcareers.service.gov.uk');
    }
  }
  assert.equal(vi.marker('reason',turn),'');
  assert.equal(vi.marker('reason',{answer:'We met on Tuesday. I chose this design because it worked offline.'}),'I chose this design because it worked offline.');
  assert.equal(vi.targets({...turn,feedback:'Good explanation of the decision. Show what impact it had.'})[0].key,'outcome');
  assert.equal(vi.targets({...turn,feedback:'Explain why this role appeals to you.'})[0].key,'motivation');
});
test('technical practice uses the named topic, never the whole job or answer as a guide lookup',()=>{
  global.HTCareer=require('../career-engine.js');
  const requests=[];
  global.HTLearningGuides={get(skill,lang){requests.push([skill,lang]);return skill==='SQL'?{
    title:'SQL reference',minutes:[10,15,5],url:'https://example.org/sql',learn:'Read',project:'Try',check:'Check'
  }:null;}};
  try{
    const turn={question:'How did you use SQL?',answer:'Private example.',feedback:'Give a concrete example.'};
    assert.equal(vi.targets(turn,'','zh')[0].title,'SQL reference');
    assert(requests.every(([skill,lang])=>skill==='SQL'&&lang==='zh'));
    assert.equal(vi.marker('skill:SQL',turn),'');
    assert.equal(vi.marker('skill:SQL',{answer:'I used SQL for this.'}),'I used SQL for this.');
  }finally{delete global.HTLearningGuides;delete global.HTCareer;}
});
test('real learning guides keep technical exercise time and speaking instructions separate',()=>{
  global.HTDirections=require('../agent-engine.js');
  global.HTLearningGuides=require('../learning-guides.js');
  const turn={question:'How would you validate a PyTorch model?',answer:'I would compare two models.'};
  try{
    for(const lang of ['zh','en']){
      const g=vi.targets(turn,'',lang).find(v=>v.key==='skill:PyTorch');
      assert(g);
      const source=global.HTLearningGuides.get('PyTorch',lang);
      assert.equal(g.project,source.project);
      assert.equal(g.url,source.url);
      assert.equal(g.learn,source.learn);
      assert.equal(g.check,source.check);
      assert.deepEqual(g.minutes,source.minutes);
      assert.match(g.answerTip,/PyTorch/);
      assert.notEqual(g.answerTip,g.check);
    }
    assert.equal(vi.marker('skill:PyTorch',{answer:'I tested a PyTorch model.'}),'I tested a PyTorch model.');
    assert.equal(vi.marker('skill:Go',{answer:'I would go with this one.'}),'');
    assert.equal(vi.marker('skill:Go',{answer:'I used Go for a service.'}),'I used Go for a service.');
    assert.equal(vi.marker('skill:Go',{answer:'I used Golang for this.'}),'I used Golang for this.');
    assert.equal(vi.marker('skill:Excel',{answer:'I used Excel in a test.'}),'I used Excel in a test.');
    assert.equal(vi.marker('skill:Accessibility',{answer:'I tested WCAG 2.2 compliance.'}),'I tested WCAG 2.2 compliance.');
    delete global.HTLearningGuides;
    assert.equal(new URL(vi.guide('skill:PyTorch').url).host,'nationalcareers.service.gov.uk');
  }finally{delete global.HTLearningGuides;delete global.HTDirections;}
});
