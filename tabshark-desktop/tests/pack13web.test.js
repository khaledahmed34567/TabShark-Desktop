'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const WEB_DIR = process.env.TS_WEB_DIR || '/tmp/web66';
const WEBPACK = path.join(WEB_DIR, 'pack13.js');
if (!fs.existsSync(WEBPACK)) {
  test('web pack 13 tools (skipped: ' + WEBPACK + ' is not present)', { skip: true }, () => {});
  return;
}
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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'pack6.js', 'pack7.js', 'pack8.js', 'pack9.js', 'pack10.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.eval(require('node:fs').readFileSync(WEBPACK, 'utf8'));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const tp = (no, s, d, sp, dp, fl, o) => ({ no, rel_t: no / 10, origLen: 60, m: Object.assign({ proto: 'TCP', l4: 'tcp', ipSrc: s, ipDst: d, sp, dp, ttl: 64, tcp: { flags: fl, len: 0 } }, o || {}) });
const ic = (no, t, s, d, req, seq) => ({ no, rel_t: t, origLen: 60, m: { proto: 'ICMP', ipSrc: s, ipDst: d, ttl: 64, info: 'Echo (ping) ' + (req ? 'request' : 'reply') + '  id=0x0001, seq=' + seq + '/256, ttl=64' } });
const q = (no, t, id, qr, name, rcn) => ({ no, rel_t: t, origLen: 80, m: { proto: 'DNS', ipSrc: qr ? '1.1.1.1' : '10.0.0.5', ipDst: qr ? '10.0.0.5' : '1.1.1.1', dnsNames: name ? [name] : [], dns: { id, qr, rc: 0, rcn: rcn || 'No error' }, info: 'dns' } });
const mac = (no, src, len) => ({ no, rel_t: no, origLen: len || 60, m: { proto: 'TCP', ethSrc: src, ipSrc: '10.0.0.' + (no % 5), ipDst: '10.0.0.9', sp: 4000 + no, dp: 80 } });
const P1 = (no, t, s, sp, d, dp, len, o) => ({ no, rel_t: t, origLen: len || 60, m: Object.assign({ ipSrc: s, sp, ipDst: d, dp }, o || {}) });
const pkt = (no, t, s, sp, d, dp, len, o) => ({ no, rel_t: t, origLen: len || 60, m: Object.assign({ ipSrc: s, sp, ipDst: d, dp }, o || {}) });
const pk = (no, s, sp, d, dp, len, o) => ({ no, rel_t: no, origLen: len || 60, m: Object.assign({ ipSrc: s, sp, ipDst: d, dp }, o || {}) });
const q13 = (no, t, s, d, fl, len, o) => ({ no, rel_t: t, origLen: 60, m: Object.assign({ ipSrc: s, ipDst: d, sp: 4000 + no, dp: 80, tcp: { flags: fl, len: len || 0 } }, o || {}) });
test('triage ranks signals and skips empty ones', async () => {
  const w = await boot();
  const dns = (no, s, d, rc) => ({ no, rel_t: no, origLen: 80, m: { ipSrc: s, ipDst: d, dns: { id: 1, qr: 1, rc, rcn: rc ? 'No such name' : 'No error' }, dnsNames: ['x'], info: 'dns' } });
  const R = w.TabSharkPack13.triage([dns(1, 'R', 'C', 3), q13(2, 1, 'C', 'S', 4), q13(3, 2, 'C', 'S', 2, 0, { dp: 3389, retrans: true })]);
  assert.equal(R.rows.length, 4);
  assert.equal(R.rows[0].c[0], 'High');
  assert.ok(/Risky service/.test(R.rows[0].c[1]));
  assert.equal(R.rows[1].c[1], 'Failed DNS lookups');
  assert.equal(R.rows[2].c[1], 'Connections reset');
  assert.equal(R.rows[3].c[1], 'Retransmitted packets');
  assert.equal(R.sum[0][1], 4);
  w.close();
});
test('getting started always lists the steps', async () => {
  const w = await boot();
  const R = w.TabSharkPack13.steps([]);
  assert.equal(R.rows.length, 5);
  assert.equal(R.rows[0].c[0], '1');
  assert.equal(R.sum[0][1], 0);
  w.close();
});
test('dhcp messages are counted per client', async () => {
  const w = await boot();
  const d = (no, s, inf) => ({ no, rel_t: no, origLen: 300, m: { proto: 'DHCP', ipSrc: s, info: inf } });
  const R = w.TabSharkPack13.dhcp([d(1, '0.0.0.0', 'DHCP Discover'), d(2, '10.0.0.5', 'DHCP Request'), d(3, '10.0.0.5', 'DHCP ACK')]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('Discover').join(','), 'Discover,0.0.0.0,1');
  assert.equal(g('Request')[2], 1);
  assert.equal(R.sum[0][1], 3);
  w.close();
});
test('a host with two TTL values is listed', async () => {
  const w = await boot();
  const R = w.TabSharkPack13.ttlchange([q13(1, 0, 'A', 'B', 24, 10, { ttl: 64 }), q13(2, 1, 'A', 'B', 24, 10, { ttl: 64 }), q13(3, 2, 'A', 'B', 24, 10, { ttl: 60 }), q13(4, 3, 'C', 'B', 24, 10, { ttl: 128 })]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c[0], 'A');
  assert.equal(R.rows[0].c[1], '60, 64');
  assert.equal(R.sum[0][1], 1);
  w.close();
});
test('connections that end within a second are listed', async () => {
  const w = await boot();
  const syn = (no, t, s, sp, d, dp) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: s, sp, ipDst: d, dp, tcp: { flags: 2, len: 0 } } });
  const fin = (no, t, s, sp, d, dp, fl) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: s, sp, ipDst: d, dp, tcp: { flags: fl || 17, len: 0 } } });
  const R = w.TabSharkPack13.shortconn([syn(1, 0, 'C', 4000, 'S', 80), fin(2, 0.02, 'S', 80, 'C', 4000), syn(3, 1, 'C', 4001, 'S', 80), fin(4, 3, 'S', 80, 'C', 4001)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c.slice(0, 3).join(','), 'S:80,20.0,closed');
  w.close();
});
test('all pack13 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p13'));
    assert.equal(T.length, 5);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    w.close();
  }
});
