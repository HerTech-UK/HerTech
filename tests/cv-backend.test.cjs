'use strict';
// Exercise the real Edge handler, shared scoring and job policy. Authentication,
// persistence, allowance and provider I/O are in-memory doubles. No real calls.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const {stripTypeScriptTypes}=require('node:module');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const handlerSource=read('supabase/functions/cv-review/index.ts');
const code=stripTypeScriptTypes?.(handlerSource.replace(/^import .*$/gm,''));
const check=(name,fn)=>test(name,{skip:!code},fn);
const scripts=['career-engine.js','agent-engine.js','cv-score.js'].map(file=>new vm.Script(read(file),{filename:file}));

// Synthetic fixture that reproduces the reported 41 → 39 loss. The corrected
// version moves existing evidence up without adding any new experience.
const cv=[
  'Skills','Python, Machine Learning','Education','Computer Science',
  'An individual project to help a university team examine result quality and use feedback from their own tests to decide which examples to focus on next.',
  'Work on practical search quality in personal projects and specialist course work, with academic study of a range of text search methods.',
  'Projects','Built a Python tool for search analysis.','Tested the report with an internal user group.',
  'Analysed their feedback on search performance.'
].join('\n');
const target='Staff Machine Learning Engineer - Search', ad='Machine learning, Python, NLP and LLMs';
const weak=cv.replace('Education','Study');
const stronger=cv.split('\n').slice(-4).concat(cv.split('\n').slice(0,-4)).join('\n');
const providerBody=draft=>({
  stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({
    score:99,summary:'Draft feedback',strengths:['Specific testing work.'],
    fixes:[{section:'Projects',problem:'Buried evidence',suggestion:'Move the project higher.'}],
    missing_keywords:['NLP'],rewritten_cv:draft
  })}]
});

function server(options={}) {
  const reservations=[], releases=[], stored=[], calls=[];
  const env={SUPABASE_URL:'https://project.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-only-service',
    ANTHROPIC_API_KEY:'test-only-provider',...options.env};
  let handler;
  const db={
    auth:{getUser:async token=>({data:{user:token==='test-only-jwt'?{id:'verified-member'}:null}})},
    from(table) {
      if(table==='profiles')return {
        select(){return this;},
        eq(field,user){assert.equal(field,'id');assert.equal(user,'verified-member');return this;},
        async maybeSingle(){return {data:options.missingProfile?null:{id:'verified-member',is_banned:!!options.banned}};}
      };
      if(table==='ai_usage')return {
        delete(opts){assert.equal(opts.count,'exact');return this;},
        async eq(field,id){
          releases.push({field,id});
          return {count:options.releaseFails?0:1,error:null};
        }
      };
      if(table==='cv_reviews')return {
        insert(row){this.row=structuredClone(row);return this;},
        select(){return this;},
        async single(){
          if(options.storeFails)return {error:new Error('storage detail')};
          stored.push(this.row);
          return {data:{id:'review-1',created_at:'2026-01-01'}};
        }
      };
      throw Error('Unexpected table '+table);
    },
    async rpc(name,args) {
      reservations.push({name,...structuredClone(args)});
      if(options.reserveFails)return {error:new Error('reservation detail')};
      if(options.denied)return {data:{ok:false,reason:options.denied}};
      return {data:{ok:true,id:'usage-'+reservations.length}};
    }
  };
  const context=vm.createContext({
    Request,Response,AbortSignal,
    Deno:{env:{get:key=>env[key]},serve:fn=>{handler=fn;}},
    createClient:()=>db,
    async fetch(url,init) {
      const body=JSON.parse(init.body);
      calls.push({url,redirect:init.redirect,body,material:JSON.parse(body.messages[0].content)});
      const value=(options.responses||[stronger])[calls.length-1];
      if(typeof value==='number')return new Response('upstream detail',{status:value});
      if(value instanceof Error)throw value;
      if(typeof value==='string')return Response.json(providerBody(value));
      return Response.json(value||{});
    }
  });
  for(const script of scripts)script.runInContext(context);
  vm.runInContext(code,context);
  async function send(extra={},token='test-only-jwt') {
    const headers={'content-type':'application/json'};
    if(token)headers.authorization='Bearer '+token;
    const request=new Request('https://project.invalid/functions/v1/cv-review',{
      method:'POST',headers,body:JSON.stringify({cv,target,ad,lang:'en',mode:'fast',qualityVersion:1,...extra})
    });
    const response=await handler(request);
    return {status:response.status,body:await response.json()};
  }
  return {reservations,releases,stored,calls,send};
}
const assertReleased=s=>{
  assert.equal(s.reservations.length,1);
  assert.deepEqual(s.releases,[{field:'id',id:'usage-1'}]);
  assert.equal(s.stored.length,0);
};

check('41 → 39 gets one targeted repair, then one accepted review and one reservation',async()=>{
  const s=server({responses:[weak,stronger]});
  const {status,body}=await s.send({member_id:'other-member',score:99,model:'injected-model',lang:'zh'});
  assert.equal(status,200);
  assert.equal(body.ok,true);
  assert.equal(body.id,'review-1');
  assert.equal(body.result.score,41,'ignore the provider’s self-rating');
  assert.equal(body.result.rewritten_cv,stronger);
  assert.deepEqual(body.result.quality,{original:41,revised:45,accepted:true,attempts:2});
  assert.deepEqual(s.reservations,[{name:'cv_reserve2',p_member:'verified-member',p_kind:'cv_fast'}]);
  assert.deepEqual(s.stored,[{member_id:'verified-member',target,result:body.result}]);
  assert.deepEqual(s.releases,[]);
  assert.equal(s.calls.length,2);
  const [first,second]=s.calls;
  for(const {url,redirect,body,material} of s.calls){
    assert.equal(url,'https://api.anthropic.com/v1/messages');
    assert.equal(redirect,'error');
    assert.equal(body.output_config.format.type,'json_schema');
    assert.equal(body.output_config.format.schema.additionalProperties,false);
    assert.equal(body.output_config.format.schema.properties.fixes.items.additionalProperties,false);
    assert.equal(body.output_config.effort,'medium');
    assert.equal(body.model,'claude-sonnet-5-5');
    assert.match(body.system,/Simplified Chinese/);
    assert.equal(material.originalCV,cv);
    assert.equal(material.jobAdvert,ad);
    assert.equal(material.target,target);
    assert.equal(material.baseline.total,41);
    assert.doesNotMatch(JSON.stringify(body),/test-only-|verified-member|other-member|injected-model/);
  }
  assert.equal(first.material.repair,undefined);
  assert.equal(second.material.repair.previousDraft,weak);
  assert.match(second.material.repair.changes.join(' '),/100 → 80.*教育/);
  assert.match(second.material.repair.issues.join(' '),/41 → 39/);
  assert.equal(body.result.agent.attempts,2);
  assert.deepEqual(body.result.agent.changed,['开头吸引力 45 → 85']);
  assert.match(body.result.agent.nextQuestion,/机器学习/);
  assert.doesNotMatch(JSON.stringify(body.result.agent),/feedback|academic|staff|university|originalCV/i);
});

check('a 50 → 50 tie prompts specific repairs and verifiable questions, never a cosmetic pass',async()=>{
  const input=stronger.replace('Python, Machine Learning','Python, Machine Learning, NLP');
  const polished=input.replace('Built a Python tool for search analysis.', 'Developed a Python tool to analyse search quality.');
  const s=server({responses:[polished,polished]});
  const {body}=await s.send({cv:input,ad:'Required: Machine learning and Python.\nNice to have: NLP and LLMs.'});
  assert.deepEqual(body.result.quality,{original:50,revised:50,accepted:false,attempts:2});
  assertReleased(s);
  const first=s.calls[0].material, repair=s.calls[1].material.repair;
  const requirements=Object.fromEntries(first.requirements.map(x=>[x.skill,[x.priority,x.status]]));
  assert.deepEqual(requirements,{
    'Machine learning':['essential','mentioned'],Python:['essential','demonstrated'],
    NLP:['desirable','mentioned'],LLMs:['desirable','missing']
  });
  assert.equal(repair.evidence[0].line,'Built a Python tool for search analysis.');
  assert.match(repair.actions.join(' '),/Lead .*evidence 1/);
  assert.match(repair.actions.join(' '),/who used the work/);
  assert.equal(repair.gaps.find(g=>g.skill==='LLMs').status,'missing');
  assert.deepEqual(body.result.agent.changed,[]);
  assert.match(body.result.agent.nextQuestion,/Machine learning/);
  assert.equal(body.result.agent.attempts,2);
  assert.ok(body.result.agent.needsEvidence.length);
});

check('reject invented project links, users, outcomes, amounts and promotion even when the draft would score higher',async()=>{
  const input=stronger.replace('Python, Machine Learning','Python, Machine Learning, NLP');
  for(const extra of [
    'using NLP and machine learning', 'adopted by the academic team to test result quality',
    'which improved search accuracy','for thousands of customers','as a Staff Machine Learning Engineer'
  ]){
    const draft=input.replace('for search analysis.', 'for search analysis, '+extra+'.');
    const s=server({responses:[draft,draft]});
    const {body}=await s.send({cv:input});
    assert.equal(body.quality_hold,true,extra);
    assert.equal(body.result.rewritten_cv,input,extra);
    assert.equal(s.calls[1].material.repair.previousDraft,'');
    assert.equal(body.result.quality.revised,50);
    assertReleased(s);
  }
});

check('an actual user on the same project can be cited, while figures and tools cannot move between projects',async()=>{
  const task='My part was connecting the REST API to the station dashboard.';
  const use='Workshop supervisors use the dashboard when checking alignment before each shift.';
  const original=cv.replace('Built a Python tool for search analysis.','Wrote a Python script to compare readings from 12 devices.\n'+task+'\n'+use);
  const linked='Integrated the REST API into the station dashboard used by workshop supervisors for alignment checks before each shift.';
  const valid=original.split('\n').slice(-6).concat(original.split('\n').slice(0,-6)).join('\n').replace(task+'\n'+use,linked);
  const request={cv:original,ad:'Python and REST APIs are essential. Git preferred.'};
  const s=server({responses:[original,valid]});
  const {body}=await s.send(request);
  assert.equal(body.result.quality.accepted,true);
  const repair=s.calls[1].material.repair;
  assert.equal(repair.evidence.find(row=>row.line===task).related,use);
  assert.match(repair.actions.join(' '),/Combine evidence/);
  assert.equal(s.stored.length,1);
  for(const invented of [
    linked.replace('REST API','REST API using Python'),
    linked.replace('alignment checks','alignment checks on 12 devices'),
    linked.replace('workshop supervisors','customers')
  ]){
    const candidate=valid.replace(linked,invented);
    const unsafe=server({responses:[candidate,candidate]});
    const r=await unsafe.send(request);
    assert.equal(r.body.quality_hold,true,invented);
    assert.equal(r.body.result.rewritten_cv,original);
    assertReleased(unsafe);
  }
});

check('metadata is computed locally, never copied from the provider, and absent from legacy results',async()=>{
  const response=providerBody(stronger);
  const fake=JSON.parse(response.content[0].text);
  fake.agent={attempts:34,nextQuestion:'PRIVATE@example.invalid',needsEvidence:['private'],changed:['+99']};
  response.content[0].text=JSON.stringify(fake);
  const s=server({responses:[response]});
  const {body}=await s.send({agent:fake.agent});
  assert.equal(body.result.agent.attempts,1);
  assert.doesNotMatch(JSON.stringify([body,s.stored]),/private|example.invalid/i);
  assert.doesNotMatch(JSON.stringify(s.stored),/originalCV|requirements|previousDraft|evidenceRows/);
  const old=await server().send({qualityVersion:undefined});
  assert.equal(old.body.result.agent,undefined);
  assert.equal(old.body.result.rewritten_cv,stronger);
});

check('deep mode uses its configured model and one review when the first draft passes',async()=>{
  const s=server({env:{CV_REWRITE_MODEL:'deep-test-model'}});
  const {status,body}=await s.send({mode:'deep'});
  assert.equal(status,200);
  assert.equal(body.result.quality.accepted,true);
  assert.equal(body.result.quality.attempts,1);
  assert.equal(s.calls.length,1);
  assert.equal(s.calls[0].body.model,'deep-test-model');
  assert.equal(s.calls[0].body.output_config.effort,'high');
  assert.deepEqual(s.reservations,[{name:'cv_reserve2',p_member:'verified-member',p_kind:'cv'}]);
  assert.equal(s.stored.length,1);
  assert.equal(s.releases.length,0);
});

check('ties, regressions and unsupported gains are held, not billed or saved',async()=>{
  for(const draft of [cv,weak,stronger+'\nReduced runtime by 58%.',stronger+'\nNLP',
    stronger+'\nKubernetes',stronger.replace('Education','Study'),stronger+'\n[insert outcome]']){
    const s=server({responses:[draft,draft]});
    const {status,body}=await s.send();
    assert.equal(status,200);
    assert.equal(body.quality_hold,true);
    assert.equal(body.result.quality.accepted,false);
    assert.equal(body.result.quality.original,41);
    if(draft===cv)assert.equal(body.result.quality.revised,41);
    if(draft===weak)assert.equal(body.result.quality.revised,39);
    assert.equal(s.calls.length,2);
    assertReleased(s);
  }
});

check('old clients cannot silently substitute a held draft',async()=>{
  const s=server({responses:[weak,weak]});
  assert.deepEqual(await s.send({qualityVersion:undefined}),{status:409,body:{error:'quality_hold'}});
  assertReleased(s);
});

check('auth, suspension, employer policy and input checks precede allowance and model usage',async()=>{
  for(const [options,extra,token,status,code] of [
    [{},{},'',401,'login'],[{},{},'invalid',401,'login'],
    [{missingProfile:true},{},undefined,401,'login'],[{banned:true},{},undefined,403,'suspended'],
    [{},{ad:'Do not use AI to write your application.'},undefined,403,'restricted'],
    [{},{target:' '},undefined,400,'target'],[{},{cv:'short'},undefined,400,'cv_short'],
    [{},{cv:'a'.repeat(20001)},undefined,400,'cv_long'],[{},{ad:'a'.repeat(8001)},undefined,400,'ad_long'],
    [{},{cv:'  '+'a'.repeat(20001)},undefined,400,'cv_long'],[{},{ad:'  '+'a'.repeat(8001)},undefined,400,'ad_long'],
    [{env:{ANTHROPIC_API_KEY:''}},{},undefined,503,'not_configured']
  ]) {
    const s=server(options);
    assert.deepEqual(await s.send(extra,token),{status,body:{error:code}});
    assert.deepEqual([s.reservations,s.calls,s.releases,s.stored],[[],[],[],[]]);
  }
});

check('quota denial and reservation failure do not invoke a model or refund a nonexistent grant',async()=>{
  for(const [options,status,code] of [[{denied:'fast_limit'},402,'fast_limit'],[{reserveFails:true},500,'server']]) {
    const s=server(options);
    assert.deepEqual(await s.send(),{status,body:{error:code}});
    assert.equal(s.reservations.length,1);
    assert.deepEqual([s.calls,s.releases,s.stored],[[],[],[]]);
  }
});

check('ambiguous provider failures and truncated responses release the grant without a paid retry',async()=>{
  for(const failure of [429,500,new Error('private network detail'),{content:[]},
    {...providerBody(stronger),stop_reason:'max_tokens'}]){
    const s=server({responses:[failure,stronger]});
    assert.deepEqual(await s.send(),{status:502,body:{error:'ai_error'}});
    assert.equal(s.calls.length,1);
    assertReleased(s);
  }
  const failedRepair=server({responses:[weak,429]});
  assert.equal((await failedRepair.send()).body.quality_hold,true);
  assertReleased(failedRepair);
});

check('explicit provider model rejection permits one fallback without extra usage',async()=>{
  const s=server({env:{CV_TAILOR_MODEL:'primary',CV_FAST_MODEL:'backup'},responses:[404,stronger]});
  const {body}=await s.send();
  assert.equal(body.result.quality.accepted,true);
  assert.deepEqual(s.calls.map(c=>c.body.model),['primary','backup']);
  assert.equal(s.reservations.length,1);
  assert.equal(s.stored.length,1);
  assert.deepEqual(s.releases,[]);
});

check('incomplete drafts must be repaired or refunded, never silently cut to the maximum length',async()=>{
  const short='x'.repeat(199),long='x'.repeat(20001);
  const s=server({responses:[short,long,stronger]});
  assert.deepEqual(await s.send(),{status:502,body:{error:'ai_error'}});
  assert.equal(s.calls.length,2);
  assertReleased(s);
  const repaired=server({responses:[long,stronger]});
  const {body}=await repaired.send();
  assert.equal(repaired.calls[1].material.repair.previousDraft,'');
  assert.equal(body.result.rewritten_cv,stronger);
  assert.equal(body.result.quality.accepted,true);
  assert.equal(repaired.reservations.length,1);
  assert.equal(repaired.stored.length,1);
});

check('a storage failure refunds one grant, a failed refund cannot claim success',async()=>{
  for(const options of [{storeFails:true},{releaseFails:true,responses:[weak,weak]}]){
    const s=server(options);
    assert.deepEqual(await s.send(),{status:500,body:{error:'server'}});
    assertReleased(s);
  }
});
