'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {get, specialise} = require('../learning-guides.js');
const {schedule, items} = require('../plan-engine.js');

const role = 'Robotics Manufacturing Software Engineer';
const advert = 'Design scalable, maintainable systems spanning services, databases, queues and APIs, with reliable operation as manufacturing capacity grows.';

test('a manufacturing API gap selects a testable work sample and keeps the CV evidence category', () => {
  const [focus] = items({text:'Technical skills\nAPIs', role, advert});
  assert.equal(focus.key,'APIs');
  assert.equal(focus.kind,'show');
  const key = specialise(focus.key,role,advert);
  assert.equal(key,'APIs / Manufacturing');
  assert.equal(specialise('APIs','工程师','制造产线的接口重试'),key);
  assert.equal(specialise('APIs','',advert),key);
  const entry = get(key,'zh-CN');
  assert.match(entry.brief,/工单/);
  assert.match(entry.project,/本地.*数据库.*超时.*队列/);
  assert.match(entry.check,/重复写入.*冲突.*响应/);
  assert.match(entry.question,/retry/);
  assert.deepEqual([15,30,60].map(pace=>schedule(entry.minutes,pace)[2].end),[16,8,4]);
});

test('generic API projects, reliability requirements and prior specialisations stay distinct', () => {
  const reliable = specialise('APIs','Platform engineer','Maintain a queue with retries');
  assert.equal(reliable,'APIs / Reliability');
  assert.equal(specialise('APIs','','设计高可用服务并处理超时'),reliable);
  assert.equal(specialise('APIs','Software engineer','Use the factory pattern in production.'),'APIs');
  assert.equal(specialise('SQL','Data engineer','Azure Data Factory'),'SQL');
  assert.match(get('APIs').project,/cursor/);
  assert.doesNotMatch(get('APIs','zh').project,/虚构职位/);
  assert.equal(specialise('Python',role,advert),'Python / Robotics');
  assert.equal(specialise('Python','Engineer','ROS and robotics'),'Python');
  assert.equal(specialise('Machine learning','Analyst','评测搜索排序'),'Machine learning / Search');
  assert.equal(specialise('Machine learning','Engineer','classification'),'Machine learning');
  for (const other of ['@evidence','NoSQL','HTML','toString','Python / Robotics']) {
    assert.equal(specialise(other,role,advert),other);
  }
});

test('saved variants reopen by public key, retain their reference and return independent bilingual briefs', () => {
  for (const skill of ['APIs','Node.js','Backend development','FastAPI','SQL','MySQL','PostgreSQL',
    'Microservices','Solution architecture','Site reliability','Observability']) {
    const key = specialise(skill,role+' PRIVATE_ROLE',advert+' PRIVATE_ADVERT');
    assert.equal(key,skill+' / Manufacturing');
    assert.match(key,/^[a-z0-9.][a-z0-9 .+#/-]{0,63}$/i);
    assert.equal(specialise(key,role,advert),key);
    const en = get(key), zh = get(key,'zh');
    assert.equal(en.url,get(skill).url);
    assert.equal(en.url,zh.url);
    assert.deepEqual(en.minutes,zh.minutes);
    assert.equal(zh.headings.length,3);
    assert.equal(en.headings.length,3);
    assert.doesNotMatch(JSON.stringify(en),/PRIVATE_|\p{Script=Han}/u);
    for (const line of [zh.brief,zh.deliverable,...zh.headings,zh.learn,zh.project,zh.check])
      assert.match(line,/\p{Script=Han}/u);
    en.headings.pop();
    en.minutes[0] = 0;
    assert.equal(get(key).headings.length,3);
    assert.ok(get(key).minutes[0] > 0);
  }
});
