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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'pack6.js', 'pack7.js', 'pack8.js', 'pack9.js', 'pack10.js', 'i18n.js'].forEach(f => w.eval(read(f)));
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
test('bare IP destinations skip addresses that had a name', async () => {
  const w = await boot();
  const dns = (no, t, info, names) => ({ no, rel_t: t, origLen: 80, m: { ipSrc: '10.0.0.5', ipDst: '1.1.1.1', dnsNames: names || [], dns: { id: 1, qr: 1, rc: 0, rcn: 'No error' }, info } });
  const R = w.TabSharkPack10.rawip([
    dns(1, 0, 'Standard query response 0x1a2b A example.com A 93.184.216.34', ['example.com']),
    P1(2, 1, '10.0.0.5', 4000, '93.184.216.34', 80, 100),
    P1(3, 2, '10.0.0.5', 4001, '8.8.4.4', 53, 90),
    P1(4, 3, '10.0.0.5', 4002, '142.250.74.46', 443, 200, { sni: 'www.example.org' })
  ]);
  assert.equal(R.rows[0].c.join(','), '8.8.4.4,53,1,90');
  assert.equal(R.rows[1].c[0], '1.1.1.1');
  assert.equal(R.rows.find(r => r.c[0] === '93.184.216.34'), undefined);
  assert.equal(R.rows.find(r => r.c[0] === '142.250.74.46'), undefined);
  assert.equal(R.sum[0][1], 2);
  w.close();
});
test('names per address counts the names sharing one address', async () => {
  const w = await boot();
  const R = w.TabSharkPack10.sharedip([
    P1(1, 0, 'A', 4000, '9.9.9.9', 443, 60, { sni: 'a.example' }),
    P1(2, 1, 'A', 4001, '9.9.9.9', 443, 60, { sni: 'b.example' }),
    P1(3, 2, 'A', 4002, '9.9.9.9', 80, 60, { host: 'c.example' }),
    P1(4, 3, 'A', 4003, '8.8.8.8', 443, 60, { sni: 'a.example' })
  ]);
  assert.equal(R.rows[0].c[0], '9.9.9.9');
  assert.equal(R.rows[0].c[1], 3);
  assert.equal(R.rows[0].c[2], 'a.example, b.example, c.example');
  assert.equal(R.sum[1][1], 4);
  w.close();
});
test('ports used both ways are found', async () => {
  const w = await boot();
  const R = w.TabSharkPack10.p2p([P1(1, 0, 'A', 5001, 'B', 4000, 60), P1(2, 1, 'B', 4001, 'A', 5001, 60), P1(3, 2, 'A', 4002, 'B', 80, 60)]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c.slice(0, 3).join(','), '5001,1,1');
  w.close();
});
test('per minute counts packets and new connections', async () => {
  const w = await boot();
  const syn = (no, t) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: 'A', ipDst: 'B', sp: 4000 + no, dp: 80, tcp: { flags: 2, len: 0 } } });
  const data = (no, t) => ({ no, rel_t: t, origLen: 60, m: { ipSrc: 'A', ipDst: 'B', sp: 4000 + no, dp: 80, tcp: { flags: 24, len: 10 } } });
  const R = w.TabSharkPack10.perminute([syn(1, 1), data(2, 5), data(3, 30), syn(4, 61), data(5, 130)]);
  assert.equal(R.rows.length, 3);
  assert.equal(R.rows[0].c.join(','), '0 - 1,3,1');
  assert.equal(R.rows[1].c.join(','), '1 - 2,1,1');
  assert.equal(R.sum[1][1], 5);
  w.close();
});
test('busiest hosts rank by packets per second', async () => {
  const w = await boot();
  const R = w.TabSharkPack10.chattiest([P1(1, 0, 'A', 4000, 'B', 80, 60), P1(2, 1, 'A', 4000, 'B', 80, 60), P1(3, 2, 'A', 4000, 'B', 80, 60), P1(4, 2, 'C', 4001, 'D', 80, 60)]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('A')[2], '1.50');
  assert.equal(g('C')[2], '0.50');
  assert.equal(R.sum[1][1], '2.00');
  w.close();
});
test('all pack10 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p10'));
    assert.equal(T.length, 5);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    const s = w.TabSharkPack10.sharedip(w.TabSharkInternals.state.packets);
    assert.ok(s.rows.length >= 1);
    w.close();
  }
});
