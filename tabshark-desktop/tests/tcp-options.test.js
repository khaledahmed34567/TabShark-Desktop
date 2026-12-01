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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
test('tcp options synthetic: MSS, WS, SACK, timestamps, zero window', async () => {
  const w = await boot(), A = w.TabSharkTcpOptions.analyze([mk(1, 40000, 80, 2, 64240, 'MSS=1460 SACK_PERM TSval=1 TSecr=0 WS=128'), mk(2, 80, 40000, 18, 65535, 'MSS=500'), mk(3, 40000, 80, 16, 500), mk(4, 40000, 80, 16, 300), mk(5, 40000, 80, 16, 0), mk(6, 40000, 80, 16, 0)]);
  const [s, sa] = A.handshakes; assert.equal(s.kind, 'SYN'); assert.equal(s.mss, 1460); assert.equal(s.ws, 128); assert.ok(s.sack && s.ts); assert.equal(sa.kind, 'SYN-ACK'); assert.equal(sa.mss, 500); assert.ok(!sa.sack);
  assert.equal(A.zero, 1); const win = A.windows[0]; assert.equal(win.min, 0); assert.equal(win.max, 500); assert.equal(win.zero, 2);
  assert.ok(A.notes.some(n => n.text === 'Very small MSS')); w.close();
});
test('tcp options on the sample and toolbox render', async () => {
  const w = await boot(), S = w.TabSharkInternals.state, A = w.TabSharkTcpOptions.analyze(S.packets);
  assert.ok(A.handshakes.length >= 2); assert.ok(A.handshakes.some(h => h.mss > 0));
  assert.equal(A.handshakes.length, S.packets.filter(p => p.m.tcp && (p.m.tcp.flags & 2) && !(p.m.tcp.flags & 4)).length);
  const h = w.TabSharkToolbox.tools.find(x => x.id === 'tcpoptions').out({}); assert.ok(h.includes('data-xto-go')); w.close();
});
