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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
let N = 0;
const tp = (s, d, sp, dp, fl, o) => { o = o || {}; N++; return { no: N, rel_t: o.t === undefined ? N / 100 : o.t, origLen: o.len === undefined ? 60 : o.len, m: Object.assign({ l4: 'tcp', proto: 'TCP', ipSrc: s, ipDst: d, sp, dp, tcp: { flags: fl, seq: o.seq || 0, ack: o.ack || 0, win: 1000, len: o.pl || 0 } }, o.m || {}) }; };
const up = (s, d, sp, dp, t, len) => { N++; return { no: N, rel_t: t, origLen: len || 100, m: { l4: 'udp', proto: 'UDP', ipSrc: s, ipDst: d, sp, dp } }; };
test('scope splits internal, external, multicast', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack1.scope([up('192.168.1.2', '192.168.1.3', 1, 2, 0, 100), up('192.168.1.2', '8.8.8.8', 1, 2, 1, 200), up('8.8.8.8', '192.168.1.2', 2, 1, 2, 300), up('192.168.1.2', '224.0.0.251', 1, 5353, 3, 50)]);
  const g = k => R.rows.find(r => r.c[0] === k).c; assert.equal(JSON.stringify([g('Internal to internal')[1], g('Internal to internal')[2]]), JSON.stringify([1, 100])); assert.equal(g('Internal to external')[2], 500); assert.equal(g('Multicast or broadcast')[1], 1); assert.equal(g('Internal to external')[3], '76.9%'); w.close();
});
test('services lists the server that answered with SYN-ACK and its clients', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack1.services([tp('1.1.1.1', '9.9.9.9', 4000, 443, 2), tp('9.9.9.9', '1.1.1.1', 443, 4000, 18), tp('1.1.1.2', '9.9.9.9', 4001, 443, 2), tp('9.9.9.9', '1.1.1.2', 443, 4001, 18, { len: 500 })]);
  assert.equal(R.rows.length, 1); assert.equal(JSON.stringify(R.rows[0].c), JSON.stringify(['9.9.9.9:443', 2, 2, 60 * 3 + 500 - 0 + 0 - 0 === 680 ? 680 : 680])); w.close();
});
test('balance flags a host that mostly uploads', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack1.balance([up('10.0.0.5', '8.8.8.8', 1, 2, 0, 5000), up('8.8.8.8', '10.0.0.5', 2, 1, 1, 100), up('10.0.0.6', '8.8.8.8', 1, 2, 2, 500), up('8.8.8.8', '10.0.0.6', 2, 1, 3, 400)]);
  const a = R.rows.find(r => r.c[0] === '10.0.0.5').c, b = R.rows.find(r => r.c[0] === '10.0.0.6').c; assert.equal(a[4], 'Mostly uploads'); assert.equal(a[3], '50.00'); assert.equal(b[4], 'Normal'); assert.equal(R.sum[0][1], 1); w.close();
});
test('stealth finds NULL, FIN, XMAS, SYN+FIN and ignores normal flags', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack1.stealth([tp('6.6.6.6', '1.1.1.1', 1, 80, 0), tp('6.6.6.6', '1.1.1.1', 1, 81, 1), tp('6.6.6.6', '1.1.1.1', 1, 82, 41), tp('6.6.6.6', '1.1.1.1', 1, 83, 3), tp('6.6.6.6', '1.1.1.1', 1, 84, 2), tp('2.2.2.2', '1.1.1.1', 1, 80, 24)]);
  assert.equal(R.rows.length, 1); assert.equal(R.rows[0].c[2], 4); assert.equal(R.rows[0].c[3], 4); assert.ok(R.rows[0].c[1].includes('XMAS')); w.close();
});
test('seqissues counts retransmission, out-of-order and duplicate ACKs', async () => {
  const w = await boot(); N = 0; const A = '1.1.1.1', B = '2.2.2.2';
  const P = [tp(A, B, 5, 80, 24, { seq: 100, pl: 100 }), tp(A, B, 5, 80, 24, { seq: 300, pl: 100 }), tp(A, B, 5, 80, 24, { seq: 200, pl: 100 }), tp(A, B, 5, 80, 24, { seq: 100, pl: 100, m: { retrans: true } }),
    tp(B, A, 80, 5, 16, { ack: 200 }), tp(B, A, 80, 5, 16, { ack: 200 }), tp(B, A, 80, 5, 16, { ack: 200 })];
  const R = w.TabSharkPack1.seqissues(P); assert.equal(JSON.stringify(R.rows[0].c.slice(1)), JSON.stringify([1, 1, 2])); w.close();
});
test('acklat measures time from data to the covering ACK', async () => {
  const w = await boot(); N = 0; const A = '1.1.1.1', B = '2.2.2.2';
  const R = w.TabSharkPack1.acklat([tp(A, B, 5, 80, 24, { seq: 0, pl: 100, t: 1 }), tp(B, A, 80, 5, 16, { ack: 100, t: 1.05 }), tp(A, B, 5, 80, 24, { seq: 100, pl: 100, t: 2 }), tp(B, A, 80, 5, 16, { ack: 200, t: 2.01 })]);
  assert.equal(R.rows[0].c[1], 2); assert.equal(R.rows[0].c[2], '30.00'); assert.equal(R.rows[0].c[3], '50.00'); w.close();
});
test('httplat pairs request and response', async () => {
  const w = await boot(); N = 0; const A = '1.1.1.1', B = '2.2.2.2';
  const R = w.TabSharkPack1.httplat([tp(A, B, 5, 80, 24, { t: 1, m: { method: 'GET', host: 'x.test' } }), tp(B, A, 80, 5, 24, { t: 1.25, m: { status: 200 } }), tp(A, B, 6, 80, 24, { t: 2, m: { method: 'POST' } })]);
  assert.equal(R.rows.length, 1); assert.equal(JSON.stringify(R.rows[0].c.slice(1)), JSON.stringify(['GET', 'x.test', 200, '250.00'])); w.close();
});
test('emptyconn finds a connection with handshake and no data', async () => {
  const w = await boot(); N = 0; const A = '1.1.1.1', B = '2.2.2.2';
  const R = w.TabSharkPack1.emptyconn([tp(A, B, 5, 80, 2), tp(B, A, 80, 5, 18), tp(A, B, 5, 80, 16), tp(A, B, 5, 80, 17), tp(A, B, 6, 80, 2), tp(B, A, 80, 6, 18), tp(A, B, 6, 80, 16), tp(A, B, 6, 80, 24, { pl: 10 })]);
  assert.equal(R.rows.length, 1); assert.equal(R.rows[0].c[0], '1.1.1.1:5 <-> 2.2.2.2:80'); assert.equal(R.rows[0].c[1], 4); w.close();
});
test('gaphist buckets gaps', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack1.gaphist([up('a', 'b', 1, 2, 0), up('a', 'b', 1, 2, 0.0005), up('a', 'b', 1, 2, 0.0105), up('a', 'b', 1, 2, 0.6105), up('a', 'b', 1, 2, 20.6105)]);
  assert.equal(JSON.stringify(R.rows.map(r => r.c[1])), JSON.stringify([1, 0, 1, 1, 0, 1])); assert.equal(R.sum[0][1], 4); w.close();
});
test('rates and sanity', async () => {
  const w = await boot(); N = 0; const P = [up('a', 'b', 1, 2, 0, 100), up('a', 'b', 1, 2, 0.5, 300), up('a', 'b', 1, 2, 1.5, 200), up('a', 'b', 1, 2, 1.0, 200)];
  const R = w.TabSharkPack1.rates(P); assert.equal(JSON.stringify(R.rows[0].c.slice(0, 4)), JSON.stringify(['UDP', 4, 800, '200'])); assert.equal(R.rows[0].c[5], 2);
  const S = w.TabSharkPack1.sanity(P); assert.equal(S.rows[0].c[1], 1); assert.equal(S.rows[0].c[2], 'Problem'); assert.equal(S.rows[3].c[2], 'OK'); w.close();
});
test('every pack1 tool renders on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p1')); assert.equal(T.length, 11);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h.replace(/>inf</g, '><')), x.id + ' ' + lang); }
    w.close();
  }
});
