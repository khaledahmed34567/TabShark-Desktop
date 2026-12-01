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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'pack6.js', 'pack7.js', 'pack8.js', 'pack9.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const tp = (no, s, d, sp, dp, fl, o) => ({ no, rel_t: no / 10, origLen: 60, m: Object.assign({ proto: 'TCP', l4: 'tcp', ipSrc: s, ipDst: d, sp, dp, ttl: 64, tcp: { flags: fl, len: 0 } }, o || {}) });
const ic = (no, t, s, d, req, seq) => ({ no, rel_t: t, origLen: 60, m: { proto: 'ICMP', ipSrc: s, ipDst: d, ttl: 64, info: 'Echo (ping) ' + (req ? 'request' : 'reply') + '  id=0x0001, seq=' + seq + '/256, ttl=64' } });
const q = (no, t, id, qr, name, rcn) => ({ no, rel_t: t, origLen: 80, m: { proto: 'DNS', ipSrc: qr ? '1.1.1.1' : '10.0.0.5', ipDst: qr ? '10.0.0.5' : '1.1.1.1', dnsNames: name ? [name] : [], dns: { id, qr, rc: 0, rcn: rcn || 'No error' }, info: 'dns' } });
const mac = (no, src, len) => ({ no, rel_t: no, origLen: len || 60, m: { proto: 'TCP', ethSrc: src, ipSrc: '10.0.0.' + (no % 5), ipDst: '10.0.0.9', sp: 4000 + no, dp: 80 } });
test('device makers group MACs and count devices once', async () => {
  const w = await boot();
  const R = w.TabSharkPack9.vendors([mac(1, 'b8:27:eb:00:00:01'), mac(2, 'b8:27:eb:00:00:01'), mac(3, '3c:22:fb:11:22:33'), mac(4, 'ff:ff:ff:ff:ff:ff'), mac(5, 'a2:00:00:00:00:01'), mac(6, 'ae:ad:be:ef:00:01')]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('Raspberry Pi').slice(1).join(','), '1,2');
  assert.equal(g('Apple')[1], 1);
  assert.equal(g('Broadcast or multicast')[1], 1);
  assert.equal(g('Locally administered (virtual or private)')[1], 2);
  assert.equal(R.sum[1][1], 5);
  w.close();
});
test('senders lists only hosts whose outgoing bytes exceed incoming', async () => {
  const w = await boot();
  const p = (no, s, d, len) => ({ no, rel_t: no, origLen: len, m: { ipSrc: s, ipDst: d, sp: 4000 + no, dp: 80 } });
  const R = w.TabSharkPack9.senders([p(1, 'A', 'B', 100), p(2, 'A', 'B', 300), p(3, 'B', 'A', 100), p(4, 'C', 'D', 50)]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('A').slice(1).join(','), '400,100,4.0');
  assert.equal(g('C')[3], 'only sends');
  assert.equal(R.rows.find(r => r.c[0] === 'B'), undefined);
  assert.equal(R.sum[0][1], 2);
  w.close();
});
test('average packet size is per conversation and ordered by packet count', async () => {
  const w = await boot();
  const p = (no, s, sp, d, dp, len) => ({ no, rel_t: no, origLen: len, m: { ipSrc: s, sp, ipDst: d, dp } });
  const R = w.TabSharkPack9.avgpacket([p(1, 'A', 4000, 'B', 80, 100), p(2, 'B', 80, 'A', 4000, 300), p(3, 'C', 4001, 'D', 443, 500)]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c.slice(1).join(','), '2,400,200');
  assert.equal(R.rows[1].c[3], '500');
  w.close();
});
test('service classes roll ports up and add up the bytes', async () => {
  const w = await boot();
  const p = (no, sp, dp, len) => ({ no, rel_t: no, origLen: len, m: { ipSrc: 'A', ipDst: 'B', sp, dp } });
  const R = w.TabSharkPack9.portclasses([p(1, 4000, 80, 100), p(2, 4001, 443, 300), p(3, 4002, 25, 600)]);
  const g = k => R.rows.find(r => r.c[0] === k).c;
  assert.equal(g('Web').slice(1).join(','), '400,2,40.0');
  assert.equal(g('Mail').slice(1).join(','), '600,1,60.0');
  assert.equal(R.sum[1][1], 1000);
  w.close();
});
test('unusual server ports skip well-known and expected ones', async () => {
  const w = await boot();
  const p = (no, sp, dp, len) => ({ no, rel_t: no, origLen: len, m: { ipSrc: '10.0.0.5', ipDst: '10.0.0.9', sp, dp } });
  const R = w.TabSharkPack9.nonstd([p(1, 50000, 80, 100), p(2, 50001, 4444, 200), p(3, 50002, 4444, 300), p(4, 50003, 5001, 50), p(5, 50004, 9000, 70)]);
  assert.equal(R.rows.length, 2);
  assert.equal(R.rows[0].c.slice(0, 3).join(','), '4444,1,2');
  assert.equal(R.rows[1].c[0], 9000);
  assert.equal(R.sum[0][1], 2);
  w.close();
});
test('all pack9 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) {
    const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p9'));
    assert.equal(T.length, 5);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); }
    const v = w.TabSharkPack9.vendors(w.TabSharkInternals.state.packets);
    assert.ok(v.rows.length >= 2);
    assert.ok(v.rows.find(r => r.c[0] === 'Raspberry Pi'), 'Raspberry Pi in sample');
    w.close();
  }
});
