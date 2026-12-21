// Stripe Checkout. The confirmed server entitlement is the sole success signal.
(() => {
  'use strict';
  const root = () => document.getElementById('ht-self-checkout');
  const proposals = () => document.getElementById('ht-proposed-plans');
  const t = (en,zh) => lang === 'zh' ? zh : en;
  const money = pence => '£'+(pence/100).toFixed(2);
  const tier = p => p.tier === 'max' ? 'Max' : 'Pro';
  const idOK = id => typeof id==='string' && /^cs_(live|test)_[a-zA-Z0-9]{6,200}$/.test(id);
  const sessionOK = (id,mode) => idOK(id) && id.startsWith('cs_'+mode+'_');
  const button = (name,text,style='') => `<button type="button" data-sc="${name}" class="${style}">${text}</button>`;
  const seal = '<svg aria-hidden="true" height="16" width="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/></svg>';
  let view=null, scriptReady, provisioning=false;
  const current=s => !!s && s===view && s.epoch===accountEpoch && s.owner===me?.id &&
    route().path==='membership' && s.node===root() && s.node.isConnected;
  function reveal(s,html) {
    if(!current(s))return;
    s.node.innerHTML=html;
    if(proposals())proposals().hidden=!!html;
  }
  function destroy(s){
    clearTimeout(s.timer);
    try{s.checkout?.destroy();}catch{}
    s.checkout=null;
    const hadStage=!!s.stage;
    s.stage?.remove();s.stage=null;
    if(hadStage&&current(s)){
      s.node.tabIndex=-1;
      s.node.focus({preventScroll:true});
      s.node.scrollIntoView({block:'start'});
    }
  }
  function reset(){
    if(!view)return;
    const old=view;view=null;
    old.abort.abort();destroy(old);
    old.node.replaceChildren();
    if(proposals())proposals().hidden=false;
  }
  // Store only the non-secret Checkout Session ID, scoped to this member and tab.
  // A reload, interrupted redirect or another account can never grant access.
  function remember(s,id){
    s.id=id;s.fromURL=false;
    try{
      if(id)sessionStorage.setItem(s.key,id);
      else sessionStorage.removeItem(s.key);
    }catch{}
  }
  async function request(s,action,payload={}){
    if(!current(s))return {};
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    s.abort.signal.addEventListener('abort',cancel,{once:true});
    const timeout=setTimeout(cancel,30000);
    try{
      const {data,error}=await sb.functions.invoke('self-checkout',{
        body:{action,...payload},signal:controller.signal
      });
      if(!error && data?.ok===true)return data;
      const result=data || await error?.context?.json?.();
      return {error:result?.error,sessionId:result?.sessionId};
    }catch{return {};}
    finally{
      clearTimeout(timeout);
      s.abort.signal.removeEventListener('abort',cancel);
    }
  }
  function readStripe(){
    if(scriptReady)return scriptReady;
    scriptReady=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const failed=()=>{
        clearTimeout(timer);script.remove();scriptReady=null;reject(Error());
      };
      const timer=setTimeout(failed,20000);
      script.src='https://js.stripe.com/endive/stripe.js';
      script.async=true;
      script.onload=()=>{
        clearTimeout(timer);
        if(typeof window.Stripe!=='function')return failed();
        resolve(window.Stripe);
      };
      script.onerror=failed;
      document.head.append(script);
    });
    return scriptReady;
  }
  const validPlan=p=>p && typeof p.id==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(p.id) &&
    ['pro','max'].includes(p.tier) && Number.isSafeInteger(p.amount) && p.amount>0 &&
    (p.mode==='payment' ? Number.isSafeInteger(p.days)&&p.days>0 :
      p.mode==='subscription'&&['month','week'].includes(p.interval)&&Number.isSafeInteger(p.intervalCount)&&p.intervalCount>0);
  function period(p){
    if(p.mode==='payment')return t(p.days+' days',p.days+' 天');
    const n=p.intervalCount, month=p.interval==='month';
    if(n===1)return month?t('Monthly','每月'):t('Weekly','每周');
    return t('Every '+n+(month?' months':' weeks'),'每 '+n+(month?' 个月':' 周'));
  }
  function terms(p){
    if(p.mode==='payment')return t('One payment for '+period(p)+'. No automatic renewal.', '一次付费，有效期 '+period(p)+'，不自动续费。');
    return t('Renews automatically at '+money(p.amount)+' '+(p.intervalCount===1?'each '+p.interval:period(p).toLowerCase())+'. Cancel in billing before renewal.',
      '按 '+period(p)+' '+money(p.amount)+' 自动续费，可在下期扣款前进入账单管理取消。');
  }
  const testBanner=s=>s.mode==='test'?`<div class="sc-test">${t('Test mode · Use Stripe test details only. No real payment or membership.','测试模式 · 仅使用 Stripe 测试资料，不会真实扣费或开通会员。')}
    ${s.sandboxSetup?`<small>${t('Activate your Stripe account before taking real payments.','真实收款前，请先激活 Stripe 商户账户。')} <a href="https://dashboard.stripe.com/" target="_blank" rel="noopener noreferrer">Stripe Dashboard ↗</a> · <a href="https://github.com/HerTech-UK/HerTech/blob/main/docs/pro-checkout.md" target="_blank" rel="noopener noreferrer">${t('Setup guide','启用指南')} ↗</a></small>`:''}</div>`:'';
  const portal=s=>s.portal?button('portal',t('Manage billing','管理账单')):'';
  function notice(s,kind,title,description,actions=''){
    if(!current(s))return;
    s.kind=kind;
    reveal(s,`${testBanner(s)}<section class="sc-notice" data-sc-state="${kind}">
      <div role="status"><h2>${title}</h2><p>${description}</p></div>
      <div class="sc-actions">${actions}</div></section>`);
  }
  function checkAgain(s){
    notice(s,'unverified',t('We can’t confirm this payment yet','暂时无法核实付款'),
      t('Check your bank before paying again. You can refresh this status at any time.','请先核对银行流水，避免重复付费。你可以随时刷新状态。'),
      button('check',t('Check status','重新查询'),'primary')+
      (s.fromURL?button('account',t('Check my account','返回会员状态')):'')+portal(s));
  }
  function unavailable(s){
    notice(s,'unavailable',t('Checkout is unavailable','暂时无法结账'),
      t('Refresh to check your membership before trying again.','请刷新并核对会员状态后再试。'),button('reload',t('Refresh','刷新'))+portal(s));
  }
  function setup(s,failed=false){
    if(s.mode!=='live'||!isAdmin())return reveal(s,'');
    s.kind='setup';
    reveal(s,`<section class="sc-offers" data-sc-state="setup">
      <span class="sc-period">${t('Admin only · Live payments','仅管理员可见 · 正式收款')}</span>
      <h2>${t('Enable self-service checkout','启用自助结账')}</h2>
      <p>${t('First confirm that your UK Stripe account is active, your payout account is correct and you are authorised to trade and take payments.','请先确认英国 Stripe 商户已激活、结算账户准确，并已具备经营和收款资格。')}</p>
      <p>${t('This creates HerTech Pro in Stripe with a £19.99 one-off price for 30 days, an optional £19.99 monthly subscription and a payment webhook. Once ready, checkout opens to members. Setup itself does not charge anyone.','系统将在 Stripe 创建 HerTech Pro 的两种价格（£19.99 单次购买 30 天，或自选 £19.99 每月自动续费）并设置支付回调。配置完成后向会员开放购买，设置本身不会扣款。')}</p>
      ${failed?`<p role="alert">${t('We could not confirm setup. Check Stripe activation and account permissions, then refresh before trying again.','未能确认配置结果。请检查 Stripe 激活状态和账户权限，再刷新查看最新状态。')}</p>`:''}
      <div class="sc-actions">
        ${failed||provisioning?button('reload',t('Refresh status','刷新状态')):button('provision',t('Connect Stripe and enable checkout','连接 Stripe 并启用自助结账'),'primary')}
      </div>
    </section>`);
  }
  async function provision(s){
    if(s.kind!=='setup'||s.mode!=='live'||!isAdmin()||provisioning)return;
    if(!confirm(t('Confirm your UK Stripe account, payout details and eligibility to trade. Create Pro prices (£19.99 once for 30 days and £19.99 per month) and the payment webhook, then open checkout to members? No one will be charged during setup.',
      '请确认英国 Stripe 商户已激活、结算信息正确且具备经营资格。创建 Pro 单次 30 天 £19.99 和可选月订阅 £19.99 及支付回调，并向会员开放正式购买吗？本次设置不会扣款。')))return;
    if(!current(s)||!isAdmin()||provisioning)return;
    s.busy=provisioning=true;
    notice(s,'provisioning',t('Connecting Stripe…','正在连接 Stripe…'),t('Checking your live payment settings.','正在核对正式收款配置。'));
    const result=await request(s,'provision');
    s.busy=provisioning=false;
    if(!current(s)||!isAdmin())return;
    if(!result.ok)return setup(s,true);
    await catalog(s,true);
  }
  function active(s,paid=false){
    const test=s.mode==='test', ends=Date.parse(s.until);
    const date=Number.isFinite(ends)?new Intl.DateTimeFormat(t('en-GB','zh-CN'),{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/London'}).format(ends):'';
    const heading=test?t('Test payment verified','测试支付已核验'):
      paid?t('Your membership is active','会员已开通'):t('You have an active membership','你的会员仍在有效期内');
    notice(s,'active',heading,test?t('No live access was added.','本次测试不增加正式会员权益。'):
      (date?t('Current access until '+date+'. ','本期权益有效至 '+date+'。'):'')+(s.canceling?t('Automatic renewal is cancelled.','已取消自动续费。'):
        s.sub==='active'?t('Renews monthly at £19.99. Cancel in Manage billing.','每月自动续费 £19.99，可在「管理账单」取消。'):
        t('Check your allowance above.','请在上方查看当前额度。')),
      `<a class="btn primary" href="#studio">${t('Open the studio','进入工作台')}</a>`+portal(s));
  }
  function display(s){
    const list=s.plans.filter(p=>p.mode===s.purchase);
    const both=list.length!==s.plans.length;
    const group=key=>{
      const choices=list.filter(p=>p.tier===key);
      if(!choices.length)return '';
      const p=choices.find(x=>x.id===s.selected[key])||choices[0];
      const items=p.features?.[lang==='zh'?'zh':'en']||p.features?.en;
      const features=Array.isArray(items)?items.filter(x=>typeof x==='string' && x.trim()).map(x=>`<li>${esc(x)}</li>`).join(''):'';
      return `<article class="sc-plan" data-tier="${key}">
        <div class="sc-details"><div class="sc-row"><h3>HerTech <span>${tier(p)}</span></h3>${choices.length>1?
          `<select data-sc-period="${key}" aria-label="${tier(p)} ${t('billing period','付费周期')}">${choices.map(x=>`<option value="${esc(x.id)}" ${x===p?'selected':''}>${period(x)} · ${money(x.amount)}</option>`).join('')}</select>`:
          `<span class="sc-period">${period(p)}</span>`}</div>
        ${features?`<ul>${features}</ul>`:''}</div>
        <div class="sc-total"><p class="sc-price"><strong>${money(p.amount)}</strong> ${p.mode==='payment'?t('once','一次付费'):period(p)}</p>
        <p class="sc-terms">${terms(p)}</p>
        <button type="button" class="primary" data-sc="start" data-plan="${esc(p.id)}">${t('Continue to payment','前往付款')}<span aria-hidden="true">→</span></button></div>
      </article>`;
    };
    s.kind='plans';
    reveal(s,`${testBanner(s)}<section class="sc-offers" data-sc-state="plans">
        <div class="sc-row"><h2>${t('Choose your membership','选择会员方案')}</h2>
        ${both?`<div class="sc-switch" role="group" aria-label="${t('Payment frequency','付款方式')}">
          <button type="button" data-sc="payment" aria-pressed="${s.purchase==='payment'}">${t('Pay once','单次购买')}</button>
          <button type="button" data-sc="subscription" aria-pressed="${s.purchase==='subscription'}">${t('Auto-renew','自动续费')}</button>
        </div>`:''}</div>
        <div class="sc-grid">${group('pro')}${group('max')}</div>
        <div class="sc-foot"><p>${seal}${t('Secure payment via Stripe. ','由 Stripe 安全处理付款。')}${s.bank&&s.purchase==='payment'?
          t('Pay by card, or use a supported wallet or Pay by Bank where available.','支持银行卡，符合条件时也可使用电子钱包或 Pay by Bank。'):
          t('Pay by card or an eligible wallet.','支持银行卡及符合条件的电子钱包。')}</p>${portal(s)}</div>
      </section>`);
  }
  async function status(s){
    if(!current(s)||s.busy||!s.id)return;
    destroy(s);
    s.busy=true;
    if(!s.tries)notice(s,'checking',t('Checking your payment…','正在核实付款…'),t('Please don’t pay again while we check.','查询期间请勿重复付款。'));
    const result=await request(s,'status',{sessionId:s.id});
    if(!current(s))return;
    s.busy=false;
    if(!result.ok)return checkAgain(s);
    switch(result.status){
      case 'active':{
        remember(s,null);
        s.until=result.activeUntil||s.until;
        if(result.portal===true)s.portal=true;
        active(s,true);
        if(typeof afterMembershipRender==='function')void afterMembershipRender();
        const updated=await request(s,'catalog');
        if(current(s)&&updated.ok&&updated.mode===s.mode&&updated.active){
          s.until=updated.activeUntil||s.until;
          s.canceling=updated.cancelAtPeriodEnd===true;s.sub=updated.subscriptionStatus;
          s.portal=updated.portal===true;
          active(s,true);
        }
        return;
      }
      case 'pending': {
        remember(s,s.id);
        const delay=[1500,2500,4000,6000,10000][s.tries++];
        notice(s,'pending',t('Payment is being confirmed','付款确认中'),
          s.mode==='test'?t('Waiting for test confirmation.','等待测试付款结果。'):
            t('We’ll activate your membership when payment clears. Please don’t pay again.','系统将在确认到账后自动开通会员，请勿重复付款。'),
          button('check',t('Refresh status','刷新状态')));
        if(delay)s.timer=setTimeout(()=>status(s),delay);
        return;
      }
      case 'open':
        remember(s,s.id);
        s.pendingPlan=result.plan||s.pendingPlan;
        return notice(s,'open',t('You have an unfinished checkout','有一笔尚未完成的付款'),
          t('Continue this checkout, or close it to choose a different plan.','可继续这笔付款，或关闭后重新选择方案。'),
          (s.plans.some(p=>p.id===s.pendingPlan)?button('resume',t('Continue payment','继续付款'),'primary'):'')+button('expire',t('Close checkout','关闭订单')));
      case 'failed':case 'expired':
        remember(s,null);
        return notice(s,result.status,result.status==='failed'?t('Payment failed','付款失败'):t('Checkout expired','订单已过期'),
          t('Review the payment in your banking app before trying again.','请先在银行应用中核对这笔交易，再决定是否重试。'),
          button('reload',t('Back to plans','返回方案')));
      default:return checkAgain(s);
    }
  }
  async function catalog(s,refresh=false){
    if(!current(s)||s.busy)return;
    clearTimeout(s.timer);s.busy=true;
    if(proposals())proposals().hidden=true;
    if(refresh)notice(s,'checking',t('Checking your membership…','正在查询会员状态…'),'');
    const data=await request(s,'catalog');
    if(!current(s))return;
    s.busy=false;
    if(!data.ok){
      if(s.id)return checkAgain(s);
      if(refresh)return unavailable(s);
      return reveal(s,'');
    }
    if(!['test','live'].includes(data.mode)||(data.mode==='test'&&!isAdmin())){
      if(s.id)return checkAgain(s);
      return reveal(s,'');
    }
    s.mode=data.mode;s.portal=data.portal===true;s.until=data.activeUntil;
    s.bank=data.bank===true;s.canceling=data.cancelAtPeriodEnd===true;s.sub=data.subscriptionStatus;
    s.sandboxSetup=data.sandboxSetup===true&&s.mode==='test'&&isAdmin();
    s.plans=Array.isArray(data.plans)?data.plans.filter(validPlan):[];
    if(!s.plans.some(p=>p.mode===s.purchase))s.purchase=s.plans.some(p=>p.mode==='payment')?'payment':'subscription';
    if(data.active===true){
      const recovering=!!s.id;
      remember(s,null);
      active(s);
      if(recovering&&typeof afterMembershipRender==='function')void afterMembershipRender();
      return;
    }
    if(sessionOK(data.pendingSessionId,s.mode)){
      remember(s,data.pendingSessionId);
      s.pendingPlan=data.pendingPlan;
    }
    if(s.id&&!sessionOK(s.id,s.mode))remember(s,null);
    if(s.id){s.tries=0;return status(s);}
    if(data.blocked===true){
      return notice(s,'blocked',t('Check your existing payment first','请先核对现有付款'),
        t('Check your subscription or bank transfer before buying again. Contact HerTech if the payment status is unclear.','请先核对已有订阅或银行转账记录，避免重复付款。如无法确认状态，请联系 HerTech。'),
        portal(s)+button('reload',t('Refresh status','刷新状态')));
    }
    if(data.setup===true)return setup(s);
    if(!s.plans.length)return s.portal?unavailable(s):reveal(s,'');
    display(s);
  }
  function completed(s){
    if(!current(s))return;
    destroy(s);s.busy=false;s.tries=0;
    void status(s);
  }
  // Keep Stripe's iframe mounted outside #app during unrelated full-page rerenders.
  async function start(s,p){
    if(!current(s)||s.busy||!p)return;
    s.busy=true;
    s.pendingPlan=p.id;
    const stage=s.stage=document.createElement('section');
    stage.setAttribute('data-no-translate','');
    stage.id='ht-payment-stage';
    stage.innerHTML=`${testBanner(s)}
      <div class="sc-row"><h1 tabindex="-1">${t('Checkout','确认付款')}</h1>${button('back',t('Back','返回'))}</div>
      <div class="sc-summary"><div><strong>HerTech ${tier(p)} · ${money(p.amount)}</strong>
      <p>${terms(p)}</p></div><span>${seal} Stripe</span></div>
      <p role="status">${t('Opening secure checkout…','正在打开安全付款页面…')}</p>
      <div class="sc-stripe"></div>`;
    const main=s.node.closest('main');
    main.before(stage);
    stage.querySelector('[data-sc=back]').disabled=true;
    stage.querySelector('h1').focus({preventScroll:true});
    stage.scrollIntoView({block:'start'});
    const live=()=>current(s)&&s.stage===stage;
    try{
      const result=await request(s,'start',{plan:p.id});
      if(!live())return;
      if(!result.ok){
        if(result.error==='busy' && sessionOK(result.sessionId,s.mode)){
          remember(s,result.sessionId);
          s.pendingPlan=result.plan;
          return completed(s);
        }
        if(result.error==='active'){
          destroy(s);s.busy=false;
          return catalog(s,true);
        }
        throw Error();
      }
      if(result.mode!==s.mode||!sessionOK(result.sessionId,s.mode))throw Error();
      if(result.url&&!result.publishableKey&&!result.clientSecret){
        const target=new URL(result.url);
        if(target.origin!=='https://checkout.stripe.com'||target.username||target.password||
          !['/c/pay/'+result.sessionId,'/g/pay/'+result.sessionId].includes(target.pathname))throw Error();
        remember(s,result.sessionId);
        location.assign(target.href);
        return;
      }
      if(!result.clientSecret?.startsWith(result.sessionId+'_secret_')||
         !result.publishableKey?.startsWith('pk_'+s.mode+'_'))throw Error();
      remember(s,result.sessionId);
      stage.querySelector('[data-sc=back]').disabled=false;
      const Stripe=await readStripe();
      if(!live())return;
      const stripe=Stripe(result.publishableKey,{locale:lang==='zh'?'zh':'en-GB'});
      const options={
        fetchClientSecret:async()=>{
          if(!live())throw Error();
          return result.clientSecret;
        },
        onComplete:()=>{if(live())completed(s);}
      };
      const checkout=await (stripe.createEmbeddedCheckoutPage?
        stripe.createEmbeddedCheckoutPage(options):stripe.initEmbeddedCheckout(options));
      if(!live()){checkout.destroy();return;}
      s.checkout=checkout;
      checkout.mount(stage.querySelector('.sc-stripe'));
      stage.querySelector('[role=status]').remove();
      s.busy=false;
    }catch{
      if(!live())return;
      destroy(s);s.busy=false;
      if(s.id)return status(s);
      unavailable(s);
    }
  }
  async function openPortal(s){
    s.busy=true;
    const result=await request(s,'portal');
    if(!current(s))return;
    try{
      const url=new URL(result.url);
      if(result.ok&&url.origin==='https://billing.stripe.com'&&!url.username&&!url.password&&
        (url.pathname.startsWith('/p/session/')||(url.pathname==='/p/session'&&url.searchParams.get('secret')))){
        location.assign(url.href);
        return;
      }
    }catch{}
    s.busy=false;
    tell(t('Billing is temporarily unavailable. Please try again.','暂时无法打开账单管理，请稍后再试。'));
  }
  async function mount(){
    const node=root();
    if(!node || !me?.id || !sb?.functions?.invoke || route().path!=='membership')return reset();
    const returned=route().params.get('checkout');
    if(view?.stage && view.epoch===accountEpoch && view.owner===me.id && !returned){
      view.node=node;
      return;
    }
    reset();
    const s=view={node,owner:me.id,epoch:accountEpoch,abort:new AbortController(),key:'hertech-checkout-'+me.id,
      plans:[],selected:{},purchase:'payment',tries:0};
    if(returned!=null){
      const {params}=route();
      params.delete('checkout');
      history.replaceState(history.state,'','#membership'+(params.size?'?'+params:''));
    }
    // Return URLs are untrusted. Only the server can associate a session with a member.
    if(idOK(returned)){s.id=returned;s.fromURL=true;}
    else try{
      const cached=sessionStorage.getItem(s.key);
      if(idOK(cached))s.id=cached;
    }catch{}
    await catalog(s);
  }
  document.addEventListener('change',event=>{
    const s=view,select=event.target;
    if(!current(s)||s.busy||s.stage||!s.node.contains(select)||!select.dataset.scPeriod)return;
    s.selected[select.dataset.scPeriod]=select.value;
    display(s);
    s.node.querySelector('[data-sc-period="'+select.dataset.scPeriod+'"]')?.focus({preventScroll:true});
  });
  document.addEventListener('click',async event=>{
    const b=event.target.closest?.('button[data-sc]');
    const s=view;
    if(!b||!current(s)||!(s.stage||s.node).contains(b))return;
    if(b.dataset.sc==='back' && s.stage){
      destroy(s);s.busy=false;
      if(s.id)return status(s);
      return catalog(s,true);
    }
    if(s.busy || s.stage)return;
    switch(b.dataset.sc){
      case 'provision':return provision(s);
      case 'subscription':case 'payment':
        s.purchase=b.dataset.sc;display(s);
        s.node.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        break;
      case 'start':return start(s,s.plans.find(p=>p.id===b.dataset.plan));
      case 'resume':return start(s,s.plans.find(p=>p.id===s.pendingPlan));
      case 'portal':return openPortal(s);
      case 'reload':return catalog(s,true);
      case 'check':
        s.tries=0;
        return s.id&&s.mode?status(s):catalog(s,true);
      case 'account':
        if(!s.fromURL)return;
        return mount();
      case 'expire':
        if(!s.id||s.kind!=='open'||!confirm(t('Close this unfinished checkout and return to plans?','关闭这笔未完成的订单并返回方案选择吗？')))return;
        s.busy=true;
        const data=await request(s,'expire',{sessionId:s.id});
        if(!current(s))return;
        s.busy=false;
        if(!data.ok)return status(s);
        remember(s,null);
        return catalog(s,true);
    }
  });
  window.addEventListener('hashchange',()=>{if(route().path!=='membership')reset();});
  window.addEventListener('pagehide',reset);
  window.addEventListener('pageshow',e=>{if(e.persisted)mount();});
  window.HTCheckout=Object.freeze({mount,reset});
})();
