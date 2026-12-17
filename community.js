(() => {
  'use strict';
  const tr=(en,zh)=>lang==='zh'?zh:en;
  const paths={
    swap:'M3 8h17l-4-4m5 12H4l4 4',
    people:'M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-2c0-6 13-6 13 0v2m0-17a4 4 0 0 1 0 8m2 3q5 0 5 6',
    ask:'M5 4h14a2 2 0 0 1 2 2v10H9l-6 5V6a2 2 0 0 1 2-2Zm3 5h8m-8 3h5',
    work:'M3 8h18v12H3zM8 8V4h8v4M3 12q8 4 18 0m-9 0v4',
    spark:'M10 3Q10 11 2 12 10 13 10 21 11 13 19 12 11 11 10 3Zm9-2v6m-3-3h6',
    bulb:'M9 17q0-1-2-3a7 7 0 1 1 10 0q-2 2-2 3zm0 3h6m-4 2h2M9 10l3 3 3-3m-3 3v4',
    next:'M4 12h16m-6-6 6 6-6 6',
    arrow:'M6 18 18 6H7m11 0v11',
    pause:'M9 5v14m6-14v14',play:'M7 4v16l12-8z',
    pencil:'M5 15 17 3l4 4L9 19l-6 2zm10-10 4 4M12 21h9',
    home:'M3 11 12 3l9 8v10H3zm7 10v-7h4v7',
    box:'M3 7l9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10M7 5l9 4',
    clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2'
  };
  const icon=(key,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
  const examples=()=>[
    [tr('Skills & time','技能与时间'), 'clock', tr('30 minutes of Figma help','教你用 Figma 做半小时原型'),tr('A mock interview in English','一次英文模拟面试')],
    [tr('Items','物品'), 'box', tr('A spare Raspberry Pi kit','一套闲置的树莓派开发套件'),tr('A second-hand design book','一本二手设计书')],
    [tr('Home swaps','换宿'), 'home', tr('A room in London for a weekend','伦敦周末可住的房间'),tr('A place in Bristol during a tech event','去布里斯托参加科技活动时的住处')],
    [tr('Ask a question','社区提问'), 'ask',tr('How did you meet your first co-founder?','你是怎么认识第一位创业伙伴的？'),tr('I have a prototype and want to meet someone to test it with.','我有了产品原型，想认识一起验证需求的伙伴。')]
  ];
  let index=0, drafts=[], pending=null, loginPending=false;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches;
  try {paused=paused||localStorage.getItem('ht-motion')==='paused';}catch{}
  function syncMotion(){
    document.documentElement.classList.toggle('ht-still',paused);
    const b=document.getElementById('ht-motion');
    if(!b)return;
    b.innerHTML=icon(paused?'play':'pause',16);
    b.title=paused?tr('Play gradient','播放背景渐变'):tr('Pause gradient','暂停背景渐变');
    b.setAttribute('aria-label',b.title);
  }
  reduced.addEventListener?.('change',ev=>{paused=ev.matches;syncMotion();});
  function composer(){
    const ex=examples(),q=index===3,v=drafts[index]||['',''];
    return `<div class="hc-compose" id="hc-compose">
      <h2>${q?tr('Ask the <span>community.</span>','想问问<span>大家什么？</span>'):tr('What can we <span>swap?</span>','今天想<span>交换什么？</span>')}</h2>
      <div class="hc-modes" role="group" aria-label="${tr('Choose a post type','选择发布类型')}">${ex.map(([label,g],i)=>`<button type="button" data-hc-mode="${i}" aria-pressed="${i===index}">${icon(g,16)}${label}</button>`).join('')}</div>
      <form id="hc-draft">
        <label><span>${q?tr('My question','我的问题'):tr('I can offer','我能提供')}</span>
          <input data-hc-field="0" maxlength="${q?120:220}" required placeholder="${esc(ex[index][2])}" autocomplete="off" value="${esc(v[0])}"></label>
        <div class="hc-divider"></div>
        <label><span>${q?tr('A little context','补充背景'):tr('I’d love in return','我想获得')}</span>
          <input data-hc-field="1" maxlength="260" placeholder="${esc(ex[index][3])}" autocomplete="off" value="${esc(v[1])}"></label>
        <div class="hc-form-cta"><button type="button" data-hc-fill="${index}">${icon('pencil',15)}${tr('Use example','填入示例')}</button>
        <button type="submit" class="primary">${q?tr('Preview question','预览问题'):tr('Preview swap','预览互换')}${icon('arrow',17)}</button></div>
      </form>
      <div class="hc-note">${index===2?tr('Share a city or area only. Keep exact addresses private.','只写城市或街区，切勿公开详细住址。'):tr('You decide what to share before posting.','下一步可以修改内容，确认后才会公开。')}</div>
    </div>`;
  }
  function hero(){
    return `<section class="hc-hero" aria-labelledby="hc-title" data-no-translate>
      <div class="hc-copy">
        <div class="hc-kicker"><i aria-hidden="true"></i>${tr('A community for women in UK tech','英国女性科技互助社区')}</div>
        <h1 id="hc-title">${tr('Break into UK tech,<br><span>together.</span>','走进英国科技圈，<br><span>我们一起。</span>')}</h1>
        <p>${tr('Trade design help for interview practice, meet a co-founder or find a place to stay for a tech event. When you’re ready to apply, take your experience into the AI career studio.','用一次设计指导换一场模拟面试，找伙伴一起创业，或为异地活动安排换宿。准备找工作时，让 AI 陪你从选岗走到面试。')}</p>
        <div class="hc-actions">
          <a class="btn primary" href="#feed">${icon('people')}${tr('Explore community','逛逛社区')}</a>
          <a class="btn hc-ai" href="#studio">${icon('spark')}${tr('Try AI career tools','免费试用 AI 求职')}</a>
        </div>
        <div class="hc-shortcuts"><a href="#exchange">${tr('Browse swaps','逛互换')}</a><i></i><a href="${me?'#matches':'#members'}">${tr('Meet members','找伙伴')}</a><i></i><a href="#founder">${tr('Start a venture','创业孵化')}</a></div>
      </div>
      ${composer()}
    </section>`;
  }
  function beanBar(){
    return `<aside class="hc-beans" data-no-translate>
      <span class="hc-coin"><img src="./coffee-bean.png" alt="" width="42" height="42"></span>
      <div><h2>${tr('Coffee Beans','咖啡豆')}${me?` <b>${balance()}</b>`:''}</h2>
      <p>${tr('Earn beans for helpful answers. Redeem them for workshop places. Arrange swaps directly with members.','回答问题获得认可，积攒咖啡豆兑换工作坊名额。成员之间的互换由双方私信商定。')}</p></div>
      <a href="#points">${tr('How beans work','了解咖啡豆')}${icon('next',17)}</a></aside>`;
  }
  function support(){
    return `<section class="hc-support" data-no-translate aria-labelledby="hc-grow">
      <h2 id="hc-grow">${tr('What are you working towards?','求职，还是创业？')}</h2>
      <div class="hc-pair">
        <a href="#studio"><div class="hc-symbol">${icon('spark',24)}</div><div><h3>${tr('AI career studio','AI 求职工作台')}</h3>
        <p>${tr('Check a job advert, tailor your CV with AI and rehearse interview answers using your own projects.','核对岗位要求，用 AI 定制简历，再根据自己的项目经历练习面试。')}</p></div>${icon('arrow',20)}</a>
        <a href="#founder"><div class="hc-symbol">${icon('bulb',24)}</div><div><h3>${tr('Startup workshop','创业孵化工作坊')}</h3>
        <p>${tr('Turn an idea into a customer interview plan. Find a testing partner or a potential co-founder in the community.','把创业想法变成用户访谈提纲，邀请社区伙伴测试原型或一起组队。')}</p></div>${icon('arrow',20)}</a>
      </div></section>`;
  }
  function ideas(kind='swaps'){
    const partners=kind==='members';
    const samples=partners?[
      [tr('Interview buddy','面试搭子'),'mic',tr('I can give feedback on your portfolio','我可以帮你看作品集'),tr('A partner to practise interviews with','一起练习面试的伙伴')],
      [tr('Product tester','原型互测'),'bulb',tr('A usability test of your prototype','帮你做一次产品可用性测试'),tr('Feedback on my first prototype','我的第一版产品原型反馈')],
      [tr('Event buddy','活动搭子'),'people',tr('I can share my notes from a tech talk','我能整理并分享科技讲座笔记'),tr('Someone to go with me','一起去参加活动的伙伴')]
    ]:examples().slice(0,3);
    return `<section class="hc-ideas" data-no-translate>
      <h2>${partners?tr('Ways to meet someone','可以这样认识伙伴'):tr('Swap ideas','互换灵感')}</h2>
      <p>${tr('These are examples. Choose one to make it your own.','点选示例，改成你自己的互换需求。')}</p>
      <div>${samples.map(([label,g,a,b],i)=>`<button type="button" data-hc-example="${partners?0:i}" data-offer="${esc(a)}" data-want="${esc(b)}">
      <strong>${icon(g==='mic'?'ask':g,18)}${label}</strong><span>${esc(a)}</span>${icon('swap',20)}<span>${esc(b)}</span><small>${tr('Try this swap','使用这个示例')} ${icon('arrow',15)}</small></button>`).join('')}</div></section>`;
  }
  function contextLink(topic, title) {
    const venture = /初创|创业|合伙人|联合创始|用户调研|原型测试|\b(co[- ]?founders?|start[- ]?ups?|entrepreneur\w*|founders?|user testing|product validation)\b/i.test(title);
    const career = ['Interviews','UK Tech Jobs','CVs & Portfolios'].includes(topic) || /面试|找工作|求职|投递|简历|\b(cv|job hunt\w*|interviews?|resumes?|cover letter)\b/i.test(title);
    if(!venture && !career)return '';
    const text=venture
      ? tr('Turn your idea into a customer interview plan','把创业想法整理成一份用户访谈提纲')
      : tr('Check your own job advert and practise in the AI career studio','用自己的岗位要求和项目经历，练习这场面试');
    return `<a class="hc-context" data-no-translate href="${venture?'#founder':'#studio'}">${icon(venture?'bulb':'spark',22)}<span>${text}<small>${tr('Start privately. No post or profile is imported.', '仅使用你主动填写的内容，帖子和个人主页不会传入。')}</small></span>${icon('next')}</a>`;
  }
  function offline(path) {
    const data={
      exchange:[tr('Swap skills, items and stays','交换技能、物品和住处'),tr('Open listings and private messages are available on the connected community.','联网后可浏览开放中的互换帖，私信商量时间、地点和交换条件。')],
      members:[tr('Find your people','认识同行的她'),tr('Search by interests and skills, follow members and start a conversation when connected.','联网后可根据兴趣和技能找到成员、关注她们，私信聊聊。')],
      points:[tr('Coffee Beans','咖啡豆'),tr('New members receive two beans. Two helpful votes earn the author one bean. Use two beans to reserve a CV workshop place, subject to availability. Beans cannot be transferred or redeemed for cash.','新成员有 2 颗欢迎豆。回答获得两位成员的认可，答主可获 1 颗豆。2 颗豆可兑换简历工作坊名额，具体以开放情况为准。咖啡豆不可转账或提现。')],
      feed:[tr('Community feed','社区动态'),tr('The live community feed requires a connection. You can still draft a post here.','实时动态需要联网查看。你可以先在这里起草互换帖。')],
      questions:[tr('Community Q&A','社区问答'),tr('Sign in on the live site to publish your question.','先写下你的问题，联网登录后可在社区发布。')]
    };
    const [headline,detail]=data[path]||[tr('Open the community online','请在联网时访问社区'),tr('This page needs a connection. You can still try the career studio and startup workshop here.','此页面需要连接社区服务。你仍可以使用本地求职工作台和创业孵化工作坊。')];
    const preview=path==='questions'?3:0;
    return `<section class="home hc-offline" data-no-translate>
      <a class="back" href="#home">← ${tr('Home','返回首页')}</a>
      <article class="card"><h1>${headline}</h1><p>${detail}</p>
      <div class="actions"><button type="button" class="primary" data-hc-open="${preview}">${preview?tr('Draft a question','起草问题'):tr('Draft a swap','起草互换帖')}</button>
      ${location.protocol==='file:'?`<a class="btn" target="_blank" rel="noopener noreferrer" href="https://hertech.uk/#${encodeURIComponent(path)}">${tr('Open live site','打开线上网站')} ↗</a>`:`<button type="button" data-action="reload">${tr('Retry','重新连接')}</button>`}</div></article>
      ${['members','exchange','feed'].includes(path)?ideas(path):''}${support()}</section>`;
  }
  function review(data) {
    pending=data;
    const q=data.kind==='ask';
    const text=q?[data.title,data.body]:[data.title,tr('I can offer','我能提供')+' · '+data.offer,data.want?tr('I’d like','我想获得')+' · '+data.want:''];
    const canContinue=!!auth && !db.failed;
    const submit=me?tr('Edit post','继续编辑'):tr('Log in to edit','登录后编辑');
    activeForm='hc-review';
    resumeAsk=false;
    dialog.innerHTML=`<div class="hc-review" data-no-translate>
      <h2 id="dialogTitle">${q?tr('Question preview','问题预览'):tr('Swap preview','互换预览')}</h2>
      <p>${tr('Only a draft. Remove private details before publishing.','当前仅为草稿。发布前请移除住址、联系方式等隐私信息。')}</p>
      <label>${tr('Your draft','草稿内容')}<textarea readonly rows="5" id="hc-copy">${esc(text.filter(Boolean).join('\n\n'))}</textarea></label>
      <p id="hc-feedback" role="status">${canContinue?'':tr('Publishing requires the live community. You can copy the draft.','本地预览可复制草稿，正式发布需要联网登录。')}</p>
      <div class="actions"><button type="button" data-hc-return>${tr('Back','返回')}</button>
        <button type="button" data-hc-copy>${tr('Copy draft','复制草稿')}</button>
        ${canContinue?`<button type="button" class="primary" data-hc-continue>${submit}</button>`:''}</div></div>`;
    if(!dialog.open)dialog.showModal();
  }
  function offer({title,offer,want,type}) {
    const given=String(offer||'').trim().slice(0,1500);
    if(!given)return;
    review({kind:'swap-post',type:SWAP_TYPES.includes(type)?type:SWAP_TYPES[0],
      title:String(title||given).slice(0,120),offer:given,want:String(want||'').slice(0,1000)});
  }
  function ask({title,body}) {
    review({kind:'ask',title:String(title||'').trim().slice(0,120),body:String(body||'').slice(0,2500)});
  }
  function editPost() {
    if(!pending || !me)return;
    loginPending=false;
    const data=pending;
    if(suspended()){dialog.close();tell(tr('Posting is unavailable for this account.','此账号暂时无法发布。'));return;}
    showForm(data.kind,{type:data.type,title:data.title});
    const insert=(id,value)=>{const input=document.getElementById(id);if(input)input.value=value;};
    if(data.kind==='ask'){
      insert('ask-body',data.body);
    }else{
      insert('s-title',data.title);insert('s-offer',data.offer);insert('s-want',data.want);
    }
    pending=null;
  }
  function reset(){
    pending=null;loginPending=false;index=0;drafts=[];
    if(activeForm==='hc-review'){dialog.close();dialog.replaceChildren();}
  }
  function fill(idx,values,focus=false) {
    if(values){
      const current=drafts[idx];
      if(current?.some(Boolean)&&current.join('')!==values.join('')&&!confirm(tr('Replace the words in this draft?','要替换这份草稿里的内容吗？')))return false;
      drafts[idx]=values;
    }
    index=idx;
    const panel=document.getElementById('hc-compose');
    if(panel){
      panel.outerHTML=composer();
      const target=document.querySelector(focus?'[data-hc-field="0"]':`[data-hc-mode="${index}"]`);
      target?.focus({preventScroll:true});
    }
    return true;
  }
  document.addEventListener('input',e=>{
    if(e.target.matches('#hc-draft input[data-hc-field]')){
      if(!drafts[index])drafts[index]=['',''];
      drafts[index][Number(e.target.dataset.hcField)]=e.target.value;
    }
  });
  document.addEventListener('submit',e=>{
    if(e.target.id!=='hc-draft')return;
    e.preventDefault();
    const [a,b]=[...e.target.querySelectorAll('input')].map(el=>el.value.trim());
    if(!a){e.target.querySelector('input').focus();return;}
    if(index===3)ask({title:a,body:b});
    else offer({type:SWAP_TYPES[index],title:b?`${a} ↔ ${b}`:a,offer:a,want:b});
  });
  document.addEventListener('click',async e=>{
    const target=e.target.closest('button');
    if(!target)return;
    const t=target.dataset;
    if(target.id==='ht-motion'){
      paused=!paused;syncMotion();
      try{localStorage.setItem('ht-motion',paused?'paused':'play');}catch{}
    }else if('hcMode' in t)fill(Number(t.hcMode));
    else if('hcFill' in t)fill(index,examples()[index].slice(2),true);
    else if('hcExample' in t || 'hcOpen' in t) {
      const idx=Number(t.hcExample??t.hcOpen);
      if(!fill(idx,t.offer?[t.offer,t.want]:null,true))return;
      if(!document.getElementById('hc-compose'))go(me?'#explore':'#home');
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const panel=document.getElementById('hc-compose');
        panel?.scrollIntoView({block:'center'});
        panel?.querySelector('input')?.focus({preventScroll:true});
      }));
    }else if('hcReturn' in t){
      pending=null;dialog.close();
    }else if('hcCopy' in t){
      const input=document.getElementById('hc-copy'),status=document.getElementById('hc-feedback');
      try{await navigator.clipboard.writeText(input.value);status.textContent=tr('Copied.','已复制。');}
      catch{input.select();status.textContent=tr('Select Copy on your device.','已选中草稿，请使用设备的复制功能。');}
    }else if('hcContinue' in t){
      if(me)editPost();
      else {loginPending=true;showForm('login');}
    }
  });
  const cancelResume=()=>{loginPending=false;pending=null;};
  document.addEventListener('cancel',cancelResume,true);
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-action="cancel"], [data-close-dialog]'))cancelResume();
  });
  window.HTConnect=Object.freeze({hero,composer,beanBar,support,ideas,offline,offer,ask,reset,syncMotion,contextLink,
    resume(){if(!loginPending||!pending||!me)return false;editPost();return true;},
    posted(kind){if((kind==='swap-post'&&index!==3)||(kind==='ask'&&index===3))drafts[index]=['',''];}
  });
})();
