'use strict';
/* Bigger text: the setting has to apply, persist, survive a bad stored value, and never touch the
   data. Positive control: the largest level must actually change the document. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load(stored) {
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
  if (stored) w.localStorage.setItem('tabshark.zoom', stored);
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack64.js', 'pack-bigger-text.js']) w.eval(read(f));
  return w;
}

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'bigtext')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Bigger text');
  const src = read('pack-bigger-text.js');
  for (const ar of ['نص أكبر', 'الحجم الحالي', 'الحجم العادي']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('positive control: choosing the largest size changes the document and is remembered', () => {
  const w = load();
  const P = w.TabSharkPack64;
  assert.equal(w.document.documentElement.style.zoom, '', 'starts at normal');
  assert.equal(P.apply('largest'), 'largest');
  assert.equal(w.document.documentElement.style.zoom, '1.3', 'the document is scaled');
  assert.equal(w.localStorage.getItem('tabshark.zoom'), 'largest', 'and the choice is stored');
  assert.equal(P.apply('normal'), 'normal');
  assert.equal(w.document.documentElement.style.zoom, '', 'normal removes the scale');
});

test('a stored choice is applied on the next load', () => {
  const w = load('large');
  assert.equal(w.document.documentElement.style.zoom, '1.15', 'larger text survives a reload');
  assert.equal(w.TabSharkPack64.stored(), 'large');
});

test('a junk stored value falls back to normal instead of breaking the app', () => {
  const w = load('enormous');
  assert.equal(w.TabSharkPack64.stored(), 'normal');
  assert.equal(w.document.documentElement.style.zoom, '');
  assert.equal(w.TabSharkPack64.apply('nonsense'), 'normal', 'an unknown level applies normal');
});

test('the panel shows the current size and one button per level', () => {
  const w = load('large');
  const html = w.TabSharkPack64.render();
  assert.ok(html.indexOf('Current size') >= 0);
  assert.ok(html.indexOf('data-zm="normal"') >= 0);
  assert.ok(html.indexOf('data-zm="large"') >= 0);
  assert.ok(html.indexOf('data-zm="largest"') >= 0);
  assert.equal(w.TabSharkPack64.levels().length, 3);
});

test('the choice does not touch the capture or the packet data', () => {
  const w = load();
  const st = w.TabSharkInternals.state;
  st.packets = [{ no: 1 }, { no: 2 }];
  w.TabSharkPack64.apply('largest');
  assert.equal(st.packets.length, 2);
  assert.equal(JSON.stringify(st.packets.map((p) => p.no)), '[1,2]');
});
