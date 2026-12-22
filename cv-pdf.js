// A single-column A4 document made from the reviewed CV string alone.
// PDF standard fonts keep the text searchable without loading fonts or services.
(function(root){
  'use strict';
  const odd='€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';
  const hex=(n,width=2)=>n.toString(16).padStart(width,'0');
  function byte(ch){
    const n=ch.charCodeAt(0);
    if((n>=32&&n<=126)||(n>=160&&n<=255))return n;
    const i=odd.indexOf(ch);
    if(n===0||i<0)throw new Error('charset'); // fall back to browser printing
    return 128+i;
  }
  // Printable ASCII advances of standard Helvetica (in thousandths of an em).
  // For extended characters reserve a full em to allow for font substitution.
  const widths=[
    [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
     556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,
     1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,
     667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,
     333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,
     556,556,333,500,278,556,500,722,500,500,500,334,260,334,584],
    [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,
     556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,
     975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,
     667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,
     333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,
     611,611,389,556,333,611,556,778,556,556,500,389,280,389,584]
  ];
  const ink='0.11 0.15 0.23',navy='0.06 0.11 0.22',blue='0.13 0.26 0.51';
  const styles={
    name:{size:23,leading:29,gap:0,bold:true,colour:navy,keep:true},
    section:{size:12.5,leading:19,gap:10,bold:true,colour:blue,keep:true},
    role:{size:11,leading:15,gap:6,bold:true,colour:navy,keep:true},
    contact:{size:10,leading:14,gap:2,colour:blue},
    bullet:{size:10.7,leading:14.5,gap:2,indent:12,colour:ink},
    body:{size:10.7,leading:14.5,gap:2,colour:ink}
  };
  const heading=/^(?:(?:relevant|professional|technical|personal|key|core|work|academic|selected|career|additional|volunteer|research|industry|employment|other|leadership|project|practical|further) )*(?:projects?|skills|experience|education|qualifications|training|profile|summary|employment|history|certifications|achievements|awards|languages|volunteering|publications|interests|references|portfolio|about me|competitions|courses|activities|research|leadership)[:]?$/i;
  function kind(line,first){
    if(/^(?:[-*•–]|\d+[.)])\s/.test(line))return 'bullet';
    if(heading.test(line)||/^#{1,3} /.test(line))return 'section';
    if(/@|https?:\/\/|www\.|^\+[\d ]{6}/i.test(line)&&line.length<160)return 'contact';
    if(first&&line.length<=90&&!/\d|[|;:]/.test(line))return 'name';
    if(line.length<150&&/\b(?:19|20)\d\d\b/.test(line)&&/[|–—]| - |Present\b/.test(line))return 'role';
    if(line.length<54&&/^[A-Z][A-Z &/-]{3,}$/.test(line))return 'section';
    return 'body';
  }

  function wrap(line,style){
    const advances=widths[style.bold?1:0],rows=[];
    let start=0;
    while(start<line.length){
      const indent=rows.length&&style.indent||0;
      const max=(490-indent)*1000/style.size;
      let width=0,end=start,space=-1;
      while(end<line.length){
        const unit=advances[byte(line[end])-32]||1000;
        if(width+unit>max)break;
        width+=unit;
        if(line[end]===' ')space=end;
        end++;
      }
      if(end<line.length&&space>start)end=space;
      rows.push({indent,value:line.slice(start,end)});
      start=end;
      while(line[start]===' ')start++;
    }
    return rows;
  }

  function blocks(text){
    if(typeof text!=='string'||text.length>40000)throw new Error('length');
    const result=[];
    let gap=0;
    for(const raw of text.normalize('NFC').split(/\r\n?|\n/)){
      const line=raw.replace(/[ \t]+/g,' ').replace(/^ | $/g,'');
      if(!line){gap=5;continue;}
      const type=kind(line,!result.length),style=styles[type];
      result.push({type,style,gap:Math.max(gap,style.gap),lines:wrap(line,style)});
      gap=0;
    }
    if(!result.length)throw new Error('length');
    return result;
  }

  function layout(parts){
    const pages=[];
    let stream='',y;
    function newPage(){
      if(stream)pages.push(stream);
      if(pages.length>=50)throw new Error('length');
      stream='0.15 0.28 0.53 RG 1.7 w 50 801 m 545 801 l S\n';
      y=788;
    }
    newPage();
    const floor=48;
    // Keep a section with its date heading and first bullet. Allow large
    // paragraphs to continue across pages, keeping the opening lines here.
    function needed(index,depth=2){
      const part=parts[index];
      if(!part)return 0;
      const {lines,style,gap}=part;
      return gap+style.leading*(lines.length>8?3:lines.length)+
        (depth&&style.keep?needed(index+1,depth-1):0);
    }
    parts.forEach(({type,style,gap,lines},i)=>{
      if(y<788&&y-needed(i)<floor)newPage();
      if(y<788)y-=gap;
      lines.forEach(({indent,value},j)=>{
        if(y-style.leading<floor)newPage();
        const x=50+indent,base=(y-style.size).toFixed(2);
        // Hex literals keep parentheses, backslashes and any PDF-like input inert.
        const encoded=Array.from(value,ch=>hex(byte(ch))).join('');
        stream+='BT /'+(style.bold?'B':'R')+' '+style.size+' Tf '+style.colour+' rg '+x+' '+base+' Td <'+encoded+'> Tj ET\n';
        if(type==='section'&&j===lines.length-1){
          const line=(y-style.size-3).toFixed(2);
          stream+='0.79 0.83 0.9 RG 0.5 w 50 '+line+' m 545 '+line+' l S\n';
        }
        y-=style.leading;
      });
    });
    pages.push(stream);
    return pages;
  }

  function unicodeMap(){
    const extras=[];
    for(const [i,ch] of [...odd].entries())if(ch!=='\0')extras.push('<'+hex(i+128)+'> <'+hex(ch.charCodeAt(0),4)+'>');
    return '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n'+
      '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n'+
      '/CMapName /CVLatin def\n/CMapType 2 def\n1 begincodespacerange\n<00> <ff>\nendcodespacerange\n'+
      '2 beginbfrange\n<20> <7e> <0020>\n<a0> <ff> <00a0>\nendbfrange\n'+
      extras.length+' beginbfchar\n'+extras.join('\n')+'\nendbfchar\nendcmap\n'+
      'CMapName currentdict /CMap defineresource pop\nend\nend\n';
  }
  function create(text){
    const pages=layout(blocks(text));
    const stream=body=>'<< /Length '+body.length+' >>\nstream\n'+body+'endstream';
    const font=name=>'<< /Type /Font /Subtype /Type1 /BaseFont /'+name+' /Encoding /WinAnsiEncoding /ToUnicode 5 0 R >>';
    const objects=[
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(6+i*2)+' 0 R').join(' ')+'] >>',
      font('Helvetica'),font('Helvetica-Bold'),stream(unicodeMap())
    ];
    for(const content of pages){
      objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>',stream(content));
    }
    // Object syntax and streams are ASCII, so byte offsets equal string offsets.
    let doc='%PDF-1.4\n';
    const offsets=['0000000000 65535 f '];
    objects.forEach((body,i)=>{
      offsets.push(String(doc.length).padStart(10,'0')+' 00000 n ');
      doc+=(i+1)+' 0 obj\n'+body+'\nendobj\n';
    });
    const xref=doc.length;
    doc+='xref\n0 '+offsets.length+'\n'+offsets.join('\n')+'\ntrailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
    return new TextEncoder().encode(doc);
  }
  const api=Object.freeze({create});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.HTCvPDF=api;
})(globalThis);
