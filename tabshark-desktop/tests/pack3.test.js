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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
let N = 0; const J = x => JSON.stringify(x);
const tp = (s, d, sp, dp, fl, o) => { o = o || {}; N++; return { no: N, rel_t: N / 100, origLen: o.len === undefined ? 60 : o.len, m: Object.assign({ l4: 'tcp', proto: 'TCP', ipSrc: s, ipDst: d, sp, dp, tcp: { flags: fl, seq: 0, ack: 0, win: 1000, len: o.pl || 0 } }, o.m || {}) }; };
const dq = (s, d) => { N++; return { no: N, rel_t: N / 100, origLen: 80, m: { l4: 'udp', proto: 'DNS', ipSrc: s, ipDst: d, sp: 5000, dp: 53, dns: { qr: 0, rc: 0 }, dnsNames: ['a.test'] } }; };
test('riskports finds Telnet and RDP only', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack3.riskports([tp('10.0.0.2', '10.0.0.3', 5000, 23, 2), tp('10.0.0.3', '10.0.0.2', 23, 5000, 18), tp('10.0.0.2', '10.0.0.3', 5001, 3389, 2), tp('10.0.0.2', '10.0.0.3', 5002, 80, 2)]);
  assert.equal(R.rows.length, 2); assert.equal(J(R.rows[0].c), J([23, 'Telnet (plain text)', 2, 120, 2])); assert.equal(R.rows[1].c[0], 3389); w.close();
});
test('cleartext counts payload bytes on plain services only', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack3.cleartext([tp('10.0.0.2', '8.8.8.8', 5000, 80, 24, { pl: 300 }), tp('8.8.8.8', '10.0.0.2', 80, 5000, 24, { pl: 700 }), tp('10.0.0.2', '8.8.8.8', 5001, 443, 24, { pl: 900 }), tp('10.0.0.2', '8.8.8.8', 5002, 21, 24, { pl: 50 }), tp('10.0.0.2', '8.8.8.8', 5003, 80, 16)]);
  assert.equal(J(R.rows[0].c), J(['HTTP', 80, 2, 1000])); assert.equal(R.rows[1].c[0], 'FTP'); assert.equal(R.sum[0][1], 1050); w.close();
});
test('resolvers marks local and outside', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack3.resolvers([dq('10.0.0.2', '192.168.1.1'), dq('10.0.0.3', '8.8.8.8'), dq('10.0.0.2', '8.8.8.8')]);
  assert.equal(J(R.rows[0].c), J(['8.8.8.8', 'Outside resolver', 2, 2])); assert.equal(R.rows[1].c[1], 'Local resolver'); w.close();
});
test('extdest sums outside traffic in both directions and picks up names', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack3.extdest([tp('10.0.0.2', '93.184.216.34', 5000, 443, 24, { len: 100, m: { sni: 'example.com' } }), tp('93.184.216.34', '10.0.0.2', 443, 5000, 24, { len: 900 }), tp('10.0.0.2', '10.0.0.3', 1, 2, 24, { len: 5000 })]);
  assert.equal(R.rows.length, 1); assert.equal(J(R.rows[0].c), J(['93.184.216.34', 'example.com', 2, 1000])); w.close();
});
test('directip and nosni', async () => {
  const w = await boot(); N = 0; const R = w.TabSharkPack3.directip([tp('10.0.0.2', '1.2.3.4', 5000, 80, 24, { m: { method: 'GET', host: '1.2.3.4' } }), tp('10.0.0.2', '1.2.3.4', 5000, 80, 24, { m: { method: 'GET', host: '1.2.3.4:8080' } }), tp('10.0.0.2', '1.2.3.5', 5000, 80, 24, { m: { method: 'GET', host: 'ok.test' } })]);
  assert.equal(R.rows.length, 1); assert.equal(R.rows[0].c[1], 2);
  const S = w.TabSharkPack3.nosni([tp('10.0.0.2', '1.2.3.4', 5000, 443, 24, { m: { proto: 'TLSv1.2', info: 'Client Hello' } }), tp('10.0.0.2', '1.2.3.5', 5000, 443, 24, { m: { proto: 'TLSv1.2', info: 'Client Hello (SNI=x)', sni: 'x.test' } })]);
  assert.equal(S.rows.length, 1); assert.equal(S.rows[0].c[0], '10.0.0.2 -> 1.2.3.4:443'); w.close();
});
test('lateral flags one host reaching many machines over SMB, ignores outside targets', async () => {
  const w = await boot(); N = 0; const P = []; for (let i = 1; i <= 4; i++) P.push(tp('10.0.0.9', '10.0.0.' + (10 + i), 4000 + i, 445, 2)); P.push(tp('10.0.0.9', '8.8.8.8', 4100, 445, 2)); P.push(tp('10.0.0.5', '10.0.0.6', 4200, 22, 2));
  const R = w.TabSharkPack3.lateral(P); assert.equal(J(R.rows[0].c), J(['10.0.0.9', 'SMB', 4, 4, 'Many machines'])); assert.equal(R.rows[1].c[4], 'Normal'); w.close();
});
test('checklist passes clean traffic and reviews bad traffic', async () => {
  const w = await boot(); N = 0; const clean = w.TabSharkPack3.checklist([tp('10.0.0.2', '93.184.216.34', 5000, 443, 24, { pl: 100 }), tp('93.184.216.34', '10.0.0.2', 443, 5000, 24, { pl: 100 })]);
  assert.equal(clean.sum[0][1], 0); assert.ok(clean.sum[1][1] >= 10);
  N = 0; const bad = w.TabSharkPack3.checklist([tp('10.0.0.2', '8.8.8.8', 5000, 23, 24, { pl: 100 }), tp('6.6.6.6', '10.0.0.2', 1, 80, 0)]);
  const g = k => bad.rows.find(r => r.c[0] === k).c; assert.equal(g('Risky service ports')[1], 'Review'); assert.equal(g('Unencrypted services')[1], 'Review'); assert.equal(g('Stealth scan flags')[1], 'Review'); assert.equal(g('TLS without server name')[1], 'Pass'); w.close();
});
test('every pack3 tool renders on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) { const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p3')); assert.equal(T.length, 8);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); } w.close(); }
});
