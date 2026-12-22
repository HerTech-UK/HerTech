'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {contacts,address,advertLink}=require('../apply.js');

test('only a single, supported vacancy can be taken from the advert',()=>{
  const role='https://job-boards.greenhouse.io/workshop/jobs/123';
  assert.equal(advertLink('Link ('+role+'). See https://example.test/benefits'),role);
  assert.equal(advertLink('招聘网址为 '+role+'。'),role);
  assert.equal(advertLink(role+'\n'+role+'4'),'');
  assert.equal(advertLink('https://job-boards.greenhouse.io/workshop'),'');
  assert.equal(advertLink('https://jobs.lever.co.example.test/company/job'),'');
  for(const value of ['data:text/plain,example','http://example.test','https://user:pwd@example.test',
    'https://example.test:3000/job','https://hertech.uk/#jobs','https://127.0.0.1/','https://localhost']){
    assert.equal(address(value),'');
  }
});
test('contact suggestions only use the CV header and leave uncertain names blank',()=>{
  const c=contacts('Casey (Sam) O’Neil\nLondon · c@example.test | +44 7700 900123\nWork history');
  assert.deepEqual(c,{firstName:'Casey',lastName:'O’Neil',phone:'+44 7700 900123',email:'c@example.test'});
  assert.deepEqual(contacts('Creative Robotics\nTechnical skills\nPython'),{});
  assert.deepEqual(contacts('Casey Lee Brown\nEngineer\n2\n3\n4\n5\n6\nreference@example.test'),{});
});
