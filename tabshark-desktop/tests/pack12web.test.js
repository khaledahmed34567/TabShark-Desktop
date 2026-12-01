'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const WEB_DIR = process.env.TS_WEB_DIR || '/tmp/web66';
const WEBPACK = path.join(WEB_DIR, 'pack12.js');
if (!fs.existsSync(WEBPACK)) {
  test('web pack 12 tools (skipped: ' + WEBPACK + ' is not present)', { skip: true }, () => {});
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
test('ports each host contacted counts distinct server ports', async () => {
  const w = await boot();
  const R = w.TabSharkPack12.clientports([pk(1, 'C', 4000, 'S1', 80), pk(2, 'C', 4001, 'S1', 443), pk(3, 'C', 4002, 'S2', 80), pk(4, 'D', 4003, 'S1', 22)]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('C').slice(1).join(','), '2,2,3');
  assert.equal(g('D').slice(1).join(','), '1,1,1');
  assert.equal(R.sum[1][1], 2);
  w.close();
});
test('dns server per client pairs queries and answers', async () => {
  const w = await boot();
  const q = (no, s, d, qr) => ({ no, rel_t: no, origLen: 80, m: { ipSrc: s, ipDst: d, dns: { id: 5, qr, rc: 0, rcn: 'No error' }, dnsNames: ['a.test'], info: 'Standard query 0x5 A a.test' } });
  const R = w.TabSharkPack12.dnsservers([q(1, 'C', 'R1', 0), q(2, 'R1', 'C', 1), q(3, 'C', 'R2', 0), q(4, 'R2', 'C', 1)]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c.join(','), 'C,R1,2');
  assert.equal(R.sum[1][1], 2);
  w.close();
});
test('traffic per named site uses the server name for the address', async () => {
  const w = await boot();
  const R = w.TabSharkPack12.sitetraffic([pk(1, 'C', 4000, '9.9.9.9', 443, 100, { sni: 'shop.example' }), pk(2, 'C', 4001, '9.9.9.9', 443, 300, { sni: 'shop.example' }), pk(3, 'C', 4002, '8.8.8.8', 80, 600)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c.slice(0, 4).join(','), 'shop.example,1,2,400');
  assert.equal(R.sum[1][1], 400);
  w.close();
});
test('tls versions are counted with hosts', async () => {
  const w = await boot();
  const R = w.TabSharkPack12.tlsversions([pk(1, 'C', 4000, 'S1', 443, 200, { proto: 'TLSv1.3' }), pk(2, 'C', 4000, 'S1', 443, 200, { proto: 'TLSv1.3' }), pk(3, 'C', 4001, 'S2', 443, 200, { proto: 'TLSv1.2' })]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('TLSv1.3').slice(1).join(','), '2,1');
  assert.equal(g('TLSv1.2').slice(1).join(','), '1,1');
  w.close();
});
test('top destinations show the name when one was seen', async () => {
  const w = await boot();
  const R = w.TabSharkPack12.topdest([pk(1, 'C', 4000, '9.9.9.9', 443, 100, { sni: 'shop.example' }), pk(2, 'C', 4001, '8.8.8.8', 53, 90)]);
  assert.equal(R.rows[0].c.slice(0, 4).join(','), '9.9.9.9,shop.example,1,1');
  assert.equal(R.rows[1].c[1], '-');
  w.close();
});
test('all pack12 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p12'));
    assert.equal(T.length, 5);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    w.close();
  }
});
