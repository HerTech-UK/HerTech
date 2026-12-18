'use strict';
// Run with node tests/navigation-ui.cjs. Exercise the real navigation and forms
// against a local site and a simulated member session. No requests are forwarded.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = 'https://hertech.test';
const site = path.resolve(__dirname, '..');
const primary = ['#community', '#feed', '#agent', '#founder', '#account'];
const discussions = ['#feed', '#questions', '#exchange', '#uk-events', '#resources'];

function fixtures(language) {
  localStorage.setItem('hertech-lang', language);
  const user = {id:'new', name:'New member', created_at:'2025-01-01', email_confirmed_at:'2025-01-01'};
  const common = {author_id:'peer', created_at:'2025-02-01'};
  const data = {
    profiles:[user, {...user, id:'peer', name:'Peer'}],
    questions:[
      {...common,id:'story',topic:'Interviews',title:'[Share] A first interview',body:'What I learnt.'},
      {...common,id:'ask',topic:'Networking',title:'Anyone in Bristol?',body:'Looking for a meetup.'}
    ],
    swaps:[{...common,id:'swap',type:'Skill Swap',status:'open',title:'Portfolio feedback',place:'Bristol',offer:'Practice'}],
    resources:[{...common,id:'guide',title:'Study guide',category:'Learning',format:'Article',cost:'Free',
      status:'approved',description:'A reading list.',url:'https://example.test/reading'}],
    events:[{id:'talk',name:'Engineering talk',city:'Bristol',venue:'Campus',date_label:'2 May 2099',ends_on:'2099-05-02'}]
  };
  let authChanged;
  const client = {
    auth:{
      getSession:async()=>({data:{session:null}}),
      onAuthStateChange(fn){authChanged=fn;},
      async signInWithPassword(){ authChanged('SIGNED_IN',{user});return {data:{user}}; }
    },
    channel(){return {on(){return this;},subscribe(){return this;}};},removeChannel(){},
    rpc:async()=>({data:[]}),
    from(table) {
      let insert;
      async function result(single) {
        if(insert) {
          if(table!=='questions')throw Error('Unexpected write to '+table);
          const row={...insert,author_id:user.id,id:'published',created_at:new Date().toISOString()};
          data.questions.unshift(row);
          return {data:row};
        }
        return {data:single?null:data[table]||[]};
      }
      return {
        insert(row){insert=row;return this;},select(){return this;},order(){return this;},
        eq(){return this;},gt(){return this;},limit(){return this;},neq(){return this;},
        single(){return result(true);},maybeSingle(){return result(true);},
        then(resolve,reject){return result(false).then(resolve,reject);}
      };
    }
  };
  window.supabase={createClient:()=>client};
}

async function exercise(browser, width, language) {
  const mobile=width<600;
  const context=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  try {
    await context.addInitScript(fixtures, language);
    await context.route('**/*', route=>{
      const url=new URL(route.request().url());
      if(url.origin===origin) {
        const file=path.resolve(site,'.'+(url.pathname==='/'?'/index.html':url.pathname));
        if(file.startsWith(site+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())
          return route.fulfill({path:file});
        return route.fulfill({status:404,body:''});
      }
      return route.fulfill({status:200,contentType:route.request().resourceType()==='stylesheet'?'text/css':'application/javascript',body:''});
    });
    const p=await context.newPage();
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const bar=mobile?'#hp-bottom':'#nav';
    const links=selector=>p.locator(selector).evaluateAll(nodes=>nodes.map(a=>a.getAttribute('href')));
    const href=(area,hash)=>p.locator(area+' a[href="'+hash+'"]');
    const navigate=async (area,hash,selector)=>{
      await href(area,hash).click();
      await p.waitForURL(origin+'/'+hash);
      await p.locator(selector).first().waitFor();
    };
    const active=async (hash,subpage)=>{
      const current=await links(bar+' a[aria-current="page"], '+bar+' .nav-group.has-current > a');
      assert.deepEqual(current,[hash],p.url()+' active primary at '+width);
      if(subpage)assert.deepEqual(await links('#hp-work-nav a[aria-current="page"]'),[subpage]);
      const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
      assert(overflow<=1,p.url()+' horizontal overflow '+overflow+'px at '+width);
    };
    const filter=async kind=>{
      await p.locator('#app [data-action="feed-kind"][data-topic="'+kind+'"]').click();
      return p.locator('#app .feed-card').count();
    };
    await p.goto(origin+'/#community');
    await p.waitForFunction(code=>db.loaded&&!db.failed&&lang===code,language);
    assert.equal((await p.locator('.hp-preview-label').innerText()).trim(),'HerTech Mentor');
    assert.deepEqual(await links(bar+' a:visible'),primary);
    await active('#community');
    if(mobile) {
      const toggle=p.locator('#nav [data-nav-menu="all"]');
      await toggle.click();
      await p.locator('#navMenu').waitFor();
      const fits=await p.locator('#navMenu').evaluate(menu=>{
        const r=menu.getBoundingClientRect();
        return r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&menu.scrollWidth<=menu.clientWidth+1;
      });
      assert(fits,'Directory must fit the mobile viewport');
      assert((await links('#navMenu a:visible')).includes('#resources'));
      await p.keyboard.press('Escape');
      assert(await p.locator('#navMenu').isHidden());
      assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    } else {
      const toggle=p.locator('#nav [data-nav-menu=account]');
      await toggle.click();
      assert(await href('#navMenu','#points').isVisible());
      await p.keyboard.press('Escape');
      assert(await toggle.evaluate(el=>el===document.activeElement));
    }
    await navigate(bar,'#feed','#app [data-action=share-post]');
    await active('#feed','#feed');
    for(const hash of discussions)assert(await href('#hp-work-nav',hash).isVisible(),hash);
    if(language==='zh') assert.deepEqual(await p.locator('#hp-work-nav a:visible').allInnerTexts(),
      ['讨论区','社区问答','互换','活动地图','资源库']);
    const layout=await p.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const line=getComputedStyle(document.querySelector('#hp-work-nav a[aria-current]'),'::after');
      return {line:line.height,display:getComputedStyle(document.querySelector('.hn-layout')).display,
        side:rect('.hn-aside').left>=rect('.hn-stream').right};
    });
    assert.deepEqual(layout,{line:'3px',display:'grid',side:!mobile});
    const expand=async initial=>{
      assert.equal(await p.locator('.hn-prompt').count(),initial);
      const more=p.locator('[data-action=more-topics]');
      const next=await more.getAttribute('data-id');
      await more.click();
      assert.equal(await more.count(),0);
      assert.equal(await p.locator('.hn-prompt').count(),initial*2);
      assert.equal(await p.evaluate(()=>document.activeElement.dataset.id),next);
    };
    await expand(6);
    const titles=await p.locator('.hn-prompt h2').allInnerTexts();
    assert.equal(new Set(titles).size,12);
    assert(titles.every(title=>title.length<=112&&(/[一-鿿]/.test(title)===(language==='zh'))));
    assert.doesNotMatch(await p.locator('.hn-feed').innerText(),/示例|\bDemo\b/);
    assert.deepEqual((await links('#app .feed-card')).sort(),['#q-ask','#q-story']);
    assert(await href('#app','#members').first().isVisible());
    assert(await p.locator('#app [data-action=ask]').first().isVisible());
    for(const kind of ['share','question']){
      assert.equal(await filter(kind),1,kind);
      await expand(3);
      assert.equal(await p.locator('.hn-prompt .hn-question').count(),kind==='question'?6:0);
    }
    for(const kind of ['swap','resource','event'])
      assert.equal(await p.locator('#app [data-action=feed-kind][data-topic="'+kind+'"]:visible').count(),0,kind);
    assert.equal(await filter('all'),5);
    assert.equal(await p.locator('.hn-prompt').count(),0);
    for(const kind of ['swap','resource','event']) {
      assert.equal(await filter(kind),1,kind);
      assert.equal(await filter('all'),5);
    }
    await href(bar,'#feed').click();
    assert.equal(await p.locator('.hn-prompt').count(),6);
    assert.deepEqual((await links('#app .feed-card')).sort(),['#q-ask','#q-story']);
    // Test both blank and topic-based drafts through sign-in.
    const promptTitle=await p.locator('#hn-title-interview').innerText();
    await p.locator(mobile?'[data-action=discussion-prompt][data-id=interview]':'#app [data-action=share-post]').first().click();
    await p.fill('#dialog #email','user@example.test');
    await p.fill('#dialog #password','mock-login');
    await p.click('#dialog [type=submit]');
    assert.equal(await p.inputValue('#ask-title'),mobile?promptTitle:'');
    assert.equal(await p.inputValue('#ask-body'),'');
    if(mobile)assert.equal(await p.inputValue('#ask-topic'),'Interviews');
    await p.fill('#dialog #ask-title','My first post');
    await p.fill('#dialog #ask-body','I shared a project with my team.');
    await p.click('#dialog [type=submit]');
    await p.waitForURL(origin+'/#q-published');
    await p.locator('#app .detail h1').waitFor();
    await active('#feed');
    await navigate(bar,'#feed','#app .feed-card[href="#q-published"]');
    assert.equal(await p.locator('.hn-conversations > :first-child').getAttribute('href'),'#q-published');
    assert.equal(await p.locator('.hn-prompt').count(),5);
    await p.click('[data-action=more-topics]');
    assert.equal(await p.locator('.hn-prompt').count(),12);
    assert.equal(await p.locator('.hn-conversations > :first-child').getAttribute('href'),'#q-published');
    await p.click('[data-action=discussion-prompt][data-id=robotics]');
    assert.equal(await p.inputValue('#ask-title'),await p.locator('#hn-title-robotics').innerText());
    assert.equal(await p.inputValue('#ask-topic'),'Learning & Skills');
    await p.click('#dialog [data-action=cancel]');
    await p.click('[data-action=discussion-prompt][data-id=prototype]');
    assert.equal(await p.inputValue('#ask-title'),await p.locator('#hn-title-prototype').innerText());
    assert.equal(await p.inputValue('#ask-topic'),'Networking');
    assert.equal(await p.inputValue('#ask-body'),'');
    await p.click('#dialog [data-action=cancel]');
    await p.click('#app [data-action=ask]');
    assert.equal(await p.inputValue('#ask-title'),'');
    await p.click('#dialog [data-action=cancel]');
    await navigate('#hp-work-nav','#questions','#pageSearch');
    await active('#feed','#questions');
    await navigate(bar,'#agent','#ha-setup');
    await active('#agent','#agent');
    await navigate('#hp-work-nav','#studio','[data-hv=ad]');
    await active('#agent','#studio');
    const tools=await links('#hp-work-nav a');
    for(const hash of ['#agent','#studio','#jobs'])assert(tools.includes(hash),hash);
    assert(!tools.includes('#founder'));
    const more=p.locator('#hp-work-nav details summary');
    await more.click();
    assert(await href('#hp-work-nav','#proof').isVisible());
    await p.keyboard.press('Escape');
    assert(await href('#hp-work-nav','#proof').isHidden());
    await more.click();
    await navigate('#hp-work-nav','#proof','#pr-form');
    await active('#agent','#proof');
    await navigate(bar,'#founder','#hf-form');
    await active('#founder');
    assert.equal(await p.locator('#hp-work-nav a[href="#studio"]:visible').count(),0);
    await navigate(bar,'#account','.hp-control');
    await active('#account');
    await navigate(bar,'#community','.hp-demo');
    await active('#community');
    for(const [goal,paths] of Object.entries({
      career:['#agent','#journal','#studio','#jobs'],
      founder:['#founder','#exchange','#journal','#messages'],
      connect:['#feed','#uk-events','#exchange','#messages']
    })){
      await p.evaluate(()=>location.hash='#start');
      await p.locator('#hp-setup [name="goal"][value="'+goal+'"]').check({force:true});
      await p.click('#hp-setup [type=submit]');
      await p.waitForURL(origin+'/#today');
      await p.locator('.hp-short').waitFor();
      assert.deepEqual(await links('.hp-short a'),paths);
      await active('#account');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',language,width,'primary and secondary navigation, feed and guest posting');
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking']});
  try {
    for(const width of [1200,390])for(const language of ['en','zh'])await exercise(browser,width,language);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
