// Invoices are agreed individually. Only the server can reconcile one into a membership.
(() => {
  'use strict';
  const t = (en,zh) => lang === 'zh' ? zh : en;
  const plans = {Monthly:'月度', Yearly:'年度', 'Max monthly':'Max 月度', Other:'其他'};
  const planName = key => t(key,plans[key] || key);
  const ukDay = time => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(time);
  const pounds = n => '£' + (n / 100).toFixed(2);
  // Work in integer pence. Reject fractional pennies and scientific notation.
  function pence(value) {
    const parts = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(value.trim());
    if (!parts) return null;
    const n = Number(parts[1]) * 100 + Number((parts[2] || '').padEnd(2,'0'));
    return n > 0 && n <= 2147483647 ? n : null;
  }
  let active = null, saving = null;
  const enabled = () => route().path === 'admin' && me?.id && sb?.rpc && isAdmin()
    && !suspended() && Array.isArray(db.adminMembers);
  const current = view => view && active === view && view.root.isConnected
    && accountEpoch === view.epoch && me?.id === view.owner && enabled();
  const member = id => db.adminMembers.find(row => row.id === id);
  const eligible = row => row?.id && row.id !== me.id && row.confirmed_at && !row.is_banned && row.email;
  const pending = order => order.status === 'open' || order.status === 'sent';
  const title = () => t('Bank transfers','银行转账');
  const person = row => row ? [row.name,row.email].filter(Boolean).join(' · ') : t('Former member','已注销会员');
  const desc = order => [person(member(order.member_id)), order.reference,
    planName(order.plan), pounds(order.amount_pence), order.starts_on+' – '+order.ends_on].join('\n');

  function reset() {
    active?.root.replaceChildren();
    active = null;
  }
  function alertView(view,message) {
    const alert = view.root.querySelector('[data-bank-alert]');
    alert.textContent = message;
    if (message) alert.scrollIntoView({block:'nearest'});
  }
  function invoiceRow(order) {
    const status = {
      open:t('Awaiting transfer','待转账'), sent:t('Member reported payment','会员已申报转账'),
      paid:t('Reconciled','已核销'), cancelled:t('Cancelled','已取消')
    }[order.status];
    const row = member(order.member_id);
    return `<article data-bank-order="${esc(order.id)}" data-status="${esc(order.status)}">
      <div class="hba-summary">
        <div><strong>${esc(row?.name || t('Former member','已注销会员'))}</strong><small>${esc(row?.email)}</small></div>
        <div><bdi>${esc(order.reference)}</bdi><small>${esc(planName(order.plan))} · ${esc(order.starts_on)} – ${esc(order.ends_on)}</small></div>
        <div><strong>${pounds(order.amount_pence)}</strong><small>${esc(status)}</small></div>
      </div>
      ${pending(order) ? `<div class="hba-actions">
        <button type="button" data-bank-reconcile="${esc(order.id)}">${t('Check bank receipt','核实到账')}</button>
        ${order.status === 'open' ? `<button type="button" class="link-btn danger" data-bank-cancel="${esc(order.id)}">${t('Cancel request','取消付款单')}</button>` : ''}
      </div>` : ''}
    </article>`;
  }
  function renderList(view) {
    const due = view.orders.filter(pending), closed = view.orders.filter(order => !pending(order));
    view.root.querySelector('.hba-list').innerHTML =
      (due.map(invoiceRow).join('') || `<p>${t('No outstanding transfers.','暂无待核对的转账。')}</p>`) +
      (closed.length ? `<details><summary>${t('Recently closed','最近已处理')} · ${closed.length}</summary>${closed.map(invoiceRow).join('')}</details>` : '');
  }
  async function mount() {
    reset();
    const root = document.getElementById('ht-bank-admin');
    if (!root || !enabled()) return;
    const view = active = {root,epoch:accountEpoch,owner:me.id,orders:null};
    root.innerHTML = `<div class="dash-head"><h2 class="section-title">${title()}</h2>
      <button type="button" data-bank-refresh>${t('Refresh','刷新')}</button></div>
      <p class="section-note">${t('Select “Request transfer” next to a member below for an agreed fee. Check your bank statement before confirming receipt. This records the payment once. Check the member’s access and tool limits separately.','在下方会员旁选择「开付款单」，填写双方约定的费用。请先查验银行流水，再核实到账。系统会登记这笔付款，请另行检查会员权益和工具额度。')}</p>
      <div class="hba-editor"></div><p data-bank-alert role="alert"></p>
      <div class="hba-list card"><p role="status">${t('Loading transfers…','正在读取付款单…')}</p></div>`;
    // Keep writes serial even when the application re-renders during an RPC.
    if (saving?.epoch === view.epoch) return;
    try {
      const {data,error} = await sb.rpc('ht_admin_transfers');
      if (!current(view)) return;
      if (error || !Array.isArray(data)) throw Error();
      view.orders = data;
      renderList(view);
    } catch {
      if (!current(view)) return;
      view.orders = null;
      root.querySelector('.hba-list').textContent = t('Transfers unavailable. Refresh to try again.','暂时无法读取付款单，请刷新重试。');
    }
  }
  function amountInput() {
    return `<label>${t('Amount in GBP','英镑金额')}<input name="amount" type="text" inputmode="decimal" required maxlength="11"></label>`;
  }
  function editor(view,mode,id,heading,summary,fields,submit) {
    const box = view.root.querySelector('.hba-editor');
    box.innerHTML = `<form id="ht-bank-${mode}-form" data-target="${esc(id)}" autocomplete="off">
      <h3>${heading}</h3><p>${esc(summary)}</p>
      <div class="hba-fields">${fields}</div>
      <div class="hba-actions"><button class="primary" type="submit">${submit}</button>
      <button type="button" data-bank-close>${t('Back','返回')}</button></div>
    </form>`;
    alertView(view,'');
    box.scrollIntoView({block:'start'});
    box.querySelector('select,input').focus({preventScroll:true});
  }
  function issue(view,id) {
    const row = member(id);
    if (!eligible(row)) return;
    if (view.orders.some(o => o.member_id === id && pending(o))) {
      alertView(view,t('This member already has an outstanding transfer.','该会员已有待处理的付款单。'));
      return;
    }
    editor(view,'issue',id,t('Request a bank transfer','开付款单'),person(row),`
      <label>${t('Plan','方案')}<select name="plan" required>
        <option value="">${t('Select a plan','请选择方案')}</option>
        ${Object.keys(plans).map(k => `<option value="${k}">${planName(k)}</option>`).join('')}
      </select></label>
      ${amountInput()}
      <label>${t('Starts on','开始日期')}<input name="starts_on" type="date" required></label>
      <label>${t('Ends on','结束日期')}<input name="ends_on" type="date" min="${ukDay(Date.now())}" required></label>`,
      t('Review request','核对付款单'));
  }
  function reconcile(view,order) {
    const earliest = ukDay(new Date(order.created_at));
    editor(view,'reconcile',order.id,t('Enter details from your bank statement','按实际到账流水填写'),
      desc(order),`<label>${t('Transfer reference','转账备注')}<input name="reference" required type="text" autocapitalize="characters" spellcheck="false"></label>
      ${amountInput()}
      <label>${t('Received on','到账日期')}<input name="paid_on" type="date" min="${earliest}" max="${ukDay(Date.now())}" required></label>`,
      t('Review receipt','核对到账信息'));
  }
  async function save(view,method,params,question,success) {
    if (!current(view) || saving?.epoch === view.epoch || !confirm(question) || !current(view)) return;
    saving = view;
    view.root.setAttribute('aria-busy','true');
    view.root.querySelectorAll('button,select,input').forEach(el => { el.disabled = true; });
    let complete = false;
    try {
      const {error,data} = await sb.rpc(method,params);
      complete = !error && (method !== 'ht_issue_transfer' || !!data);
    } catch { /* An interrupted request might have committed. Never resubmit it automatically. */ }
    if (saving === view) saving = null;
    if (!current(active) || active.epoch !== view.epoch || active.owner !== view.owner) return;
    active.root.removeAttribute('aria-busy');
    if (!complete) {
      // Read the server's version before allowing a new decision on this request.
      await mount();
      if (current(active) && active.epoch === view.epoch) alertView(active,
        t('Could not confirm the update. Check the current transfer status and your bank before trying again.',
          '未能确认操作结果。请核对最新付款单状态和银行流水，再决定是否重试。'));
      return;
    }
    tell(success);
    if (method === 'ht_reconcile_transfer') {
      // Refresh the membership ledger and income totals as well as this queue.
      await refresh();
      if (current(view)) await mount();
    } else await mount();
  }
  function onClick(event) {
    const b = event.target.closest('button'), view = active;
    if (!b || !current(view) || saving?.epoch === view.epoch) return;
    const data = b.dataset;
    if (!view.root.contains(b) && !data.bankIssue) return;
    if ('bankRefresh' in data) return mount();
    if (!view.orders) return alertView(view,t('Wait for transfers to load, or refresh.','请等付款单加载后再操作，或刷新重试。'));
    if ('bankClose' in data) {
      view.root.querySelector('.hba-editor').replaceChildren();
      alertView(view,'');
      return;
    }
    if (data.bankIssue) return issue(view,data.bankIssue);
    const order = view.orders.find(o => o.id === (data.bankReconcile || data.bankCancel));
    if (!order || !pending(order)) return;
    if (data.bankReconcile) return reconcile(view,order);
    if (data.bankCancel && order.status === 'open') {
      save(view,'ht_cancel_transfer',{p_id:order.id},
        desc(order)+'\n\n'+t('Have you confirmed that the member has not paid and wants to cancel this request?',
          '已确认该会员未付款，并同意取消此付款单吗？'), t('Transfer request cancelled.','付款单已取消。'));
    }
  }
  function onSubmit(event) {
    const form = event.target;
    if (!form.matches('#ht-bank-issue-form,#ht-bank-reconcile-form')) return;
    event.preventDefault();
    const view = active;
    if (!current(view) || saving?.epoch === view.epoch || !view.root.contains(form) || !view.orders || !form.reportValidity()) return;
    const input = new FormData(form), id = form.dataset.target;
    const amount = pence(input.get('amount'));
    if (!amount) return alertView(view,t('Enter a positive GBP amount with up to two decimal places.','请填写大于零的英镑金额，最多两位小数。'));
    const today = ukDay(Date.now());
    if (form.id === 'ht-bank-issue-form') {
      const row = member(id), plan = input.get('plan'), start = input.get('starts_on'), end = input.get('ends_on');
      if (!eligible(row) || !Object.hasOwn(plans,plan)) return;
      if (end < start || end < today) return alertView(view,t('The end date must be on or after the start date and today.','结束日期不得早于开始日期或英国今天的日期。'));
      const summary = [person(row), planName(plan), pounds(amount), start+' – '+end].join('\n');
      save(view,'ht_issue_transfer',{p_member_id:id,p_plan:plan,p_amount_pence:amount,p_starts_on:start,p_ends_on:end},
        summary+'\n\n'+t('Show this request and payment details to this member on the plans page?',
          '确认在该会员的「方案与用量」页面显示付款单和收款资料吗？'),
        t('Request created. The member can view it on the plans page.','付款单已创建，会员可在「方案与用量」查看。'));
      return;
    }
    const order = view.orders.find(o => o.id === id);
    if (!order || !pending(order)) return;
    const reference = input.get('reference').trim().toUpperCase(), paid = input.get('paid_on');
    if (reference !== order.reference || amount !== order.amount_pence) {
      return alertView(view,t('The reference or amount does not match. Check your statement before proceeding.',
        '流水备注或金额与付款单不一致，请先核查银行流水。'));
    }
    if (paid < ukDay(new Date(order.created_at)) || paid > today) {
      return alertView(view,t('Use the actual receipt date between the request date and today.','请填写开单日至今天之间的实际到账日期。'));
    }
    save(view,'ht_reconcile_transfer',{p_id:id,p_reference:reference,p_amount_pence:amount,p_paid_on:paid},
      desc(order)+'\n'+t('Received on ','到账日 ')+paid+'\n\n'+
      t('Confirm that these funds have cleared in the bank and record this payment once?',
        '已核实银行实际到账，确认核销并登记这笔会员付款吗？'),t('Payment recorded. Check the member’s access and tool limits.','付款已登记，请核对会员权益和工具额度。'));
  }
  document.addEventListener('click',onClick);
  document.addEventListener('submit',onSubmit);
  window.addEventListener('pagehide',reset);
  window.addEventListener('pageshow',event => { if (event.persisted) mount(); });
  window.HTBankAdmin = Object.freeze({mount,reset});
})();
