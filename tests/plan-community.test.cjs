'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {rank}=require('../plan-community.js');
const today='2027-01-10';
const resource=(id,title,other={})=>({id,title,status:'approved',category:'Learning',...other});
const event=(id,name,ends=today)=>({id,name,ends,city:'Leeds'});

test('prioritises the selected skill, the target field and then advertised skills',()=>{
  const request={role:'Staff Machine Learning Engineer',skill:'Python',advert:'Deploy to AWS. Private project description.',lang:'zh'};
  const catalogue={
    today,resources:[resource('python','Python tutorial',{author_id:'private-author'}),
      resource('cloud','AWS starter'),resource('c','What is a neural network?'),resource('f','UX design')],
    events:[event('expo','AI & Big Data Expo'),event('jobs','General careers fair')],
    groups:[{event_id:'expo',title:'private title',body:'private details',author_id:'private member'}]
  };
  const saved=structuredClone(catalogue);
  const list=rank(request,catalogue);
  assert.equal(list.length,3);
  assert.deepEqual(list.map(x=>x.url),['#r-python','#uk-events?event=expo','#r-c']);
  assert.equal(list[0].meta,'学习');
  assert.match(list[0].reason,/练习重点.*Python/);
  assert.match(list[1].meta,/2027-01-10 · Leeds · 查看组队/);
  assert.doesNotMatch(JSON.stringify(list),/private/i);
  assert.deepEqual(saved,catalogue);
  assert.deepEqual(rank({advert:request.advert},catalogue).map(x=>x.url),['#r-cloud']);
});

test('only approved resources and valid current or future events have links',()=>{
  const rows=rank({skill:'SQL'},{
    today,resources:[resource('ok','Relational databases',{description:'Join tables with SQL.'}),
      resource('ok','SQL again'),resource('no','SQL query',{status:'pending'}),
      resource('drop','SQL review',{status:'rejected'}),resource('id#evil','SQL'),resource('other','NoSQL')],
    events:[event('expired','SQL','2027-01-09'),event('bad-date','SQL','2027-02-30'),
      event('after','SQL course','2027-01-20'),event('today','SQL intro'),event('evil&more','SQL')]
  });
  assert.deepEqual(rows.map(x=>x.url),['#uk-events?event=today','#uk-events?event=after','#r-ok']);
  assert.match(rows[0].meta,/Start a group/);
  assert.deepEqual(rank({skill:'SQL'},{events:[event('bad','SQL')]}),[]);
  assert.deepEqual(rank({role:'Graduate'},{today,events:[event('general','Graduate jobs')]}),[]);
});

test('matches bilingual fields, literal tools and CV improvement topics without substring matches',()=>{
  const resources=[resource('cpp','C++ for beginners'),resource('ts','JavaScript'),
    resource('designer','UX workshop'),resource('cv','CV clinic'),resource('robot','ROS 2 for beginners')];
  const first=request=>rank(request,{resources}).map(x=>x.url);
  assert.deepEqual(first({skill:'C++'}),['#r-cpp']);
  assert.deepEqual(first({skill:'Java'}),[]);
  assert.deepEqual(first({skill:'@opening'}),['#r-cv']);
  assert.deepEqual(first({role:'用户体验设计师'}),['#r-designer']);
  assert.deepEqual(first({role:'Robotics engineer'}),['#r-robot']);
});

test('browser wrapper follows current route data and does not read member contents or use the network',()=>{
  const source=fs.readFileSync(require.resolve('../plan-community.js'),'utf8');
  const sandbox=vm.createContext({location:{protocol:'https:'},fetch(){throw Error('no network');},
    HTDirections:require('../agent-engine.js'),HTLearningGuides:require('../learning-guides.js')});
  vm.runInContext(source,sandbox);
  const suggest=()=>sandbox.HTPlanCommunity.suggest({skill:'SQL'});
  assert.equal(suggest().length,0);
  vm.runInContext("const db={loaded:false,failed:false,resources:[],groups:[],events:[]};const allEvents=()=>db.events;function ukDate(){return '2027-01-10'}",sandbox);
  const db=vm.runInContext('db',sandbox);
  db.resources.push(resource('abc','SQL practice'));
  db.groups.push({event_id:'tech-day',get body(){throw Error('private content');}});
  db.events.push(event('tech-day','SQL workshop'));
  assert.equal(suggest().length,0);
  db.loaded=true;
  assert.equal(suggest().length,2);
  assert.match(suggest()[0].meta,/View groups/);
  db.failed=true;
  assert.equal(suggest().length,1);
  assert.doesNotMatch(suggest()[0].meta,/group/);
  sandbox.location.protocol='file:';
  assert.equal(suggest().length,0);
});
