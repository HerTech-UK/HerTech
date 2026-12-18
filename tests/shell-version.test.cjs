'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('new HTML bypasses old cache keys and the worker precaches those exact assets', async () => {
  const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  const assets = [...read('index.html').matchAll(/(?:src|href)="\.\/([^"]+\.(?:css|js)(?:\?[^"]*)?)"/g)]
    .map(match => '/' + match[1]).sort();
  assert(assets.some(url => url.startsWith('/community.css?')));
  assert(assets.some(url => url.startsWith('/path.js?')));
  for (const url of assets) assert.match(url, /\?v=[\w-]+$/);
  let install, cached;
  vm.runInNewContext(read('sw.js'), {
    self: { addEventListener(name, fn) { if (name === 'install') install = fn; }, skipWaiting() {} },
    Request: class { constructor(url) { this.url = url; } },
    caches: { open: async () => ({addAll(requests) {cached = Array.from(requests, r => r.url);}}) }
  });
  let installed;
  install({waitUntil(p) {installed = p;}});
  await installed;
  assert.deepEqual(cached.filter(url => /\.(css|js)(\?|$)/.test(url)).sort(), assets);
});
