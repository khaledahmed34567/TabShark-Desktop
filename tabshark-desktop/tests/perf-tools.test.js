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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('throughput on the sample: bytes add up and sorted', async () => {
  const w = await boot(), S = w.TabSharkInternals.state, A = w.TabSharkPerf.throughput(S.packets);
  assert.equal(A.total, S.packets.filter(p => p.m.ipSrc && (p.m.l4 === 'tcp' || p.m.l4 === 'udp')).reduce((n, p) => n + (p.origLen || 0), 0));
  for (let i = 1; i < A.rows.length; i++) assert.ok(A.rows[i - 1].bytes >= A.rows[i].bytes); w.close();
});
const mk = (no, t, len) => ({ no, rel_t: t, origLen: len, m: { l4: 'udp', ipSrc: '1.1.1.1', ipDst: '2.2.2.2', sp: 5, dp: 6, proto: 'UDP' } });
test('throughput synthetic: avg and peak kbit/s', async () => {
  const w = await boot(), A = w.TabSharkPerf.throughput([mk(1, 0, 1000), mk(2, 0.5, 1000), mk(3, 2, 500)]);
  assert.equal(A.rows.length, 1); const r = A.rows[0]; assert.equal(r.bytes, 2500); assert.ok(Math.abs(r.avgKbps - 10) < 1e-9); assert.ok(Math.abs(r.peakKbps - 16) < 1e-9); w.close();
});
test('jitter synthetic: steady = 0, uneven > 0, short flows skipped', async () => {
  const w = await boot(), st = [mk(1, 0, 10), mk(2, 0.1, 10), mk(3, 0.2, 10), mk(4, 0.3, 10)], A = w.TabSharkPerf.jitter(st);
  assert.ok(A.rows[0].jitter < 1e-6 && Math.abs(A.rows[0].mean - 100) < 1e-6);
  const B = w.TabSharkPerf.jitter([mk(1, 0, 1), mk(2, 0.1, 1), mk(3, 0.4, 1), mk(4, 0.5, 1)]); assert.ok(Math.abs(B.rows[0].jitter - 200) < 1e-6 && Math.abs(B.rows[0].max - 300) < 1e-6);
  assert.equal(w.TabSharkPerf.jitter(st.slice(0, 3)).rows.length, 0); w.close();
});
test('toolbox renders both tools', async () => {
  const w = await boot(), T = w.TabSharkToolbox.tools; assert.ok(/data-xpf="total">[1-9]/.test(T.find(x => x.id === 'throughput').out({}))); assert.ok(T.find(x => x.id === 'jitter').out({}).length > 20); w.close();
});
