// HerTech's local interview host. The rig uses a subset of the MPFB facial poses.
// Text and speech boundary events drive mouth poses. No microphone, video or external API.
const asset=name=>new URL('./'+name,import.meta.url).href;
const vs=`
attribute vec3 pos,normal;
attribute vec2 tex;
uniform vec3 angles;
uniform float kind,aspect,breath;
varying vec2 uv;
varying vec3 N,P,local;
vec3 rotate(vec3 p,vec3 a){
  vec3 s=sin(a),c=cos(a);
  p.yz=mat2(c.x,s.x,-s.x,c.x)*p.yz;
  p.xz=mat2(c.y,s.y,-s.y,c.y)*p.xz;
  p.xy=mat2(c.z,s.z,-s.z,c.z)*p.xy;
  return p;
}
void main(){
  float head=(kind==1.0||kind==10.)?0.0:smoothstep(1.43,1.54,pos.y);
  vec3 pivot=vec3(0.,1.509,.069);
  vec3 p=rotate(pos-pivot,angles*head)+pivot;
  p.y+=breath*smoothstep(1.34,1.57,p.y);
  N=rotate(normal,angles*head);
  P=p; local=pos; uv=tex;
  float scale=1.08/(1.20-p.z);
  float k=min(4.62,aspect*7.15);
  gl_Position=vec4(p.x*k*scale/aspect,(p.y-1.593)*k*scale,-p.z*3.0,1.);
}`;
const fs=`
precision highp float;
uniform sampler2D diffuse;
uniform float kind;
varying vec2 uv;
varying vec3 N,P,local;
void main(){
  vec3 n=normalize(N);
  vec3 key=normalize(vec3(-.74,.45,.74));
  vec3 fill=normalize(vec3(.76,.14,.66));
  vec3 eye=normalize(vec3(-P.x,1.646-P.y,1.2-P.z));
  float k=max(.0,dot(key,n)),f=max(.0,dot(fill,n));
  float glow=pow(max(0.,dot(normalize(key+eye),n)),26.);
  float rim=pow(max(0.,dot(n,normalize(vec3(.72,.48,-.54)))),3.);
  vec4 albedo=texture2D(diffuse,uv);
  vec3 light=vec3(.637,.625,.63)+vec3(.47,.44,.413)*k+vec3(.12,.132,.153)*f;
  vec3 v=albedo.rgb*light;
  if(kind==0.){
    float cheek=1.-smoothstep(.0,1.,length((vec2(abs(local.x),local.y)-vec2(.042,1.62))/vec2(.03,.024)));
    v=mix(v,vec3(.9,.41,.39),cheek*.17);
    float neck=1.-.25*(1.-smoothstep(.0,.057,abs(local.y-1.518)))*(1.-smoothstep(.01,.08,abs(local.x)));
    v=v*neck*vec3(.975,.977,.989)+vec3(.049,.04,.036)*glow+vec3(.24,.15,.08)*rim;
    float lip=(1.-smoothstep(.72,1.,length((vec2(local.x,local.y)-vec2(.0,1.579))/vec2(.026,.012))))*step(.135,local.z);
    v=mix(v,v*vec3(.96,.83,.88),lip);
  }else if(kind==1.||kind==10.){
    float line=abs(local.x)-(.075-(1.48-local.y)*.49);
    vec3 fabric=vec3(.11,.142,.29);
    if(kind==10.)fabric=vec3(.155,.195,.359);
    else if(line<0.)fabric=vec3(.96,.935,.865)*(.80+.18*smoothstep(.0,.022,-line));
    v=fabric*(light*.98+vec3(.16,.16,.23)*glow)+vec3(.12,.11,.23)*rim;
  }else if(kind==2.){
    if(albedo.a<.35) discard;
    vec2 iris=vec2(local.x-sign(local.x)*.034,local.y-1.651);
    float glint=1.-smoothstep(.0005,.0014,length(iris-vec2(-.0024,.0023)));
    float glint2=1.-smoothstep(.00015,.00085,length(iris-vec2(.0015,-.001)));
    v=albedo.rgb*vec3(.845,.925,.97)+vec3(.018)+vec3(.88,.91,.97)*glint+vec3(.55)*glint2;
  }else if(kind==3.||kind==4.){
    v=(kind==3.?vec3(.23,.14,.105):vec3(.12,.066,.069))*light;
  }else if(kind==5.){
    if(albedo.a<.29)discard;
    v=albedo.rgb*vec3(.53,.53,.49)*light+vec3(.067,.038,.023)+vec3(.23,.15,.088)*rim;
  }else if(kind==6.)v=albedo.rgb*vec3(.79,.77,.75)*light;
  else if(kind==7.)v=albedo.rgb*.53;
  else if(kind==8.||kind==9.){
    v=(kind==8.?vec3(.162,.108,.112):vec3(.81,.64,.415))*light+.35*vec3(glow);
  }else if(kind==11.){
    v=vec3(.82,.77,.71)*light+vec3(.33)*glow;
  }
  gl_FragColor=vec4(v,1.);
}`;

function spectacles(){
  const parts=[];
  // Swept wire frames. Blend a soft round brow into a narrower lower rim.
  function frame(kind){
    const v=[],indices=[];
    function tube(points,r){
      const n=v.length/6,sides=8;
      for(let i=0;i<points.length;i++){
        const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)];
        const tangent=b.map((x,j)=>x-a[j]);
        const normalise=x=>x.map(a=>a/Math.max(1e-9,Math.hypot(...x)));
        const u=normalise([tangent[1],-tangent[0],0]);
        const w=normalise([-tangent[2]*u[1],tangent[2]*u[0],tangent[0]*u[1]-tangent[1]*u[0]]);
        for(let j=0;j<sides;j++){
          const t=j*2*Math.PI/sides,dir=u.map((x,k)=>x*Math.cos(t)+w[k]*Math.sin(t));
          v.push(...p.map((x,k)=>x+r*dir[k]),...dir);
          if(i){const m=n+(i-1)*sides,x=m+j,y=m+((j+1)%sides);indices.push(x,y,x+sides,y,y+sides,x+sides);}
        }
      }
    }
    for(const s of [-1,1]){
      if(kind===8){
        const ring=[];
        const rounded=x=>Math.sign(x)*Math.pow(Math.abs(x),.84);
        for(let j=0;j<=64;j++){
          const a=j*Math.PI/32,c=rounded(Math.cos(a)),h=rounded(Math.sin(a));
          ring.push([s*(.0332+.0265*c*(1+.08*h)),1.6448+.0179*h+.0018*c,.162-.005*c]);
        }
        tube(ring,.00094);
        tube([[s*.059,1.653,.157],[s*.063,1.655,.153],[s*.073,1.653,.088],[s*.074,1.648,.04]],.0012);
      }else{
        tube([[s*.006,1.648,.167],[s*.004,1.65,.169],[0,1.651,.1693]],.00079);
        tube([[s*.0577,1.653,.158],[s*.062,1.653,.157]],.00125);
      }
    }
    parts.push({kind,vertices:new Float32Array(v),indices:new Uint16Array(indices),uv:new Float32Array(v.length/3),shapes:{}});
  }
  frame(8);frame(9);
  // Pearl studs move with the head, while the lapels follow the torso.
  const v=[],indices=[];
  for(const side of [-1,1]){
    const base=v.length/6;
    for(let i=0;i<=10;i++)for(let j=0;j<=16;j++){
      const lat=(i/10-.5)*Math.PI,a=j*Math.PI/8;
      const x=Math.cos(a)*Math.cos(lat),y=Math.sin(lat),z=Math.sin(a)*Math.cos(lat);
      v.push(.077*side+x*.0036,1.605+y*.0036,.063+z*.0036,x,y,z);
      const p=base+i*17+j;
      if(i<10&&j<16)indices.push(p,p+1,p+17,p+1,p+17,p+18);
    }
  }
  parts.push({kind:11,vertices:new Float32Array(v),indices:new Uint16Array(indices),uv:new Float32Array(v.length/3),shapes:{}});
  const collar=[],seams=[];
  for(const side of [-1,1]){
    const start=collar.length/6;
    const rows=[
      [1.501,.067,.08,.015],[1.49,.071,.102,.036],[1.479,.068,.116,.05],
      [1.468,.065,.125,.063],[1.464,.063,.105,.069],[1.462,.062,.12,.073],
      [1.45,.057,.11,.084],[1.44,.052,.101,.093],[1.42,.042,.083,.104],
      [1.4,.032,.065,.114],[1.35,.007,.019,.135],[1.32,.0,.0,.148]
    ];
    rows.forEach(([y,inner,outer,z],i)=>{
      collar.push(inner*side,y,z,-.36*side,.55,.78,outer*side,y,z-.005,.14*side,.62,.77);
      const p=start+i*2;
      if(i>0)seams.push(p-2,p-1,p,p-1,p,p+1);
    });
  }
  parts.push({kind:10,vertices:new Float32Array(collar),indices:new Uint16Array(seams),uv:new Float32Array(collar.length/3),shapes:{}});
  return parts;
}

function unpack(buffer){
  const size=new DataView(buffer).getUint32(0,true);
  const layout=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size)));
  const get=(Type,[start,count])=>new Type(buffer,4+size+start,count);
  return layout.map(m=>({
    kind:m.kind,vertices:get(Float32Array,m.vertices),indices:get(Uint16Array,m.indices),uv:get(Float32Array,m.uv),
    shapes:Object.fromEntries(Object.entries(m.shapes).map(([name,s])=>[name,{points:get(Int16Array,s),scale:s[2]}]))
  }));
}
const textureNames={0:'skin',2:'eyes',5:'hair',6:'teeth',7:'tongue'};
function getImage(url){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Avatar texture unavailable'));
    image.src=url;
  });
}
function renderer(gl,meshes,images){
  const program=gl.createProgram();
  const shader=(type,src)=>{
    const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Avatar shader: '+gl.getShaderInfoLog(s));
    gl.attachShader(program,s);gl.deleteShader(s);
  };
  shader(gl.VERTEX_SHADER,vs);shader(gl.FRAGMENT_SHADER,fs);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Avatar shader link failed');
  gl.useProgram(program);
  const attr=k=>gl.getAttribLocation(program,k),uniform=k=>gl.getUniformLocation(program,k);
  const pos=attr('pos'),normal=attr('normal'),tex=attr('tex');
  const angles=uniform('angles'),breath=uniform('breath'),aspect=uniform('aspect'),kind=uniform('kind');
  for(const l of [pos,normal,tex])gl.enableVertexAttribArray(l);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
  const array=gl.ARRAY_BUFFER,elements=gl.ELEMENT_ARRAY_BUFFER;
  function upload(type,values,dynamic=false){
    const b=gl.createBuffer();gl.bindBuffer(type,b);gl.bufferData(type,values,dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);return b;
  }
  for(const m of meshes){
    m.live=Object.keys(m.shapes).length>0;
    m.position=upload(array,m.vertices,m.live);
    m.tex=upload(array,m.uv);m.faces=upload(elements,m.indices);
    if(m.live)m.blend=new Float32Array(m.vertices.length);
    m.map=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,m.map);
    const image=images[m.kind];
    if(image)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    if(image&&(image.width&(image.width-1))===0&&(image.height&(image.height-1))===0){
      gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    }
  }
  function draw(pose,tilt,lift){
    const {width:w,height:h}=gl.canvas;
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform3fv(angles,tilt);gl.uniform1f(aspect,w/h);gl.uniform1f(breath,lift);
    for(const m of meshes){
      gl.uniform1f(kind,m.kind);gl.bindTexture(gl.TEXTURE_2D,m.map);gl.bindBuffer(array,m.position);
      if(m.live){
        const b=m.blend;b.set(m.vertices);
        const stride=m.kind===0?7:4;
        for(const key in pose){
          const shape=m.shapes[key];
          if(!shape||Math.abs(pose[key])<.001)continue;
          const v=shape.points,scale=pose[key]*shape.scale,s=scale/28;
          for(let i=0;i<v.length;i+=stride){
            const j=v[i]*6;
            b[j]+=s*v[i+1];b[j+1]+=s*v[i+2];b[j+2]+=s*v[i+3];
            if(stride===7){b[j+3]+=scale*v[i+4];b[j+4]+=scale*v[i+5];b[j+5]+=scale*v[i+6];}
          }
        }
        gl.bufferSubData(array,0,b);
      }
      gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(normal,3,gl.FLOAT,false,24,12);
      gl.bindBuffer(array,m.tex);gl.vertexAttribPointer(tex,2,gl.FLOAT,false,0,0);
      gl.bindBuffer(elements,m.faces);gl.drawElements(gl.TRIANGLES,m.indices.length,gl.UNSIGNED_SHORT,0);
    }
  }
  function release(){
    for(const m of meshes){
      gl.deleteBuffer(m.tex);gl.deleteBuffer(m.position);gl.deleteBuffer(m.faces);gl.deleteTexture(m.map);
    }
    gl.deleteProgram(program);
  }
  return {draw,release};
}

function phones(text){
  const pattern=/th|ch|sh|ph|ee|ea|oo|ou|ow|ai|ay|[a-z]|[0-9]|[\u3400-\u9fff]|[,.;:!?，。！？]/gi;
  const keys={aa:'a',E:'e',I:'iy',O:'o',U:'uwq',RR:'r',PP:'pbm',FF:'vf',SS:'sz',DD:'dtnl',kk:'kghcxj'};
  const clusters={th:'TH',ch:'CH',sh:'CH',ph:'FF',ee:'I',ea:'I',oo:'U',ou:'O',ow:'O',ai:'E',ay:'E'};
  const list=[];let at=0;
  for(const m of text.toLowerCase().matchAll(pattern)){
    const c=m[0],vowel=/[aeiou]/.test(c);
    const key=clusters[c]||Object.keys(keys).find(k=>keys[k].includes(c))||
      (/[,.;:!?，。！？]/.test(c)?'pause':['E','I','aa','O'][m.index%4]);
    list.push({key,at,index:m.index});
    at+=key==='pause'?.16:vowel?.112:c.charCodeAt(0)>256?.19:.069;
  }
  return list;
}
const gain={PP:.9,aa:.57,E:.53,I:.52,O:.58,U:.66,RR:.48,CH:.5,DD:.43,SS:.49,TH:.47,kk:.49,FF:.58};
const sin=Math.sin;
const clamp=x=>Math.max(0,Math.min(1,x));
export async function mount(container){
  const poster=document.createElement('img'),canvas=document.createElement('canvas');
  poster.alt='';poster.src=asset('poster.webp');canvas.setAttribute('aria-hidden','true');
  for(const e of [poster,canvas])e.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;object-fit:contain;object-position:50% 100%';
  poster.style.cssText+=';width:auto;max-width:none;left:50%;right:auto;transform:translateX(-50%)';
  container.append(poster);
  const still={speak(){},boundary(){},stop(){},dispose(){poster.remove();canvas.remove();}};
  let gl;
  try{gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'});}
  catch{return still;}
  if(!gl)return still;
  let scene;
  try{
    const [buffer,textures]=await Promise.all([
      fetch(asset('interviewer.bin'),{mode:'same-origin',credentials:'omit'}).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer();}),
      Promise.all(Object.entries(textureNames).map(async([k,name])=>[k,await getImage(asset(name+'.webp'))]))
    ]);
    if(!container.isConnected){poster.remove();gl.getExtension('WEBGL_lose_context')?.loseContext();return still;}
    scene=renderer(gl,[...unpack(buffer),...spectacles()],Object.fromEntries(textures));
  }catch{
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return still;
  }
  container.append(canvas);
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let raf=0,disposed=false,last=0,blinkAt=2.2,gazeAt=2.9,direction=1;
  let start=performance.now(),words=[],origin=0,speaking=false,level=0;
  const weights={};
  function resize(){
    const w=container.clientWidth||600,h=container.clientHeight||430;
    const d=Math.min(2,window.devicePixelRatio||1,1280/w,960/h);
    canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));last=0;
  }
  const observer=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;
  if(observer)observer.observe(container);else window.addEventListener('resize',resize);
  resize();
  function tick(now){
    if(disposed)return;
    raf=requestAnimationFrame(tick);
    if(document.hidden||last>0&&(now-last<(speaking?31:48)||motion.matches&&!speaking&&level<.001))return;
    const dt=last?Math.min(.1,(now-last)/1000):.03;last=now;
    const time=(now-start)/1000,t=motion.matches?0:time;
    if(t>blinkAt+.23)blinkAt=t+2.25+Math.random()*3;
    if(t>gazeAt+.56){gazeAt=t+1.4+Math.random()*2.75;direction*=-1;}
    const blink=Math.pow(sin(Math.PI*clamp((t-blinkAt)/.218)),1.4);
    const glance=direction*sin(Math.PI*clamp((t-gazeAt)/.56))**2;
    const elapsed=(now-origin)/1000;
    if(elapsed>Math.max(14,(words.at(-1)?.at||0)*2+6))speaking=false;
    level+=((speaking?1:0)-level)*(1-Math.exp(-dt*13));
    const targets={};
    if(speaking&&words.length){
      let i=words.length-1;while(i>0&&words[i].at>elapsed)i--;
      if(elapsed>words[words.length-1].at+.3)i=Math.floor(elapsed*9)%words.length;
      const key=words[i].key;
      if(key!=='pause')targets[key]=gain[key]||.6;
    }
    const mix=1-Math.exp(-dt*21);
    for(const key in gain)weights[key]=(weights[key]||0)*(1-mix)+(targets[key]||0)*mix;
    const tilt=[.013*sin(t*1.28)+.016*level*sin(t*5.1),.034*sin(t*.85)+.012*glance,.017*sin(t*.62+.34)-.007];
    const gaze=.12*glance+tilt[1]*1.53;
    const pose={...weights,blink,focus:.193,smile:.515-.25*level+.024*sin(t*1.7),cheek:.08,brow:.074+.09*level*(.5+.5*sin(t*4)),
      left:Math.max(0,gaze),right:Math.max(0,-gaze),down:Math.max(.005,.075-tilt[0]*1.5)};
    scene.draw(pose,tilt,.00135*sin(t*1.58));poster.hidden=true;poster.style.visibility='hidden';
  }
  function halt(){speaking=false;words=[];}
  function dispose(){
    if(disposed)return;
    disposed=true;cancelAnimationFrame(raf);observer?.disconnect();window.removeEventListener('resize',resize);scene.release();
    gl.getExtension('WEBGL_lose_context')?.loseContext();canvas.remove();poster.remove();
  }
  canvas.addEventListener('webglcontextlost',()=>{
    if(!disposed){
      cancelAnimationFrame(raf);poster.hidden=false;poster.style.visibility='visible';canvas.hidden=true;
      canvas.style.visibility='hidden';
    }
  });
  tick(performance.now());
  return {
    speak(text){words=phones(String(text||''));speaking=words.length>0;origin=performance.now();},
    boundary(index){const word=words.find(p=>p.index>=index);if(speaking&&word)origin=performance.now()-1000*word.at;},
    stop:halt,dispose
  };
}
