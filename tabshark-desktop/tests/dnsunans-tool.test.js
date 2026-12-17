'use strict';
/* A DNS query with no reply leaves no error packet behind. The tool has to pair queries with
   replies per name and server, and list the names that were asked and never answered. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack47.js', 'pack-dnsunanswered.js']) w.eval(read(f));
  return w;
}
const q = (no, src, dst, name, id) => ({ no, len: 70, m: { ipv: 4, ipSrc: src, ipDst: dst, dnsNames: [name],
  dns: { id, qr: 0, rc: 0, rcn: 'No error', qtype: 'A' } } });
const r = (no, src, dst, name, id) => ({ no, len: 90, m: { ipv: 4, ipSrc: src, ipDst: dst, dnsNames: [name],
  dns: { id, qr: 1, rc: 0, rcn: 'No error', qtype: 'A' } } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'dnsunans')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'DNS lookups with no answer');
  const src = read('pack-dnsunanswered.js');
  for (const ar of ['استعلامات DNS بلا إجابة', 'أسماء بلا إجابة', 'الخادم']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('a query with a reply is not reported', () => {
  const w = load();
  const out = w.TabSharkPack47.dnsunans([q(1, '10.0.0.5', '8.8.8.8', 'ok.example', 11), r(2, '8.8.8.8', '10.0.0.5', 'ok.example', 11)]);
  assert.equal(out.rows.length, 0);
  assert.equal(JSON.stringify(out.sum), JSON.stringify([['Names asked', 1], ['Names with no answer', 0],
    ['Queries sent', 1], ['Queries with no answer', 0], ['DNS replies', 1]]));
});

test('a name asked twice with nothing back is one row carrying both tries', () => {
  const w = load();
  const out = w.TabSharkPack47.dnsunans([
    q(1, '10.0.0.5', '8.8.8.8', 'ok.example', 11), r(2, '8.8.8.8', '10.0.0.5', 'ok.example', 11),
    q(3, '10.0.0.5', '8.8.8.8', 'dead.example', 12), q(5, '10.0.0.5', '8.8.8.8', 'dead.example', 13)]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['10.0.0.5', '8.8.8.8', 'dead.example', 'A', 2]));
  assert.equal(out.rows[0].no, 3);
});

test('the same name at a different server is its own row', () => {
  const w = load();
  const out = w.TabSharkPack47.dnsunans([
    q(1, '10.0.0.5', '8.8.8.8', 'x.example', 21), q(2, '10.0.0.5', '1.1.1.1', 'x.example', 22),
    r(3, '1.1.1.1', '10.0.0.5', 'x.example', 22)]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['10.0.0.5', '8.8.8.8', 'x.example', 'A', 1]));
});
