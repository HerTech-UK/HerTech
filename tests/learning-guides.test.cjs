'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const guides = require('../learning-guides.js');
const source = name => readFileSync(require.resolve('../' + name), 'utf8');

test('both career vocabularies have bilingual practice and evidence checks', () => {
  // These private lists use [canonical name, pattern, optional translated label].
  const skills = ['career-engine.js', 'agent-engine.js'].flatMap(file =>
    Array.from(source(file).matchAll(/^\s*\['([^']+)',\s*\//gm), row => row[1]));
  assert.ok(new Set(skills).size >= 180);
  for (const skill of skills) {
    const en = guides.get(skill), zh = guides.get(skill, 'zh');
    assert.ok(en && zh, skill);
    assert.ok(en.title && en.title === zh.title, skill);
    assert.equal(new URL(en.url).protocol, 'https:', skill);
    assert.equal(en.url, zh.url, skill);
    assert.deepEqual(en.minutes, zh.minutes);
    assert.equal(en.minutes.length, 3);
    assert.ok(en.minutes.every(n => Number.isInteger(n) && n > 0), skill);
    for (const step of ['learn', 'project', 'check']) {
      assert.match(en[step], /[A-Za-z]/, skill);
      assert.match(zh[step], /\p{Script=Han}/u, skill);
      assert.doesNotMatch(en[step], /\p{Script=Han}/u, skill);
    }
  }
});

test('tool-specific sources, locale fallback and independent task durations', () => {
  for (const [a, b] of [['SQL','NoSQL'], ['NLP','LLMs'], ['Java','JavaScript'], ['Figma','Sketch']]) {
    assert.notEqual(guides.get(a).url, guides.get(b).url);
  }
  const item = guides.get('  PyTHon ', 'zh-CN');
  assert.deepEqual(item, guides.get('Python', 'zh'));
  item.minutes[0] = 0;
  assert.ok(guides.get('Python').minutes[0] > 0);
  assert.deepEqual(guides.get('Python', 'fr'), guides.get('Python'));
  for (const value of ['toString', 'unknown', '', null, undefined, {}]) assert.equal(guides.get(value), null);
});

test('classic script exposes the same guide without network or DOM access', () => {
  const window = {};
  vm.runInNewContext(source('learning-guides.js'), {window});
  assert.equal(window.HTLearningGuides.get('ROS', 'zh').project, guides.get('ROS', 'zh').project);
});
