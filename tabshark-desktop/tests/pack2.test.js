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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
let N = 0;
const tp = (s, d, sp, dp, fl, o) => { o = o || {}; N++; return { no: N, rel_t: o.t === undefined ? N / 100 : o.t, origLen: o.len === undefined ? 60 : o.len, m: Object.assign({ l4: 'tcp', proto: 'TCP', ipSrc: s, ipDst: d, sp, dp, tcp: { flags: fl, seq: 0, ack: 0, win: 1000, len: o.pl || 0 } }, o.m || {}) }; };
const dq = (s, d, names, qr, rc, t) => { N++; return { no: N, rel_t: t || N / 10, origLen: 80, m: { l4: 'udp', proto: 'DNS', ipSrc: s, ipDst: d, sp: qr ? 53 : 5000, dp: qr ? 5000 : 53, dns: { qr, rc: rc || 0 }, dnsNames: names } }; };
const J = x => JSON.stringify(x);
test('dnsdomains groups by main domain', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack2.dnsdomains([dq('10.0.0.2', '8.8.8.8', ['a.example.com'], 0), dq('10.0.0.2', '8.8.8.8', ['b.example.com'], 0), dq('10.0.0.3', '8.8.8.8', ['a.example.com'], 0), dq('10.0.0.2', '8.8.8.8', ['other.org'], 0), dq('8.8.8.8', '10.0.0.2', ['a.example.com'], 1)]);
  assert.equal(J(R.rows[0].c), J(['example.com', 3, 2, 2])); assert.equal(J(R.rows[1].c), J(['other.org', 1, 1, 1])); w.close();
});
test('dnsclients counts queries and failed answers', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack2.dnsclients([dq('10.0.0.2', '8.8.8.8', ['a.test'], 0), dq('10.0.0.2', '8.8.8.8', ['b.test'], 0), dq('8.8.8.8', '10.0.0.2', ['b.test'], 1, 3)]);
  assert.equal(J(R.rows[0].c), J(['10.0.0.2', 2, 2, 1])); w.close();
});
test('hostlife first, last and active time', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack2.hostlife([dq('10.0.0.2', '8.8.8.8', ['a'], 0, 0, 1), dq('8.8.8.8', '10.0.0.2', ['a'], 1, 0, 3.5), dq('10.0.0.9', '10.0.0.2', ['z'], 0, 0, 2)]);
  const a = R.rows.find(r => r.c[0] === '10.0.0.2').c; assert.equal(J(a.slice(1)), J(['1.000', '3.500', '2.500', 3])); assert.equal(R.rows[0].c[0], '10.0.0.2'); w.close();
});
test('srcports flags many new connections', async () => {
  const w = await boot(); N = 0; const P = []; for (let i = 0; i < 25; i++) P.push(tp('6.6.6.6', '1.1.1.1', 40000 + i, 22, 2)); P.push(tp('2.2.2.2', '1.1.1.1', 5000, 80, 2));
  const R = w.TabSharkPack2.srcports(P); assert.equal(J(R.rows[0].c), J(['6.6.6.6 -> 1.1.1.1:22', 25, 25, 'Many connections'])); assert.equal(R.rows[1].c[3], 'Normal'); w.close();
});
test('peers counts different hosts and ports', async () => {
  const w = await boot(); N = 0; const P = []; for (let i = 1; i <= 25; i++) P.push(tp('6.6.6.6', '1.1.1.' + i, 4000, 80 + (i % 2), 2)); P.push(tp('2.2.2.2', '1.1.1.1', 5000, 80, 2));
  const R = w.TabSharkPack2.peers(P); assert.equal(J(R.rows[0].c), J(['6.6.6.6', 25, 2, 25, 'Wide reach'])); w.close();
});
test('hostproto, conndir and conndur', async () => {
  const w = await boot(); N = 0; const A = '1.1.1.1', B = '2.2.2.2';
  const P = [tp(A, B, 5, 80, 2, { t: 0 }), tp(B, A, 80, 5, 18, { t: 0.1 }), tp(A, B, 5, 80, 24, { pl: 1000, t: 0.2 }), tp(B, A, 80, 5, 24, { pl: 100, t: 0.3 }), tp(A, B, 6, 80, 2, { t: 0 }), tp(B, A, 80, 6, 24, { pl: 5000, t: 20 })];
  const H = w.TabSharkPack2.hostproto(P); assert.equal(H.rows[0].c[1], 6); assert.ok(H.rows[0].c[2].startsWith('TCP 6') || H.rows[0].c[2].startsWith('TCP'));
  const C = w.TabSharkPack2.conndir(P); assert.equal(J(C.rows[0].c.slice(1)), J([0, 5000, 'Mostly download'])); const c1 = C.rows.find(r => r.c[0].includes(':5 ')); assert.equal(J(c1.c.slice(1)), J([1000, 100, 'Mostly upload']));
  const U = w.TabSharkPack2.conndur(P); assert.equal(J(U.rows.map(r => r.c[1])), J([1, 0, 1, 0, 0])); w.close();
});
test('slices split the capture into 10 equal parts', async () => {
  const w = await boot(); N = 0; const P = []; for (let i = 0; i <= 100; i++) P.push({ no: i + 1, rel_t: i, origLen: 10, m: { proto: i < 50 ? 'TCP' : 'UDP' } });
  const R = w.TabSharkPack2.slices(P); assert.equal(R.rows.length, 10); assert.equal(R.rows[0].c[0], '0.000'); assert.equal(R.rows[0].c[1], '10.000'); assert.equal(R.rows.reduce((n, r) => n + r.c[2], 0), 101); assert.equal(R.rows[0].c[4], 'TCP'); assert.equal(R.rows[9].c[4], 'UDP'); w.close();
});
test('hostnames merges DNS, TLS and HTTP names; httperr counts 4xx and 5xx', async () => {
  const w = await boot(); N = 0; const A = '1.1.1.1', B = '2.2.2.2';
  const P = [dq('10.0.0.2', '8.8.8.8', ['www.site.test'], 0), tp(A, B, 5, 443, 24, { m: { sni: 'www.site.test' } }), tp(A, B, 6, 80, 24, { t: 5, m: { method: 'GET', host: 'www.site.test:80' } }), tp(B, A, 80, 6, 24, { t: 5.1, m: { status: 404 } }), tp(A, B, 6, 80, 24, { t: 6, m: { method: 'GET', host: 'www.site.test' } }), tp(B, A, 80, 6, 24, { t: 6.1, m: { status: 503 } }), tp(A, B, 6, 80, 24, { t: 7, m: { method: 'GET', host: 'www.site.test' } }), tp(B, A, 80, 6, 24, { t: 7.1, m: { status: 200 } })];
  const N1 = w.TabSharkPack2.hostnames(P); assert.equal(J(N1.rows[0].c), J(['www.site.test', 'DNS + HTTP + TLS', 5]));
  const E = w.TabSharkPack2.httperr(P); assert.equal(J(E.rows[0].c), J(['www.site.test', 3, 1, 1])); w.close();
});
test('CSV download button gives the table as CSV, with quoting', async () => {
  const w = await boot(); const T = w.TabSharkToolbox.tools.find(x => x.id === 'p1scope'); const h = T.out({}); assert.ok(h.includes('data-xk-csv="p1scope"'));
  const csv = w.TabSharkKit.toCsv('p1scope', w.TabSharkInternals.state.packets); const lines = csv.replace('\ufeff', '').trim().split('\r\n'); assert.equal(lines[0], 'Traffic kind,Packets,Bytes,Share'); assert.ok(lines.length >= 2 && lines[1].split(',').length === 4);
  const d = w.document, btn = d.createElement('button'); btn.setAttribute('data-xk-csv', 'p1scope'); d.body.appendChild(btn); btn.click(); await new Promise(r => setTimeout(r, 30)); assert.ok(w.__blob && w.__blob.size > 20); w.close();
});
test('every pack2 tool renders on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) { const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p2')); assert.equal(T.length, 11);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); } w.close(); }
});
