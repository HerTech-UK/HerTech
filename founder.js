// Local by default. Only the selected interview guide goes to AI with explicit consent.
// Community invitations and private inputs are separate from the optional request.
(() => {
  'use strict';
  const t = (en, zh) => lang === 'zh' ? zh : en;
  const stages = ['discover', 'test', 'partner'];
  const sourceLimits = {audience: 72, problem: 220, support: 160, exchange: 160};
  const draftLimits = {title: 120, want: 900, offer: 300};
  const blank = () => ({stage: 'discover', audience: '', problem: '', support: '', exchange: ''});
  const byId = id => document.getElementById('hf-' + id);
  let brief = blank();
  let draft = null;

  // A first pass only. Names and commercially sensitive details still need review.
  function cleanse(text) {
    return text.replace(/(?:https?:\/\/|www\.)[^\s，。！？、；]+/gi, '')
      .replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, '')
      .replace(/@[a-z0-9_.-]+/gi, '')
      .replace(/\+?(?:\d[\s().-]*){7,}\d/g, '')
      .replace(/\b[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}\b/gi, '')
      .replace(/(?:微信号?|WeChat)\s*[：:]?\s*[a-z][a-z0-9_-]{5,}/gi, '')
      .replace(/\s+/g, ' ').trim();
  }
  const cleanBrief = () => ({
    stage: brief.stage,
    ...Object.fromEntries(Object.keys(sourceLimits).map(k => [k, cleanse(brief[k])])),
  });
  function plan({stage, audience, problem, support, exchange}) {
    const a = audience, p = problem;
    const context = t('I’m exploring a problem affecting ' + a + '.\n' + p, '我在关注“' + a + '”遇到的问题。\n' + p);
    const ask = t('Could you help with the following?\n' + support, '希望得到的帮助\n' + support);
    let title, invite, questions, task;
    if (stage === 'discover') {
      title = t('How does this work today for ' + a + '?', '想请教“' + a + '”的实际经历');
      invite = t('I’d like to hear about a recent experience in a short conversation.', '想约一次简短交流，听听你最近一次的真实经历。');
      questions = [
        t('When does this task usually come up in your day?', '你通常在哪些场景下会处理这类事情？'),
        t('Thinking about “' + p + '”, what happened the last time, if ever?', '关于“' + p + '”，你遇到过类似情况吗？最近一次发生了什么？'),
        t('How did you handle it? What time or money did that take?', '你当时是怎么处理的？用了多少时间，花了多少钱？'),
        t('What did you try next? What made you keep or abandon it?', '之后你试过其他办法吗？为什么继续使用或放弃？'),
      ];
      task = t('Speak separately to three people in your target group (' + a + '). Compare recent incidents and actual workarounds. If nobody describes the same obstacle, narrow the group or revisit the problem before building.',
        '分别访谈 3 位“' + a + '”。对比最近的经历和实际解决办法。如果没有重复出现的困难，先缩小人群或调整问题，再考虑开发。');
    } else if (stage === 'test') {
      title = t('Could you test a prototype for ' + a + '?', '邀请“' + a + '”试用原型');
      invite = t('I’m looking for a short usability test using sample data. No personal records are needed.', '想邀请你用示例数据完成一次原型测试，无需提供个人资料。');
      questions = [
        t('Before you start, what would you normally do about “' + p + '”?', '遇到“' + p + '”时，你原来会怎么处理？'),
        t('Looking at this screen, what do you think you can do first?', '看到这个页面，你觉得第一步可以做什么？'),
        t('What did you expect to happen at that step? What actually happened?', '刚才那一步，你预期看到什么？实际发生了什么？'),
        t('How would you check that the task is complete?', '你会如何判断任务已经完成？'),
      ];
      task = t('Ask two people from this group (' + a + ') to attempt the same task with dummy data and no hints. Record where each hesitates or needs help. Change one step and retest with a new person.',
        '邀请 2 位“' + a + '”用虚拟数据完成同一任务。先不给提示，记录各自停顿或求助的位置。只改一个步骤，再邀请新用户复测。');
    } else {
      title = t('Who would try a small project for ' + a + '?', '寻找伙伴，一起为“' + a + '”做个小项目');
      invite = t('I’d like to agree on one small joint task before making a longer commitment.', '希望先合作完成一个小任务，再一起决定是否继续。');
      questions = [
        t('What first-hand experience do you have with “' + p + '”?', '对于“' + p + '”，你有哪些亲身经历？'),
        t('Which part of “' + support + '” could you take on? Can you share a past example?', '在“' + support + '”中，你可以负责哪一部分？能举一个以前做过的例子吗？'),
        t('Would “' + exchange + '” help you? What would make the exchange fair?', '“' + exchange + '”对你有帮助吗？怎样分工对双方更公平？'),
        t('How much time can each of us commit, and who can use the output afterwards?', '双方各能投入多少时间？产出完成后谁可以使用？'),
      ];
      task = t('Agree a one-week trial around “' + support + '”. Write down one deliverable, each person’s role and how to end the trial. At the review, each person decides whether to continue.',
        '围绕“' + support + '”约定一周试合作。先写清一项交付物、双方分工和退出方式。复盘时各自决定是否继续。');
    }
    return {questions, task, title, want: [context, invite, ask].join('\n\n'), offer: exchange};
  }
  const stageNames = () => [
    t('Explore demand', '验证需求'), t('Test a prototype', '测试原型'), t('Find a partner', '寻找伙伴'),
  ];
  const intro = () => t('Edit the invitation before sharing. Keep names, addresses, private links and confidential details out of it.',
    '发布前可自由修改邀约。请移除姓名、住址、私人链接和未公开的商业信息。');
  function field(key, label, placeholder, rows = 0, publicField = false) {
    const value = esc((publicField ? draft : brief)[key]);
    const limit = (publicField ? draftLimits : sourceLimits)[key];
    const attrs = 'id="hf-' + key + '" data-hf-field="' + key + '" required maxlength="' + limit +
      '" autocomplete="off" placeholder="' + esc(placeholder) + '"';
    return '<label for="hf-' + key + '">' + label + (rows
      ? '<textarea ' + attrs + ' rows="' + rows + '">' + value + '</textarea>'
      : '<input type="text" ' + attrs + ' value="' + value + '">') + '</label>';
  }
  const button = (key, text, options = '') =>
    '<button type="button" data-hf-action="' + key + '" ' + options + '>' + text + '</button>';


  // Only generated questions and the suggested experiment. In partner mode the
  // skipped lines contain proposed services, compensation or a proposed work scope.
  function coachText() {
    const {questions, task}=plan(draft.source);
    const items=draft.source.stage==='partner' ? [questions[0],questions[3]] : [...questions,task];
    return items.map(cleanse).join('\n');
  }
  function coachPanel(){
    if(typeof sb==='undefined'||!sb||typeof me==='undefined'||!me)return '';
    if(draft.changed)return '<div id="hf-coach"></div>';
    const text=coachText();
    if(!text.trim()||text.length>2200||/@|https?:\/\/|www\./i.test(text))return '';
    return `<details id="hf-coach">
      <summary>${t('Ask AI about the next experiment','请 AI 帮我设计验证实验')}</summary>
      <p>${t('Review the excerpt. Remove names and confidential details in the original before sending.','请先核对下方摘录。如有姓名或商业机密，请修改原文并重新生成。')}</p>
      <pre id="hf-excerpt">${esc(text)}</pre>
      <label class="hf-review"><input type="checkbox" id="hf-ai-consent"><span>${t('I agree to send this excerpt and language choice through HerTech to Anthropic for this request.','我同意本次通过 HerTech 将以上摘录和语言选项发送给 Anthropic。')}</span></label>
      <button type="button" class="primary" id="hf-ai-request" disabled>${t('Get AI suggestions','获取 AI 建议')}</button>
      <p class="meta">${t('Shares the daily limit of six attempts with career coaching, resetting at 00:00 UTC. Processing failures count.','与求职辅导共用每日 6 次试用机会，UTC 零点重置。请求进入处理后失败也计次。')}</p>
      <div id="hf-ai-result" role="status"></div>
    </details>`;
  }
  document.addEventListener('change',event=>{
    if(event.target.id==='hf-ai-consent')byId('ai-request').disabled=!event.target.checked;
  });
  document.addEventListener('click',async event=>{
    const btn=event.target;
    if(btn.id!=='hf-ai-request'||btn.disabled||!draft||draft.changed||!me||!sb)return;
    const check=byId('ai-consent'),out=byId('ai-result'),text=coachText();
    if(!check.checked||check.disabled||byId('excerpt').textContent!==text)return;
    const uid=me.id,epoch=accountEpoch,current=draft,locale=lang;
    const valid=()=>out.isConnected&&current===draft&&!draft.changed&&uid===me?.id&&epoch===accountEpoch&&locale===lang;
    check.checked=false;check.disabled=true;btn.disabled=true;
    out.textContent=t('Preparing suggestions…','正在准备建议…');
    try{
      const {data,error}=await sb.functions.invoke('career-coach',{body:{task:'founder',lang:locale==='zh'?'zh':'en',plan:text,consent:true}});
      if(!valid())return;
      if(error?.context?.status===429||data?.error==='limit'){
        out.textContent=t('Daily limit reached. Your local plan is available below.','已达到每日上限，仍可使用本地计划。');return;
      }
      if(error||!data?.ok||!data.ideas)throw Error();
      const labels={hypothesis:t('Assumption to test','优先验证的假设'),followUp:t('Neutral follow-up','中立追问'),experiment:t('Low-cost test','低成本试验')};
      const rows=Object.entries(labels).map(([key,label])=>{
        const value=data.ideas[key];
        if(typeof value!=='string'||!value.trim()||value.length>480||/[\d%％@<>]/.test(value))throw Error();
        return '<dt>'+label+'</dt><dd>'+esc(value)+'</dd>';
      });
      out.innerHTML='<p>'+t('AI suggestions only. Validate them with real interviews.','AI 建议仅供设计实验，须通过真实访谈验证。')+'</p><dl>'+rows.join('')+'</dl>';
    }catch{
      if(valid())out.textContent=t('AI is unavailable. Your local plan is unchanged.','在线 AI 暂不可用，本地计划已保留。');
    }finally{
      if(valid())check.disabled=false;
    }
  });

  function result() {
    if (!draft) return '';
    const generated = plan(draft.source);
    const {questions, task} = generated;
    // Translate only the templated fields. Preserve edits when changing language.
    for (const key of Object.keys(draftLimits)) {
      if (draft[key] === draft.defaults[key]) draft[key] = generated[key];
      draft.defaults[key] = generated[key];
    }
    const stale = draft.changed;
    return '<section class="card" aria-labelledby="hf-plan"><h2 id="hf-plan" tabindex="-1">' +
      t('Interview guide', '访谈提纲') + '</h2><ol>' + questions.map(q => '<li>' + esc(q) + '</li>').join('') +
      '</ol><div class="hf-task"><h3>' + t('Next experiment', '下一步验证任务') + '</h3><p>' + esc(task) +
      '</p></div>' + coachPanel() + '</section><section class="card" aria-labelledby="hf-invite"><h2 id="hf-invite">' +
      t('Community invitation', '社群互助邀约') + '</h2><p class="summary">' + intro() + '</p>' +
      field('title', t('Title', '标题'), '', 0, true) +
      field('want', t('Context and request', '背景与求助内容'), '', 7, true) +
      field('offer', t('What I can offer', '我能提供的回报'), '', 2, true) +
      '<div class="actions">' + button('copy', t('Copy invitation', '复制邀约')) +
      button('download', t('Download full plan (.txt)', '下载完整计划（.txt）')) + '</div>' +
      '<div id="hf-fallback"></div><p id="hf-changed" role="status"' + (stale ? '' : ' hidden') + '>' +
      t('Your brief has changed. Regenerate the plan before sharing. This replaces edits to the invitation.',
        '上方信息已修改。请先重新生成计划再转交，新计划会替换已编辑的邀约。') +
      '</p><label class="hf-review"><input id="hf-confirm" type="checkbox"' + (stale ? ' disabled' : '') +
      '><span>' + t('I have reviewed the invitation and removed personal and sensitive information.', '我已检查邀约并移除个人资料和敏感信息。') +
      '</span></label><div class="actions">' +
      button('offer', t('Open skill swap editor', '带入技能互换'), 'class="primary" disabled') +
      button('ask', t('Open question editor', '带入社区提问'), 'disabled') +
      '</div><p class="meta">' + t('Only the invitation is transferred. You choose whether to post in the next step.',
        '只带入上方邀约，不会自动发布。你可以在下一步继续修改并决定是否发布。') + '</p></section>';
  }

  function page() {
    return '<section id="ht-founder" class="home" data-no-translate lang="' + t('en-GB', 'zh-CN') + '" dir="ltr">' +
      '<style>' +
      '#ht-founder{overflow-wrap:anywhere}#ht-founder h2{font-size:22px;margin:0 0 12px;scroll-margin-top:155px}' +
      '#ht-founder .hf-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 18px}' +
      '#ht-founder :is(input,textarea,select){display:block;margin-top:5px;font-weight:400;font-size:16px;line-height:1.5;scroll-margin-top:155px}' +
      '#ht-founder textarea{min-height:74px}#ht-founder .hf-review{display:flex;align-items:flex-start;gap:10px;font-weight:500;margin-top:20px}' +
      '#ht-founder .hf-review input{width:18px;height:18px;flex:none;margin:3px 0 0}#ht-founder li{margin:8px 0}' +
      '#ht-founder .hf-task{padding:16px 18px;border-radius:16px;background:rgba(61,90,254,.07)}' +
      '#ht-founder .hf-task h3{font-size:17px;margin:0 0 6px}#ht-founder p{margin:8px 0}' +
      '#ht-founder .actions{margin-top:18px}#ht-founder button{min-height:44px;white-space:normal}' +
      '@media(max-width:640px){#ht-founder .hf-pair{grid-template-columns:1fr}#ht-founder button{width:100%}#ht-founder ol{padding-left:22px}}' +
      '</style><div class="page-head"><h1>' + t('Find a partner to test your idea', '找伙伴，一起验证创业想法') +
      '</h1><p class="section-note">' + t('Choose a stage to build an interview guide, one practical test and a community invitation.',
        '选择创业阶段，整理访谈问题、下一步验证任务和社群互助邀约。') + '</p></div>' +
      '<form id="hf-form" autocomplete="off" class="card"><h2>' + t('Your starting point', '你正在做什么？') +
      '</h2><label for="hf-stage">' + t('Current stage', '当前阶段') + '<select id="hf-stage" data-hf-field="stage">' +
      stageNames().map((name, i) => '<option value="' + stages[i] + '"' + (brief.stage === stages[i] ? ' selected' : '') + '>' + name + '</option>').join('') +
      '</select></label>' + field('audience', t('Who are you trying to help?', '目标人群'), t('International graduates applying for UK tech jobs', '申请英国科技岗位的国际毕业生')) +
      field('problem', t('What specific difficulty have you noticed?', '你观察到的具体问题'), t('Applicants keep rewriting the same project descriptions.', '申请不同岗位时，需要一遍遍重写同一段项目经历。'), 2) +
      '<div class="hf-pair">' +
      field('support', t('What help do you need?', '你希望得到什么支持？'), t('A 15-minute conversation about a recent application', '用 15 分钟聊聊最近一次申请经历'), 2) +
      field('exchange', t('What can you offer in return?', '你能提供什么回报？'), t('Feedback on one portfolio project', '为一个作品集项目提供反馈'), 2) + '</div>' +
      '<p class="meta">' + t('Local templates by default. Refreshing clears this worksheet. Do not enter personal or confidential information.',
        '本页默认使用本地模板，刷新后内容会清空。请勿填写个人资料或商业机密。') +
      '</p><div class="actions"><button type="submit" class="primary" id="hf-build">' +
      (draft ? t('Regenerate and replace draft', '重新生成并替换草稿') : t('Create plan and invitation', '生成计划和互助邀约')) +
      '</button>' + button('clear', t('Clear all', '清空内容')) + '</div></form><div id="hf-result">' + result() + '</div></section>';
  }

  function reset() {
    brief = blank();
    draft = null;
    const el = document.getElementById('ht-founder');
    if (el) el.outerHTML = page();
  }
  function allowTransfer() {
    const checked = draft && !draft.changed && byId('confirm')?.checked;
    for (const action of ['offer', 'ask']) {
      const btn = document.querySelector('#ht-founder [data-hf-action="' + action + '"]');
      if (btn) btn.disabled = !checked;
    }
  }
  function edit(event) {
    const el = event.target;
    if (!el.closest?.('#ht-founder')) return;
    if (el === byId('confirm')) return allowTransfer();
    const key = el.dataset.hfField;
    if (!key) return;
    if (key === 'stage' && stages.includes(el.value)) brief.stage = el.value;
    else if (Object.hasOwn(sourceLimits, key)) brief[key] = el.value;
    else if (draft && Object.hasOwn(draftLimits, key)) draft[key] = el.value;
    else return;
    if (draft) {
      draft.changed = Object.keys(brief).some(k => brief[k] !== draft.original[k]);
      if (byId('coach') && (Object.hasOwn(sourceLimits,key) || key==='stage')) byId('coach').outerHTML=coachPanel();
      byId('changed').hidden = !draft.changed;
      byId('confirm').disabled = draft.changed;
      byId('confirm').checked = false;
      byId('fallback').textContent = '';
      allowTransfer();
    }
  }
  document.addEventListener('input', edit);
  document.addEventListener('change', edit);
  document.addEventListener('submit', event => {
    if (event.target.id !== 'hf-form') return;
    event.preventDefault();
    const source = cleanBrief();
    for (const key of Object.keys(sourceLimits)) {
      if (!source[key] || brief[key].length > sourceLimits[key]) {
        byId(key).focus();
        return tell(t('Enter a short description without personal contact details.', '请简要填写内容，不要使用私人联系方式。'));
      }
    }
    const {title, want, offer} = plan(source);
    draft = {title, want, offer, defaults: {title, want, offer}, source, original: {...brief}, changed: false};
    byId('result').innerHTML = result();
    byId('build').textContent = t('Regenerate and replace draft', '重新生成并替换草稿');
    byId('plan').focus();
    if (Object.keys(sourceLimits).some(k => source[k] !== brief[k].trim().replace(/\s+/g, ' '))) {
      tell(t('Some contact details were removed. Check the draft before sharing.', '已移除部分疑似联系方式，请再次检查草稿。'));
    }
  });

  function download(invitation) {
    const {questions, task} = plan(draft.source);
    const text = [t('Interview guide', '访谈提纲'), ...questions.map((q, i) => (i + 1) + '. ' + q), '',
      t('Next experiment', '下一步验证任务'), task, '', t('Invitation', '互助邀约'), invitation].join('\n');
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], {type: 'text/plain;charset=utf-8'}));
    link.href = url;
    link.download = 'HerTech-founder-plan.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  document.addEventListener('click', async event => {
    const btn = event.target.closest('#ht-founder [data-hf-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.hfAction;
    if (action === 'clear') {
      reset();
      byId('stage').focus();
      return;
    }
    if (!draft) return;
    const transfer = action === 'offer' || action === 'ask';
    if (transfer && (draft.changed || !byId('confirm')?.checked)) return;
    for (const [key, limit] of Object.entries(draftLimits)) {
      const value = draft[key];
      if (!value.trim() || value.length > limit || cleanse(value) !== value.replace(/\s+/g, ' ').trim()) {
        byId(key).focus();
        return tell(t('Complete the invitation and remove contact details or links.', '请补全邀约并移除联系方式或链接。'));
      }
    }
    const title = draft.title.trim(), want = draft.want.trim(), offer = draft.offer.trim();
    const body = want + '\n\n' + t('What I can offer', '我能提供的回报') + '\n' + offer;
    const invitation = title + '\n\n' + body;
    if (action === 'copy') {
      const fallback = byId('fallback');
      try {
        await navigator.clipboard.writeText(invitation);
        tell(t('Invitation copied.', '互助邀约已复制。'));
      } catch {
        if (!fallback.isConnected) return;
        fallback.innerHTML = '<label>' + t('Select and copy this invitation', '请手动复制下方邀约') +
          '<textarea readonly rows="6">' + esc(invitation) + '</textarea></label>';
        fallback.querySelector('textarea').select();
      }
    } else if (action === 'download') {
      download(invitation);
    } else if (transfer) {
      if (!window.HTConnect?.[action]) return tell(t('The community editor is unavailable. Copy the invitation instead.', '暂时无法打开社群编辑器，请先复制邀约。'));
      if (action === 'offer') window.HTConnect.offer({title, offer, want});
      else window.HTConnect.ask({title, body});
    }
  });

  window.HTFounder = Object.freeze({page, reset});
})();
