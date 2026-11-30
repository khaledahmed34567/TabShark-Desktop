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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('TCP health on the sample: RTT equals SYN to SYN-ACK timestamp difference', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, A = w.TabSharkTcpHealth.analyze(S.packets);
  const web = A.rows.find(r => r.key.includes(':80')); assert.ok(web); const syn = S.packets.find(p => p.m.tcp && p.m.dp === 80 && (p.m.tcp.flags & 18) === 2), sa = S.packets.find(p => p.m.tcp && p.m.sp === 80 && (p.m.tcp.flags & 18) === 18);
  assert.ok(Math.abs(web.rtt - (sa.rel_t - syn.rel_t) * 1000) < 1e-6); assert.ok(web.rtt > 0);
  assert.equal(A.rows.reduce((n, r) => n + r.packets, 0), S.packets.filter(p => p.m.tcp && p.m.ipSrc).length); w.close();
});
test('TCP health synthetic: no SYN-ACK, reset, normal close, mid-stream', async () => {
  const w = await boot(); const mk = (no, t, sp, dp, fl, extra) => ({ no, rel_t: t, origLen: 60, m: Object.assign({ ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, tcp: { flags: fl } }, extra || {}) });
  const P = [mk(1, 0, 40000, 80, 2), mk(2, 0.01, 80, 40000, 18), mk(3, 0.011, 40000, 80, 16), mk(4, 0.5, 40000, 80, 17), mk(5, 0.6, 40001, 80, 2), mk(6, 0.7, 40001, 80, 2, { retrans: true }), mk(7, 0.8, 40002, 80, 2), mk(8, 0.82, 80, 40002, 18), mk(9, 0.83, 40002, 80, 16), mk(10, 0.9, 80, 40002, 4), mk(11, 1, 40003, 80, 16)];
  const A = w.TabSharkTcpHealth.analyze(P), by = (c) => A.rows.find(r => r.key.includes(':' + c + '|') || r.key.endsWith(':' + c) || r.key.includes(String(c)));
  const st = A.rows.map(r => r.status); assert.equal(JSON.stringify(st), JSON.stringify(['Closed normally', 'No reply to SYN', 'Reset', 'Started before capture']));
  assert.ok(Math.abs(A.rows[0].rtt - 10) < 1e-6); assert.ok(Math.abs(A.rows[2].rtt - 20) < 1e-6); assert.equal(A.rows[1].retrans, 1); assert.equal(A.failed, 2); assert.equal(A.measured, 2); assert.ok(Math.abs(A.avg - 15) < 1e-6); w.close();
});
test('toolbox renders', async () => {
  const w = await boot(); const h = w.TabSharkToolbox.tools.find(x => x.id === 'tcphealth').out({}); assert.ok(/data-xth="n">[1-9]/.test(h)); assert.ok(h.includes('data-xth-go')); w.close();
});
