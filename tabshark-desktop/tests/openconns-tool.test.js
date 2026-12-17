'use strict';
/* A connection with no FIN and no reset was still open when the capture stopped. The tool has to
   list those and leave the closed ones out. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack51.js', 'pack-open-connections.js']) w.eval(read(f));
  return w;
}
const pk = (no, src, sp, dst, dp, flags, len) => ({ no, len, origLen: len, m: { ipv: 4, ipSrc: src, sp, ipDst: dst, dp, tcp: { flags } } });
const SYN = 0x02, ACK = 0x10, FIN = 0x01, RST = 0x04, PSH = 0x08;

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'openconns')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Connections still open at the end');
  const src = read('pack-open-connections.js');
  for (const ar of ['اتصالات ما زالت مفتوحة عند النهاية', 'ما زال مفتوحًا', 'الطرف الآخر']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('a closed connection is not listed and an open one is', () => {
  const w = load();
  const out = w.TabSharkPack51.openconns([
    pk(1, '10.0.0.5', 51000, '10.0.0.9', 80, SYN, 74),
    pk(2, '10.0.0.9', 80, '10.0.0.5', 51000, SYN | ACK, 74),
    pk(3, '10.0.0.5', 51000, '10.0.0.9', 80, ACK, 60),
    pk(4, '10.0.0.5', 51000, '10.0.0.9', 80, FIN | ACK, 60),
    pk(5, '10.0.0.5', 51001, '10.0.0.9', 443, SYN, 74),
    pk(6, '10.0.0.9', 443, '10.0.0.5', 51001, SYN | ACK, 74),
    pk(7, '10.0.0.5', 51001, '10.0.0.9', 443, ACK | PSH, 500)]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['10.0.0.5:51001', '10.0.0.9:443', 3, 648, 'Yes']));
  assert.equal(JSON.stringify(out.sum), JSON.stringify([['TCP connections', 2], ['Closed with FIN', 1],
    ['Reset', 0], ['Still open at the end', 1], ['Share still open', '50%']]));
});

test('a reset counts as closed, and the two directions are one connection', () => {
  const w = load();
  const out = w.TabSharkPack51.openconns([
    pk(1, '10.0.0.5', 51000, '10.0.0.9', 80, SYN, 74),
    pk(2, '10.0.0.9', 80, '10.0.0.5', 51000, RST | ACK, 54)]);
  assert.equal(out.rows.length, 0);
  assert.equal(out.sum[2][1], 1);
  assert.equal(out.sum[0][1], 1, 'both directions are the same connection');
});
