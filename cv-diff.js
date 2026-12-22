// Line numbers refer to each input, including blank lines. All returned text
// is plain CV text. Escape it at the rendering boundary.
(function(root){
  'use strict';
  const headings=[
    /^(?:summary|profile|about me|objective|个人简介|自我介绍|自我评价|个人概述|个人总结|求职意向)$/i,
    /^(?:experience|employment|employment history|work history|internships?|(?:工作|职业|实习|志愿)(?:经历|经验))$/i,
    /^(?:projects?|portfolio|open source contributions|(?:个人|技术|学术)?项目(?:经历|经验|成果)?|作品集)$/i,
    /^(?:education|qualifications|academic background|教育背景|教育经历|学历)$/i,
    /^(?:skills|competencies|technologies|toolkit|(?:专业|核心|技术)?技能)$/i,
    /^(?:certifications?|certificates?|证书|资格证书)$/i
  ];
  function lines(text){
    const rows=[];
    let section='',scope='',header=-1;
    for(const [i,line] of text.split(/\r\n?|\n/).entries()){
      const raw=line.trim();
      if(!raw)continue;
      const plain=raw.normalize('NFKC').replace(/^(?:#{1,6}\s+|[-+*–]\s+|[•▪●]\s*|\d{1,2}[.)]\s+)/,'')
        .replace(/\*\*|__|\x60/g,'').replace(/\s+/g,' ').trim()||raw;
      const name=plain.replace(/[:：]$/,'').trim();
      const label=name.replace(/^(?:(?:selected|technical|professional|work|personal|relevant|key|academic|research|industry|employment|career|core|additional|university) )+/i,'');
      const family=headings.findIndex(re=>re.test(name)||re.test(label));
      const title=family>=0||/^(?:awards|publications|languages|training|volunteering|achievements|interests|references|竞赛经历|获奖经历|语言|兴趣爱好|研究经历|志愿服务)$/i.test(name);
      if(title){
        section=name;
        scope=family>=0?String(family):name.toLowerCase();
        header=rows.length;
      }
      rows.push({raw,key:plain.toLowerCase(),num:i+1,section,scope,title,header,index:rows.length});
    }
    return rows;
  }

  // Consume occurrences once. An exact line stays with its original section
  // in preference to an identical line repeated elsewhere in the CV.
  function exact(before,after,key){
    const groups=new Map();
    for(const row of before){
      if(row.pair)continue;
      const id=key(row);
      if(!groups.has(id))groups.set(id,{items:[],next:0});
      groups.get(id).items.push(row);
    }
    for(const row of after){
      if(row.pair)continue;
      const group=groups.get(key(row));
      if(group&&group.next<group.items.length)pair(group.items[group.next++],row);
    }
  }
  function pair(a,b){
    a.pair=b;b.pair=a;
  }
  function join(group){
    group[0].wrapped=group.map(x=>x.raw).join('\n');
    for(const child of group.slice(1))child.continued=true;
  }
  // Longest increasing subsequence of original positions. Merely inserting
  // or removing lines must not turn all subsequent material into moves.
  function reordered(rows){
    const ends=[],previous=new Map(),moved=new Set(rows);
    for(const row of rows){
      let lo=0,hi=ends.length;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(ends[mid].pair.index<row.pair.index)lo=mid+1;else hi=mid;
      }
      previous.set(row,ends[lo-1]);
      ends[lo]=row;
    }
    for(let anchor=ends[ends.length-1];anchor;anchor=previous.get(anchor))moved.delete(anchor);
    return moved;
  }
  // Treat a line wrapped into several bullets (or joined again) as a single
  // formatting change when the words match. Do this before fuzzy pairing.
  function reflow(single,multiple){
    const groups=new Map();
    for(const row of single)if(!row.title&&!row.pair&&!row.continued){
      const key=row.scope+'|'+row.key.replace(/\s/g,'');
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(row);
    }
    if(!groups.size)return;
    for(const group of groups.values())group.reverse();
    for(const start of multiple){
      if(start.pair||start.title||start.continued)continue;
      let key=start.scope+'|'+start.key.replace(/\s/g,'');
      for(let j=start.index+1;j<multiple.length&&j<start.index+4;j++){
        const next=multiple[j];
        if(next.pair||next.title||next.scope!==start.scope)break;
        key+=next.key.replace(/\s/g,'');
        const match=groups.get(key)?.pop();
        if(!match)continue;
        pair(match,start);
        join(multiple.slice(start.index,j+1));
        start.reflow=true;
        break;
      }
    }
  }

  const filler=/^(?:i|my|the|with|for|and|in|on|from|as|an|of|by|to|was|a|at|using|used|responsible|worked|helped|team|built|created|managed|delivered|developed|designed|负责|参与|开发|项目|完成|设计|团队|使用)$/;
  function tokens(s){
    const set=new Set();
    for(const word of s.match(/[\p{Script=Han}]+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+(?:\+\+|#)?/gu)||[]){
      if(/^\p{Script=Han}/u.test(word)){
        for(let i=1;i<word.length;i++)set.add(word.slice(i-1,i+1));
      }else set.add(word.replace(/([a-z]{4})s$/,'$1'));
    }
    for(const word of set)if(filler.test(word))set.delete(word);
    return set;
  }
  // Match only related content. Prefer explicit add/remove over assigning an
  // unrelated achievement to a job just because both occupied the same line.
  function edits(before,after){
    const index=new Map(),candidates=[];
    function consider(prev,row,similarity,group){
      if(similarity>=0.4)candidates.push({prev,row,similarity,group,distance:Math.abs(row.index-prev.index)});
    }
    // A profile may expand two sentences into one paragraph, or a paragraph
    // may become bullets. Require independent evidence for every line joined.
    function groups(single,parts,isMerge){
      if(!single.related||single.related.size<2)return;
      for(const first of single.related){
        if(!single.related.has(parts[first.index+1]))continue;
        const seen=new Set();
        let hits=0;
        for(let j=first.index;j<first.index+4;j++){
          const part=parts[j];
          if(!single.related.has(part))break;
          let added=0;
          for(const word of part.words)if(!seen.has(word)){
            seen.add(word);
            if(single.words.has(word))added++;
          }
          if(added<2)break;
          hits+=added;
          if(j===first.index)continue;
          consider(isMerge?first:single,isMerge?single:first,
            2*hits/(seen.size+single.words.size),parts.slice(first.index,j+1));
        }
      }
    }
    for(const row of before){
      if(row.pair||row.continued||row.title)continue;
      row.words=tokens(row.key);
      for(const word of row.words){
        if(!index.has(word))index.set(word,[]);
        index.get(word).push(row);
      }
    }
    for(const row of after){
      if(row.pair||row.continued||row.title)continue;
      const words=row.words=tokens(row.key),overlap=new Map();
      for(const word of words){
        const matches=index.get(word);
        if(!matches||matches.length>40)continue;
        for(const prev of matches){
          if(prev.scope&&row.scope&&prev.scope!==row.scope)continue;
          overlap.set(prev,(overlap.get(prev)||0)+1);
        }
      }
      for(const [prev,hits] of overlap){
        const size=prev.words.size+words.size;
        const similarity=2*hits/size;
        // A single distinctive term can be a whole short entry, e.g. a
        // one-skill list extended by the applicant. Dates alone cannot.
        const short=prev.words.size===1?prev.words:words;
        if(hits===1&&(short.size!==1||size>4||!/[a-z]{3}|\p{Script=Han}/u.test(short.values().next().value)))continue;
        consider(prev,row,similarity);
        if(hits>=2&&row.scope===prev.scope){
          const [single,part]=words.size>prev.words.size?[row,prev]:[prev,row];
          if(single.words.size>=part.words.size+2&&hits*2>=part.words.size)
            (single.related??=new Set()).add(part);
        }
      }
    }
    for(const row of after)groups(row,before,true);
    for(const prev of before)groups(prev,after,false);
    candidates.sort((a,b)=>b.similarity-a.similarity||a.distance-b.distance);
    const used=r=>r.pair||r.continued;
    for(const {prev,row,group} of candidates){
      if(used(prev)||used(row)||group?.some(used))continue;
      pair(prev,row);
      if(group)join(group);
    }
  }

  function compare(beforeString,afterString){
    if(beforeString===afterString)return [];
    const before=lines(beforeString),after=lines(afterString);
    // Reserve common edges before pairing duplicates in the middle. A
    // copied conclusion in a new profile should be shown as an addition.
    const identical=(a,b)=>a&&b&&!a.pair&&!b.pair&&a.scope===b.scope&&a.raw===b.raw;
    for(let i=0;identical(before[i],after[i]);i++)pair(before[i],after[i]);
    for(let i=1;identical(before.at(-i),after.at(-i));i++)pair(before.at(-i),after.at(-i));
    exact(before,after,row=>row.scope+'|'+row.raw);
    exact(before,after,row=>row.scope+'|'+row.key);
    exact(before,after,row=>row.key);
    exact(before.filter(r=>r.title),after.filter(r=>r.title),row=>row.scope);
    const measured=row=>/\d/.test(row.key)&&/\p{L}{2}/u.test(row.key);
    exact(before.filter(measured),after.filter(measured),row=>row.scope+'|'+row.key.replace(/\d+/g,'#'));
    reflow(before,after);
    reflow(after,before);
    edits(before,after);

    // A reordered section is one structural change regardless of its length.
    const paired=after.filter(row=>row.pair);
    const blocks=reordered(paired.filter(row=>row.title));
    const inBlock=row=>blocks.has(after[row.header]);
    const moved=reordered(paired.filter(row=>!inBlock(row)));
    const changes=[];
    function add(type,a,b){
      const item={type,before:a?.wrapped||a?.raw||'',after:b?.wrapped||b?.raw||'',
        from:a?.num??null,to:b?.num??null,section:(b||a).section};
      const last=changes[changes.length-1];
      if(type==='move'&&last?.type===type&&last.section===item.section&&
        before[a.index-1]?.num===last.endFrom&&after[b.index-1]?.num===last.endTo){
        last.before+='\n'.repeat(item.from-last.endFrom)+item.before;
        last.after+='\n'.repeat(item.to-last.endTo)+item.after;
        last.endFrom=item.from;
        last.endTo=item.to;
      }else changes.push({...item,endFrom:item.from,endTo:item.to});
    }
    for(const row of after){
      if(row.continued)continue;
      const prev=row.pair;
      if(!prev)add('add',null,row);
      else if(row.reflow||prev.reflow)add('format',prev,row);
      else if(!row.title&&row.key!==prev.key)add('edit',prev,row);
      else if((prev.index!==row.index||prev.num!==row.num)&&(inBlock(row)||moved.has(row)))add('move',prev,row);
      else if(row.raw!==prev.raw)add('format',prev,row);
    }
    for(const row of before)if(!row.pair&&!row.continued)add('remove',row,null);
    return changes.map(({endFrom,endTo,...change})=>change);
  }
  const api=Object.freeze({compare});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTCvDiff=api;
})(globalThis);
