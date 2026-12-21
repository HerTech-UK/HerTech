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
