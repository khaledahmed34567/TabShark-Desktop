'use strict';
/* The toolbox lists every tool the packs register, so a title registered twice shows twice and
   reads as a broken list. pack44 keeps one entry per title and per id, newest wins, and it has to
   keep working for tools registered after it loads. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load(files) {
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js']) w.eval(read(f));
  files.forEach((f) => w.eval(read(f)));
  return w;
}
const tool = (w, id, n) => ({ id, n, ar: n, cols: ['A'], desc: 'd', descAr: 'د', fn: () => ({ rows: [] }) });

test('a title registered twice by two packs shows once, and the newest wins', () => {
  const w = load(['pack44.js']);
  const KIT = w.TabSharkKit, T = w.TabSharkToolbox.tools;
  const before = T.length;
  KIT.define(tool(w, 'oldid', 'IPv6 extension headers'));
  KIT.define(tool(w, 'p35ext', 'IPv6 extension chains'));
  KIT.define(tool(w, 'newid', 'IPv6 extension headers'));
  const names = T.map((x) => x.n).filter((n) => n === 'IPv6 extension headers');
  assert.equal(names.length, 1, 'one entry per title');
  assert.equal(T.filter((x) => x.n === 'IPv6 extension headers')[0].id, 'newid', 'the newest registration is the one kept');
  assert.equal(T.length, before + 2, 'the near-name tool and one of the duplicates remain');
  assert.equal(T.filter((x) => x.n === 'IPv6 extension chains').length, 1);
});

test('a title already in the list is replaced, not added again', () => {
  const w = load(['pack44.js']);
  const KIT = w.TabSharkKit, T = w.TabSharkToolbox.tools;
  const before = T.length;
  KIT.define(tool(w, 'a1', 'DHCP leases'));
  KIT.define(tool(w, 'a2', 'DHCP leases'));
  KIT.define(tool(w, 'a3', 'DHCP leases'));
  assert.equal(T.length, before + 1);
  assert.equal(T.filter((x) => x.n === 'DHCP leases')[0].id, 'a3');
});

test('the same id under two titles also collapses to one entry', () => {
  const w = load(['pack44.js']);
  const KIT = w.TabSharkKit, T = w.TabSharkToolbox.tools;
  KIT.define(tool(w, 'dup', 'First title'));
  KIT.define(tool(w, 'dup', 'Second title'));
  assert.equal(T.filter((x) => x.id === 'dup').length, 1);
  assert.equal(T.filter((x) => x.id === 'dup')[0].n, 'Second title');
});

test('the two shipped packs that both name IPv6 extension headers come out as one entry', () => {
  const w = load(['pack20.js', 'pack35.js', 'pack43.js', 'pack44.js']);
  const T = w.TabSharkToolbox.tools;
  assert.equal(T.filter((x) => x.n === 'IPv6 extension headers').length, 1);
  assert.equal(T.filter((x) => x.n === 'IPv6 extension headers')[0].id, 'ipv6ext', 'the newer pack 43 entry is kept');
  assert.equal(T.filter((x) => x.n === 'IPv6 extension chains').length, 1, 'the different tool is left alone');
});

test('pack44 is wired last in index.html, after the packs it cleans', () => {
  const raw = read('index.html');
  const order = [...raw.matchAll(/<script src="([^"?]+)/g)].map((m) => m[1]);
  assert.ok(order.includes('pack44.js'), 'pack44 is wired');
  assert.ok(order.indexOf('pack44.js') > order.indexOf('pack43.js'), 'pack44 loads after the packs');
  assert.deepEqual(order.slice(order.indexOf('pack44.js') + 1), ['desktop.js'], 'only the desktop bootstrap follows');
});
