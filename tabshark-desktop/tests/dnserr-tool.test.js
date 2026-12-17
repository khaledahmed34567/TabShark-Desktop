'use strict';
/* A DNS reply that carries an error code looks like any other reply in the packet list. The tool
   has to show which server sent one, which code, and how many times. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack46.js', 'pack-dnserrors.js']) w.eval(read(f));
  return w;
}
const reply = (no, ipSrc, rc, rcn) => ({ no, len: 80, m: { ipv: 4, ipSrc, ipDst: '10.0.0.5', dns: { id: 1, qr: 1, rc, rcn, qtype: 'A' } } });
const query = (no, ipSrc) => ({ no, len: 70, m: { ipv: 4, ipSrc, ipDst: '8.8.8.8', dns: { id: 1, qr: 0, rc: 0, rcn: 'No error', qtype: 'A' } } });

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'dnserr')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'DNS servers answering with errors');
  const src = read('pack-dnserrors.js');
  for (const ar of ['خوادم DNS التي ترد بأخطاء', 'رمز الرد', 'ردود DNS']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('an error reply is a row per server and code; a NOERROR reply is not', () => {
  const w = load();
  const T = w.TabSharkPack46;
  const P = [
    query(1, '10.0.0.5'),
    reply(2, '8.8.8.8', 0, 'No error'),
    reply(3, '8.8.8.8', 3, 'No such name'),
    reply(4, '8.8.8.8', 3, 'No such name'),
    reply(5, '1.1.1.1', 2, 'Server failure')
  ];
  const r = T.dnserr(P);
  assert.equal(r.rows.length, 2, 'two server/code pairs');
  assert.equal(JSON.stringify(r.rows[0].c), JSON.stringify(['8.8.8.8', 'No such name', 2]));
  assert.equal(JSON.stringify(r.rows[1].c), JSON.stringify(['1.1.1.1', 'Server failure', 1]));
  const sum = JSON.parse(JSON.stringify(r.sum));
  assert.equal(sum.filter((s) => s[0] === 'Error replies')[0][1], 3);
  assert.equal(sum.filter((s) => s[0] === 'DNS replies')[0][1], 4);
  assert.equal(sum.filter((s) => s[0] === 'Servers answering with an error')[0][1], 2);
  assert.equal(r.rows[0].idx, 2, 'the row points at the first packet of that pair');
});

test('queries are never counted as replies', () => {
  const w = load();
  const T = w.TabSharkPack46;
  const r = T.dnserr([query(1, '10.0.0.5'), query(2, '10.0.0.6')]);
  assert.equal(r.rows.length, 0);
  assert.ok(/No DNS reply/.test(r.emptyNote));
});

test('a capture where every reply is clean says so', () => {
  const w = load();
  const T = w.TabSharkPack46;
  const r = T.dnserr([reply(1, '8.8.8.8', 0, 'No error'), reply(2, '8.8.8.8', 0, 'No error')]);
  assert.equal(r.rows.length, 0);
  const sum = JSON.parse(JSON.stringify(r.sum));
  assert.equal(sum.filter((s) => s[0] === 'DNS replies')[0][1], 2);
  assert.equal(sum.filter((s) => s[0] === 'Share of replies')[0][1], '0%');
});
