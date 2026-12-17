'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {templates,review,recommend}=require('../coach.js');
const d={role:'Junior Analyst',company:'Example Co',ad:'Use SQL to check data quality. Python is desirable. Experience of Tableau is required.',
  confirmed:'Maya\nmaya@private.invalid\nUsed SQL to summarise sensor readings.\nI cleaned duplicate data in Python.\nOur team created a Tableau dashboard.'};

test('drafts quote individual actions and leave gaps open',()=>{
  const {letter,answer}=templates(d);
  assert.match(letter,/Junior Analyst position at Example Co/);
  assert.match(letter,/I used SQL to summarise sensor readings./);
  assert.match(letter,/I cleaned duplicate data in Python./);
  assert.doesNotMatch(letter,/Maya|Tableau|private.invalid/);
  assert.match(answer,/SQL/);
  assert.match(templates(d,'zh','What have you done in Python?').answer,/I cleaned duplicate data in Python/);
  assert.match(templates({...d,confirmed:'我们的团队用 SQL 开发了整个分析框架。'}).answer,/\[Describe/);
  assert.match(templates({...d,confirmed:'SQL, Python, Tableau'}).answer,/\[Describe/);
});
test('employer restrictions disable local drafting',()=>{
  assert.deepEqual(templates({...d,ad:'AI-generated applications will not be considered.'}),{answer:'',letter:''});
});
test('interview checks adapt to technical questions, language and unsupported figures',()=>{
  const results=review({answer:'We cleaned the database as a team.'});
  assert.match(results.next,/personally/);
  const strong=review({answer:'In a project I used SQL and checked the result.'});
  assert.ok(strong.signals.every(s=>s.found));
  assert.match(review({answer:'我用 SQL 对照了样本',locale:'zh',focus:1}).next,/如果/);
  assert.deepEqual(review({answer:'I reduced delays by 35% in 2024.',confirmed:'2024 project'}).figures,['35%']);
  assert.equal(review().signals.length,0);
});
test('recommendations use approved resources, forthcoming events and open skill offers',()=>{
  const resources=[{title:'SQL cheatsheet',status:'pending'},{title:'NoSQL',status:'approved'},
    {title:'sql basics',status:'approved'},{title:'Study C++',status:'approved'}];
  const events=[{name:'Figma',ends:'2026-10-29'},{name:'Figma',ends_on:'2026-10-30'}];
  const swaps=[{type:'Skill Swap',status:'open',offer:'Figma help'},
    {type:'Skill Swap',status:'closed',offer:'SQL'},
    {type:'Skill Swap',status:'open',offer:'Coffee',want:'Figma'},
    {type:'Item Swap',status:'open',offer:'SQL textbook'}];
  assert.deepEqual(recommend({skills:['C++','SQL',{name:'Figma'}],resources,events,swaps,today:'2026-10-30'}),
    {resources:resources.slice(2),events:[events[1]],swaps:swaps.slice(0,1)});
  assert.deepEqual(recommend(),{resources:[],events:[],swaps:[]});
});

// Node 22.13+ can run the Edge handler with local fakes. No Supabase or model traffic.
const {stripTypeScriptTypes}=require('node:module');
const edge=fs.readFileSync(path.resolve(__dirname,'../supabase/functions/career-coach/index.ts'),'utf8');
function server({allowed=true,verified=true,quotaError=false,modelError=false,ideas}={}){
  let handler;
  const records=[],calls=[];
  const context={TextDecoder,Request,Response,AbortSignal,
    Deno:{env:{get:k=>({SUPABASE_URL:'https://stub.invalid',SUPABASE_SERVICE_ROLE_KEY:'test',ANTHROPIC_MODEL:'test',ANTHROPIC_API_KEY:'test'})[k]},serve:h=>{handler=h}},
    createClient(){return {
      auth:{getUser:async jwt=>({data:{user:jwt==='member'?{id:'owner',email_confirmed_at:verified?'confirmed':null}:null}})},
      rpc:async(name,args)=>{records.push([name,args.p_member]);return {data:allowed,error:quotaError};}
    }},
    async fetch(url,init){
      calls.push(JSON.parse(init.body));
      if(modelError)return new Response('private provider message',{status:502});
      return Response.json({stop_reason:'end_turn',content:[{type:'text',text:ideas?JSON.stringify(ideas):'Try to describe your decision.'}]});
    }};
  vm.runInNewContext(stripTypeScriptTypes(edge.replace(/^import .*$/m,'')),context);
  const send=(extra={},jwt='member')=>handler(new Request('https://stub.invalid',{
    method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+jwt},
    body:JSON.stringify({task:'letter',lang:'zh',consent:true,role:d.role,advert:d.ad,company:d.company,
      evidence:'I queried SQL data for my project.',question:'',response:'',...extra})}));
  return {records,calls,send};
}
test('the function rejects missing consent, contact details, oversized inputs and unknown callers',{skip:!stripTypeScriptTypes},async()=>{
  const s=server();
  for(const patch of [{consent:false},{evidence:'test@example.com'},{task:'other'},{advert:'x'.repeat(3501)},{question:'x'.repeat(65001)}])assert.equal((await s.send(patch)).status,400);
  assert.equal((await s.send({},'unknown')).status,401);
  assert.equal((await server({verified:false}).send()).status,401);
  assert.deepEqual(s.records,[]);assert.deepEqual(s.calls,[]);
});
test('founder requests expose only the guide and reject numerical findings',{skip:!stripTypeScriptTypes},async()=>{
  const ideas={hypothesis:'Do founders face this issue?',followUp:'What happened last time?',experiment:'Observe a task.'};
  const body={task:'founder',plan:'Ask about application paperwork.',invitation:'private'};
  const s=server({ideas});
  assert.deepEqual((await (await s.send(body)).json()).ideas,ideas);
  assert.deepEqual(JSON.parse(s.calls[0].messages[0].content),{plan:body.plan});
  assert.match(s.calls[0].system,/Simplified Chinese/);
  assert.equal((await s.send({...body,consent:false})).status,400);
  assert.equal((await s.send({...body,plan:'test@private.test'})).status,400);
  assert.equal((await server({ideas:{...ideas,experiment:'80% responded.'}}).send(body)).status,502);
});
test('quota is checked before generation and fails closed',{skip:!stripTypeScriptTypes},async()=>{
  for(const options of [{allowed:false},{quotaError:true}]){
    const s=server(options);assert.equal((await s.send()).status,options.allowed===false?429:503);
    assert.equal(s.calls.length,0);
  }
  const response=await server({modelError:true}).send();
  assert.equal(response.status,502); assert.doesNotMatch(await response.text(),/private provider/);
});
test('the verified account owns the request and the provider receives only the allowlist',{skip:!stripTypeScriptTypes},async()=>{
  const s=server(),res=await s.send({member_id:'outside',history:'unrelated history',model:'untrusted'});
  assert.equal(res.status,200);
  assert.deepEqual(s.records,[['take_career_coach_request','owner']]);
  assert.equal(s.calls[0].model,'test');assert.doesNotMatch(JSON.stringify(s.calls),/outside|unrelated history/);
  assert.equal((await res.json()).suggestion,'Try to describe your decision.');
});
