'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const WEB_DIR = process.env.TS_WEB_DIR || '/tmp/web66';
const WEBPACK = path.join(WEB_DIR, 'pack11.js');
if (!fs.existsSync(WEBPACK)) {
  test('web pack 11 tools (skipped: ' + WEBPACK + ' is not present)', { skip: true }, () => {});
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
test('traffic is grouped by /24 and by /64', async () => {
  const w = await boot();
  const R = w.TabSharkPack11.subnets([pkt(1, 0, '10.0.0.5', 4000, '93.184.216.34', 80, 100), pkt(2, 1, '10.0.0.6', 4001, '93.184.216.35', 80, 300), pkt(3, 2, '2001:db8:1:2::5', 4002, '2001:db8:9:9::1', 443, 200, { ipv: 6 })]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('93.184.216.0/24').slice(1).join(','), '2,400,33.3');
  assert.equal(g('10.0.0.0/24')[1], 2);
  assert.equal(g('10.0.0.0/24').slice(1).join(','), '2,400,33.3');
  assert.equal(g('2001:db8:1:2::/64').slice(1).join(','), '1,200,16.7');
  w.close();
});
test('http status classes count responses and codes', async () => {
  const w = await boot();
  const R = w.TabSharkPack11.statusmix([pkt(1, 0, 'S', 80, 'C', 4000, 60, { status: 200 }), pkt(2, 1, 'S', 80, 'C', 4000, 60, { status: 200 }), pkt(3, 2, 'S', 80, 'C', 4000, 60, { status: 404 }), pkt(4, 3, 'S', 80, 'C', 4000, 60, { status: 500 })]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('2xx').slice(1).join(','), '2,50.0,200 x2');
  assert.equal(g('4xx').slice(1, 3).join(','), '1,25.0');
  assert.equal(g('5xx')[3], '500 x1');
  assert.equal(R.sum[0][1], 4);
  w.close();
});
test('http methods are counted with their hosts', async () => {
  const w = await boot();
  const R = w.TabSharkPack11.methods([pkt(1, 0, 'C', 4000, 'S1', 80, 60, { method: 'GET' }), pkt(2, 1, 'C', 4000, 'S1', 80, 60, { method: 'GET' }), pkt(3, 2, 'C', 4001, 'S2', 80, 60, { method: 'post' })]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('GET').slice(1).join(','), '2,1');
  assert.equal(g('POST').slice(1).join(','), '1,1');
  w.close();
});
test('time to first data measures handshake to first server byte', async () => {
  const w = await boot();
  const syn = (no, t, s, sp, d, dp) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: s, sp, ipDst: d, dp, tcp: { flags: 2, len: 0 } } });
  const data = (no, t, s, sp, d, dp, len) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: s, sp, ipDst: d, dp, tcp: { flags: 24, len } } });
  const R = w.TabSharkPack11.firstdata([syn(1, 0, 'C', 4000, 'S1', 80), data(2, 0.08, 'S1', 80, 'C', 4000, 200), syn(3, 1, 'C', 4001, 'S1', 80), data(4, 1.02, 'S1', 80, 'C', 4001, 200)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c.slice(0, 3).join(','), 'S1:80,2,50.000');
  assert.equal(R.rows[0].c[3], '80.000');
  w.close();
});
test('hosts that reconnect are listed', async () => {
  const w = await boot();
  const syn = (no, t, s, sp, d, dp) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: s, sp, ipDst: d, dp, tcp: { flags: 2, len: 0 } } });
  const R = w.TabSharkPack11.reconnects([syn(1, 0, 'C', 4000, 'S1', 80), syn(2, 1, 'C', 4001, 'S1', 80), syn(3, 2, 'C', 4002, 'S2', 443)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c.join(','), 'C > S1:80,2');
  w.close();
});
test('all pack11 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p11'));
    assert.equal(T.length, 5);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    w.close();
  }
});
