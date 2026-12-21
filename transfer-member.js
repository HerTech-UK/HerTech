// Member-only bank transfers. Payment instructions live in the visible card only.
(() => {
  'use strict';
  const root = () => document.getElementById('ht-bank-member');
  const t = (en, zh) => lang === 'zh' ? zh : en;
  const here = () => !document.hidden && route().path === 'membership';
  const pounds = p => '£' + (p / 100).toFixed(2);
  let view = null;

  function conceal(s) {
    ++s.turn;
    clearTimeout(s.expiry);
    s.node.querySelectorAll('.htb-details').forEach(el => el.replaceChildren());
    s.node.querySelectorAll('[data-ht-transfer="details"]').forEach(button => {
      button.disabled = false;
      button.setAttribute('aria-expanded','false');
      button.textContent = t('Show bank details','查看收款信息');
    });
    s.node.querySelectorAll('article [role=status]').forEach(el => el.replaceChildren());
  }
  function clear() {
    if (view) {
      conceal(view);
      view.node.replaceChildren();
    }
    view = null;
  }
  function current(s, element = s.node) {
    return view === s && s.owner === me?.id && s.epoch === accountEpoch &&
      s.language === lang && s.node === root() && s.node.contains(element) && here();
  }
  const status = () => ({
    open: t('Awaiting transfer', '待转账'),
    sent: t('Checking payment', '到账核对中'),
    paid: t('Payment received', '已确认到账'),
    cancelled: t('Cancelled', '已取消')
  });
  function dates(start, end) {
    if (![start,end].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)))) return '';
    const fmt = new Intl.DateTimeFormat(t('en-GB','zh-CN'), {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
    return [start,end].map(d => fmt.format(new Date(d))).join(' – ');
  }
  function card(row) {
    const {id, plan, amount_pence:amount, status:state, reference:ref} = row;
    if (!Object.hasOwn(status(),state) || typeof id !== 'string' || !id ||
        typeof plan !== 'string' || !plan.trim() || !Number.isSafeInteger(amount) || amount <= 0 ||
        typeof ref !== 'string' || !/^HT[A-Z0-9]{12}$/.test(ref)) throw Error();
    const open = state === 'open';
    const notes = {
      open: t('Use this reference for this payment only. If you have already paid, do not send another transfer.',
        '每笔付款单有专属转账备注。已转账请勿再次付款。'),
      sent: t('We’ll check the payment against our bank statement. Please don’t pay again.',
        '我们会核对银行入账记录，请勿重复转账。'),
      paid: t('Your transfer has been verified.', '这笔转账已核实。'),
      cancelled: t('Do not pay this request. If you’ve already transferred the money, contact HerTech with your reference.',
        '请勿向此单付款。如已转账，请提供转账备注并联系 HerTech。')
    };
    return `<article data-transfer-id="${esc(id)}" data-state="${state}">
      <div class="htb-heading"><h3>${esc(plan)}</h3><span>${status()[state]}</span></div>
      <p class="htb-period">${esc(dates(row.starts_on,row.ends_on))}</p>
      <div class="htb-summary">
        <div>${t('Amount (GBP)','金额（英镑）')}<strong data-pence="${amount}">${pounds(amount)}</strong></div>
        <div>${t('Payment reference','转账备注')}<strong data-reference dir="ltr">${esc(ref)}</strong></div>
      </div>
      <p>${notes[state]}</p>
      ${open ? `<div class="htb-actions">
        <button type="button" class="primary" data-ht-transfer="details" aria-expanded="false">${t('Show bank details','查看收款信息')}</button>
        <button type="button" data-ht-transfer="sent">${t('I’ve sent the transfer','我已转账')}</button>
      </div><div class="htb-details"></div><p role="status"></p>` : ''}
    </article>`;
  }

  function unavailable(s, uncertain = false) {
    s.node.innerHTML = `<div class="htb-retry"><span role="alert">${uncertain ?
      t('We couldn’t confirm your update. Check the status before taking any further action. Do not pay again.',
        '暂时无法确认更新结果。请刷新核对状态，切勿再次付款。') :
      t('We couldn’t load your transfer requests.', '暂时无法读取你的银行转账单。')}</span>
      <button type="button" data-ht-transfer="refresh">${t('Refresh','刷新')}</button></div>`;
  }
  async function mount() {
    clear();
    const node = root();
    if (!node) return;
    node.replaceChildren();
    if (!here() || !me?.id || !sb?.rpc) return;
    node.setAttribute('translate','no');
    const s = view = {node, owner:me.id, epoch:accountEpoch, language:lang, turn:0};
    try {
      const {data,error} = await sb.rpc('ht_my_transfers');
      if (!current(s)) return;
      if (error?.code === 'PGRST202') return;
      if (error || !Array.isArray(data)) throw Error();
      if (!data.length) return;
      node.innerHTML = `<section class="htb-panel">
        <div class="htb-heading"><h2>${t('My bank transfers','我的银行转账单')}</h2>
          <button type="button" data-ht-transfer="refresh">${t('Refresh','刷新状态')}</button></div>
        ${data.map(card).join('')}
      </section>`;
    } catch {
      if (current(s)) unavailable(s);
    }
  }

  function field(label,value,format='plain') {
    return `<div><dt>${label}</dt><dd><bdi dir="ltr">${esc(value)}</bdi>
      <button type="button" data-ht-transfer="copy" data-format="${format}" aria-label="${t('Copy ','复制') + label}">${t('Copy','复制')}</button></dd></div>`;
  }
  function instructions(d,article) {
    // Never combine an old summary with changed instructions or an unexpected payee type.
    const personal = d?.account_type === 'personal';
    if (!d || (!personal && d.account_type !== 'business') ||
        typeof d.holder !== 'string' || !d.holder.trim() ||
        typeof d.sort_code !== 'string' || !/^\d{6}$/.test(d.sort_code) ||
        typeof d.account_number !== 'string' || !/^\d{8}$/.test(d.account_number) ||
        d.amount_pence !== Number(article.querySelector('[data-pence]').dataset.pence) ||
        d.reference !== article.querySelector('[data-reference]').textContent) throw Error();
    return `<p>${t('Only transfer through your UK banking app. Select a ','请仅通过英国银行 App 转账。收款人类型选择')}${personal ?
      t('personal payee.', '个人收款账户。') : t('business payee.', '企业收款账户。')}
      ${t('Enter the details below exactly.', '请准确填写以下信息。')}</p>
      <dl>
        ${field(t('Payee name','收款人姓名或名称'), d.holder)}
        ${field(t('Sort code','银行代码'), d.sort_code.match(/../g).join('-'),'sort')}
        ${field(t('Account number','银行账号'), d.account_number)}
        ${field(t('Amount (GBP)','金额（英镑）'), pounds(d.amount_pence),'amount')}
        ${field(t('Payment reference','转账备注'), d.reference)}
      </dl>
      <p class="htb-warning">${t('Check the payee name with your bank. If the name does not match or anything looks wrong, stop and contact HerTech before paying.',
        '请核对银行显示的收款人名称。如名称不匹配或信息有异常，请暂停付款并联系 HerTech。')}</p>`;
  }
  async function showDetails(s,article,button,message) {
    const panel = article.querySelector('.htb-details');
    const closing = panel.childElementCount > 0;
    conceal(s);
    if (closing) return;
    const turn = s.turn;
    const active = () => s.turn === turn && current(s,button);
    button.disabled = true;
    button.textContent = t('Loading…','读取中…');
    try {
      const {data,error} = await sb.rpc('ht_transfer_details',{p_id:article.dataset.transferId});
      if (!active()) return;
      if (error) throw Error();
      panel.innerHTML = instructions(data,article);
      button.setAttribute('aria-expanded','true');
      s.expiry = setTimeout(() => { if (active()) conceal(s); },120000);
    } catch {
      if (!active()) return;
      message.textContent = t('Details unavailable. Refresh and check the status before paying.',
        '无法确认收款信息。请刷新核实状态，暂勿付款。');
    } finally {
      if (active()) {
        button.disabled = false;
        button.textContent = panel.childElementCount ? t('Hide bank details','隐藏收款信息') : t('Show bank details','查看收款信息');
      }
    }
  }
  async function copy(s,button,message) {
    try {
      const value = button.previousElementSibling.textContent;
      const format = button.dataset.format;
      await navigator.clipboard.writeText(format === 'sort' ? value.replaceAll('-','') :
        format === 'amount' ? value.slice(1) : value);
      if (current(s,button)) message.textContent = t('Copied.','已复制。');
    } catch {
      if (current(s,button)) message.textContent = t('Select and copy the text manually.','请选中文字手动复制。');
    }
  }
  async function markSent(s,article,button) {
    const ref = article.querySelector('[data-reference]').textContent;
    const amount = article.querySelector('[data-pence]').textContent;
    if (!confirm(t(`Have you already sent ${amount} with reference ${ref} from your bank? This only notifies HerTech to check the payment. It does not transfer money or activate a membership.`,
      `你已通过银行转账 ${amount}，备注为 ${ref} 吗？确认后仅通知 HerTech 核账，不会发起转账或开通会员。`))) return;
    if (!current(s,button)) return;
    s.marking = true;
    conceal(s);
    s.node.innerHTML = `<p role="status">${t('Updating status…','正在更新状态…')}</p>`;
    try {
      const {data,error} = await sb.rpc('ht_mark_transfer_sent',{p_id:article.dataset.transferId});
      if (!current(s)) return;
      if (error || data === false || data?.ok === false) throw Error();
      await mount();
    } catch {
      if (current(s)) {
        s.marking = false;
        unavailable(s,true);
      }
    }
  }
  document.addEventListener('click', event => {
    const button = event.target.closest?.('button[data-ht-transfer]');
    const s = view;
    if (!button || button.disabled || !s || !current(s,button) || s.marking) return;
    const action = button.dataset.htTransfer;
    if (action === 'refresh') return void mount();
    const article = button.closest('article[data-state="open"]');
    if (!article) return;
    const message = article.querySelector('[role=status]');
    if (action === 'details') showDetails(s,article,button,message);
    if (action === 'copy') copy(s,button,message);
    if (action === 'sent') markSent(s,article,button);
  });
  window.addEventListener('hashchange', () => { if (view && !current(view)) clear(); });
  window.addEventListener('pagehide', clear);
  const restore = () => {
    if (document.hidden) clear();
    else if (!view || !current(view)) mount();
  };
  document.addEventListener('visibilitychange',restore);
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });
  window.HTTransfers = Object.freeze({mount,clear});
})();
