'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {get,suggest} = require('../opportunity-guides.js');
const source = file => readFileSync(require.resolve('../'+file+'.js'),'utf8');
const ids = options => suggest(options).map(x=>x.id);
const kinds = new Set(['competition','open','volunteer','portfolio','research','community','certificate']);

test('specific skills, specialist roles and job adverts guide the shortlist',()=>{
  assert.deepEqual(ids({role:'Staff Machine Learning Engineer - Search',skill:'Python'}).slice(0,2),['beir','spaces']);
  assert.equal(ids({role:'Software Engineer',skill:'NLP'})[0],'beir');
  assert.equal(ids({role:'Robotics Engineer',advert:'Python and C++'})[0],'nav2');
  assert.ok(ids({skill:'ROS 2'}).includes('student-robotics'));
  assert.ok(ids({advert:'英国电子工程师，设计 PCB 并编写固件'}).includes('kicad'));
  for(const [role,id] of [['Frontend Developer','frontend'],['后端开发','django'],['Data Analyst','uk-data'],
    ['UX Designer','osdesign'],['Product Manager','stories'],['Game Developer','jam'],['QA Engineer','wpt'],
    ['云平台工程师','k8s'],['安全运营','ncsc'],['Machine Learning Engineer','kaggle']]){
    assert.ok(ids({role}).includes(id),role);
  }
});

test('all career roles and skill names yield 3–5 distinct routes with recoverable bilingual content',()=>{
  const skills=['career-engine','agent-engine'].flatMap(file=>
    Array.from(source(file).matchAll(/^\s*\['([^']+)',\s*\//gm),m=>m[1]));
  const roles=Array.from(source('agent-engine').matchAll(/path\('[^']+','([^']+)'/g),m=>m[1]);
  assert.ok(skills.length>=180 && roles.length>=30);
  const checked=new Set();
  for(const query of [{},...skills.map(skill=>({skill})),...roles.map(role=>({role}))]){
    const entries=suggest(query);
    assert.ok(entries.length>=3 && entries.length<=5,JSON.stringify(query));
    for(const field of ['id','kind','url']){
      assert.equal(new Set(entries.map(x=>x[field])).size,entries.length,field);
    }
    const zh=suggest({...query,lang:'zh'});
    entries.forEach((item,index)=>{
      const {id,kind,title,url,minutes}=item;
      assert.deepEqual(item,get(id,'en'));
      assert.deepEqual(zh[index],get(id,'zh-CN'));
      assert.equal(zh[index].url,url);
      if(checked.has(id))return;
      checked.add(id);
      assert.match(id,/^[a-zA-Z0-9_-]{1,60}$/);
      assert.ok(kinds.has(kind)&&title.trim());
      assert.ok(Number.isInteger(minutes)&&minutes>0);
      assert.equal(new URL(url).protocol,'https:');
      assert.equal(new URL(url).search,'');
      for(const field of ['why','task','proof']){
        assert.match(item[field],/[a-zA-Z]/);
        assert.match(zh[index][field],/\p{Script=Han}/u);
      }
    });
  }
  assert.ok(checked.size>=30);
});

test('untrusted input never enters content or links and saved IDs cannot address arbitrary objects',()=>{
  const text='PrivateMarker https://untrusted.invalid/?secret=private <img src=x>';
  const items=suggest({role:text,advert:text,skill:text});
  assert.doesNotMatch(JSON.stringify(items),/PrivateMarker|untrusted\.invalid|secret=|<img/);
  for(const value of ['__proto__','constructor','toString','kaggle?secret','',undefined,null,{},['beir'],23]){
    assert.equal(get(value,'zh'),null);
  }
  const saved=get('beir','en');
  saved.url=text;
  assert.notEqual(get('beir').url,text);
  assert.deepEqual(suggest(null),suggest({}));
});

test('classic browser script works offline with no DOM or fetch',()=>{
  const window={};
  vm.runInNewContext(source('opportunity-guides'),{window});
  const api=window.HTOpportunities;
  assert.equal(api.suggest({role:'网络安全工程师'})[0].id,'ncsc');
  assert.equal(api.get('nav2','zh').task,get('nav2','zh').task);
});
