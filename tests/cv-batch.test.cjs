'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const slice=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to,html.indexOf(from)));
const code=[
  slice('async function tailorBatch()', 'async function loadReview('),
  slice('function queueCvText(', 'async function queueOpen(')
].join('\n');
const text=['Skills','Python, Machine Learning','Education','MSc Computer Science',
  'I work with a university group on practical software projects related to search quality and user feedback.',
  'Coursework covers a broad range of topics in computing including numerical methods and algorithm design.',
  'Our research group explores the practical challenges of using a search engine in clinical settings.',
  'Projects','Built a Python tool for search analysis.','Tested the report with an internal user group.'].join('\n');
const candidate='Projects\n'+text.split('Projects\n')[1]+'\n'+text.split('\nProjects')[0];
const job=i=>({id:String(i),role:'  ML engineer  ',company:'Example',ad:'Python, Machine Learning, NLP',cv_review_id:null});
function setup(responses){
  const list=responses.map((_,i)=>job(i));
  const jobs={list,batch:null,reviews:{}}, cv={text,history:[]};
  const sent=[],attached=[],notes=[];
  const scope={jobs,cv,lang:'en',me:{id:'alpha'},accountEpoch:1,render(){},tell:s=>notes.push(s),
    HTCareer:require('../career-engine.js'),HTCvScore:require('../cv-score.js'),
    savedJobs:()=>list,isPicked:()=>true,loadCvAllowance:async()=>{},CV_ERRORS:{},
    sb:{
      functions:{invoke:async(name,{body})=>{
        sent.push(body);
        const response=responses.shift();
        return {data:typeof response==='function'?response(scope):response};
      }},
      from:()=>({update(patch){this.patch=patch;return this;},
        eq(k,v){if(k==='id')this.id=v;return this;},is(){return this;},select(){return this;},
        async maybeSingle(){attached.push(this.patch.cv_review_id);return {data:{id:this.id}};}})
    }};
  scope.window=scope;
  vm.runInNewContext(code,scope);
  return {scope,jobs,cv,list,sent,attached,notes,run:scope.tailorBatch,queue:i=>scope.queueCvText(list[i])};
}
const ok={ok:true,id:'accepted',result:{rewritten_cv:candidate}};

test('batch holds server-rejected, degraded and unlinked CVs without attaching them to the queue',async()=>{
  const x=setup([{...ok,quality_hold:true,id:undefined},{...ok,id:'degraded',result:{rewritten_cv:text.replace('Education','Study')}},{...ok,id:null},ok]);
  await x.run();
  assert.deepEqual(x.attached,['accepted']);
  assert.equal(x.cv.history.length,1);
  assert.equal(x.sent[0].target,'ML engineer');
  assert.ok(x.sent.every(body=>body.qualityVersion===1));
  for(const i of [0,1,2])assert.equal(x.queue(i),text);
  assert.equal(x.queue(3),candidate);
  assert.match(x.notes[0],/original for 3/);
  assert.equal(x.jobs.batch,null);
});

test('restricted advert makes no model call and late results do not overwrite changed CVs',async()=>{
  const x=setup([s=>{s.cv.text+=' extra';return ok;},ok]);
  x.list[0].ad+=' Do not use AI to write your application.';
  x.list[1].role=' ';
  await x.run();
  assert.equal(x.sent.length,1);
  assert.equal(x.sent[0].target,'Example');
  assert.deepEqual(x.attached,[]);
  assert.equal(x.jobs.batch,null);
});

test('stale accounts, network failures and failed attachment never publish a draft',async()=>{
  const x=setup([s=>{s.accountEpoch++;s.jobs.batch=null;return ok;}]);
  await x.run();
  assert.deepEqual(x.attached,[]);
  assert.deepEqual(x.notes,[]);
  for(const fail of [()=>{throw Error('offline');},()=>({data:null,error:true})]){
    const y=setup([ok]);
    const db=y.scope.sb.from();
    db.maybeSingle=fail;
    y.scope.sb.from=()=>db;
    await y.run();
    assert.equal(y.queue(0),text);
    assert.equal(y.cv.history.length,0);
    assert.equal(y.jobs.batch,null);
  }
});
