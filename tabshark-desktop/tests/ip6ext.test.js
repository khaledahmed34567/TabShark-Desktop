'use strict';
/* Decoder depth: an IPv6 type 0 routing header is flagged as a source route. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }

const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const B = (...xs) => Buffer.concat(xs.map((x) => Buffer.isBuffer(x) ? x : Buffer.from(x)));
const u8 = (n) => Buffer.from([n & 255]);
const u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
const macB = (s) => Buffer.from(s.split(':').map((h) => parseInt(h, 16)));
const ip6a = (s) => { const out = []; for (const p of s.split(':')) { if (!p) continue; const w = parseInt(p, 16); out.push((w >> 8) & 255, w & 255); } while (out.length < 16) out.push(0); return Buffer.from(out.slice(0, 16)); };
const ip6 = (src, dst, nh, payload) => B(u32(0x60000000), u16(payload.length), u8(nh), u8(64), ip6a(src), ip6a(dst), payload);
const udp = (sp, dp, payload) => B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload);
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x86dd), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700002000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const hbh = B(u8(43), u8(0), u8(1), u8(4), u8(0), u8(0), u8(0), u8(0));
const rt = B(u8(17), u8(2), u8(0), u8(1), u32(0), ip6a('2001:db8::99'));
const rtSafe = B(u8(17), u8(2), u8(2), u8(0), u32(0), ip6a('2001:db8::99'));
const frames = [
  eth('aa:bb:cc:00:00:99', 'aa:bb:cc:00:00:05', ip6('2001:db8::5', '2001:db8::9', 0, B(hbh, rt, udp(5000, 5000, Buffer.alloc(8, 0x41))))),
  eth('aa:bb:cc:00:00:99', 'aa:bb:cc:00:00:05', ip6('2001:db8::5', '2001:db8::9', 0, B(hbh, rtSafe, udp(5001, 5001, Buffer.alloc(8, 0x42)))))
];

async function load() {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ext.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a type 0 routing header is flagged as a source route', async () => {
  const { packets } = await load();
  assert.equal(packets[0].m.warn, true);
  assert.equal(packets[0].m.warnKind, 'IPv6 source route');
});

test('a type 2 routing header is not flagged, and the chain is recorded', async () => {
  const { packets } = await load();
  assert.ok(!packets[1].m.warn);
  assert.equal(packets[1].m.ext.length, 2);
  assert.equal(packets[1].m.ext[0].name, 'Hop-by-Hop');
  assert.equal(packets[1].m.ext[1].name, 'Routing');
});
