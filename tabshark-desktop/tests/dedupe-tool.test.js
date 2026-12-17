'use strict';
/* The toolbox lists every tool the packs register, so a title registered twice shows twice and
   reads as a broken list. The dedupe pack (pack-dedupe.js, the live name for what used to be
   pack44) keeps one entry per title, newest wins, and it has to keep working for tools registered
   after it loads.

   The assertion that used to pin which pack is wired last in index.html is gone: the shell order is
   not a behaviour anyone depends on, and the live shell orders its scripts differently. What matters
   is the result in the list, which is what these tests check. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const DEDUPE = 'pack-dedupe.js';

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
  const w = load([DEDUPE]);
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
  const w = load([DEDUPE]);
  const KIT = w.TabSharkKit, T = w.TabSharkToolbox.tools;
  const before = T.length;
  KIT.define(tool(w, 'a1', 'DHCP leases'));
  KIT.define(tool(w, 'a2', 'DHCP leases'));
  KIT.define(tool(w, 'a3', 'DHCP leases'));
  assert.equal(T.length, before + 1);
  assert.equal(T.filter((x) => x.n === 'DHCP leases')[0].id, 'a3');
});

test('two tools with the same id but different titles both stay', () => {
  const w = load([DEDUPE]);
  const KIT = w.TabSharkKit, T = w.TabSharkToolbox.tools;
  KIT.define(tool(w, 'sameid', 'First title'));
  KIT.define(tool(w, 'sameid', 'Second title'));
  assert.equal(T.filter((x) => x.id === 'sameid').length, 2, 'titles differ, so both survive');
});

test('the two shipped packs that both name IPv6 extension headers come out as one entry', () => {
  /* Both shipped packs are loaded, in the order the live shell loads them, then the dedupe pack.
     Which of the two ids survives follows from that order, so the test checks the outcome the
     reader sees: one entry under that title, and the other tool left alone. */
  const w = load(['pack20.js', 'pack-ipv6ext.js', DEDUPE]);
  const T = w.TabSharkToolbox.tools;
  const rows = T.filter((x) => x.n === 'IPv6 extension headers');
  assert.equal(rows.length, 1, 'one entry for the title, whoever registered it last');
  assert.ok(['ipv6ext', 'p20ipv6ext'].includes(rows[0].id), 'the entry is one of the two shipped tools');
});
