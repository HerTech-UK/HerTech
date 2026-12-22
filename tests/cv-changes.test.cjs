'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {panel,highlight}=require('../cv-changes.js');
const rubric=require('../cv-score.js');
const role='Robotics Manufacturing Software Engineer';
const advert='Build reliable REST APIs for industrial automation. Python experience essential.';
const base='Profile\nRobotics graduate interested in machine vision.\nProjects\nBuilt a Python script to compare alignment readings on 12 stations.\nSkills\nPython, REST APIs';
const props={surface:'studio',role,advert,base,text:base};
const trial=base.replace('interested in','focused on');

test('unchanged edits do not create a comparison or suggest an improvement',()=>{
  assert.equal(panel({...props,text:base.replace(/\n/g,'  \r\n')}),'');
  const same=panel({...props,text:trial,input:trial,candidate:trial,held:true});
  assert.match(same,/data-diff-unchanged/);
  assert.doesNotMatch(same,/data-diff-row|data-diff-score|Draft updated/);
});

test('a real wording change can tie, with the same rubric as the editor',()=>{
  const html=panel({...props,text:trial,source:'auto',lang:'zh'});
  const {before,after}=rubric.compare({text:base,draft:trial,role,advert,lang:'zh'});
  assert.equal(before.total,after.total);
  assert.ok(html.includes(before.total+' → '+after.total));
  assert.match(html,/持平/);
  assert.match(html,/两版都提到/);
  assert.match(html,/data-diff-row="edit"/);
  assert.match(html,/<mark>focused/);
  assert.match(html,/data-diff-why/);
});

test('held score drops are visible and are never applied by this panel',()=>{
  const candidate='Profile\nRobotics graduate interested in machine vision.';
  const {before,after}=rubric.compare({text:base,draft:candidate,role,advert});
  assert.ok(before.total>after.total);
  const html=panel({...props,held:true,candidate});
  assert.match(html,/Suggestion not applied/);
  assert.ok(html.includes(before.total+' → '+after.total));
  assert.match(html,/data-trend="-1"/);
  assert.match(html,/data-diff-row="remove"/);
});

test('separate drafts keep the feedback on the right source and section',()=>{
  const feedback='Unclear scale <script> & scope';
  const input=base.replace('12 stations','14 stations');
  const text=input.replace('14 stations','17 stations');
  const result={fixes:[{section:'Projects',problem:feedback},{section:'Education',problem:'irrelevant feedback'}]};
  const html=panel({...props,surface:'cv',input,text,source:'chosen',result});
  const [sent,original]=html.split('<div data-diff-view="original" hidden>');
  assert.match(sent,/data-diff-select="original"/);
  assert.match(sent,/Before this rewrite/);
  assert.match(sent,/Unclear scale &lt;script&gt; &amp; scope/);
  assert.match(sent,/did not contain “17”/);
  assert.match(sent,/<mark>14/);
  assert.match(original,/<mark>12/);
  assert.doesNotMatch(original,/Unclear scale/);
  assert.doesNotMatch(html,/irrelevant feedback|<script>/);
});

test('markup is always escaped in both changed and unchanged runs',()=>{
  const [before,after]=highlight('<a>我的项目 42 A&B','<a>我的新项目 43 A&B');
  assert.match(before,/&lt;a&gt;/);
  assert.match(after,/<mark>新<\/mark>/);
  assert.match(after,/A&amp;B/);
  const bad=panel({...props,text:base+'\n<img src=x onerror="fail()">',source:'"><img>'});
  assert.doesNotMatch(bad,/<img/);
  assert.match(bad,/&lt;img/);
});

test('very fragmented CVs display a bounded preview with both full texts',()=>{
  const text=base+'\n'+Array.from({length:100},(_,i)=>'Extra row '+i).join('\n')+'\n<final>';
  const html=panel({...props,text});
  assert.equal(html.match(/data-diff-row=/g).length,3);
  assert.match(html,/Compare full texts/);
  assert.match(html,/&lt;final&gt;/);
});
