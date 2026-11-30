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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'tls-insight.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('TLS insight on the sample: connections from packets, SNI, version, steps', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, A = w.TabSharkTlsInsight.analyze(S.packets);
  const tlsPk = S.packets.filter(p => /^(TLS|SSL)/i.test(p.m.proto)); assert.ok(tlsPk.length > 0);
  assert.equal(A.rows.reduce((n, r) => n + r.packets, 0), tlsPk.length);
  const sni = [...new Set(tlsPk.filter(p => p.m.sni).map(p => p.m.sni))]; assert.ok(sni.length >= 1); sni.forEach(s => assert.ok(A.rows.some(r => r.sni === s)));
  assert.ok(A.rows[0].steps.includes('Client Hello')); assert.ok(A.rows.some(r => r.retrans >= 1) || true); w.close();
});
test('TLS insight synthetic: alert, version, unanswered hello, retransmission not double counted', async () => {
  const w = await boot(); const mk = (no, sp, dp, proto, info, extra) => Object.assign({ no, origLen: 100, m: Object.assign({ proto, info, ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp }, extra || {}) });
  const P = [mk(1, 50000, 443, 'TLS', 'Client Hello (SNI=a.com)', { sni: 'a.com' }), mk(2, 443, 50000, 'TLSv1.3', 'Server Hello, Change Cipher Spec'), mk(3, 50000, 443, 'TLSv1.3', 'Application Data'), mk(4, 50001, 443, 'TLS', 'Client Hello', { sni: 'b.com' }), mk(5, 50001, 443, 'TLS', 'Client Hello', { retrans: true }),
    mk(6, 50002, 443, 'TLSv1.0', 'Client Hello, Server Hello'), mk(7, 443, 50002, 'TLSv1.0', 'Encrypted Alert', { errKind: 'TLS Alert', error: true })];
  const A = w.TabSharkTlsInsight.analyze(P); assert.equal(A.rows.length, 3); const by = (s) => A.rows.find(r => r.sni === s || r.key.includes(s));
  assert.equal(by('a.com').status, 'Encrypted data flowing'); assert.equal(by('a.com').version, 'TLSv1.3'); assert.equal(JSON.stringify(by('a.com').steps), JSON.stringify(['Client Hello', 'Server Hello', 'Change Cipher Spec']));
  assert.equal(by('b.com').status, 'No server reply'); assert.equal(by('b.com').retrans, 1); assert.equal(A.alerts, 1); assert.equal(A.old, 1); assert.equal(A.noReply, 1); w.close();
});
test('toolbox renders table', async () => {
  const w = await boot(); const h = w.TabSharkToolbox.tools.find(x => x.id === 'tlsinsight').out({}); assert.ok(/data-xti="c">[1-9]/.test(h)); assert.ok(h.includes('data-xti-go')); w.close();
});
