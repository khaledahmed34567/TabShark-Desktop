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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'pack6.js', 'pack7.js', 'pack8.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const tp = (no, s, d, sp, dp, fl, o) => ({ no, rel_t: no / 10, origLen: 60, m: Object.assign({ proto: 'TCP', l4: 'tcp', ipSrc: s, ipDst: d, sp, dp, ttl: 64, tcp: { flags: fl, len: 0 } }, o || {}) });
const ic = (no, t, s, d, req, seq) => ({ no, rel_t: t, origLen: 60, m: { proto: 'ICMP', ipSrc: s, ipDst: d, ttl: 64, info: 'Echo (ping) ' + (req ? 'request' : 'reply') + '  id=0x0001, seq=' + seq + '/256, ttl=64' } });
const q = (no, t, id, qr, name, rcn) => ({ no, rel_t: t, origLen: 80, m: { proto: 'DNS', ipSrc: qr ? '1.1.1.1' : '10.0.0.5', ipDst: qr ? '10.0.0.5' : '1.1.1.1', dnsNames: name ? [name] : [], dns: { id, qr, rc: 0, rcn: rcn || 'No error' }, info: 'dns' } });
test('dns lookup time pairs query and reply per server and flags silence', async () => {
  const w = await boot();
  const R = w.TabSharkPack8.dnslatency([q(1, 0, 7, 0, 'a.test'), q(2, 0.05, 7, 1, 'a.test'), q(3, 1, 9, 0, 'slow.test'), q(4, 1.3, 9, 1, 'slow.test', 'No such name'), q(5, 2, 11, 0, 'never.test')]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c.join(','), 'slow.test,No such name,300.000');
  assert.equal(R.rows[1].c[2], '50.000');
  assert.equal(R.sum[1][1], 1);
  w.close();
});
test('setup time measures first packet to server accept, per server', async () => {
  const w = await boot();
  const syn = (no, t, s, d, sp, dp) => ({ no, rel_t: t, origLen: 60, m: { proto: 'TCP', ipSrc: s, ipDst: d, sp, dp, tcp: { flags: 2, len: 0 } } });
  const synack = (no, t, s, d, sp, dp) => ({ no, rel_t: t, origLen: 60, m: { proto: 'TCP', ipSrc: s, ipDst: d, sp, dp, tcp: { flags: 18, len: 0 } } });
  const R = w.TabSharkPack8.setuptime([syn(1, 0, 'C', 'S1', 4000, 80), synack(2, 0.02, 'S1', 'C', 80, 4000), syn(3, 1, 'C', 'S1', 4001, 80), synack(4, 1.06, 'S1', 'C', 80, 4001), syn(5, 2, 'C', 'S2', 4002, 443), synack(6, 2.01, 'S2', 'C', 443, 4002)]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('S1:80').slice(1).join(','), '2,40.000,60.000');
  assert.equal(g('S2:443')[2], '10.000');
  assert.equal(R.rows[0].c[0], 'S1:80');
  assert.equal(R.sum[1][1], 3);
  w.close();
});
test('arp requests with no reply are listed, answered ones are not', async () => {
  const w = await boot();
  const a = (no, info) => ({ no, rel_t: no, origLen: 42, m: { proto: 'ARP', info } });
  const R = w.TabSharkPack8.arpsilent([a(1, 'Who has 10.0.0.1? Tell 10.0.0.9'), a(2, '10.0.0.1 is at aa:bb:cc:dd:ee:01'), a(3, 'Who has 10.0.0.7? Tell 10.0.0.9'), a(4, 'Who has 10.0.0.7? Tell 10.0.0.9')]);
  assert.equal(R.rows.length, 1);
  assert.equal(R.rows[0].c.join(','), '10.0.0.7,10.0.0.9,2');
  assert.equal(R.sum.map(s => s[1]).join(','), '2,1,1');
  w.close();
});
test('bytes by service names the port and shares out the bytes', async () => {
  const w = await boot();
  const pk = (no, sp, dp, len) => ({ no, rel_t: no, origLen: len, m: { proto: 'TCP', sp, dp } });
  const R = w.TabSharkPack8.bytesbyservice([pk(1, 50000, 80, 100), pk(2, 80, 50000, 300), pk(3, 50001, 443, 600)]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('80 (HTTP)').slice(1).join(','), '400,2,40.0');
  assert.equal(g('443 (HTTPS)').slice(1).join(','), '600,1,60.0');
  assert.equal(R.sum[1][1], 1000);
  w.close();
});
test('flagged errors are grouped by kind with an example', async () => {
  const w = await boot();
  const e = (no, kind, info) => ({ no, rel_t: no, origLen: 60, m: { proto: 'TCP', error: !!kind, errKind: kind, ipSrc: '10.0.0.2', info } });
  const R = w.TabSharkPack8.errors([e(1, 'Bad checksum', 'bad tcp checksum'), e(2, 'Bad checksum', 'bad tcp checksum'), e(3, '', 'ok'), e(4, 'Short frame', 'truncated')]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c.slice(0, 3).join(','), 'Bad checksum,10.0.0.2,2');
  assert.equal(R.rows[1].c[0], 'Short frame');
  assert.equal(R.sum[1][1], 3);
  w.close();
});
test('all pack8 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p8'));
    assert.equal(T.length, 5);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    const d = w.TabSharkPack8.dnslatency(w.TabSharkInternals.state.packets);
    assert.equal(d.rows.length, 2); assert.equal(d.rows[0].c[2], '24.317'); assert.equal(d.rows[1].c[2], '15.488');
    const a = w.TabSharkPack8.arpsilent(w.TabSharkInternals.state.packets); assert.equal(a.sum[1][1], 1);
    w.close();
  }
});
