'use strict';
/* Comparing two captures: each file is decoded on its own, summarised, and the difference listed.
   The open capture must not be touched, so the tool never calls loadBuffer. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack56.js', 'pack-compare-captures.js']) w.eval(read(f));
  return w;
}

/* a minimal pcap: one UDP packet per pair from src to dst on port 53 */
function pcap(pairs) {
  const B = (...xs) => Buffer.concat(xs.map((x) => (Buffer.isBuffer(x) ? x : Buffer.from(x))));
  const u8 = (n) => Buffer.from([n & 255]), u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
  const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const ip = (s) => Buffer.from(s.split('.').map(Number));
  function sum(buf) { let s = 0; for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1]; while (s >> 16) s = (s & 0xffff) + (s >> 16); return (~s) & 0xffff; }
  const frames = pairs.map(([src, dst], i) => {
    const ps = B(ip(src), ip(dst), u8(0), u8(17), u16(12));
    const udp = B(u16(1000 + i), u16(53), u16(12), u16(sum(B(ps, Buffer.alloc(12, 0x41)))), Buffer.alloc(4, 0x41));
    const total = 20 + udp.length;
    const h = B(Buffer.from([0x45, 0]), u16(total), u16(0x1234), u16(0), u8(64), u8(17), u16(0), ip(src), ip(dst));
    const iph = B(h.slice(0, 10), u16(sum(h)), h.slice(12));
    const eth = B(Buffer.from([2, 0, 0, 0, 0, 0x20]), Buffer.from([2, 0, 0, 0, 0, 0x10]), u16(0x0800), B(iph, udp));
    return { eth, t: 1700030000 + i };
  });
  const head = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(head, ...frames.map((f) => B(u32(f.t), u32(0), u32(f.eth.length), u32(f.eth.length), f.eth)));
}
const bufOf = (pairs) => { const b = pcap(pairs); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'comparecaps')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Compare two captures');
  const src = read('pack-compare-captures.js');
  for (const ar of ['قارن التقاطين', 'ما تغيّر', 'ظهر جهاز']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('readCapture and dissect are exposed and the open capture is untouched', () => {
  const w = load();
  const App = w.TabSharkInternals;
  assert.equal(typeof App.readCapture, 'function', 'readCapture exposed');
  assert.equal(typeof App.dissect, 'function', 'dissect exposed');
  const before = App.state.packets.length;
  const cap = App.readCapture(bufOf([['10.0.0.5', '10.0.0.9'], ['10.0.0.6', '10.0.0.9']]));
  assert.equal(cap.packets.length, 2);
  const s = w.TabSharkPack56.summarize(cap, App.dissect);
  assert.equal(s.packets, 2);
  assert.equal(Object.keys(s.hosts).sort().join(','), '10.0.0.5,10.0.0.6,10.0.0.9');
  assert.equal(Object.keys(s.services).join(','), '10.0.0.9:53');
  assert.equal(App.state.packets.length, before, 'the open capture was not replaced');
});

test('the difference lists what appeared and the counts that moved', () => {
  const w = load();
  const App = w.TabSharkInternals;
  const a = w.TabSharkPack56.summarize(App.readCapture(bufOf([['10.0.0.5', '10.0.0.9']])), App.dissect);
  const b = w.TabSharkPack56.summarize(App.readCapture(bufOf([['10.0.0.5', '10.0.0.9'], ['10.0.0.7', '10.0.0.9']])), App.dissect);
  const rows = w.TabSharkPack56.diff(a, b);
  const kinds = rows.map((r) => r.kind + ':' + r.item);
  assert.ok(kinds.indexOf('Host appeared:10.0.0.7') >= 0, 'the new host is listed');
  assert.ok(kinds.indexOf('Count:Packets') >= 0, 'the packet count moved');
  const html = w.TabSharkPack56.renderDiff(a, b, 'before.pcap', 'after.pcap');
  assert.ok(html.indexOf('10.0.0.7') >= 0);
  assert.ok(html.indexOf('before.pcap') >= 0);
});

test('two identical captures report no difference', () => {
  const w = load();
  const App = w.TabSharkInternals;
  const a = w.TabSharkPack56.summarize(App.readCapture(bufOf([['10.0.0.5', '10.0.0.9']])), App.dissect);
  const b = w.TabSharkPack56.summarize(App.readCapture(bufOf([['10.0.0.5', '10.0.0.9']])), App.dissect);
  assert.equal(w.TabSharkPack56.diff(a, b).length, 0);
});
