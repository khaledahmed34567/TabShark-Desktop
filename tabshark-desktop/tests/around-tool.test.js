'use strict';
/* Looking around a packet: the window must be exact, in time order, mark the chosen packet and
   never silently include packets outside the window. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack61.js', 'pack-around-packet.js']) w.eval(read(f));
  return w;
}
const pk = (no, t, src, dst) => ({ no, rel_t: t, sec: 1700030000 + t, nsec: 0, capLen: 60, origLen: 60, data: new Uint8Array(60),
  m: { ipSrc: src || '10.0.0.5', ipDst: dst || '10.0.0.9', proto: 'TCP', info: 'packet ' + no } });
const cap = [pk(1, 0), pk(2, 0.5), pk(3, 1.9), pk(4, 2.0), pk(5, 4.0), pk(6, 4.1), pk(7, 9.0)];

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'around')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'What else was happening around a packet');
  const src = read('pack-around-packet.js');
  for (const ar of ['ماذا كان يحدث حول حزمة', 'رقم الحزمة', 'هذه الحزمة']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('the window is exact and in time order', () => {
  const w = load();
  const r = w.TabSharkPack61.around(cap, 4, 2);
  assert.ok(r, 'found the packet');
  assert.equal(JSON.stringify(r.rows.map((x) => x.no)), '[1,2,3,4,5]', 'the centre is at 2.0 s, so the window is 0.0 to 4.0 s');
  assert.equal(r.before, 3);
  assert.equal(r.after, 1);
  assert.equal(r.rows.filter((x) => x.centre).length, 1, 'exactly one packet is the centre');
  assert.equal(r.rows[3].no, 4, 'the centre sits in its place in time');
  assert.equal(r.rows[0].d, -2, 'distance is measured from the centre');
  assert.equal(r.rows[4].d, 2, 'and forward as well');
});

test('a narrow window keeps only what is inside it', () => {
  const w = load();
  const r = w.TabSharkPack61.around(cap, 4, 1);
  assert.equal(JSON.stringify(r.rows.map((x) => x.no)), '[3,4]', '1.0 s to 3.0 s');
  const far = w.TabSharkPack61.around(cap, 7, 1);
  assert.equal(JSON.stringify(far.rows.map((x) => x.no)), '[7]', 'the last packet is alone');
});

test('an unknown packet number says so instead of inventing a window', () => {
  const w = load();
  assert.equal(w.TabSharkPack61.around(cap, 99, 2), null);
  const html = w.TabSharkPack61.render(cap, 99, 2);
  assert.ok(html.indexOf('no packet with that number') >= 0);
});

test('the render marks the chosen packet and offers the window as a filter', () => {
  const w = load();
  const html = w.TabSharkPack61.render(cap, 4, 2);
  assert.ok(html.indexOf('class="on"') >= 0, 'the centre row is marked');
  assert.ok(html.indexOf('this one') >= 0);
  assert.ok(html.indexOf('frame.time_relative &gt;= 0.000') >= 0, 'the window filter is offered');
  assert.ok(html.indexOf('data-no="4"') >= 0, 'a jump button to the packet');
  assert.ok(html.indexOf('5 packets within') >= 0 || html.indexOf('packets within') >= 0);
});

test('the panel asks for a capture when none is open', () => {
  const w = load();
  assert.ok(w.TabSharkPack61.panel().indexOf('Open a capture first') >= 0);
});
