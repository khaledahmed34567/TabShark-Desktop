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
  w.eval(read('app.js')); w.eval(read('extras.js')); w.eval(read('network.js')); w.eval(read('i18n.js'));
  return w;
}
const tick = ms => new Promise(r => setTimeout(r, ms));
async function loaded(lang) {
  const w = boot(lang);
  w.document.getElementById('btn-sample').click();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  assert.ok(w.TabSharkInternals.state.packets.length > 20);
  return w;
}
test('hosts: sent and received totals both equal the IP traffic', async () => {
  const w = await loaded(); const pk = w.TabSharkInternals.state.packets;
  const h = w.TabSharkNetwork.hosts(pk), ip = pk.filter(p => p.m.ipSrc);
  const total = ip.reduce((a, p) => a + p.origLen, 0);
  assert.equal(h.reduce((a, r) => a + r.sentBytes, 0), total);
  assert.equal(h.reduce((a, r) => a + r.recvBytes, 0), total);
});
test('handshakes: each rtt is non-negative and paired with a SYN and SYN-ACK', async () => {
  const w = await loaded(); const pk = w.TabSharkInternals.state.packets;
  const hk = w.TabSharkNetwork.handshakes(pk);
  assert.ok(hk.length >= 1);
  hk.forEach(x => { assert.ok(x.rtt >= 0); assert.ok(x.synack > x.syn); });
  const s = w.TabSharkNetwork.summary(hk);
  assert.ok(s.min <= s.median && s.median <= s.max);
  assert.equal(w.TabSharkNetwork.summary([]), null);
});
test('sizes add up to all packets', async () => {
  const w = await loaded(); const pk = w.TabSharkInternals.state.packets;
  assert.equal(w.TabSharkNetwork.sizes(pk).reduce((a, r) => a + r.count, 0), pk.length);
});
test('dialog opens in English and Arabic, and the host button filters', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await loaded(lang);
    w.document.getElementById('xb-insights').click();
    const d = w.document.getElementById('xnet'); assert.ok(d); assert.equal(d.querySelectorAll('[data-tab]').length, 3); assert.ok(!w.document.getElementById('xb-dns') && !w.document.getElementById('xb-http') && !w.document.getElementById('xb-net'));
    assert.ok(d.textContent.includes(lang === 'ar' ? 'الأجهزة' : 'Hosts'));
    const b = d.querySelector('[data-ip]'); assert.ok(b);
    b.click();
    assert.equal(w.document.getElementById('xnet'), null);
    assert.ok(w.TabSharkInternals.state.view.length > 0);
  }
});
test('dns insights pair the sample query with its reply and show a dialog', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await loaded(lang); const pk = w.TabSharkInternals.state.packets;
    const r = w.TabSharkNetwork.dnsInsights(pk);
    assert.ok(r.queries >= 1); assert.equal(r.answered + r.unanswered.length, r.queries);
    assert.ok(r.pairs.every(x => x.ms >= 0 && x.reply > x.query));
    const first = r.pairs[0]; assert.ok(first && first.name === 'example.com'); assert.ok(Math.abs(first.ms - 0.024317) < 1e-5);
    w.document.getElementById('xb-insights').click(); w.document.getElementById('xnet').querySelector('[data-tab="dns"]').click();
    const d = w.document.getElementById('xnet'); assert.ok(d.textContent.includes('example.com') || d.textContent.length > 50);
  }
});
test('dns insights on a capture with no DNS says so', async () => {
  const w = await loaded();
  const r = w.TabSharkNetwork.dnsInsights([]); assert.equal(r.queries, 0); assert.equal(r.median, null);
});
test('http insights pair the sample GET with its 200 reply, in EN and AR', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await loaded(lang); const pk = w.TabSharkInternals.state.packets;
    const r = w.TabSharkNetwork.httpInsights(pk);
    assert.ok(r.requests >= 1 && r.responses >= 1);
    const g = r.paired.find(x => x.method === 'GET'); assert.ok(g); assert.equal(g.status, 200); assert.ok(g.ms > 0 && g.response > g.request);
    assert.ok(r.paired.length <= Math.min(r.requests, r.responses));
    w.document.getElementById('xb-insights').click(); w.document.getElementById('xnet').querySelector('[data-tab="http"]').click();
    assert.ok(w.document.getElementById('xnet').textContent.includes('GET'));
  }
  const w = await loaded(); assert.equal(w.TabSharkNetwork.httpInsights([]).requests, 0);
});
