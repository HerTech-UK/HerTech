(() => {
  'use strict';
  const t=(en,zh)=>lang==='zh'?zh:en;
  const code=s=>esc(encodeURIComponent(s));
  const glyph={
    book:'M3 4h5q4 0 4 3v14q0-3-4-3H3ZM21 4h-5q-4 0-4 3v14q0-3 4-3h5Z',
    arrow:'M5 12h14m-6-6 6 6-6 6', map:'m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
    up:'M6 18 18 6M7 6h11v11', video:'M4 4h16v16H4zM10 9l5 3-5 3Z',
    tool:'m12 3 9 5-9 5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
    link:'m9 15 6-6M7 10l-2 2a5 5 0 0 0 7 7l2-2m3-3 2-2a5 5 0 0 0-7-7l-2 2'
  };
  const icon=(key,size=18)=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyph[key]}"/></svg>`;
  // Public domain Natural Earth, 1:50m, simplified to this projection. No tile requests.
  const coastline='M158,309 146,317 141,316 135,310 129,311 131,308 126,306 122,306 116,309 112,307 109,301 112,297 126,290 130,286 133,279 132,277 131,267 120,270 128,259 137,254 146,253 150,255 149,251 151,250 154,254 157,254 154,252 151,247 153,240 151,236 154,232 155,225 149,227 141,216 141,212 143,205 147,201 151,200 142,200 134,205 130,205 128,203 123,206 117,203 116,208 111,203 111,198 113,198 120,181 116,175 117,167 122,167 117,163 118,160 110,169 110,163 114,157 107,164 107,173 103,185 102,187 99,186 101,177 104,172 102,171 104,157 110,140 102,147 98,146 96,142 92,141 100,137 98,135 103,129 103,124 98,118 103,114 100,111 101,106 102,103 111,103 106,97 108,91 114,90 113,83 115,80 119,82 124,80 125,82 151,78 148,88 133,100 132,104 136,105 130,113 146,109 151,110 170,109 174,112 175,116 161,144 158,148 146,153 154,152 159,154 158,157 152,159 145,164 137,162 140,164 151,167 155,164 160,164 168,168 178,179 186,208 196,214 207,227 205,230 211,244 204,240 196,240 203,241 214,253 216,259 210,267 214,270 220,265 229,265 235,268 242,275 242,282 239,294 234,298 232,298 233,302 232,303 227,303 223,306 226,307 226,311 217,315 219,314 222,317 226,318 236,318 236,324 229,328 227,332 224,332 213,338 205,336 194,338 182,333 184,336 180,338 170,339 172,342 170,343 164,342 163,343 152,339 144,342 139,355 137,355 129,350 119,353 112,362 110,362 106,360 102,361 102,359 107,355 116,345 122,337 123,331 127,329 129,324 136,322 149,323 163,306ZM129,253 132,254 131,255 126,260 122,255 122,251 127,250ZM161,58 158,58 160,56 163,56ZM189,16 187,13 188,9 190,10ZM184,15 187,19 189,18 184,37 184,28 181,27 177,24 183,22 181,18 179,17 183,13ZM194,6 193,10 192,10 192,6ZM149,73 147,73 145,69 147,69ZM153,75 151,72 154,72ZM151,65 155,67 156,69 148,68 147,66 146,67 146,62 151,63ZM157,60 156,61 151,55ZM112,183 108,182 107,178 108,175 111,176ZM99,154 89,155 91,153 92,149 89,145 93,144 100,149ZM93,167 94,175 89,178 90,173 86,175 86,171ZM96,171 94,171 94,169 97,166 96,164 100,161ZM91,87 89,93 84,96 87,96 87,98 76,107 74,105 79,102 75,99 76,97 75,96 74,93 76,91 81,93 80,89 90,82ZM90,133 87,131 89,130ZM92,115 92,122 101,124 96,131 94,125 89,125 87,121 82,120 81,117 84,115 83,113 88,112 88,110 90,111ZM72,109 74,111 73,114 66,112 67,110ZM71,128 69,128 68,119 71,120ZM68,133 66,133 66,132ZM91,228 83,229 83,226 80,224 76,218 72,221 73,223 70,227 64,226 60,224 54,216 62,211 59,208 66,206 69,197 72,195 74,196 77,192 86,190 93,191 100,204 97,210 103,209 104,211 105,216 101,213 102,218 103,219 102,222 98,223 95,229ZM189,340 185,344 179,341 184,337Z';
  const neighbour='M20,234 14,232 19,231ZM72,195 69,197 66,206 59,208 62,211 54,216 60,224 64,226 70,227 73,223 72,221 76,218 80,224 83,226 83,229 89,228 92,229 88,233 92,245 94,266 91,279 86,286 89,289 78,292 77,289 76,292 66,294 64,297 56,303 49,301 50,306 42,311 32,314 29,313 22,314 28,308 17,310 27,301 17,305 13,304 12,301 21,293 12,293 12,290 16,288 23,289 21,284 26,279 42,275 38,272 35,276 27,275 21,278 29,270 31,267 29,266 32,261 39,257 28,256 26,253 21,253 23,251 17,250 17,246 24,244 21,242 21,240 27,237 27,235 21,235 22,228 20,229 19,225 17,226 17,224 19,222 27,221 32,221 35,224 38,221 47,223 45,220 53,214 54,210 48,211 42,209 50,202 50,197 52,193 62,192 62,190 63,190 65,194 63,199 67,196 66,190 70,188 70,186 77,190Z';
  const cityPoint=e=>Object.hasOwn(CITY_CENTRES,e.city)?CITY_CENTRES[e.city]:e.marker;
  function map(events,selectable=false){
    const seen=new Set(),pins=[];
    for(const e of events){
      const coords=cityPoint(e);
      if(!coords||seen.has(e.city))continue;
      const [lat,lng]=coords.map(Number);
      if(!Number.isFinite(lat+lng)||lng< -11||lng>2.5||lat<49.75||lat>61)continue;
      seen.add(e.city);
      const x=((lng+11)*19).toFixed(2), y=((61-lat)*33).toFixed(2);
      const control=selectable?`tabindex="0" role="button" aria-label="${esc(e.city)}"`:'';
      pins.push(`<g ${control} data-hd-pin="${esc(e.city)}" transform="translate(${x} ${y})"><title>${esc(e.city)}</title><circle r="10" opacity=".25"/><circle r="5.5" stroke="white" stroke-width="2"/></g>`);
    }
    return `<svg class="hd-uk" role="${selectable?'group':'img'}" aria-label="${esc(t('Cities with events','有活动的城市')+' · '+[...seen].join(', '))}" viewBox="0 0 265 380"><path d="${neighbour}" fill="#dfe5fa"/><path d="${coastline}" fill="#bbc9f8" stroke="#98afee" stroke-width="1.25" stroke-linejoin="round"/>${pins.join('')}</svg>`;
  }
  function resRow(r){
    const symbol=({Video:'video',Software:'tool',Article:'book',Course:'book'})[r.format]||'link';
    const label=lang==='zh'?({Video:'视频',Software:'软件',Article:'文章',Course:'课程',Website:'网站'})[r.format]:formatLabel(r.format);
    return `<a class="hd-row" href="#r-${code(r.id)}">
       <span class="hd-icon hd-${symbol}">${icon(symbol,21)}</span>
       <span class="hd-type"><strong>${esc(r.title)}</strong><small>${esc(label||r.format)} · ${esc(domain(r.url))}</small></span>${icon('arrow',16)}</a>`;
  }
  function activity(e){
    const count=db.groups.filter(g=>g.event_id===e.id).length;
    const cta=count?(lang==='zh'?count+' 个同行小组':count+(count===1?' group':' groups')):t('Start a group','发起组队');
    return `<a class="hd-row" data-hd-city="${esc(e.city)}" href="#uk-events?event=${code(e.id)}">
      <span class="hd-type"><small>${esc(e.city)} · ${esc(e.date)}</small><strong>${esc(e.name)}</strong></span>
      <span class="hd-go">${cta}${icon('arrow',15)}</span></a>`;
  }
  function home(events){
    const listings=db.resources.filter(r=>r.status==='approved');
    const ordered=[...listings.filter(r=>r.is_pick),...listings.filter(r=>!r.is_pick)];
    const picks=[];
    for(const cat of ['Learning','Job hunting','Tools','Communities & events']){
      const found=ordered.find(r=>r.category===cat);
      if(found)picks.push(found);
    }
    const show=picks.concat(ordered.filter(r=>!picks.includes(r))).slice(0,3);
    const upcoming=allEvents().filter(e=>e.ends>=ukDate());
    return `<section class="hd-discover" data-no-translate aria-label="${t('Explore the community','探索社区')}">
      <article class="hd-panel">
        <a class="hd-head" href="#resources"><h2>${icon('book',23)}${t('Resource library','资源库')}</h2><span>${t('Browse all','查看全部')}${listings.length?' · '+listings.length:''} ${icon('up',16)}</span></a>
        <div class="hd-body">${show.length?show.map(resRow).join(''):`<a class="hd-empty" href="#resources">${t('Find a course, a student licence or a job board. Share the tools you use.','找到编程课程、学生软件和求职网站，也可以分享你在用的工具。')}${icon('arrow')}</a>`}</div>
      </article>
      <article class="hd-panel hd-meet">
        <a class="hd-head" href="#uk-events"><h2>${icon('map',23)}${t('Event map','活动地图与组队')}</h2><span>${t('Explore','查看全部')}${upcoming.length?' · '+upcoming.length:''} ${icon('up',16)}</span></a>
        <div class="hd-split">
          <a href="#uk-events" class="hd-mini" aria-label="${t('Open UK events map','打开英国活动地图')}">${map(upcoming)}</a>
          <div class="hd-body">${events.length?events.map(activity).join(''):`<a class="hd-empty" href="#uk-events">${t('Find UK events and meet other members before you go.','找到感兴趣的英国科技活动，先认识同行的伙伴。')}${icon('arrow')}</a>`}</div>
        </div>
      </article>
    </section>`;
  }
  window.HTOfflineMap=(container,events)=>{
    container.innerHTML=`<div class="hd-offmap" data-no-translate>
      ${map(events,true)}
      <div class="hd-key"><strong>${t('UK cities','英国城市分布')}</strong><p>${t('City view only. Choose an event to meet the group.','标记为城市示意。选择活动，认识同行者。')}</p>
      <div class="hd-items">${events.map((e,i)=>`<button type="button" data-hd-city="${esc(e.city)}" data-ev-focus="${esc(e.id)}"><b>${i+1} · ${esc(e.city)}</b><span>${esc(e.name)}</span></button>`).join('')}</div></div>
    </div>`;
    const select=e=>{
      const pin=e.target.closest('[data-hd-pin]');
      if(!pin || (e.type==='keydown' && !['Enter',' '].includes(e.key)))return;
      e.preventDefault();
      const city=pin.dataset.hdPin;
      const filter=[...app.querySelectorAll('.ev-cities [data-action="city"]')].find(el=>el.dataset.topic===city);
      filter?.click();
      app.querySelector('#eventMap .hd-items button')?.focus({preventScroll:true});
    };
    container.addEventListener('click',select);
    container.addEventListener('keydown',select);
    return true;
  };
  function highlight(e) {
    const row=e.target.closest('[data-hd-city]');
    if(!row)return;
    const current=e.type==='mouseover'||e.type==='focusin';
    const parent=row.closest('.hd-offmap,.hd-meet');
    parent?.querySelectorAll('[data-hd-pin]').forEach(pin=>pin.classList.toggle('hd-highlight',current&&pin.dataset.hdPin===row.dataset.hdCity));
  }
  ['mouseover','mouseout','focusin','focusout'].forEach(type=>document.addEventListener(type,highlight));
  window.HTDiscovery=Object.freeze({home});
})();
