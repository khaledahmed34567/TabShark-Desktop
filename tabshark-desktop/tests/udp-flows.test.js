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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('UDP flows on the sample: counts add up and DNS flow is two-way', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, A = w.TabSharkUdpFlows.analyze(S.packets);
  assert.equal(A.packets, S.packets.filter(p => p.m.l4 === 'udp' && p.m.ipSrc).length); assert.ok(A.rows.length >= 2);
  const dns = A.rows.find(r => r.key.includes(':53')); assert.ok(dns && !dns.oneway && dns.ab >= 1 && dns.ba >= 1);
  const ow = A.rows.find(r => r.key.includes(':5001')); assert.ok(ow && ow.oneway); w.close();
});
test('UDP flows synthetic and toolbox render', async () => {
  const w = await boot(); const mk = (no, t, s, d, sp, dp) => ({ no, rel_t: t, origLen: 100, m: { l4: 'udp', ipSrc: s, ipDst: d, sp, dp, proto: 'UDP' } });
  const A = w.TabSharkUdpFlows.analyze([mk(1, 0, '1.1.1.1', '2.2.2.2', 5000, 6000), mk(2, 2, '2.2.2.2', '1.1.1.1', 6000, 5000), mk(3, 3, '1.1.1.1', '3.3.3.3', 5000, 7000)]);
  assert.equal(A.rows.length, 2); assert.equal(A.oneway, 1); assert.equal(A.rows[0].dur, 2); assert.equal(A.rows[0].bytes, 200);
  const h = w.TabSharkToolbox.tools.find(x => x.id === 'udpflows').out({}); assert.ok(/data-xuf="n">[1-9]/.test(h)); assert.ok(h.includes('data-xuf-go')); w.close();
});
