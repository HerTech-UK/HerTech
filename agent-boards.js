// Public employers' own boards. https://docs.greenhouse.io/job-board.html
// Only board tokens and published job IDs leave the browser. No accounts, CVs
// or applicant details are needed to view adverts. Never submit an application.
(function(root){
  'use strict';
  const boards = {
    deliveroo:'Deliveroo', graphcore:'Graphcore', janestreet:'Jane Street', point72:'Point72',
    tripledotstudios:'Tripledot Studios', dexory:'Dexory', ocadograduate:'Ocado Group', imc:'IMC'
  };
  const employers = Object.freeze(Object.values(boards));
  const base = 'https://boards-api.greenhouse.io/v1/boards/';
  const ukDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'});
  const text = val => typeof val==='string' ? val.trim() : '';

  // No external markup is inserted into a document, even temporarily. Greenhouse
  // delivers escaped HTML. Handle both named entities and numeric punctuation.
  const entities = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',lsquo:'‘',rsquo:'’',rdquo:'”',
    ldquo:'“',ndash:'–',mdash:'—',pound:'£',euro:'€',hellip:'…',bull:'•',middot:'·',copy:'©'};
  function decode(raw){
    return raw.replace(/&(#[0-9]{1,7}|#x[0-9a-f]{1,6}|[a-z]{2,10});/gi,(all,key)=>{
      if(key[0]!=='#')return Object.hasOwn(entities,key)?entities[key]:all;
      const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
      return n>0 && n<=0x10ffff && (n<0xd800||n>0xdfff)?String.fromCodePoint(n):'';
    });
  }
  function plain(value){
    let s=text(value);
    for(let i=0;i<3&&s.includes('&');i++)s=decode(s);
    return s.replace(/<!--[\s\S]*?-->/g,' ')
      .replace(/<(script|style|noscript|template|iframe)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,' ')
      .replace(/<\/?(?:p|div|li|br|h[1-6]|tr|section|hr)\b[^>]*>/gi,'\n')
      .replace(/<\/?[a-z][^<>]*>/gi,'').replace(/[\t \u00a0]+/g,' ')
      .replace(/\s*\n\s*/g,'\n').trim();
  }
  function validLink(raw,board,id){
    try{
      const u=new URL(raw);
      if(u.protocol!=='https:'||u.port||u.username||u.password)return '';
      const path=u.pathname.replace(/\/$/,'');
      if(/^((job-)?boards)(\.eu)?\.greenhouse\.io$/.test(u.hostname)&&path===`/${board}/jobs/${id}`)
        return u.origin+path;
      if(board==='janestreet'&&u.hostname==='www.janestreet.com'&&path===`/join-jane-street/apply/${id}`)
        return u.origin+path+'?gh_jid='+id;
    }catch{/* Missing or invalid source URL. */}
    return '';
  }

  // Use a location stated in the advert. "EMEA", "remote" or an employer's
  // British headquarters alone cannot establish that a post is based in the UK.
  const words = s=>text(s).toLowerCase().replace(/[^a-z0-9+#]+/g,' ').trim();
  const uk = /\b(uk|united kingdom|great britain|england|scotland|wales|northern ireland|london|bristol|manchester|belfast|edinburgh|glasgow|leeds|cardiff|brighton|oxford|wallingford|hatfield|milton keynes|newcastle upon tyne|reading|sheffield|liverpool|nottingham|leicester|birmingham|cambridge)\b/;
  function inArea(location,city){
    const area=words(location).replace(/\b(?:new south wales|new england|new london|(?:london|cambridge|birmingham|reading|manchester|oxford|wallingford|hatfield|brighton) (?:on|ontario|canada|ma|massachusetts|pa|pennsylvania|nh|new hampshire|ct|connecticut|al|alabama|ms|mississippi|usa|united states))\b/g,'');
    if(!uk.test(area))return false;
    const wanted=words(city).replace(/\b(?:anywhere in the uk|united kingdom|great britain|uk|greater london)\b/g,m=>m==='greater london'?'london':'').trim();
    return !wanted||(' '+area+' ').includes(' '+wanted+' ');
  }

  // Treat spelling variants as the same term, but keep specialisms such as
  // Android, iOS, C++, research, product, and UX distinct.
  const normalise = title=>title
    .replace(/\b(front|back) end\b/g,'$1end').replace(/\bfull stack\b/g,'fullstack')
    .replace(/\bsoftware development\b/g,'software engineer')
    .replace(/\b(engineering|developer|programmer)\b/g,'engineer')
    .replace(/\belectronic\b/g,'electronics').replace(/\bgames\b/g,'game')
    .replace(/\bprogramme\b/g,'program').replace(/\bpre sales\b/g,'presales')
    .replace(/\buser experience\b/g,'ux').replace(/\buser interface\b/g,'ui')
    .replace(/\bquality assurance\b/g,'qa').replace(/\bcyber security\b/g,'cybersecurity')
    .replace(/\bsite reliability\b/g,'sre').replace(/\bdev ops\b/g,'devops')
    .replace(/\bmachine learning\b/g,'ml').replace(/\bartificial intelligence\b/g,'ai')
    .replace(/\blarge language models?\b/g,'llm').replace(/\bdeep learning\b/g,'dl')
    .replace(/\bresearch scientist\b/g,'researcher').replace(/\bquantitative\b/g,'quant')
    .replace(/\bbusiness intelligence\b/g,'bi').replace(/\bdata science\b/g,'data scientist')
    .replace(/\bsoftware engineer engineer\b/g,'software engineer');
  const contains = (title,word)=>(' '+title+' ').includes(' '+word+' ');
  const ai = /\b(ai|ml|dl|llm|nlp|computer vision)\b/;
  const coreTech = /\b(software|hardware|electronics|firmware|robotics?|frontend|backend|fullstack|ios|android|game|gameplay|devops|cloud|infrastructure|platform|security|cybersecurity|silicon|asic|fpga|compiler|it|technical|embedded|network|mlops|sre|qa|systems?|production|data|solutions?|linux|windows|creative)\b/;
  function techRole(role){
    return (/\b(engineer|architect|scientist|researcher|technician|administrator)\b/.test(role)&&(coreTech.test(role)||ai.test(role)))||
      /\b((data|bi|product|systems?|security|cybersecurity|soc|business systems?) analyst|(?:ux|ui|product|interaction|game|motion) designer|(?:ux|user|quant) researcher|(?:technical|product) (?:program )?(manager|owner)|creative technologist|technical (writer|author)|(?:technical|application|it) support|qa tester)\b/.test(role);
  }

  // Only a whole query can use a role alias. "Python software engineer" must
  // keep its extra constraint. Specific titles can match reordered words in
  // postings such as "Software Engineer II - Android".
  function roleFilter(query){
    const special=/^(ios|android|backend|fullstack|frontend|web|mobile|embedded|firmware|hardware|robotics?|game|gameplay)(?: (?:systems? |software )?engineer)?$/.exec(query);
    if(special){
      const area=special[1];
      const aliases={
        frontend:/\b(frontend|web engineer)\b/,web:/\b(web|frontend)\b/,
        mobile:/\b(mobile|ios|android|react native|flutter)\b/,
        embedded:/\b(embedded|firmware)\b/,robotics:/\b(robotics?|mechatronics)\b/,
        game:/\b(games?|gameplay|unity|unreal)\b/
      };
      return role=>/\bengineer\b/.test(role)&&(aliases[area]?.test(role)??contains(role,area))&&
        !/\b(engineer manager|product manager|(?:qa|test) engineer)\b/.test(role);
    }
    switch(query){
      case 'tech': case 'technology': case 'all tech': case 'it': case 'tech jobs':
      case 'tech roles': case 'technology jobs': case 'technology roles': case 'it jobs': case 'it roles':
        return techRole;
      case 'software': case 'software engineer': case 'swe':
        return role=>/\b((software|backend|frontend|fullstack|mobile|ios|android|web) engineer|swe)\b/.test(role)&&
          !/\b(engineer manager|product manager|in test)\b/.test(role);
      case 'data analyst': case 'data analytics': case 'bi analyst':
        return role=>/\b(data analys(?:t|is|tics)|(?:bi|analytics) analyst)\b/.test(role);
      case 'data engineer':
        return role=>/\bdata (?:platform |pipeline |infrastructure )?engineer\b/.test(role);
      case 'data scientist':
        return role=>/\bdata scientist\b/.test(role)&&!/\bmanager\b/.test(role);
      case 'ai engineer': case 'ml engineer': case 'ai ml engineer': case 'ml ai engineer':
        return role=>ai.test(role)&&/\bengineer\b/.test(role)&&!/\b(manager|researcher|qa)\b/.test(role);
      case 'ai researcher': case 'ml researcher': case 'ai ml researcher': case 'ml ai researcher':
      case 'ai research': case 'ml research':
        return role=>ai.test(role)&&/\b(researcher|research intern(?:ship)?|applied scientist)\b/.test(role);
      case 'ai research engineer': case 'ml research engineer':
        return role=>ai.test(role)&&/\bresearch engineer\b/.test(role);
      case 'ai': case 'ml': return role=>ai.test(role)&&techRole(role);
      case 'ux designer': case 'ui designer': case 'ui ux designer': case 'ux ui designer':
      case 'ux design': case 'ui design': case 'product designer': case 'interaction designer':
        return role=>/\b(ui|ux|web|product|interaction) design(?:er)?\b/.test(role)&&!/\bdesign engineer\b/.test(role);
      case 'ux researcher': case 'user researcher': case 'user research': case 'ux research': case 'uxr':
        return role=>/\b(ux|user|design) research(?:er)?\b/.test(role);
      case 'product manager': case 'product management': case 'product owner':
        return role=>/\bproduct (manager|management|owner)\b/.test(role);
      case 'technical program manager': case 'tpm':
        return role=>/\b((technical|technology|engineer) program manager|tpm)\b/.test(role);
      case 'qa': case 'qa engineer': case 'software tester': case 'qa tester': case 'sdet':
      case 'test engineer': case 'test automation engineer': case 'software test engineer':
        return role=>/\b(qa|sdet|software (test|tester|engineer in test)|test automation|automation test|test engineer)\b/.test(role)&&
          !/\b(board|hardware|silicon|electronics|manufacturing|firmware)\b/.test(role);
      case 'cloud engineer':
        return role=>/\b(cloud|devops|platform|sre|infrastructure|mlops) (?:support )?engineer\b/.test(role);
      case 'cybersecurity': case 'cybersecurity analyst': case 'security analyst': case 'cybersecurity engineer':
        return role=>/\b((cybersecurity|security|information security) (?:operations )?(engineer|analyst|specialist)|soc analyst)\b/.test(role);
      case 'technical writer': case 'documentation engineer': case 'technical author':
        return role=>/\b(technical (writer|author|writing)|documentation (engineer|writer|specialist)|docs engineer)\b/.test(role);
      case 'tech support': case 'it support': case 'technical support': case 'technical support engineer':
      case 'it support engineer': case 'support engineer': case 'help desk': case 'helpdesk':
      case 'technical support specialist': case 'it support specialist':
        return role=>/\b((tech|technical|it|application|software|systems?|desktop) support|help ?desk|service desk|support engineer)\b/.test(role);
      case 'solutions engineer': case 'solution engineer': case 'presales engineer': case 'sales engineer':
      case 'technical sales engineer': case 'presales consultant': case 'technical sales': case 'presales':
        return role=>/\b((solutions?|presales|technical sales|sales) engineer|presales consultant|solutions? consultant)\b/.test(role);
      case 'creative technologist': case 'creative engineer':
        return role=>/\b(creative (technologist|engineer|coder)|creative technology engineer)\b/.test(role);
      case 'game designer':
        return role=>/\b(game|gameplay) designer\b/.test(role);
      case 'customer success manager':
        return role=>/\b(customer success (manager|lead)|client success manager|csm)\b/.test(role);
      case 'business analyst':
        return role=>/\bbusiness (systems? |process |technology )?analyst\b/.test(role);
      case 'project manager':
        return role=>/\bproject (manager|management)\b/.test(role);
      case 'delivery manager':
        return role=>/\bdelivery manager\b/.test(role);
    }
    const terms=query.split(' ');
    return role=>terms.every(term=>contains(role,term));
  }
  // Suggest only titles seen in these same UK listings. Generic words like
  // 'engineer' or 'manager' alone cannot establish a useful connection.
  const generic = /^(?:an?|and|or|of|in|the|for|to|with|on|engineer|developer|specialist|analyst|designer|technician|consultant|researcher|research|scientist|architect|manager|owner|technologist|technical|technology|tech|senior|lead|principal|staff|ii|iii|iv|jobs?|roles?|london|uk|\d+)$/;
  function sharesTopic(term,role){
    // A department or team name alone doesn't make a position a data role.
    if(term==='user'||term==='ux')return /\b(ux|user research(?:er)?)\b/.test(role);
    if(term==='data')return /\bdata (?:analys(?:t|is|tics)|scientist|engineer|platform|governance|pipeline|infrastructure|architect|management|quality)\b/.test(role);
    if(term==='platform')return /\bplatform (engineer|architect)\b/.test(role);
    return contains(role,term);
  }
  function similarity(query){
    const terms=[...new Set(query.split(' ').filter(w=>!generic.test(w)))];
    // Don't suggest e.g. Android for iOS just because both say "software".
    const topics=terms.filter(w=>w!=='software'||terms.length===1);
    return role=>{
      if(!topics.length||!techRole(role))return 0;
      const shared=topics.filter(term=>sharesTopic(term,role)).length;
      return 2*shared+(ai.test(query)&&ai.test(role)?1:0);
    };
  }
  const entry = /\b(new grad(?:uate)?|graduate|apprentice(?:ship)?|trainee|entry level|early careers?|intern(?:ship)?|junior|placement|jr)\b/;
  const senior = /\b(senior|sr|snr|principal|staff|lead|head|director|vice president|vp|svp|chief|distinguished|engineer iii|engineer iv|engineering manager|data science manager|group product manager)\b/;
  function preference(keywords,level){
    const title=words(keywords);
    const query=normalise(title.replace(/\b(?:new grad(?:uate)?|graduate|junior|jr|sr|entry level|experienced|senior|intern(?:ship)?)\b/g,' ').trim().replace(/ +/g,' '));
    const match=roleFilter(query),similar=similarity(query);
    const early=['graduate','junior'].includes(level)||entry.test(title);
    return name=>{
      const role=words(name);
      if(!role || !query || /\b(talent pool|expression of interest|speculative application|general application)\b/.test(role))return null;
      const rank=senior.test(role)?'senior':entry.test(role)?'entry':'unknown';
      if(early&&rank==='senior')return null;
      const normal=normalise(role),matched=match(normal);
      const closeness=matched?0:similar(normal);
      if(!matched&&!closeness)return null;
      const wanted=early?'entry':level==='experienced'||senior.test(title)?'senior':'';
      return {level:rank,matched,score:closeness*4+(rank===wanted?2:0)+(contains(normal,query)?1:0)};
    };
  }
  function day(value){
    if(!value||!Number.isFinite(Date.parse(value)))return '';
    return ukDate.format(new Date(value));
  }
  function candidate(row,board,city,rank){
    const id=row?.id;
    if(!Number.isSafeInteger(id)||id<1||row.internal_job_id===null)return null;
    const title=plain(row.title),location=plain(row.location?.name);
    const fit=rank(title);
    if(!fit||!inArea(location,city))return null;
    const url=validLink(row.absolute_url,board,id);
    if(!url)return null;
    const expires=day(row.application_deadline),posted=day(row.first_published);
    if(row.application_deadline&&(!expires||(/^\d{4}-\d\d-\d\d$/.test(row.application_deadline)?
      expires<ukDate.format(new Date()):Date.parse(row.application_deadline)<=Date.now())))return null;
    if(posted&&Date.parse(row.first_published)>Date.now())return null;
    return {board,id,title,location,url,posted,expires,...fit};
  }
  function check(signal){
    if(signal?.aborted)throw signal.reason || new DOMException('Aborted','AbortError');
  }
  async function fetchJSON(path,signal){
    check(signal);
    const ctrl=new AbortController();
    const abort=()=>ctrl.abort();
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,9000);
    try{
      const res=await root.fetch(base+path,{credentials:'omit',referrerPolicy:'no-referrer',
        cache:'no-store',redirect:'error',signal:ctrl.signal});
      if([404,410].includes(res.status))return null;
      if(!res.ok)throw Error('board_unavailable');
      return await res.json();
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
    }
  }

  async function search({keywords,location='',level='any',signal}={}){
    check(signal);
    if(!words(keywords)||!/[a-z]/.test(words(keywords)))throw Error('input');
    const rank=preference(keywords,level);
    // Every new search rechecks the board. Never fall back to a cached vacancy.
    const lists=await Promise.allSettled(Object.keys(boards).map(async board=>{
      const data=await fetchJSON(board+'/jobs',signal);
      if(!Array.isArray(data?.jobs))throw Error('board_unavailable');
      return data.jobs.map(row=>candidate(row,board,location,rank)).filter(Boolean);
    }));
    check(signal);
    const failed=r=>r.status==='rejected';
    if(lists.every(failed))throw Error('boards_unavailable');
    const unique=new Map();
    for(const list of lists)if(!failed(list))for(const row of list.value)unique.set(row.url,row);
    const ranked=[...unique.values()].sort((a,b)=>b.score-a.score||b.posted.localeCompare(a.posted));
    const best=ranked.filter(item=>item.matched).slice(0,8);
    const details=await Promise.allSettled(best.map(async item=>{
      const {board,id}=item;
      const detail=await fetchJSON(`${board}/jobs/${id}`,signal);
      if(!detail)return null; // Post withdrawn between list and detail requests.
      const verified=candidate(detail,board,location,rank);
      if(!verified?.matched||detail.id!==id)return null;
      const ad=plain(detail.content);
      if(!ad)throw Error('empty_advert');
      const {title,url,posted,expires,level}=verified;
      return {source:'greenhouse',id,title,company:boards[board],location:verified.location,
        url,ad:ad.slice(0,8000),posted:posted||item.posted,expires:expires||item.expires,
        truncated:ad.length>8000,level};
    }));
    check(signal);
    const jobs=details.flatMap(r=>!failed(r)&&r.value?[r.value]:[]);
    if(!jobs.length&&details.some(failed))throw Error('details_unavailable');
    const alternatives=[];
    if(!jobs.length){
      const seen=new Set();
      for(const item of ranked){
        const key=words(item.title);
        if(item.matched||seen.has(key)||item.title.length>80||/[@<>\r\n]/.test(item.title))continue;
        seen.add(key);
        alternatives.push(item.title);
        if(alternatives.length===6)break;
      }
    }
    return {jobs,alternatives,checkedAt:new Date().toISOString(),partial:lists.some(failed)||details.some(failed)};
  }
  const api=Object.freeze({employers,search});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTBoards=api;
})(typeof window==='object'?window:globalThis);
