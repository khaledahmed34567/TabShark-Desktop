'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', lang || 'en');
    } });
  const w = dom.window;
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'talkers.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
const pk = (no, s, d, len) => ({ no, rel_t: no, origLen: len, m: { ipSrc: s, ipDst: d } });
const P = [pk(1, '10.0.0.1', '10.0.0.2', 1000), pk(2, '10.0.0.2', '10.0.0.1', 200), pk(3, '10.0.0.1', '10.0.0.3', 100), pk(4, '10.0.0.4', '10.0.0.1', 50), { no: 5, origLen: 99, m: {} }];
test('talkers: sent and received per IP, ranked by bytes, non-IP packets ignored', () => {
  const w = boot('en'); const L = w.TabSharkTalkers.talkers(P, 'bytes', 10);
  assert.equal(L[0].ip, '10.0.0.1'); assert.equal(L[0].sentB, 1100); assert.equal(L[0].recvB, 250);
  assert.equal(L.length, 4); assert.equal(w.TabSharkTalkers.talkers(P, 'bytes', 2).length, 2);
  assert.equal(L.find(h => h.ip === '10.0.0.2').recvB, 1000);
});
test('talkers: ranking by packets and the rendered chart (EN and AR)', () => {
  for (const lang of ['en', 'ar']) {
    const w = boot(lang); const html = w.TabSharkTalkers.render(P, 'packets', 5);
    assert.match(html, /xtk-row/); assert.match(html, /data-tk-ip="10.0.0.1"/);
    assert.equal(w.TabSharkTalkers.talkers(P, 'packets', 5)[0].ip, '10.0.0.1');
    assert.equal(/[\u0600-\u06FF]/.test(html), lang === 'ar');
  }
  assert.match(boot('en').TabSharkTalkers.render([], 'bytes', 5), /No IP traffic/);
});
test('talkers: registered in the Toolbox visual tools group', () => {
  const w = boot('en'); w.TabSharkInternals.state.packets = P;
  w.TabSharkToolbox.open('talkers'); const d = document => document;
  assert.ok(w.document.querySelector('.xdlg')); assert.match(w.document.querySelector('.xdlg').textContent, /Top talkers/);
  w.document.querySelector('.xdlg .xtk-ip').click(); assert.equal(w.document.querySelector('.xdlg'), null);
  w.close();
});
