'use strict';
/* Repeated requests: the probe has to see a real polling case before an empty result means anything,
   so the positive control comes first in this file. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack62.js', 'pack-polling.js']) w.eval(read(f));
  return w;
}
const bytes = (s) => Uint8Array.from(Array.from(s).map((c) => c.charCodeAt(0)));
const req = (no, t, method, path, host) => ({ no, rel_t: t, sec: 1700030000 + t, nsec: 0, capLen: 80, origLen: 80,
  data: bytes(method + ' ' + path + ' HTTP/1.1\r\nHost: ' + host + '\r\n\r\n'), m: {} });

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'polling')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Requests that keep coming back');
  const src = read('pack-polling.js');
  for (const ar of ['طلبات تتكرر', 'الفاصل المعتاد', 'استطلاع']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('positive control: a real poll is found, counted and timed', () => {
  const w = load();
  const cap = [req(1, 0, 'GET', '/api/ping', 'app.example.com'), req(2, 5, 'GET', '/api/ping', 'app.example.com'),
    req(3, 10, 'GET', '/api/ping', 'app.example.com'), req(4, 15, 'GET', '/api/ping', 'app.example.com')];
  const rows = w.TabSharkPack62.build(cap, 3);
  assert.equal(rows.length, 1, 'the poll is found');
  assert.equal(rows[0].count, 4);
  assert.equal(rows[0].gap, 5, 'the typical gap is five seconds');
  assert.equal(rows[0].regular, true, 'and it is steady');
  assert.equal(rows[0].first, 1);
  assert.equal(rows[0].last, 4);
  assert.ok(w.TabSharkPack62.render(cap).indexOf('app.example.com/api/ping') >= 0);
});

test('different paths and different hosts are different requests', () => {
  const w = load();
  const cap = [];
  for (let i = 0; i < 3; i++) cap.push(req(i * 2 + 1, i * 4, 'GET', '/a', 'one.example'));
  for (let i = 0; i < 3; i++) cap.push(req(i * 2 + 2, i * 4 + 1, 'GET', '/b', 'one.example'));
  for (let i = 0; i < 3; i++) cap.push(req(i * 2 + 7, i * 4 + 2, 'GET', '/a', 'two.example'));
  const rows = w.TabSharkPack62.build(cap, 3);
  assert.equal(rows.length, 3, 'three separate requests');
  assert.equal(JSON.stringify(rows.map((r) => r.key).sort()), JSON.stringify(['GET one.example/a', 'GET one.example/b', 'GET two.example/a']));
});

test('two repeats are not a pattern, and an irregular rhythm is marked irregular', () => {
  const w = load();
  const P = w.TabSharkPack62;
  assert.equal(P.build([req(1, 0, 'GET', '/x', 'h'), req(2, 4, 'GET', '/x', 'h')], 3).length, 0, 'twice is not a pattern');
  const jagged = [req(1, 0, 'POST', '/save', 'h'), req(2, 1, 'POST', '/save', 'h'), req(3, 9, 'POST', '/save', 'h'), req(4, 10, 'POST', '/save', 'h')];
  const rows = P.build(jagged, 3);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].regular, false, 'an uneven rhythm is not a poll');
  assert.equal(rows[0].count, 4);
});

test('a capture with no HTTP says so, and the probe is proven on the same shape', () => {
  const w = load();
  const P = w.TabSharkPack62;
  const noHttp = [{ no: 1, rel_t: 0, data: bytes('\u0000\u0001binary'), m: {} }, { no: 2, rel_t: 1, data: bytes('hello there'), m: {} }];
  assert.equal(P.build(noHttp, 3).length, 0, 'nothing found without requests');
  assert.ok(P.render(noHttp).indexOf('No request repeats') >= 0, 'and the report says so');
  /* the same probe on the same function, with requests added, does find them */
  assert.equal(P.build(noHttp.concat([req(3, 2, 'GET', '/p', 'h'), req(4, 4, 'GET', '/p', 'h'), req(5, 6, 'GET', '/p', 'h')]), 3).length, 1);
});

test('the panel asks for a capture when none is open', () => {
  const w = load();
  assert.ok(w.TabSharkPack62.panel().indexOf('Open a capture first') >= 0);
});
