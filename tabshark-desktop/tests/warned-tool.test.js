'use strict';
/* Warnings the dissector raises are single packets, easy to lose in a list. The tool gathers them
   by kind with who sent them and how many. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack53.js', 'pack-warnings.js']) w.eval(read(f));
  return w;
}
const warn = (no, src, kind) => ({ no, len: 90, m: { ipSrc: src, warn: true, warnKind: kind } });
const plain = (no, src) => ({ no, len: 90, m: { ipSrc: src } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'warned')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Packets the dissector flagged as risky');
  const src = read('pack-warnings.js');
  for (const ar of ['حزم عدّها المحلل خطرة', 'أنواع التحذيرات', 'إعادة توجيه ICMP']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('warnings are grouped by kind and plain packets are left out', () => {
  const w = load();
  const out = w.TabSharkPack53.warned([
    warn(1, '10.0.0.9', 'ICMP redirect'), plain(2, '10.0.0.5'),
    warn(3, '10.0.0.9', 'ICMP redirect'), warn(4, '10.0.0.7', 'ARP address conflict')]);
  assert.equal(out.rows.length, 2);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['ICMP redirect', '10.0.0.9', 2]));
  assert.equal(out.rows[0].no, 1, 'the row points at the first packet of its kind');
  assert.equal(JSON.stringify(out.sum), JSON.stringify([['Kinds of warning', 2], ['Packets flagged', 3], ['Hosts involved', 2]]));
});

test('a warning with no kind still appears rather than being dropped', () => {
  const w = load();
  const out = w.TabSharkPack53.warned([{ no: 1, len: 60, m: { ipSrc: '10.0.0.9', warn: true } }]);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].c[0], 'Unspecified warning');
});
