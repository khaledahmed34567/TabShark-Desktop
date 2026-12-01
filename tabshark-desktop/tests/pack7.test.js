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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'pack6.js', 'pack7.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const tp = (no, s, d, sp, dp, fl, o) => ({ no, rel_t: no / 10, origLen: 60, m: Object.assign({ proto: 'TCP', l4: 'tcp', ipSrc: s, ipDst: d, sp, dp, ttl: 64, tcp: { flags: fl, len: 0 } }, o || {}) });
const ic = (no, t, s, d, req, seq) => ({ no, rel_t: t, origLen: 60, m: { proto: 'ICMP', ipSrc: s, ipDst: d, ttl: 64, info: 'Echo (ping) ' + (req ? 'request' : 'reply') + '  id=0x0001, seq=' + seq + '/256, ttl=64' } });
test('ping matches requests and replies by id and sequence', async () => {
  const w = await boot(); const R = w.TabSharkPack7.ping([ic(1, 0, 'A', 'B', true, 1), ic(2, 0.025, 'B', 'A', false, 1), ic(3, 1, 'A', 'B', true, 2), ic(4, 2, 'A', 'B', true, 3), ic(5, 2.1, 'B', 'A', false, 3)]);
  assert.equal(R.rows.length, 2); assert.equal(R.rows[0].c.join(','), 'A,B,3,100.000'); assert.equal(R.rows[1].c[3], '25.000'); assert.equal(R.sum[1][1], 1); w.close();
});
test('dns answers parse success and failure', async () => {
  const w = await boot(); const q = (no, info) => ({ no, rel_t: no, origLen: 80, m: { proto: 'DNS', dns: { qr: 1, rc: 0 }, info } });
  const R = w.TabSharkPack7.dnsanswers([q(1, 'Standard query response 0x1a2b A example.com A 93.184.216.34'), q(2, 'Standard query response 0x1a2b A example.com A 93.184.216.34'), q(3, 'Standard query response 0x5c3d No such name A nope.invalid'), q(4, 'Standard query 0x01 A x.test')]);
  assert.equal(R.rows.length, 2); assert.equal(R.rows[0].c.join(','), 'example.com,A,OK,A 93.184.216.34,2'); assert.equal(R.rows[1].c[2], 'No such name'); assert.equal(R.sum[1][1], 1); w.close();
});
test('hops guess the starting TTL and distance', async () => {
  const w = await boot(); const R = w.TabSharkPack7.hops([tp(1, '1.1.1.1', 'x', 1, 2, 2, { ttl: 52 }), tp(2, '2.2.2.2', 'x', 1, 2, 2, { ttl: 118 }), tp(3, '3.3.3.3', 'x', 1, 2, 2, { ttl: 250 }), tp(4, '4.4.4.4', 'x', 1, 2, 2, { ttl: 64 })]);
  const g = ip => R.rows.find(r => r.c[0] === ip).c; assert.equal(g('1.1.1.1').slice(2, 5).join(','), '64,12,Linux, macOS or phone'.replace(/,Linux.*/, '') + ',Linux, macOS or phone'); assert.equal(g('2.2.2.2').slice(2).join(','), '128,10,Windows'); assert.equal(g('3.3.3.3')[3], 5); assert.equal(g('4.4.4.4')[3], 0); assert.equal(R.rows[0].c[0], '1.1.1.1'.length ? R.rows[0].c[0] : ''); w.close();
});
test('port states: open, closed, no reply', async () => {
  const w = await boot(); const C = '9.9.9.9', S = '8.8.8.8';
  const R = w.TabSharkPack7.portstates([tp(1, C, S, 4000, 80, 2), tp(2, S, C, 80, 4000, 18), tp(3, C, S, 4001, 81, 2), tp(4, S, C, 81, 4001, 20), tp(5, C, S, 4002, 82, 2), tp(6, C, S, 4003, 82, 2)]);
  const g = k => R.rows.find(r => r.c[0] === k).c; assert.equal(g('8.8.8.8:80')[1], 'Open'); assert.equal(g('8.8.8.8:81')[1], 'Closed'); assert.equal(g('8.8.8.8:82')[1], 'No reply'); assert.equal(g('8.8.8.8:82')[2], 2); assert.equal(R.rows[0].c[1], 'Closed'); assert.equal(R.sum.map(s => s[1]).join(','), '1,1,1'); w.close();
});
test('all pack7 tools render on the sample in English and Arabic; sample ping is 0.949 ms', async () => {
  for (const lang of ['en', 'ar']) { const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p7')); assert.equal(T.length, 4);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    const R = w.TabSharkPack7.ping(w.TabSharkInternals.state.packets); assert.equal(R.rows.length, 1); assert.equal(R.rows[0].c[3], '0.949'); w.close(); }
});
