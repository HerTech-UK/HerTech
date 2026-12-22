// Local text formatting only. Input must come from a member's own confirmed
// notes. Neither selecting a topic nor completing an exercise supplies facts.
(function(root){
  'use strict';
  // Exact section aliases prevent e.g. a new job landing in Volunteer Experience.
  // Participation alone does not justify a heading such as Awards.
  const sections={
    project:['Projects','项目经历',/^(?:(?:selected|key|technical|personal|academic|relevant|university|side) )*projects?$|^项目(?:经历|经验|成果)?$|^个人项目$/],
    competition:['Competitions','竞赛经历',/^(?:competitions?|hackathons?|competitions (?:&|and) (?:awards|hackathons)|(?:awards|hackathons) (?:&|and) competitions|(?:比赛|竞赛)(?:经历|经验|成果)?|竞赛与获奖)$/],
    open:['Open source contributions','开源贡献',/^(?:open[- ]source(?: contributions?| projects?| work)?|开源(?:项目|经历|贡献)?)$/],
    volunteer:['Volunteering','志愿服务',/^(?:volunteer(?:ing)?(?: work| experience| roles)?|voluntary work|(?:公益|志愿者?)(?:服务|活动|工作|经历)?)$/],
    portfolio:['Portfolio','作品集',/^(?:portfolio|selected work|portfolio projects|作品集|个人作品|精选作品)$/],
    research:['Research experience','研究经历',/^(?:(?:academic )?research(?: experience| projects?| work)?|(?:研究|科研)(?:经历|经验|项目|成果)?)$/],
    community:['Community involvement','社区活动',/^(?:community(?: engagement| activities| involvement| work| experience| leadership)?|extracurricular activities|(?:社区|社团)(?:活动|经历|贡献|参与))$/],
    certificate:['Certifications','资格证书',/^(?:(?:professional )?(?:certificates|certifications|qualifications)|licen[cs]es (?:and|&) certifications|education (?:and|&) certifications|(?:资格|专业|职业资格|技能)?证书|专业认证|资质认证)$/],
    work:['Work experience','工作经历',/^(?:(?:(?:relevant|professional|work|employment|industry|career) )*experience|employment(?: history)?|work history|(?:工作|职业)(?:经历|经验))$/],
    skill:['Skills','技能',/^(?:(?:(?:technical|key|core|professional|relevant) )?(?:skills|competencies|technologies)|(?:技术|专业|核心)?技能|技能专长)$/]
  };
  const kinds=Object.keys(sections);
  const known=kind=>typeof kind==='string'&&Object.hasOwn(sections,kind);
  const han=/\p{Script=Han}/u;
  const control=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u202a-\u202e\u2066-\u2069]/;
  const placeholder=/\[[^\]]*\]|【待|\{\{|\b(?:TODO|TBD|TBC|XX+)\b|\bX\s*%|待(?:补充|确认|核实|填写|完成)|_{3,}|\d\s*[%％]?\s*[?？]/i;
  const unknown=/^(?:n\/?a|unknown|not sure|not applicable|none|unsure|pending|to be confirmed|暂无|未知|不确定|不清楚|无结果)[.。!?！？]*$/i;
  // Check each clause so that a completed action cannot hide a future one.
  // A measured negative result ("no significant change") is still evidence.
  const future=/^(?:(?:i|we|it|the (?:team|project))(?:['’](?:m|re|s|d|ve))?\s+)?(?:(?:am |are |is |have |has )?(?:currently |still )?(?:going to|about to|planning (?:to|on)|working on|aiming to|preparing to|hoping to|looking to|intending to|in the process of|yet to)\b|(?:plan(?:ned)?|intend|hope|want|aim|expect|would like|like) to\b|plan on\b|to (?:do|complete|build|start)\b|expected (?:to|outcome|result))/i;
  const pending=/\b(?:will|shall|not yet|not (?:done|finished|completed)|pending$|in progress|i['’]ll|we['’]ll)\b|^(?:我|我们|团队)?(?:准备(?:去|做|学习|参加|开始|用|在)|正在|计划|将要|将会|打算|拟于|希望|预期|预计)|尚未|未完成|进行中|还没/i;
  const unperformed=/^(?:(?:i|we)\s+)?(?:(?:have |has )?never|have not|haven['’]t|did not|didn['’]t)\s+(?:used?|build|built|start(?:ed)?|finish(?:ed)?|completed?|implement(?:ed)?|develop(?:ed)?|work(?:ed)? on)\b|^(?:我|我们)?(?:未曾|没有|从未|没)(?:用过|使用|做过|完成|实现|开发|开始)/i;
  const incomplete=text=>text.split(/[。！？;；]|[.!?](?=\s|$)|\s+and\s+(?=i\b|we\b)/i)
    .some(part=>[future,pending,unperformed].some(pattern=>pattern.test(part.trim())));
  function fact(value,max){
    if(typeof value!=='string'||value.length>max||control.test(value))return '';
    const text=value.trim().replace(/^[-*•]\s+/,'').replace(/\s+/g,' ');
    if(text.length<2||!/[\p{L}\p{N}]/u.test(text)||placeholder.test(text)||unknown.test(text))return '';
    // A proof URL is accepted only in the dedicated field.
    return /(?:[a-z]+:\/\/|javascript:|data:text\/|<[/!a-z][^>]*>)/i.test(text)?'':text;
  }
  function validLink(value){
    if(value.length>500||!/^[a-z]+:\/\/[^/\s]/i.test(value)||/[\s\\<>"'\x60]|%(?:0a|0d)/i.test(value)||control.test(value))return false;
    try{
      const url=new URL(value);
      return (url.protocol==='http:'||url.protocol==='https:')&&!!url.hostname&&!url.username&&!url.password;
    }catch{return false;}
  }
  function preview(data){
    if(!data||typeof data!=='object')return '';
    const {kind='project',style='action',url=''}=data;
    if(!known(kind)||!['action','impact','plain'].includes(style)||typeof url!=='string')return '';
    const title=fact(data.project,100),action=fact(data.action,500),outcome=fact(data.outcome,360);
    const link=url.trim();
    if(!title||!action||!outcome||incomplete(action)||incomplete(outcome)||(link&&!validLink(link)))return '';
    const [first,last]=style==='impact'?[outcome,action]:[action,outcome];
    const separator=style==='plain'?'\n- ':/[.!?。！？]$/.test(first)?' ':han.test(first)?'。':'. ';
    return title+(link?' · '+link:'')+'\n- '+first+separator+last;
  }

  function sectionOf(line){
    const label=line.trim().replace(/^#{1,6}\s+/,'').replace(/[:：]$/,'').trim()
      .replace(/^(\*\*|__)(.+)\1$/,'$2').replace(/[:：]$/,'').trim().replace(/\s+/g,' ').toLowerCase();
    return kinds.find(kind=>sections[kind][2].test(label));
  }
  const titleOnly=line=>line.split(/ · https?:\/\//i)[0].trim().toLowerCase();
  // Detect the same facts even when the member changes order, bullets or URL.
  const signature=lines=>lines.flatMap(line=>line.toLowerCase().replace(/^\s*[•-]\s+/,'')
    .split(/[。！？]|[.!?](?=\s|$)/)).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean).sort().join('\n');
  function validEntry(line){
    if(typeof line!=='string'||line.length>1475)return false;
    const [header,...body]=line.split('\n');
    if(body.length<1||body.length>2||!body.every(row=>row.startsWith('- ')&&fact(row.slice(2),862)&&!incomplete(row.slice(2))))return false;
    const parts=header.split(/ · (?=https?:\/\/)/i);
    return parts.length<=2&&!!fact(parts[0],100)&&(parts.length===1||validLink(parts[1]));
  }
  function insert(text,entries){
    if(typeof text!=='string'||!text.trim()||text.length>20000||!Array.isArray(entries)||!entries.length)return '';
    const eol=text.includes('\r\n')?'\r\n':'\n';
    const source=text.trim().split(/\r\n?|\n/);
    const headings=source.map(sectionOf);
    const blocks=new Map(),seen=new Set();
    let length=text.trim().length;
    for(const entry of entries){
      if(!known(entry?.kind)||!validEntry(entry.line))return '';
      const {kind,line}=entry;
      length+=line.length+1;
      if(length>20000)return '';
      const [title,...body]=line.split('\n'),name=titleOnly(title),content=signature(body);
      const id=name+'\n'+content;
      if(seen.has(id)||source.some((row,i)=>titleOnly(row)===name&&
        (signature(source.slice(i+1,i+2))===content||signature(source.slice(i+1,i+3))===content)))return '';
      seen.add(id);
      if(!blocks.has(kind))blocks.set(kind,[]);
      blocks.get(kind).push(line);
    }
    // Resolve against the original headings before adding any user text.
    const output=[];
    for(const [i,row] of source.entries()){
      output.push(row);
      if(blocks.has(headings[i])){
        output.push(...blocks.get(headings[i]));
        blocks.delete(headings[i]);
      }
    }
    const first=headings.findIndex(Boolean);
    const chinese=first>=0?han.test(source[first]):han.test(text);
    for(const [kind,lines] of blocks)output.push('',sections[kind][chinese?1:0],...lines);
    const draft=output.join('\n').replace(/\n/g,eol);
    return draft.length<=20000?draft:'';
  }
  const api=Object.freeze({preview,insert});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTEvidence=api;
})(globalThis);
