'use strict';
/* How large a DNS answer a client says it can take, and whether it asked for DNSSEC. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load() {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.TextEncoder = TextEncoder;
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.reject(new Error('blocked'));
      w.XMLHttpRequest = function () {};
    } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack54.js', 'pack-dns-edns.js']) w.eval(read(f));
  return w;
}
const q = (no, src, edns) => ({ no, len: 80, m: { ipSrc: src, ipDst: '8.8.8.8', dnsNames: ['a.example'],
  dns: { id: 1, qr: 0, rc: 0, rcn: 'No error', qtype: 'A' }, edns } });
const res = (no, src) => ({ no, len: 120, m: { ipSrc: '8.8.8.8', ipDst: src, dnsNames: ['a.example'],
  dns: { id: 1, qr: 1, rc: 0, rcn: 'No error', qtype: 'A' } } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'dnsedns')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'DNS clients and the answer size they can take');
  const src = read('pack-dns-edns.js');
  for (const ar of ['عملاء DNS وحجم الإجابة التي يقبلونها', 'حجم المخزن', 'أصغر مخزن']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('each client shows the largest buffer it advertised, and replies are ignored', () => {
  const w = load();
  const out = w.TabSharkPack54.dnsedns([
    q(1, '10.0.0.5', { udpSize: 1232, version: 0, do: false }),
    q(2, '10.0.0.5', { udpSize: 4096, version: 0, do: false }),
    q(3, '10.0.0.7', { udpSize: 1232, version: 0, do: true }),
    res(4, '10.0.0.5')]);
  assert.equal(out.rows.length, 2);
  const by = {}; out.rows.forEach((r) => { by[r.c[0]] = r.c; });
  assert.equal(JSON.stringify(by['10.0.0.5']), JSON.stringify(['10.0.0.5', 4096, 'No', 2]));
  assert.equal(JSON.stringify(by['10.0.0.7']), JSON.stringify(['10.0.0.7', 1232, 'Yes', 1]));
  assert.equal(out.sum[4][1], 1232, 'smallest advertised buffer');
});

test('a query with no EDNS is shown as the 512-byte default and counted apart', () => {
  const w = load();
  const out = w.TabSharkPack54.dnsedns([q(1, '10.0.0.9', null)]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['10.0.0.9', '512 (default)', 'No', 1]));
  assert.equal(out.sum[2][1], 1, 'one query without EDNS');
  assert.equal(out.sum[3][1], 1, 'that client is below 1232');
});
