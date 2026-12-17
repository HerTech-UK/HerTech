'use strict';
// Run the Edge handler against deterministic doubles only. No API keys or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const {stripTypeScriptTypes} = require('node:module');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname,'../supabase/functions/job-recommend/index.ts'),'utf8');
const code = stripTypeScriptTypes?.(source.replace(/^import .*$/m,''));
const check = (name, fn) => test(name,{skip:!code},fn);
const origin = 'https://www.reed.co.uk';
const now = '2026-07-05T23:30:00.000Z'; // Already 6 July in London.
class TestDate extends Date {
  constructor(...args){super(...(args.length ? args : [now]));}
  static now(){return Date.parse(now);}
}
const job = (jobId, extra={}) => ({
  jobId,jobTitle:'Junior Data Analyst',employerName:'Example Analytics',locationName:'London',
  jobUrl:origin+'/jobs/junior-data-analyst/'+jobId+'?ref=search',
  jobDescription:'Search snippet',date:'05/07/2026',expirationDate:'12/07/2026',...extra
});
const advert = (jobId, extra={}) => ({
  jobId,jobDescription:'<p>Clean data using Python.</p><p>No visa sponsorship.</p>',
  externalUrl:'https://apply.invalid/'+jobId,...extra
});
function server(options={}){
  let handler,used=options.used||0;
  const calls=[],db=[],reservations=[];
  const secrets={
    REED_API_KEY:'mock',SUPABASE_URL:'https://stub.invalid',SUPABASE_SERVICE_ROLE_KEY:'test',...options.secrets
  };
  const client={
    auth:{getUser:async token=>({data:{user:token==='member'?{id:'owner',email_confirmed_at:options.unverified?null:now}:null}})},
    from(name){
      db.push(name);
      let payload,remove=false;
      const eqs={};
      const query={
        select(){return this;},
        insert(row){payload=row;return this;},
        delete(){remove=true;return this;},
        eq(k,v){eqs[k]=v;return this;},
        gte(){return this;},
        async maybeSingle(){
          if(name==='profiles'){
            assert.equal(eqs.id,'owner');
            return {data:{is_banned:!!options.banned},error:options.profileError};
          }
          if(name==='career_profiles')return {data:{cv_text:''}};
          throw Error('Unexpected profile query');
        },
        async single(){
          assert.equal(name,'job_rec_runs');
          if(options.writeError)return {error:'quota write failed'};
          reservations.push({...payload});
          used+=options.race?2:1;
          return {data:{id:42}};
        },
        then(resolve,reject){
          try {
            assert.equal(eqs.member_id,'owner');
            if(remove){assert.equal(eqs.id,42);reservations.pop();used--;}
            resolve(options.countError?{count:null,error:'quota read failed'}:{count:used});
          }catch(e){reject(e);}
        }
      };
      return query;
    }
  };
  vm.runInNewContext(code,{
    Date:TestDate,URL,URLSearchParams,btoa,Request,Response,AbortSignal,createClient:()=>client,
    Deno:{env:{get:name=>secrets[name]},serve:fn=>{handler=fn;}},
    fetch:async(url,init)=>{
      const link = new URL(url);
      calls.push({link,init});
      if(link.pathname==='/api/1.0/search'){
        if(options.search)return options.search();
        return Response.json({results:options.jobs??[job(101)]});
      }
      const id = Number(link.pathname.split('/').pop());
      if(options.detail)return options.detail(id);
      return Response.json(advert(id));
    }
  });
  async function send(body={},token='member'){
    const res=await handler(new Request('https://stub.invalid',{
      method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify({action:'opportunities',keywords:'Data Analyst',location:'London',level:'junior',...body})
    }));
    return {status:res.status,body:await res.json()};
  }
  return {send,calls,db,reservations};
}

check('only the chosen title and location go to Reed, using details rather than a snippet',async()=>{
  const api=server();
  const {status,body}=await api.send({
    cv:'Private employment history',auth:'sponsorship',member_id:'another',url:'https://unrelated.invalid',
    keywords:' Data Analyst ',location:' London '
  });
  assert.equal(status,200);
  assert.deepEqual(body,{
    jobs:[{id:101,title:'Junior Data Analyst',company:'Example Analytics',location:'London',
      url:origin+'/jobs/junior-data-analyst/101',ad:'Clean data using Python.\nNo visa sponsorship.',
      posted:'2026-07-05',expires:'2026-07-12'}],
    searched:['Data Analyst'],location:'London',checkedAt:now,partial:false
  });
  assert.deepEqual(api.reservations,[{member_id:'owner'}]);
  assert.ok(api.db.every(name=>['profiles','job_rec_runs'].includes(name)));
  assert.deepEqual(api.calls.map(c=>c.link.pathname),['/api/1.0/search','/api/1.0/jobs/101']);
  assert.deepEqual(Object.fromEntries(api.calls[0].link.searchParams),{keywords:'Data Analyst',locationName:'London',resultsToTake:'40'});
  for(const {link,init} of api.calls){
    assert.equal(link.origin,origin);
    assert.equal(init.redirect,'error');
    assert.equal(init.headers.Authorization,'Basic '+btoa('mock:'));
    assert.equal(init.body,undefined);
    assert.ok(init.signal instanceof AbortSignal);
  }
});

check('London date cutoff, invalid dates, duplicate jobs, blank details and unsafe links',async()=>{
  const api=server({jobs:[
    job(1,{expirationDate:'05/07/2026'}),job(2),job(2),job(3),job(4),job(5),
    job(6,{jobUrl:'https://www.reed.co.uk.invalid/jobs/6'}),
    job(7,{jobUrl:'https://www.reed.co.uk/jobs/999'}),job(8,{expirationDate:'31/02/2026'}),
    job(9,{expirationDate:'',date:''}),job(10,{jobUrl:'https://fake@www.reed.co.uk/jobs/10'})
  ],detail:id=>{
    if(id===2)return Response.json(advert(2,{expirationDate:'06/07/2026',datePosted:'2026-07-04'}));
    if(id===3)return Response.json(advert(3,{expirationDate:'2026-07-05'}));
    if(id===4)return Response.json({jobId:0,jobDescription:null});
    if(id===5)return new Response(null,{status:410});
    return Response.json(advert(id));
  }});
  const {body}=await api.send({location:''});
  assert.deepEqual(body.jobs.map(j=>j.id),[2,9]);
  assert.equal(body.jobs[0].expires,'2026-07-06');
  assert.equal(body.jobs[0].posted,'2026-07-04');
  assert.equal(body.jobs[1].posted,'');
  assert.equal(body.jobs[1].expires,'');
  assert.equal(api.calls[0].link.searchParams.has('locationName'),false);
  assert.equal(api.calls.filter(c=>c.link.pathname.endsWith('/2')).length,1);
  assert.equal(api.calls.filter(c=>c.link.pathname.endsWith('/1')).length,0);
});

check('explicit expiration times respect the exact instant, even across London midnight',async()=>{
  const api=server({jobs:[job(1),job(2),job(3)],detail:id=>Response.json(advert(id,{
    expirationDate:[null,'2026-07-06T00:29:59+01:00','2026-07-05T23:30:00Z','2026-07-05T23:30:01Z'][id]
  }))});
  const {body}=await api.send();
  assert.deepEqual(body.jobs.map(j=>j.id),[3]);
  assert.equal(body.jobs[0].expires,'2026-07-06');
});

check('level is a local ordering preference, requests are bounded, partial results are explicit',async()=>{
  const api=server({jobs:[...Array.from({length:10},(_,n)=>job(n+1)),job(22,{jobTitle:'Graduate Data Analyst'})],
    detail:id=>id===1?new Response(null,{status:503}):Response.json(advert(id,{jobDescription:'a'.repeat(8100)}))});
  const {body}=await api.send({level:'graduate'});
  assert.equal(body.jobs[0].id,22);
  assert.equal(body.jobs[0].ad.length,8000);
  assert.equal(body.jobs[0].truncated,true);
  assert.equal(body.jobs.length,7);
  assert.equal(body.partial,true);
  assert.equal(api.calls.length,9);
  assert.equal(api.calls[0].link.searchParams.has('graduate'),false);
});

check('account, input and shared quota failures stop before provider traffic',async()=>{
  for(const [options,status,extra,token] of [
    [{},401,{},'invalid'],[{unverified:true},401],[{banned:true},403],[{profileError:true},503],
    [{secrets:{REED_API_KEY:''}},503],[{countError:true},503],[{writeError:true},503],
    [{used:8},429],[{used:7,race:true},429],[{},400,{keywords:' '}],[{},400,{location:'test@private.invalid'}],
    [{},400,{keywords:'Python\nCV'}],[{},400,{keywords:'x'.repeat(81)}],[{},400,{level:'role'}]
  ]){
    const api=server(options);
    assert.equal((await api.send(extra,token)).status,status);
    assert.deepEqual(api.calls,[]);
    assert.deepEqual(api.reservations,[]);
  }
});

check('upstream failures are never reported as zero available vacancies',async()=>{
  for(const [options,status,error] of [
    [{search:()=>new Response(null,{status:401})},502,'reed_key'],
    [{search:()=>Response.json({other:'invalid'})},502,'reed_unavailable'],
    [{detail:()=>new Response('private provider message',{status:429})},429,'reed_limit'],
    [{detail:()=>{throw new DOMException('private provider message','TimeoutError');}},504,'timeout']
  ])assert.deepEqual(await server(options).send(),{status,body:{error}});
  const empty=await server({jobs:[]}).send();
  assert.equal(empty.status,200);
  assert.deepEqual(empty.body.jobs,[]);
});

check('saved CV find and details actions remain separate',async()=>{
  const api=server({secrets:{ANTHROPIC_API_KEY:'mock-legacy'}});
  assert.deepEqual(await api.send({action:'find'}),{status:400,body:{error:'no_cv'}});
  assert.deepEqual(await api.send({action:'details',ids:[1]}),{
    status:200,body:{ads:{1:'Clean data using Python.\nNo visa sponsorship.'}}
  });
});
