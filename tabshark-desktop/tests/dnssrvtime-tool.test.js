'use strict';
/* A resolver that answers slowly is invisible in the packet list: the query and the answer are two
   ordinary packets. The tool pairs them and ranks the servers by how long they took. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack50.js', 'pack-dns-server-time.js']) w.eval(read(f));
  return w;
}
const q = (no, t, src, dst, id) => ({ no, rel_t: t, len: 70, m: { ipv: 4, ipSrc: src, ipDst: dst, dnsNames: ['a.example'],
  dns: { id, qr: 0, rc: 0, rcn: 'No error', qtype: 'A' } } });
const r = (no, t, src, dst, id) => ({ no, rel_t: t, len: 90, m: { ipv: 4, ipSrc: src, ipDst: dst, dnsNames: ['a.example'],
  dns: { id, qr: 1, rc: 0, rcn: 'No error', qtype: 'A' } } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'dnssrvtime')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'DNS servers ranked by answer time');
  const src = read('pack-dns-server-time.js');
  for (const ar of ['خوادم DNS مرتبة حسب زمن الإجابة', 'المتوسط (م.ث)', 'الخادم الأبطأ']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('each server gets the average of its own answers, slowest first', () => {
  const w = load();
  const out = w.TabSharkPack50.dnssrvtime([
    q(1, 0.000, '10.0.0.5', '8.8.8.8', 1), r(2, 0.012, '8.8.8.8', '10.0.0.5', 1),
    q(3, 0.100, '10.0.0.5', '8.8.8.8', 2), r(4, 0.120, '8.8.8.8', '10.0.0.5', 2),
    q(5, 0.200, '10.0.0.5', '1.1.1.1', 3), r(6, 0.245, '1.1.1.1', '10.0.0.5', 3)]);
  assert.equal(out.rows.length, 2);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['1.1.1.1', 1, '45.0', '45.0', 0]));
  assert.equal(JSON.stringify(out.rows[1].c), JSON.stringify(['8.8.8.8', 2, '16.0', '20.0', 0]));
  assert.equal(out.sum[3][1], '1.1.1.1', 'the slowest server is named in the summary');
});

test('a query with no answer is counted against the server it asked', () => {
  const w = load();
  const out = w.TabSharkPack50.dnssrvtime([
    q(1, 0.000, '10.0.0.5', '8.8.8.8', 1), r(2, 0.010, '8.8.8.8', '10.0.0.5', 1),
    q(3, 0.100, '10.0.0.5', '9.9.9.9', 2)]);
  const bySrv = {};
  out.rows.forEach((x) => { bySrv[x.c[0]] = x.c; });
  assert.equal(bySrv['9.9.9.9'][4], 1);
  assert.equal(bySrv['9.9.9.9'][1], 0, 'no answered lookup, so no average');
  assert.equal(out.sum[2][1], 1);
});
