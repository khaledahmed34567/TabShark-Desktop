'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', lang || 'en');
    } });
  const w = dom.window;
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'hunt.js', 'netmap.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
function build() {
  const P = []; let no = 0;
  const add = (t, m, len) => P.push({ no: ++no, rel_t: t, sec: Math.floor(t), nsec: 0, origLen: len || 60, capLen: len || 60, m: Object.assign({ ipv: 4, tcp: null, flags: 0, sp: 0, dp: 0, l4: '', proto: '', info: '', dnsNames: [] }, m) });
  const SYN = { tcp: true, flags: 2, l4: 'tcp' };
  /* port scan: 10.0.0.5 -> 10.0.0.9, 25 ports */
  for (let i = 0; i < 25; i++) add(1 + i * 0.01, Object.assign({ ipSrc: '10.0.0.5', ipDst: '10.0.0.9', sp: 40000 + i, dp: 1000 + i, ethSrc: 'aa:aa:aa:aa:aa:05' }, SYN));
  /* host sweep: 10.0.0.6 -> 12 hosts */
  for (let i = 0; i < 12; i++) add(2 + i * 0.01, Object.assign({ ipSrc: '10.0.0.6', ipDst: '10.0.1.' + (10 + i), sp: 41000, dp: 445, ethSrc: 'aa:aa:aa:aa:aa:06' }, SYN));
  /* syn flood on 10.0.0.9:80 from 150 spoofed sources */
  for (let i = 0; i < 150; i++) add(3 + i * 0.001, Object.assign({ ipSrc: '203.0.113.' + (i % 250), ipDst: '10.0.0.80', sp: 30000 + i, dp: 80, ethSrc: 'bb:bb:bb:bb:bb:01' }, SYN));
  /* beacon: every 30 s, 10 times, to 198.51.100.7:8443 */
  for (let i = 0; i < 10; i++) add(10 + i * 30 + (i % 2 ? 0.2 : -0.2), Object.assign({ ipSrc: '10.0.0.20', ipDst: '198.51.100.7', sp: 50000 + i, dp: 8443, ethSrc: 'aa:aa:aa:aa:aa:20' }, SYN));
  /* a human-like irregular flow that must NOT be flagged */
  [1, 4, 5, 19, 22, 60, 61, 130].forEach((t, i) => add(t, Object.assign({ ipSrc: '10.0.0.21', ipDst: '93.184.216.34', sp: 51000 + i, dp: 443, ethSrc: 'aa:aa:aa:aa:aa:21' }, SYN)));
  /* DNS tunnel: 30 random subdomains of evil.example */
  const rnd = i => { let s = ''; const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; let x = i * 7919 + 13; for (let k = 0; k < 28; k++) { x = (x * 1103515245 + 12345) & 0x7fffffff; s += a[x % a.length]; } return s; };
  for (let i = 0; i < 30; i++) add(20 + i, { ipSrc: '10.0.0.30', ipDst: '10.0.0.1', l4: 'udp', sp: 50000 + i, dp: 53, proto: 'DNS', dnsNames: [rnd(i) + '.t.evil.example'], ethSrc: 'aa:aa:aa:aa:aa:30' });
  /* normal DNS must not be flagged */
  ['example.com', 'www.google.com', 'mail.google.com', 'cdn.example.com'].forEach((n, i) => add(5 + i, { ipSrc: '10.0.0.31', ipDst: '10.0.0.1', l4: 'udp', sp: 52000 + i, dp: 53, proto: 'DNS', dnsNames: [n], ethSrc: 'aa:aa:aa:aa:aa:31' }));
  /* telnet + odd port + old TLS */
  add(40, { ipSrc: '10.0.0.40', ipDst: '10.0.0.41', tcp: true, flags: 16, l4: 'tcp', sp: 50100, dp: 23, ethSrc: 'aa:aa:aa:aa:aa:40' });
  add(41, { ipSrc: '10.0.0.40', ipDst: '10.0.0.42', tcp: true, flags: 16, l4: 'tcp', sp: 50101, dp: 4444, ethSrc: 'aa:aa:aa:aa:aa:40' });
  add(42, { ipSrc: '10.0.0.40', ipDst: '10.0.0.43', tcp: true, flags: 16, l4: 'tcp', sp: 50102, dp: 443, proto: 'TLSv1.0', info: 'Client Hello (TLSv1.0)', ethSrc: 'aa:aa:aa:aa:aa:40' });
  /* upload: 10.0.0.50 -> 8.8.4.4, 2 MB out, 10 KB back */
  for (let i = 0; i < 20; i++) add(50 + i, { ipSrc: '10.0.0.50', ipDst: '8.8.4.4', tcp: true, flags: 16, l4: 'tcp', sp: 50200, dp: 443, ethSrc: 'aa:aa:aa:aa:aa:50' }, 110000);
  add(71, { ipSrc: '8.8.4.4', ipDst: '10.0.0.50', tcp: true, flags: 16, l4: 'tcp', sp: 443, dp: 50200, ethSrc: 'cc:cc:cc:cc:cc:01' }, 10000);
  /* one IP, two MACs */
  add(72, { ipSrc: '10.0.0.60', ipDst: '10.0.0.1', l4: 'udp', sp: 1, dp: 9, ethSrc: 'aa:aa:aa:aa:aa:60' });
  add(73, { ipSrc: '10.0.0.60', ipDst: '10.0.0.1', l4: 'udp', sp: 1, dp: 9, ethSrc: 'de:ad:be:ef:00:60' });
  /* big pings and resets */
  for (let i = 0; i < 4; i++) add(80 + i, { ipSrc: '10.0.0.70', ipDst: '10.0.0.1', l4: 'icmp', ethSrc: 'aa:aa:aa:aa:aa:70' }, 600);
  for (let i = 0; i < 25; i++) add(90 + i, { ipSrc: '10.0.0.80', ipDst: '10.0.0.5', tcp: true, flags: 4, l4: 'tcp', sp: 80, dp: 40000 + i, ethSrc: 'aa:aa:aa:aa:aa:80' });
  P.sort((a, b) => a.rel_t - b.rel_t); P.forEach((p, i) => { p.no = i + 1; });
  return P;
}

test('graph: hosts, edges, busiest-first, limit and flagged hosts kept', () => {
  const w = boot(); const N = w.TabSharkNetMap, P = build();
  const g = N.graph(P, 5, {});
  assert.equal(g.shown, 5); assert.ok(g.totalHosts > 100);
  for (let i = 1; i < g.nodes.length; i++) assert.ok(g.nodes[i - 1].bytes >= g.nodes[i].bytes);
  g.edges.forEach(e => { assert.ok(g.nodes.some(n => n.ip === e.a) && g.nodes.some(n => n.ip === e.b)); assert.ok(e.bytes > 0 && e.pkts > 0); });
  const g2 = N.graph(P, 5, { '10.0.0.5': ['portscan'] }); assert.ok(g2.nodes.some(n => n.ip === '10.0.0.5' && n.flag));
  const up = N.graph(P, 40, {}).edges.find(e => e.a === '10.0.0.50' && e.b === '8.8.4.4'); assert.ok(up.bytes >= 2000000);
});
test('layout keeps every host inside the picture and apart', () => {
  const w = boot(); const g = w.TabSharkNetMap.graph(build(), 30, {}); const o = w.TabSharkNetMap.layout(g.nodes);
  o.forEach(h => { assert.ok(h.x > 40 && h.x < 620 && h.y > 40 && h.y < 460, h.ip); });
  const seen = new Set(o.map(h => Math.round(h.x) + ',' + Math.round(h.y))); assert.equal(seen.size, o.length);
  assert.ok(o.findIndex(h => !h.priv) > o.findIndex(h => h.priv), 'inside hosts come first');
});
for (const lang of ['en', 'ar']) test('tool renders and a click shows host details (' + lang + ')', () => {
  const w = boot(lang); w.TabSharkInternals.state.packets = build();
  const el = w.TabSharkToolbox.open('netmap'); const doc = w.document;
  assert.match(el.querySelector('.xtblist').textContent, lang === 'en' ? /Visual tools/ : /أدوات مرئية/);
  assert.doesNotMatch(el.querySelector('.xtbout').textContent, /undefined|NaN|\[object/);
  const nodes = el.querySelectorAll('.xnode'); assert.ok(nodes.length >= 20 && nodes.length <= 26);
  assert.ok(el.querySelector('.xnode.flag[data-node="10.0.0.5"] .ring'), 'scanner has a red ring');
  assert.ok(!el.querySelector('.xnode.flag[data-node="10.0.0.21"]'));
  assert.match(el.querySelector('.xmappanel').textContent, lang === 'en' ? /Click a host/ : /اضغط على جهاز/);
  const n = el.querySelector('.xnode[data-node="10.0.0.5"]'); n.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const panel = el.querySelector('.xmappanel').textContent; assert.match(panel, /10\.0\.0\.5/); assert.match(panel, lang === 'en' ? /Named in a Threat hunt/ : /مذكور في نتيجة/);
  assert.ok(n.classList.contains('sel')); assert.ok(el.querySelectorAll('.xedge.on').length >= 1); assert.ok(el.querySelectorAll('.xedge.dim').length >= 1);
  el.querySelector('.xmappanel [data-f]').click();
});
test('keyboard works, limit changes the count, empty capture and real sample are fine', async () => {
  const w = boot(); w.TabSharkInternals.state.packets = build();
  const el = w.TabSharkToolbox.open('netmap'); const nd = el.querySelector('.xnode');
  nd.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); assert.ok(nd.classList.contains('sel'));
  const sel = el.querySelector('select[data-k=limit]'); sel.value = 'Top 12'; sel.dispatchEvent(new w.Event('change', { bubbles: true }));
  assert.ok(el.querySelectorAll('.xnode').length >= 12 && el.querySelectorAll('.xnode').length <= 18);
  w.TabSharkInternals.state.packets = []; const e2 = w.TabSharkToolbox.open('netmap'); assert.match(e2.querySelector('.xtbout').textContent, /Open a capture first/);
  w.document.getElementById('btn-sample').click();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await new Promise(r => setTimeout(r, 50));
  const e3 = w.TabSharkToolbox.open('netmap'); assert.ok(e3.querySelectorAll('.xnode').length >= 2); assert.doesNotMatch(e3.textContent, /undefined|NaN/);
});
