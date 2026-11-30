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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'host-profile.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('host profile: sent/received packets and bytes equal independent counts for every host', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, H = w.TabSharkHostProfile, hs = H.hosts(S.packets); assert.ok(hs.length >= 3);
  hs.forEach(ip => { const r = H.profile(S.packets, ip), s = S.packets.filter(p => p.m.ipSrc === ip), d = S.packets.filter(p => p.m.ipDst === ip);
    assert.equal(r.sent.packets, s.length); assert.equal(r.recv.packets, d.length); assert.equal(r.sent.bytes, s.reduce((n, p) => n + p.origLen, 0)); assert.equal(r.recv.bytes, d.reduce((n, p) => n + p.origLen, 0)); });
  assert.equal(H.profile(S.packets, '9.9.9.9').found, false); w.close();
});
test('host profile details for the sample client: DNS names, peers, SNI, ports', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, r = w.TabSharkHostProfile.profile(S.packets, '192.168.1.10');
  assert.ok(r.names.some(x => x.name === 'example.com')); assert.ok(r.peers.some(x => x.name === '93.184.216.34')); assert.ok(r.protos.length >= 3); assert.ok(r.ports.length >= 1);
  assert.equal(r.protos.reduce((n, x) => n + x.n, 0), r.sent.packets + r.recv.packets); assert.ok(r.first !== null && r.last >= r.first); w.close();
});
test('toolbox: busiest host by default, explicit IP, unknown IP message', async () => {
  const w = await boot(); const tool = w.TabSharkToolbox.tools.find(x => x.id === 'hostprofile'), busiest = w.TabSharkHostProfile.hosts(w.TabSharkInternals.state.packets)[0];
  assert.ok(tool.out({ ip: '' }).includes('data-xhp="ip">' + busiest)); assert.ok(tool.out({ ip: '192.168.1.10' }).includes('example.com')); assert.ok(tool.out({ ip: '8.8.4.4' }).includes('does not appear')); w.close();
});
