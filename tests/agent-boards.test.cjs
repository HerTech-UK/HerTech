'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.resolve(__dirname,'../agent-boards.js'),'utf8');
const api='https://boards-api.greenhouse.io/v1/boards/';
const link=(board,id)=>'https://job-boards.greenhouse.io/'+board+'/jobs/'+id;
const advert=(id,title='Data Analyst',city='London, UK',extra={})=>({
  title,id,internal_job_id:id+10,absolute_url:link('deliveroo',id),location:{name:city},
  first_published:'2025-07-10T23:30:00Z',updated_at:'2025-07-30T10:35:00Z',...extra
});
const body='&lt;div&gt;Test &amp;amp; report &amp;#163;20.&lt;/div&gt;&lt;p&gt;Use SQL for decisions.&lt;/p&gt;';
function fake(boards={},details={},failFetch){
  const calls=[];
  const context={AbortController,DOMException,URL,setTimeout,clearTimeout};
  const window=context.window={fetch:async(url,opts)=>{
    calls.push({url,opts});
    if(failFetch)return failFetch(url,opts);
    const [board,action,key]=url.slice(api.length).split('/');
    if(action!=='jobs')throw Error('Unexpected path');
    if(!key)return boards[board] instanceof Response ? boards[board] : Response.json({jobs:boards[board]||[]});
    if(details[key] instanceof Response)return details[key];
    const entry=boards[board]?.find(j=>j.id===Number(key));
    return Response.json({...entry,content:body,...details[key]});
  }};
  vm.runInNewContext(source,context);
  return {calls,search:window.HTBoards.search};
}

test('search transmits only board tokens and selected post IDs, and never the user profile',async()=>{
  const {employers}=require('../agent-boards.js');
  assert.equal(employers.length,8);
  const {search,calls}=fake({deliveroo:[advert(777)]});
  const data=await search({keywords:'Graduate Data Analyst',location:'London',level:'junior',
    cv:'My private CV',work:'visa',profileId:'private'});
  assert.equal(data.partial,false);
  assert.ok(Number.isFinite(Date.parse(data.checkedAt)));
  assert.equal(data.jobs.length,1);
  const role=data.jobs[0];
  assert.deepEqual({...role},{source:'greenhouse',id:777,title:'Data Analyst',company:'Deliveroo',location:'London, UK',
    url:link('deliveroo',777),ad:'Test & report £20.\nUse SQL for decisions.',level:'unknown',
    posted:'2025-07-11',expires:'',truncated:false});
  assert.equal(calls.length,9);
  for(const {url,opts} of calls){
    assert.match(url,/^https:\/\/boards-api\.greenhouse\.io\/v1\/boards\/[a-z0-9]+\/jobs(\/777)?$/);
    assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
    assert.equal(opts.body,undefined);assert.equal(opts.headers,undefined);
  }
});

test('selection is based on UK location and actual job titles, with unknown levels after early careers',async()=>{
  const jobs=[
    advert(1),advert(2,'Macro Data Analyst Internship'),advert(3,'Senior Data Analyst'),
    advert(4,'Graduate Data Centre Engineer'),advert(5,'Data Analyst','London, Ontario, Canada'),
    advert(6,'Data Analyst','Cambridge, MA'),advert(7,'Data Analyst','Manchester, United Kingdom'),
    advert(8,'Data Analyst','Remote - EMEA'),advert(9,'Data Analyst','New South Wales, Australia'),
    advert(10,'Staff Data Analyst'),advert(11,'Data Analyst','UK Remote'),
    advert(12,'Lead Data Analyst'),advert(13,'Data Analyst','United States'),
    advert(14,'Data Analyst','London, England; Amsterdam, Netherlands')
  ];
  const {search}=fake({deliveroo:jobs});
  const ids=async(location,level='graduate')=>Array.from((await search({keywords:'Data Analyst',location,level})).jobs,j=>j.id);
  assert.deepEqual(await ids('London'),[2,1,14]);
  assert.deepEqual(await ids('United Kingdom'),[2,1,7,11,14]);
  assert.deepEqual(await ids('Manchester'),[7]);
  assert.deepEqual(await ids('Remote'),[11]);
  assert.deepEqual(await ids('London','experienced'),[3,10,12,1,2,14]);
  assert.deepEqual(await ids('Cambridge'),[]);
});

test('related titles cover engineering, design, ML and robotics without treating generic jobs as matches',async()=>{
  const {search}=fake({deliveroo:[
    advert(1,'Graduate Product Designer 2027 (London)'),
    advert(2,'Software Engineering Summer Internship 2027'),
    advert(3,'Robotics Manufacturing Software Engineer','Wallingford'),
    advert(4,'Graduate Deep Learning Researcher'),advert(5,'Front End Software Engineer'),
    advert(6,'Cybersecurity Engineer'),advert(7,'Data Engineer'),advert(8,'Infrastructure and MLOps Engineer'),
    advert(9,'Technical Product Owner'),advert(10,'Data Centre Engineer'),
    advert(11,'Software Engineer, User Data'),advert(12,'Product Marketing Manager'),
    advert(13,'Graduate ML Engineer')
  ]});
  for(const [keywords,id] of [['Graduate UX Designer',1],['Junior Software Engineer',2],['Robotics Engineer',3],
    ['Machine Learning Engineer',13],['AI Research Scientist',4],['Frontend Developer',5],['Cyber Security Analyst',6],
    ['Data Engineer',7],['Cloud Engineer',8],['Product Manager',9]]){
    const data=await search({keywords});
    assert.ok(data.jobs.some(row=>row.id===id),keywords);
    if(keywords==='Data Engineer')assert.deepEqual(Array.from(data.jobs,row=>row.id),[7]);
    if(keywords==='Product Manager')assert.deepEqual(Array.from(data.jobs,row=>row.id),[9]);
    if(keywords==='Machine Learning Engineer')assert.deepEqual(Array.from(data.jobs,row=>row.id),[13]);
  }
});

test('exact platform, research and product requests remain distinct from broadly related roles',async()=>{
  const postings=[
    'Software Engineer II - Android','Software Engineer - iOS','Mobile Engineer',
    'Technical Product Manager','Product Manager, Finance Engineering',
    'Machine Learning Engineer','Machine Learning Research Engineer',
    'Research Scientist - Machine Learning','LLM Researcher','Data Scientist','Software Engineer, Backend',
    'Software Engineer (Full-Stack)','User Researcher','Graduate Product Designer 2027',
    'Java Software Developer','C++ Software Engineer','Software Engineering Manager'
  ];
  const {search}=fake({deliveroo:postings.map((t,i)=>advert(i+1,t))});
  const matches=async(keywords,ids,forbidden=[])=>{
    const result=await search({keywords});
    const actual=Array.from(result.jobs,j=>j.id);
    for(const id of ids)assert.ok(actual.includes(id),keywords+' should include '+postings[id-1]);
    for(const id of forbidden)assert.ok(!actual.includes(id),keywords+' should exclude '+postings[id-1]);
    assert.equal(result.alternatives.length,0);
  };
  await matches('iOS Developer',[2],[1,3,4,5,6]);
  await matches('Android Engineer',[1],[2,3]);
  await matches('Mobile Developer',[1,2,3],[4,5,11]);
  await matches('AI Research Scientist',[8,9],[6,7,10]);
  await matches('AI Research Engineer',[7],[6,8,9,10]);
  await matches('Software Engineer',[1,2,11],[4,5,17]);
  await matches('Back End Engineer',[11],[1,2,12]);
  await matches('Full Stack Developer',[12],[1,2,11]);
  await matches('UX Researcher',[13],[8,9,14]);
  await matches('User Experience Designer',[14],[13]);
  await matches('C++ Software Developer',[16],[1,2,15]);
  await matches('Technical Product Manager',[4],[5]);
});

test('technical roles span hardware, embedded, test, writing, support, games and custom titles',async()=>{
  const postings=[
    'Hardware Development Engineer','Firmware Engineer','Board Test Engineer','Hardware Test Engineer',
    'Software Engineer in Test','Game Designer','Gameplay Programmer','Creative Developer',
    'Technical Author','Solutions Engineer','IT Operations Engineer - Application Support',
    'Sales Development Representative','Technical Programme Manager','ASIC Physical Design Engineer',
    'Quantitative Researcher','Aircraft Simulation Specialist','Technical Recruiter','Account Manager',
    'Game QA Tester','Game Artist'
  ];
  const {search}=fake({deliveroo:postings.map((t,i)=>advert(i+1,t))});
  for(const [keywords,ids] of [
    ['Hardware Engineer',[1]],['Embedded Systems Engineer',[2]],['Quality Assurance Engineer',[5,19]],
    ['Game Designer',[6]],['Game Developer',[7]],['Creative Technologist',[8]],['Technical Writer',[9]],
    ['Pre-sales Engineer',[10]],['Technical Support Engineer',[11]],['Technical Program Manager',[13]],
    ['ASIC Engineer',[14]],['Quant Researcher',[15]],['Aircraft Simulation Specialist',[16]]
  ]){
    const result=await search({keywords});
    assert.deepEqual(Array.from(result.jobs,j=>j.id).sort((a,b)=>a-b),ids,keywords);
  }
  const broad=await search({keywords:'Tech jobs'});
  assert.ok(broad.jobs.length>=4);
  assert.ok(!broad.jobs.some(j=>[12,16,17,18].includes(j.id)));
});

test('unavailable roles offer up to six nearby titles from current eligible listings, without extra traffic',async()=>{
  const postings=[
    advert(1,'Senior Data Engineer'),advert(2,'Data Scientist','Bristol'),
    advert(3,'Data Scientist'),advert(4,'Data Scientist'),advert(5,'Data Centre Engineer'),
    advert(6,'Data Analyst','London',{application_deadline:'2000-01-01'}),
    advert(7,'Data Analyst','London',{absolute_url:'https://example.org'}),
    advert(8,'Marketing Analyst'),advert(9,'AI Engineer'),advert(10,'Data Engineer'),
    advert(11,'Data Infrastructure Engineer'),advert(12,'Data Platform Engineer'),
    advert(13,'Data Pipeline Engineer'),advert(14,'Product Data Scientist'),
    advert(15,'Software Engineer - User Data Team'),advert(16,'Software Engineer - Android'),
    advert(17,'Data Science Manager')
  ];
  const {search,calls}=fake({deliveroo:postings});
  const params={keywords:'Data Governance Engineer',level:'graduate',location:'London'};
  const {jobs,alternatives}=await search(params);
  assert.equal(jobs.length,0);
  assert.equal(alternatives.length,6);
  assert.equal(new Set(alternatives).size,6);
  assert.ok(alternatives.every(title=>[3,10,11,12,13,14].some(n=>postings[n-1].title===title)));
  assert.equal(calls.length,8);
  const none=await search({...params,keywords:'Nuclear Engineer'});
  assert.deepEqual(Array.from(none.alternatives),[]);
  const noPlatform=await search({...params,keywords:'iOS software engineer'});
  assert.deepEqual(Array.from(noPlatform.alternatives),[]);
  const noUserResearch=await search({...params,keywords:'User Researcher'});
  assert.deepEqual(Array.from(noUserResearch.alternatives),[]);
  assert.equal(calls.length,32);
});

test('a shared technology takes precedence over level when suggesting related but unverified titles',async()=>{
  const {search,calls}=fake({deliveroo:[
    advert(1,'Graduate Deep Learning Researcher'),
    advert(2,'Senior ML Compiler Engineer'),
    advert(3,'Network Engineer'),
    advert(4,'Machine Learning Research Engineer'),
    advert(5,'ML Compiler Engineer','London',{absolute_url:'https://example.org'}),
    advert(6,'Machine Learning Researcher','London',{internal_job_id:null})
  ]});
  const {jobs,alternatives}=await search({keywords:'ML Infrastructure Engineer',level:'junior'});
  assert.equal(jobs.length,0);
  assert.deepEqual(Array.from(alternatives),['Machine Learning Research Engineer','Graduate Deep Learning Researcher']);
  assert.equal(calls.length,8);
});

test('rejects stale, withdrawn and prospective posts, mismatched details and untrusted links',async()=>{
  const jobs=[
    advert(1,'Data Analyst','London',{application_deadline:'2024-01-31'}),
    advert(2,'Data Analyst','London',{first_published:'2099-01-01'}),
    advert(3,'Data Analyst','London',{internal_job_id:null}),
    advert(4,'Data Analyst','London',{absolute_url:'https://job-boards.greenhouse.io.evil.invalid/deliveroo/jobs/4'}),
    advert(5,'Data Analyst','London',{absolute_url:link('deliveroo',6)}),
    advert(6,'Data Analyst','London',{absolute_url:link('imc',6)}),
    advert(7),advert(8),advert(9),advert(10),advert(11),advert(12),advert(12)
  ];
  const {search,calls}=fake({deliveroo:jobs},{
    7:new Response(null,{status:410}),
    8:{application_deadline:'2024-01-02T01:02:03Z'},9:{id:998877},
    10:{absolute_url:'javascript:alert(1)'},11:{location:{name:'Tokyo'}},
    12:{absolute_url:link('deliveroo',12)+'?ref=ignore',application_deadline:'2099-02-01'}
  });
  const data=await search({keywords:'Data Analyst'});
  assert.deepEqual(Array.from(data.jobs,j=>j.id),[12]);
  assert.equal(data.jobs[0].url,link('deliveroo',12));
  assert.equal(data.jobs[0].expires,'2099-02-01');
  assert.equal(calls.length,8+6);
});

test('EU and custom official URLs use validated job IDs and HTML does not enter the page',async()=>{
  const make=(id,absolute_url)=>advert(id,'Data Analyst','London',{absolute_url});
  const {search}=fake({
    imc:[make(1,'https://job-boards.eu.greenhouse.io/imc/jobs/1')],
    janestreet:[make(2,'https://www.janestreet.com/join-jane-street/apply/2?gh_jid=2&ref=tracking'),
      make(3,'https://www.janestreet.com/irrelevant/3')],
    point72:[make(4,'https://boards.greenhouse.io/point72/jobs/4?gh_jid=4')]
  },{1:{content:'&lt;script&gt;Unrelated&lt;/script&gt;<img src="https://invalid/"/>SQL&nbsp;work'},
    2:{content:'x'.repeat(8100)}});
  const {jobs}=await search({keywords:'Data Analyst'});
  assert.equal(jobs.length,3);
  assert.equal(jobs.find(j=>j.id===1).ad,'SQL work');
  const jane=jobs.find(j=>j.id===2);
  assert.equal(jane.url,'https://www.janestreet.com/join-jane-street/apply/2?gh_jid=2');
  assert.equal(jane.ad.length,8000);assert.equal(jane.truncated,true);
});

test('each refresh uses a fresh listing, distinguishes partial failure from no results, and limits detail traffic',async()=>{
  const boards={deliveroo:Array.from({length:30},(_,i)=>advert(i+1)),imc:new Response(null,{status:503})};
  const {search,calls}=fake(boards);
  const first=await search({keywords:'Data Analyst'});
  assert.equal(first.partial,true);
  assert.equal(first.jobs.length,8);assert.equal(calls.length,8+8);
  boards.deliveroo=[];boards.imc=[];
  const next=await search({keywords:'Data Analyst'});
  assert.equal(next.jobs.length,0);assert.equal(next.partial,false);
  assert.equal(calls.length,8+8+8);
  await assert.rejects(fake({}, {},async()=>{throw Error();}).search({keywords:'Data Analyst'}),/boards_unavailable/);
  await assert.rejects(fake({deliveroo:[advert(1)]},{1:new Response(null,{status:429})}).search({keywords:'Data Analyst'}),/details_unavailable/);
});

test('aborted requests never return stale results, including mid-flight cancellation',async()=>{
  const ctrl=new AbortController();
  const {search,calls}=fake({}, {},(url,{signal})=>new Promise((resolve,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  }));
  const params={keywords:'Graduate UX Designer',signal:ctrl.signal};
  const pending=search(params);
  ctrl.abort();
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(search(params),{name:'AbortError'});
  assert.equal(calls.length,8);
});
