'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
async function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', lang || 'en');
      w.tabshark = { isDesktop: true, openFile() {}, onFileOpened() {}, onMenu() {}, setLanguage() {} };
      w.URL.createObjectURL = (b) => { w.__blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
    } });
  const w = dom.window;
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const pk = (no, t, len, m) => ({ no, rel_t: t, origLen: len, m: Object.assign({ proto: 'TCP', l4: 'tcp', ipSrc: '10.0.0.1', ipDst: '10.0.0.2', sp: 5000, dp: 80, ttl: 64, ethSrc: 'aa' }, m || {}) });
test('pivot groups by field and measure and sorts', async () => {
  const w = await boot(); const P = [pk(1, 0, 100), pk(2, 1, 300), pk(3, 2, 50, { proto: 'UDP', ipSrc: '10.0.0.9' }), pk(4, 2.5, 2000, { proto: 'UDP', ipSrc: '10.0.0.9' }), pk(5, 3, 70, { proto: 'DNS', ipSrc: '10.0.0.9' })];
  const a = w.TabSharkPack4.pivot(P, 'Protocol', 'Packets', 10); assert.equal(J(a.rows.map(r => [r.k, r.n, r.b])), J([['TCP', 2, 400], ['UDP', 2, 2050], ['DNS', 1, 70]])); assert.equal(a.groups, 3); assert.equal(a.rows[0].pct.toFixed(1), '40.0');
  const b = w.TabSharkPack4.pivot(P, 'Protocol', 'Bytes', 10); assert.equal(b.rows[0].k, 'UDP');
  const c = w.TabSharkPack4.pivot(P, 'Packet size', 'Packets', 10); assert.equal(J(c.rows.map(r => r.k).sort()), J(['1024 or more', '256 to 511', '64 to 127', 'Under 64'].sort()));
  assert.equal(w.TabSharkPack4.pivot(P, 'Source IP', 'Packets', 1).rows.length, 1); assert.equal(w.TabSharkPack4.pivot(P, 'Second', 'Packets', 10).groups, 4); w.close();
});
test('summary text counts and Arabic version', async () => {
  const w = await boot(); const P = [pk(1, 0, 100), pk(2, 1, 100, { retrans: true }), pk(3, 2, 100, { proto: 'DNS', l4: 'udp', dns: { qr: 0 } })];
  const en = w.TabSharkPack4.summaryText(P, false), ar = w.TabSharkPack4.summaryText(P, true); assert.ok(en[0].includes('3 packets (300 bytes) over 2.000 seconds between 2 hosts')); assert.ok(en[1].includes('TCP (67% of packets)')); assert.ok(en[2].includes('DNS queries: 1')); assert.ok(en[3].includes('1 retransmission'), 'a single retransmission is singular: ' + en[3]);
  assert.ok(ar[0].includes('3 حزمة') && ar[0].includes('2 جهاز')); assert.ok(ar[3].includes('إعادة إرسال 1')); w.close();
});
test('time window, host pair and spikes', async () => {
  const w = await boot(); const P = []; for (let s = 0; s < 10; s++) { const n = s === 6 ? 40 : 2; for (let i = 0; i < n; i++) P.push(pk(P.length + 1, s + i / 100, 100)); }
  P.push(pk(P.length + 1, 9.5, 100, { ipSrc: '10.0.0.2', ipDst: '10.0.0.1', sp: 80, dp: 5000 }));
  const W = w.TabSharkPack4.window(P, 6, 6.99, 100); assert.equal(W.count, 40); assert.equal(W.bytes, 4000);
  const R = w.TabSharkPack4.pair(P, '10.0.0.1', '10.0.0.2'); assert.equal(R.n, P.length); assert.equal(R.ba, 1); assert.equal(R.ab, P.length - 1); assert.equal(R.ports[80], P.length - 1); assert.equal(w.TabSharkPack4.pair(P, '1.1.1.1', '2.2.2.2').n, 0);
  const S = w.TabSharkPack4.spikes(P); assert.equal(S.rows.length, 1); assert.equal(S.rows[0].sec, 6); assert.equal(S.rows[0].n, 40); w.close();
});
test('score deducts for retransmissions and resets; markdown has sections', async () => {
  const w = await boot(); const clean = [pk(1, 0, 100), pk(2, 1, 100)]; assert.equal(w.TabSharkPack4.score(clean).score, 100);
  const bad = [pk(1, 0, 100), pk(2, 1, 100, { retrans: true }), pk(3, 2, 100, { tcp: { flags: 4, len: 0 } }), pk(4, 3, 100, { ipDst: '10.0.0.2', dp: 23 })];
  const s = w.TabSharkPack4.score(bad); assert.ok(s.score < 100); assert.ok(s.ded.some(d => d.n === 'Retransmissions')); assert.ok(s.ded.some(d => d.n === 'TCP resets' && d.pts === 1));
  const md = w.TabSharkPack4.markdown(bad, 'x.pcap'); for (const h of ['# TabShark report: x.pcap', '## Summary', '## Top protocols', '## Top talkers (bytes)', '## Security checklist', '## Health score']) assert.ok(md.includes(h), h); w.close();
});
test('toolbox: pivot form, summary, score, window, pair, spikes, markdown render and download', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = id => w.TabSharkToolbox.tools.find(x => x.id === id);
    assert.ok(/data-xp4="g">[1-9]/.test(T('p4pivot').out({ f: 'Protocol', m: 'Packets', n: '5' }))); assert.ok(T('p4pivot').out({ f: 'Source IP', m: 'Bytes', n: '3' }).includes('data-xp4-go'));
    assert.ok(/data-xp4="s"/.test(T('p4summary').out({}))); assert.ok(/data-xp4="score">\d+/.test(T('p4score').out({}))); assert.ok(/data-xp4="c">[1-9]/.test(T('p4window').out({ a: '0', b: '1' })));
    const S = w.TabSharkInternals.state.packets, a = S.find(p => p.m.ipSrc && p.m.ipDst).m; assert.ok(/data-xp4="n">[1-9]/.test(T('p4pair').out({ a: a.ipSrc, b: a.ipDst }))); assert.ok(T('p4spikes').out({}).length > 20);
    assert.ok(T('p4markdown').out({}).includes('data-xp4="md"')); const b = w.document.createElement('button'); b.setAttribute('data-xp4-dl', '1'); w.document.body.appendChild(b); b.click(); await new Promise(r => setTimeout(r, 30)); assert.ok(w.__blob && w.__blob.size > 100); w.close();
  }
});
