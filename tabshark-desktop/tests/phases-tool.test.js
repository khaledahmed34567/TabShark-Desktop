'use strict';
/* Three waits on one connection: the TCP handshake, the TLS handshake, and the wait for the answer. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack55.js', 'pack-phases.js']) w.eval(read(f));
  return w;
}
const pkt = (no, t, src, sp, dst, dp, flags, len, info) => ({ no, rel_t: t, len: 100, m: { ipSrc: src, sp, ipDst: dst, dp,
  info: info || '', tcp: { flags, len: len || 0 } } });
const SYN = 0x02, ACK = 0x10, PSH = 0x08;
const C = '10.0.0.5', S = '93.184.216.34';

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'phases')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Where the time went before the first byte');
  const src = read('pack-phases.js');
  for (const ar of ['أين ذهب الوقت قبل وصول أول بايت', 'المصافحة (م.ث)', 'انتظار الإجابة (م.ث)']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('handshake, TLS and the wait for the answer are measured on the same connection', () => {
  const w = load();
  const out = w.TabSharkPack55.phases([
    pkt(1, 0.000, C, 51000, S, 443, SYN),
    pkt(2, 0.030, S, 443, C, 51000, SYN | ACK),
    pkt(3, 0.031, C, 51000, S, 443, ACK),
    pkt(4, 0.032, C, 51000, S, 443, ACK | PSH, 300, 'Client Hello'),
    pkt(5, 0.090, S, 443, C, 51000, ACK | PSH, 900, 'Server Hello'),
    pkt(6, 0.095, C, 51000, S, 443, ACK | PSH, 200, 'GET / HTTP/1.1'),
    pkt(7, 0.245, S, 443, C, 51000, ACK | PSH, 1500, 'HTTP/1.1 200 OK')]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['93.184.216.34:443', 30, 58, 150]));
  assert.equal(out.sum[0][1], 1);
});

test('a connection with no TLS shows dashes instead of invented numbers', () => {
  const w = load();
  const out = w.TabSharkPack55.phases([
    pkt(1, 1.000, C, 51001, S, 80, SYN),
    pkt(2, 1.010, S, 80, C, 51001, SYN | ACK),
    pkt(3, 1.012, C, 51001, S, 80, ACK | PSH, 120, 'GET / HTTP/1.1'),
    pkt(4, 1.040, S, 80, C, 51001, ACK | PSH, 800, 'HTTP/1.1 200 OK')]);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['93.184.216.34:80', 10, '-', 28]));
});
