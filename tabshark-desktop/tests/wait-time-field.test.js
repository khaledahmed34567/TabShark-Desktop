'use strict';
/* The app's packet objects carry their time as rel_t (pack61 uses it). The first version of the
   Waited column read p.ts / p.time instead, so every row showed 0 s in the built app while the
   synthetic tests passed. These fixtures use rel_t only, with gaps whose answers are known, so a
   dead time field can never pass again. */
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
  /* the two tools moved out of the numbered packs in the bundle sync: they live in their own files now */
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack-one-way-conversations.js', 'pack-servers-that-waited.js']) w.eval(read(f));
  return w;
}
/* a packet exactly as the app's loader builds it: rel_t, no ts, no time */
function pkt(src, sport, dst, dport, rel, len) {
  return { len: len || 100, rel_t: rel, _m: { ipSrc: src, sp: sport, ipDst: dst, dp: dport, proto: 'TCP' } };
}
const dis = (p) => ({ m: p._m });

test('pack65: a 1.0 s gap and a 0.2 s gap read as 1 s and 0.2 s from rel_t', () => {
  const w = load();
  const packs = [
    pkt('10.0.0.5', 51000, '1.1.1.1', 443, 0.0, 400), pkt('10.0.0.5', 51000, '1.1.1.1', 443, 1.0, 400),
    pkt('10.0.0.5', 51001, '2.2.2.2', 443, 2.0, 100), pkt('10.0.0.5', 51001, '2.2.2.2', 443, 2.2, 100)
  ];
  const rows = w.TabSharkPack65.oneway(packs, dis);
  const bySilent = {};
  rows.forEach((r) => { bySilent[r.silent] = Math.round(r.seconds * 1000) / 1000; });
  assert.equal(bySilent['1.1.1.1:443'], 1, 'the 1.0 s gap must not read as zero');
  assert.equal(bySilent['2.2.2.2:443'], 0.2, 'the 0.2 s gap must not read as zero');
});

test('pack66: the same rel_t gaps become real waits, not 0 s', () => {
  const w = load();
  const packs = [
    pkt('10.0.0.5', 51000, '1.1.1.1', 443, 0.0), pkt('1.1.1.1', 443, '10.0.0.5', 51000, 1.0),
    pkt('10.0.0.5', 51001, '2.2.2.2', 443, 2.0), pkt('2.2.2.2', 443, '10.0.0.5', 51001, 2.2)
  ];
  const rows = w.TabSharkPack66.waits(packs, dis);
  const byServer = {};
  rows.forEach((r) => { byServer[r.server] = Math.round(r.total * 1000) / 1000; });
  assert.equal(byServer['1.1.1.1'], 1);
  assert.equal(byServer['2.2.2.2'], 0.2);
});

test('pack65 panel: the Waited column prints the seconds, never 0 s, for a known gap', () => {
  const w = load();
  const A = w.TabSharkInternals;
  A.dissect = dis;
  A.state.packets = [pkt('10.0.0.5', 51000, '1.1.1.1', 443, 5.0), pkt('10.0.0.5', 51000, '1.1.1.1', 443, 6.0)];
  const html = w.TabSharkPack65.render();
  assert.ok(html.indexOf('1 s') >= 0, 'the panel must show the 1 s wait');
  assert.ok(html.indexOf('0 s') < 0, 'no dead zero in the column');
});
