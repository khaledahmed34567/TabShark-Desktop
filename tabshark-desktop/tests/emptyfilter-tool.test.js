'use strict';
/* Why is my filter empty: the point of the tool is that an empty result gets an explanation, so
   the positive control here is a filter that DOES match and a filter that does not. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack63.js', 'pack-empty-filter.js']) w.eval(read(f));
  return w;
}
const dissect = (p) => ({ m: p.m });
const pk = (no, m) => ({ no, rel_t: no, sec: 1700030000 + no, nsec: 0, capLen: 60, origLen: 60, data: new Uint8Array(60), m });
const cap = [
  pk(1, { ipSrc: '10.0.0.5', ipDst: '93.184.216.34', sp: 51000, dp: 443, proto: 'TCP' }),
  pk(2, { ipSrc: '93.184.216.34', ipDst: '10.0.0.5', sp: 443, dp: 51000, proto: 'TCP' }),
  pk(3, { ipSrc: '10.0.0.5', ipDst: '10.0.0.1', sp: 5353, dp: 53, proto: 'DNS' })
];

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'emptyfilter')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Why is my filter empty?');
  const src = read('pack-empty-filter.js');
  for (const ar of ['لماذا فلتري فارغ؟', 'جزء من الفلتر', 'لا حزمة في الالتقاط تحمل هذا البروتوكول.']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('positive control: a filter that matches reports how many', () => {
  const w = load();
  const a = w.TabSharkPack63.analyze(cap, dissect, 'ip.addr == 10.0.0.5', 2);
  assert.equal(a.text, 'ip.addr == 10.0.0.5');
  assert.equal(a.total, 3);
  assert.equal(a.shown, 2, 'the filtered view is what the app has on screen');
  assert.equal(a.parts.length, 1);
  assert.equal(a.parts[0].total, 3, 'the address is in all three packets');
  assert.ok(w.TabSharkPack63.render(cap, dissect, 'ip.addr == 10.0.0.5', 2).indexOf('packets match now.') >= 0);
});

test('an address that only ever appears one way is explained', () => {
  const w = load();
  const P = w.TabSharkPack63;
  const onlyDst = P.check(cap, dissect, 'ip.src == 10.0.0.1');
  assert.equal(onlyDst.total, 0, 'it is never a source here');
  const a = P.analyze(cap, dissect, 'ip.src == 10.0.0.1', 0);
  const html = P.render(cap, dissect, a.text, 0);
  assert.ok(html.indexOf('Nothing matched') >= 0, 'the empty result is named');
  assert.ok(html.indexOf('never appears in that field') >= 0, 'and explained');
  const addr = P.check(cap, dissect, 'ip.addr == 10.0.0.5');
  assert.equal(addr.src, 2);
  assert.equal(addr.dst, 1);
});

test('a port that is only a destination port says so', () => {
  const w = load();
  const P = w.TabSharkPack63;
  const r = P.check(cap, dissect, 'tcp.port == 443');
  assert.equal(r.src, 1);
  assert.equal(r.dst, 1);
  const missing = P.check(cap, dissect, 'tcp.port == 8080');
  assert.equal(missing.total, 0);
  assert.ok(P.render(cap, dissect, 'tcp.port == 8080', 0).indexOf('not in the capture') >= 0);
});

test('a protocol that is not there is named, and one that is there is counted', () => {
  const w = load();
  const P = w.TabSharkPack63;
  assert.equal(P.check(cap, dissect, 'http').total, 0);
  assert.equal(P.check(cap, dissect, 'dns').total, 1);
  assert.ok(P.render(cap, dissect, 'http', 0).indexOf('No packet in the capture carries this protocol.') >= 0);
});

test('a filter with several parts reports each part', () => {
  const w = load();
  const a = w.TabSharkPack63.analyze(cap, dissect, 'ip.addr == 10.0.0.5 && tcp.port == 443', 0);
  assert.equal(a.parts.length, 2);
  assert.equal(a.parts[0].kind, 'addr');
  assert.equal(a.parts[1].kind, 'port');
});

test('no filter and no capture are both handled', () => {
  const w = load();
  const P = w.TabSharkPack63;
  const html = P.render(cap, dissect, '', 3);
  assert.ok(html.indexOf('No filter is on') >= 0);
  assert.ok(P.panel().indexOf('Open a capture first') >= 0);
});
