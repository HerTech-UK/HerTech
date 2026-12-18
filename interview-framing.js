// Opt-in camera framing. Only a status leaves this module. Images never leave the device.
// Pico 2013 cascade and algorithm © Nenad Markus, MIT. See vendor/facefinder.LICENSE.txt.
(() => {
  'use strict';
  let cachedModel;

  // This release uses 468 depth-six trees, each with 63 pixel comparisons,
  // 64 leaf weights and one rejection threshold, all in little-endian format.
  async function loadModel(signal) {
    if (cachedModel) return cachedModel;
    const response = await fetch('/vendor/facefinder.bin', {
      mode:'same-origin', credentials:'omit', redirect:'error', signal
    });
    if (!response.ok) throw Error();
    const buffer = await response.arrayBuffer();
    const header = new Int32Array(buffer,0,4);
    if (buffer.byteLength!==239632 || header[2]!==6 || header[3]!==468) throw Error();
    cachedModel = {offsets:new Int8Array(buffer), weights:new Float32Array(buffer)};
    return cachedModel;
  }

  // Pixel comparisons only. No face descriptors, recognition or tracking between frames.
  function locate(pixels,w,h,model) {
    const {offsets,weights} = model;
    function evaluate(x,y,size) {
      let score=0, threshold=0;
      for (let tree=4; tree<weights.length; tree+=128) {
        let node=1;
        for (let depth=0; depth<6; depth++) {
          const k=(tree+node-1)*4;
          const a=(y+((offsets[k]*size)>>8))*w+x+((offsets[k+1]*size)>>8);
          const b=(y+((offsets[k+2]*size)>>8))*w+x+((offsets[k+3]*size)>>8);
          node=node*2+(pixels[a]<=pixels[b]?1:0);
        }
        score+=weights[tree+node-1];
        threshold=weights[tree+127];
        if (score<=threshold) return 0;
      }
      return score-threshold;
    }

    const groups=[];
    const limit=Math.min(w,h);
    for (let size=Math.max(21,Math.round(limit*0.18)); size<=limit; size=Math.ceil(size*1.13)) {
      const step=Math.max(2,Math.round(size*0.095)), edge=Math.ceil(size/2);
      for (let y=edge; y<=h-edge; y+=step) {
        for (let x=edge; x<=w-edge; x+=step) {
          const confidence=evaluate(x,y,size);
          if (confidence<=0) continue;
          // Overlapping hits at neighbouring scales support the same box.
          const hit=groups.find(g=>Math.hypot(g.x-x,g.y-y)<size*0.44);
          if (hit) {
            const fraction=confidence/(confidence+hit.score);
            hit.x+=(x-hit.x)*fraction;
            hit.y+=(y-hit.y)*fraction;
            hit.size+=(size-hit.size)*fraction;
            hit.score+=confidence;
            hit.count++;
          } else groups.push({x,y,size,score:confidence,count:1});
        }
      }
    }
    return groups.filter(g=>g.count>=2 && g.score>=5);
  }

  function analyse(rgba,w,h,model) {
    const pixels=new Uint8Array(w*h);
    let sum=0;
    for (let i=0,p=0; i<pixels.length; i++,p+=4) {
      const luma=(rgba[p]*54+rgba[p+1]*183+rgba[p+2]*19)>>8;
      pixels[i]=luma;
      sum+=luma;
    }
    if (sum/pixels.length<32) return 'dark';
    if (sum/pixels.length>232) return 'bright';
    if (!model) return 'guide';
    const faces=locate(pixels,w,h,model);
    if (!faces.length) return 'missing';
    if (faces.length>1) return 'multiple';
    const {x,y,size}=faces[0];
    if (size>Math.min(w,h)*0.78) return 'close';
    if (size<h*0.27) return 'far';
    if (Math.abs(x/w-0.5)>0.21 || y/h<0.24 || y/h>0.66) return 'offcenter';
    return 'ok';
  }

  function start(video,onChange) {
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d',{willReadFrequently:true,alpha:false});
    const controller=new AbortController();
    let stopped=false, timer, model, previous, candidate, stable=0;
    function emit(status) {
      if (stopped) return;
      const faceSupported=!!model;
      const key=status+':'+faceSupported;
      stable=key===candidate?stable+1:1;
      candidate=key;
      // Ignore a single dropped detection while the speaker turns their head.
      if (key===previous || (previous && stable<2)) return;
      previous=key;
      onChange({status,faceSupported});
    }
    function sample() {
      // Mirror the crop used by a centred object-fit:cover self-view.
      const vw=video.videoWidth, vh=video.videoHeight;
      if (document.hidden || !vw || !vh || video.readyState<2) return;
      const ratio=video.clientWidth && video.clientHeight && getComputedStyle(video).objectFit==='cover'
        ?video.clientWidth/video.clientHeight:vw/vh;
      const sw=Math.min(vw,vh*ratio), sh=Math.min(vh,vw/ratio);
      const scale=208/Math.max(sw,sh);
      const w=Math.max(1,Math.round(sw*scale)), h=Math.max(1,Math.round(sh*scale));
      if (canvas.width!==w) canvas.width=w;
      if (canvas.height!==h) canvas.height=h;
      context.drawImage(video,(vw-sw)/2,(vh-sh)/2,sw,sh,0,0,w,h);
      const frame=context.getImageData(0,0,w,h);
      context.clearRect(0,0,w,h);
      emit(analyse(frame.data,w,h,model));
    }
    function tick() {
      if (stopped) return;
      try { sample(); }
      catch { model=null; emit('guide'); return; }
      if (!stopped) timer=setTimeout(tick,520);
    }
    if (context) {
      loadModel(controller.signal).then(value=>{if (!stopped) model=value;}).catch(()=>{ /* Keep light hints offline. */ });
      timer=setTimeout(tick,120);
    } else timer=setTimeout(()=>emit('guide'),0);
    return () => {
      stopped=true;
      controller.abort();
      clearTimeout(timer);
      canvas.width=canvas.height=0;
      model=null;
    };
  }

  window.HTFraming=Object.freeze({start});
})();
