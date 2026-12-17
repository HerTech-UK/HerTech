// Run with node --test tests/founder.test.cjs and Playwright Chromium installed.
// No real account, server or community API is used.
'use strict';
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright');
let browser;
before(async () => {
  // Chromium drops downloads on Windows when the sandbox temp path includes '#'.
  // Playwright removes its transient files on context close.
  const downloadsPath = process.platform === 'win32' && os.tmpdir().includes('#') ? __dirname : undefined;
  browser = await chromium.launch({headless: true, downloadsPath});
});
after(async () => {await browser?.close();});

async function worksheet(t, language = 'en') {
  const page = await browser.newPage({acceptDownloads: true, viewport: {width: 375, height: 812}});
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', request => {
    errors.push('Unexpected external request: ' + request.request().url());
    return request.abort();
  });
  t.after(async () => {await page.close(); assert.deepEqual(errors, []);});
  await page.setContent('<style>*{box-sizing:border-box}input,textarea,select{width:100%}label{display:block}</style><main></main>');
  await page.evaluate(code => {
    window.lang = code;
    window.esc = raw => String(raw ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
    window.tell = message => window.notice = message;
    window.sent = [];
    window.HTConnect = {
      offer: value => window.sent.push({action: 'offer', value}),
      ask: value => window.sent.push({action: 'ask', value}),
    };
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => window.copied = text}});
    window.paint = () => document.querySelector('main').innerHTML = window.HTFounder.page();
  }, language);
  await page.addScriptTag({path: path.resolve(__dirname, '..', 'founder.js')});
  await page.evaluate(() => {window.paint();});
  return page;
}

async function fillBrief(page, stage, extras = {}) {
  const fields = {audience: 'UK graduates', problem: 'Rewriting project descriptions',
    support: 'A short interview', exchange: 'Feedback on a project', ...extras};
  await page.selectOption('#hf-stage', stage);
  for (const [key, value] of Object.entries(fields)) await page.fill('#hf-' + key, value);
  await page.click('#hf-build');
}

test('founder AI sends only reviewed plan excerpts, ignores old sessions and clears stale consent',async t=>{
  const p=await worksheet(t,'zh');
  await p.evaluate(()=>{
    window.accountEpoch=1;window.me={id:'a'};window.requests=[];
    window.sb={functions:{invoke:async(key,{body})=>{
      requests.push({key,body});
      if(window.delay)await new Promise(resolve=>window.release=resolve);
      return {data:{ok:true,ideas:{hypothesis:'会遇到这个问题吗？',followUp:'上次是怎样处理的？',experiment:window.delay?'stale test':'请对方演示最近一次的处理过程。'}}};
    }}};
  });
  await fillBrief(p,'partner',{problem:'重复修改材料 mail@example.test',support:'PRIVATE REQUEST',exchange:'PRIVATE REWARD'});
  await p.click('#hf-coach summary');
  assert(await p.isDisabled('#hf-ai-request'));
  assert.deepEqual(await p.evaluate(()=>requests),[]);
  const preview=await p.textContent('#hf-excerpt');
  assert.doesNotMatch(preview,/PRIVATE|mail@/);
  await p.check('#hf-ai-consent');await p.click('#hf-ai-request');
  await p.waitForSelector('#hf-ai-result dd');
  assert.deepEqual(await p.evaluate(()=>requests),[{key:'career-coach',body:{task:'founder',lang:'zh',plan:preview,consent:true}}]);
  assert(await p.isDisabled('#hf-ai-request'));
  await p.evaluate(()=>window.delay=true);await p.check('#hf-ai-consent');await p.click('#hf-ai-request');
  await p.evaluate(()=>{window.me={id:'b'};window.accountEpoch++;window.release()});
  assert.doesNotMatch(await p.innerText('#hf-ai-result'),/stale test/);
  await p.fill('#hf-audience','changed');assert.equal(await p.locator('#hf-ai-request').count(),0);
});

test('each stage creates a different practical test and interview, with no automatic handoff', async t => {
  const p = await worksheet(t);
  for (const [stage, signal] of [['discover', 'workarounds'], ['test', 'dummy data'], ['partner', 'one-week trial']]) {
    await fillBrief(p, stage);
    assert.match(await p.innerText('.hf-task'), new RegExp(signal));
    assert.equal(await p.locator('#hf-result li').count(), 4);
    assert.match(await p.innerText('#hf-result ol'), /Rewriting project descriptions/);
    assert.match(await p.inputValue('#hf-want'), /A short interview/);
    assert.equal(await p.inputValue('#hf-offer'), 'Feedback on a project');
    assert.ok(await p.isDisabled('[data-hf-action=offer]'));
    assert.ok(await p.isDisabled('[data-hf-action=ask]'));
  }
  assert.deepEqual(await p.evaluate(() => window.sent), []);
});

test('handoff uses only reviewed, edited invitation fields and never posts', async t => {
  const p = await worksheet(t, 'zh');
  await fillBrief(p, 'partner', {support:'做一次用户访谈', problem:'梳理项目经历，请联系 me@example.org 或 +44 7700 900123'});
  assert.match(await p.innerText('.hf-task'), /一周试合作/);
  assert.doesNotMatch(await p.inputValue('#hf-want'), /example\.org|7700/);
  await p.fill('#hf-title', '想找一位伙伴');
  await p.fill('#hf-want', '一起做访谈');
  await p.fill('#hf-offer', '简历反馈');
  await p.check('#hf-confirm');
  await p.click('[data-hf-action=offer]');
  await p.click('[data-hf-action=ask]');
  assert.deepEqual(await p.evaluate(() => window.sent), [
    {action:'offer', value:{title:'想找一位伙伴', offer:'简历反馈', want:'一起做访谈'}},
    {action:'ask', value:{title:'想找一位伙伴', body:'一起做访谈\n\n我能提供的回报\n简历反馈'}},
  ]);
  await p.fill('#hf-want', '保密内容 user@example.com');
  assert.ok(await p.isDisabled('[data-hf-action=ask]'));
  await p.check('#hf-confirm');
  await p.click('[data-hf-action=ask]');
  assert.equal(await p.evaluate(() => window.sent.length), 2);
  await p.fill('#hf-audience', 'New group');
  assert.ok(await p.isDisabled('#hf-confirm'));
  assert.ok(await p.isVisible('#hf-changed'));
});

test('copy and download use current invitation edits, with a manual fallback if clipboard access fails', async t => {
  const p = await worksheet(t);
  await fillBrief(p, 'test');
  await p.fill('#hf-title', 'Usability session');
  await p.click('[data-hf-action=copy]');
  const copied = await p.evaluate(() => window.copied);
  assert.ok(copied.startsWith('Usability session'));
  assert.doesNotMatch(copied, /Interview guide|Next experiment/);
  const [file] = await Promise.all([p.waitForEvent('download'), p.click('[data-hf-action=download]')]);
  const buffers = [];
  for await (const part of await file.createReadStream()) buffers.push(part);
  const text = Buffer.concat(buffers).toString('utf8');
  assert.ok(text.includes(copied));
  assert.ok(text.includes('Interview guide') && text.includes('Next experiment'));
  await p.evaluate(() => {navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));});
  await p.click('[data-hf-action=copy]');
  assert.equal(await p.inputValue('#hf-fallback textarea'), copied);
});

test('inputs stay inert across renders and language changes, and reset removes private text', async t => {
  const p = await worksheet(t);
  const payload = '"><img src=x onerror=alert(1)></textarea><script>window.injected=true</script>';
  await fillBrief(p, 'discover', {problem: payload, audience: 'a'.repeat(72)});
  await p.fill('#hf-title', 'My edited title');
  await p.evaluate(() => {window.lang = 'zh'; window.paint();});
  assert.equal(await p.inputValue('#hf-title'), 'My edited title');
  assert.match(await p.inputValue('#hf-want'), /我在关注/);
  assert.equal(await p.inputValue('#hf-problem'), payload);
  assert.equal(await p.locator('#ht-founder img,#ht-founder script').count(), 0);
  assert.equal(await p.evaluate(() => !!window.injected), false);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.evaluate(() => window.HTFounder.reset());
  assert.equal(await p.inputValue('#hf-problem'), '');
  assert.equal(await p.locator('#hf-invite').count(), 0);
  assert.doesNotMatch(await p.evaluate(() => window.HTFounder.page()), /edited title|window.injected/);
});

test('empty, whitespace-only and contact-only entries cannot produce a worksheet', async t => {
  const p = await worksheet(t);
  for (const audience of ['', '   ', 'user@example.com']) {
    await fillBrief(p, 'discover', {audience});
    assert.equal(await p.locator('#hf-plan').count(), 0);
  }
  await p.click('[data-hf-action=clear]');
  assert.equal(await p.inputValue('#hf-audience'), '');
});

test('the real founder route opens both existing preview dialogs without a live account', async t => {
  const page = await browser.newPage({viewport: {width: 365, height: 812}, locale: 'en-GB', serviceWorkers: 'block'});
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.route(/^https?:/, route => route.fulfill({
    status: 200, contentType: route.request().resourceType() === 'stylesheet' ? 'text/css' : 'application/javascript', body: '',
  }));
  await page.goto(pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href + '#founder');
  assert.deepEqual(errors, []);
  await fillBrief(page, 'test');
  await page.selectOption('#langSelect', 'zh');
  await page.waitForFunction(() => document.getElementById('hf-plan')?.textContent === '访谈提纲');
  assert.equal(await page.innerText('#hf-plan'), '访谈提纲');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.check('#hf-confirm');
  for (const action of ['offer', 'ask']) {
    await page.click('[data-hf-action=' + action + ']');
    assert.match(await page.inputValue('#hc-copy'), /Feedback on a project/);
    await page.click('[data-hc-return]');
  }
  assert.deepEqual(errors, []);
});
