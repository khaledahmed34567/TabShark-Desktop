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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'dashboard.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('dashboard numbers equal independent counts from the packets', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, D = w.TabSharkDashboard.summary(S.packets);
  assert.equal(D.packets, S.packets.length); assert.equal(D.bytes, S.packets.reduce((n, p) => n + p.origLen, 0));
  assert.equal(D.problems.retrans, S.packets.filter(p => p.m.retrans).length); assert.equal(D.dns.queries, 2); assert.equal(D.dns.failed, 1); assert.equal(D.tls.connections, 1); assert.equal(D.files, 1);
  assert.equal(D.expert.Warning, w.TabSharkDesktopTools3.expert(S.packets).count.Warning); assert.ok(D.health >= 0 && D.health <= 100); w.close();
});
test('health drops with more problems and stays within 0..100', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, base = w.TabSharkDashboard.summary(S.packets).health;
  const bad = S.packets.map(p => ({ ...p, m: { ...p.m, error: true, errKind: 'Malformed' } })); const h = w.TabSharkDashboard.summary(bad).health;
  assert.ok(h < base); assert.ok(h >= 0); w.close();
});
test('toolbox renders the dashboard', async () => {
  const w = await boot(); const h = w.TabSharkToolbox.tools.find(x => x.id === 'dashboard').out({}); assert.ok(/data-xdb="packets">27/.test(h)); assert.ok(h.includes('DNS')); assert.ok(h.includes('TLS')); w.close();
});
