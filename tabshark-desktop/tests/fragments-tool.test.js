'use strict';
/* A fragmented datagram is several packets tied by one identification field. The tool has to put
   the pieces back into one line and say whether a piece with more=0 ever arrived, because that is
   the difference between a datagram that reassembles and one that never does. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.TextEncoder = TextEncoder;
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.reject(new Error('blocked'));
      w.XMLHttpRequest = function () {};
    } });
  const w = dom.window;
  if (lang === 'ar') { w.document.documentElement.className = 'ar'; w.document.documentElement.setAttribute('lang', 'ar'); }
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack45.js']) w.eval(read(f));
  return w;
}
const pkt = (no, ipSrc, ipDst, ipv, id, offset, more, len) => ({ no, len, m: { ipv, ipSrc, ipDst, frag: { offset, more, id } } });

test('the tool is registered with the kit and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'fragments')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Fragmented datagrams');
  const src = read('pack45.js');
  for (const ar of ['الحزم المجزأة', 'القطع', 'آخر قطعة ظهرت', 'بلا آخر قطعة', 'المصدر', 'الوجهة']) {
    assert.ok(src.indexOf(ar) >= 0, 'pack45 carries ' + ar);
  }
  assert.ok(/[\u0600-\u06FF]/.test(src.slice(src.indexOf('descAr'), src.indexOf('descAr') + 400)), 'the help text is Arabic');
});

test('pieces of one datagram become one row, and a datagram with its last piece reads Yes', () => {
  const w = load();
  const T = w.TabSharkPack45;
  const P = [
    pkt(1, '10.0.0.5', '10.0.0.9', 4, 4242, 0, true, 1500),
    pkt(2, '10.0.0.5', '10.0.0.9', 4, 4242, 1480, true, 1500),
    pkt(3, '10.0.0.5', '10.0.0.9', 4, 4242, 2960, false, 300)
  ];
  const r = T.fragments(P);
  assert.equal(r.rows.length, 1);
  assert.equal(JSON.stringify(r.rows[0].c), JSON.stringify(['10.0.0.5', '10.0.0.9', '4242', 3, 3300, 'Yes']));
  assert.equal(r.rows[0].idx, 0, 'the row points at the first piece');
});

test('a datagram missing its last piece reads No and is counted apart', () => {
  const w = load();
  const T = w.TabSharkPack45;
  const P = [
    pkt(1, '10.0.0.5', '10.0.0.9', 4, 7, 0, true, 1500),
    pkt(2, '10.0.0.5', '10.0.0.9', 4, 7, 1480, true, 1500)
  ];
  const r = T.fragments(P);
  assert.equal(r.rows[0].c[5], 'No');
  const sum = JSON.parse(JSON.stringify(r.sum));
  assert.equal(sum.filter((s) => s[0] === 'Missing the last piece')[0][1], 1);
  assert.equal(sum.filter((s) => s[0] === 'Last piece seen')[0][1], 0);
});

test('IPv4 and IPv6 pieces are counted apart and never share a datagram', () => {
  const w = load();
  const T = w.TabSharkPack45;
  const P = [
    pkt(1, '10.0.0.5', '10.0.0.9', 4, 9, 0, true, 1500),
    pkt(2, 'fe80::1', 'fe80::2', 6, 9, 0, false, 1200)
  ];
  const r = T.fragments(P);
  assert.equal(r.rows.length, 2, 'same id, different address families, two datagrams');
  const sum = JSON.parse(JSON.stringify(r.sum));
  assert.equal(sum.filter((s) => s[0] === 'IPv4')[0][1], 1);
  assert.equal(sum.filter((s) => s[0] === 'IPv6')[0][1], 1);
});

test('a capture with no fragments says so instead of showing an empty table', () => {
  const w = load();
  const T = w.TabSharkPack45;
  const r = T.fragments([{ no: 1, len: 60, m: { ipv: 4, ipSrc: 'a', ipDst: 'b' } }]);
  assert.equal(r.rows.length, 0);
  assert.ok(/No fragmented datagrams/.test(r.emptyNote));
});
