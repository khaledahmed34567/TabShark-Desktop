'use strict';
/* Device names: the reader's labels must survive a save, come back on the next capture, and never
   turn into anything other than a label. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load() {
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
  w.localStorage.clear();
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack60.js', 'pack-device-names.js']) w.eval(read(f));
  return w;
}
const dissect = (p) => ({ m: p.m });
const packets = [
  { m: { ipSrc: '10.0.0.5', ipDst: '10.0.0.7' } },
  { m: { ipSrc: '10.0.0.5', ipDst: '10.0.0.7' } },
  { m: { ipSrc: '10.0.0.9', ipDst: '10.0.0.7' } }
];

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'devnames')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Name the devices in this capture');
  const src = read('pack-device-names.js');
  for (const ar of ['سمِّ الأجهزة في هذا الالتقاط', 'اسمك لها', 'احفظ الأسماء']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('it lists the addresses of the open capture, busiest first', () => {
  const w = load();
  const rows = w.TabSharkPack60.hosts(packets, dissect, {});
  assert.equal(rows.length, 3);
  assert.equal(rows[0].ip, '10.0.0.7', 'the address seen in every packet comes first');
  assert.equal(rows[0].packets, 3);
  assert.equal(rows[1].ip, '10.0.0.5');
});

test('a name survives the save and comes back with the address', () => {
  const w = load();
  const P = w.TabSharkPack60;
  assert.equal(P.save({ '10.0.0.7': 'the printer', '10.0.0.5': '  my   laptop  ' }), 2);
  const back = P.load();
  assert.equal(back['10.0.0.7'], 'the printer');
  assert.equal(back['10.0.0.5'], 'my laptop', 'spaces are tidied');
  const rows = P.hosts(packets, dissect, back);
  assert.equal(rows[0].label, 'the printer');
  const html = P.render(packets, dissect);
  assert.ok(html.indexOf('value="the printer"') >= 0, 'the name is in the field');
});

test('an empty name removes the label instead of storing a blank', () => {
  const w = load();
  const P = w.TabSharkPack60;
  P.save({ '10.0.0.7': 'printer' });
  assert.equal(P.save({ '10.0.0.7': '   ' }), 0);
  assert.equal(JSON.stringify(P.load()), '{}');
});

test('a very long name is cut and a broken store does not throw', () => {
  const w = load();
  const P = w.TabSharkPack60;
  P.save({ '10.0.0.1': 'x'.repeat(200) });
  assert.equal(P.load()['10.0.0.1'].length, 40);
  w.localStorage.setItem('tabshark.devlabels', 'not json');
  assert.equal(JSON.stringify(P.load()), '{}');
});

test('the panel asks for a capture when none is open', () => {
  const w = load();
  assert.ok(w.TabSharkPack60.panel().indexOf('Open a capture first') >= 0);
});
