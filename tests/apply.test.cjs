'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {contacts,address,advertLink,shortResponse,packetText}=require('../apply.js');
const dexory='https://job-boards.eu.greenhouse.io/dexory/jobs/5041632101';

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

test('contact suggestions recognise public profile links in the header, not job links or private URLs',()=>{
  const header='Casey Example\ncasey@example.test | +44 7700 900123\n';
  const base={firstName:'Casey',lastName:'Example',email:'casey@example.test',phone:'+44 7700 900123'};
  const linkedin='https://uk.linkedin.com/in/casey-example/';
  const website='https://portfolio.example.test/casey';
  assert.deepEqual(contacts(header+linkedin+' | Portfolio: '+website),{...base,linkedin,website});
  assert.deepEqual(contacts(header+'GitHub: https://github.com/casey-example'),
    {...base,website:'https://github.com/casey-example'});
  for(const line of [
    website,'Project: '+dexory,linkedin+'?token=private','https://linkedin.com.example.test/in/casey',
    'Website: http://portfolio.example.test','Website: https://private.internal/casey',
    'Website: '+website+'?session=private','Portfolio: https://user:secret@example.test',
    'Portfolio: https://hertech.uk/','2\n3\n4\n5\n6\n'+linkedin+' | Website: '+website
  ])assert.deepEqual(contacts(header+line),base,line);
});

test('Dexory EU response is vacancy-specific and never inferred from the interview or draft',()=>{
  const copy='Casey Example\nBuilt a motor controller.';
  const d={url:dexory+'?gh_src=test#app',copy,answer:'PRIVATE_DRAFT',answers:['PRIVATE_INTERVIEW']};
  assert.equal(advertLink('Apply via '+d.url),d.url);
  assert.equal(shortResponse(d),true);
  for(const input of [undefined,'','  ','I built [something].','word '.repeat(151)]){
    assert.equal(packetText(d,input),'');
  }
  const answer='word '.repeat(149)+'end';
  assert.equal(packetText(d,'  '+answer+'\n'),copy+'\n\nAPPLICATION RESPONSE\n'+answer);
  assert.equal(d.copy,copy);
  for(const url of [dexory+'9',dexory.replace('dexory','fictitious'),dexory.replace('.eu.','.')]){
    assert.equal(shortResponse({url}),false);
    assert.equal(packetText({...d,url},answer),copy);
  }
  assert.equal(shortResponse({advert:'Describe a physical system you made work using software in 150 words.'}),true);
  assert.equal(shortResponse({advert:'Introduce yourself in 150 words.'}),false);
});
