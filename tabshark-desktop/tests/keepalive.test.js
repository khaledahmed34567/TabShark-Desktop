'use strict';
/* Decoder depth: keepalives and zero window probes are told apart from retransmissions. */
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
const ip4b = (s) => Buffer.from(s.split('.').map((x) => parseInt(x, 10)));
function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}
function ip4(src, dst, proto, payload) {
  const hdr = B(u8(0x45), u8(0), u16(20 + payload.length), u16(1), u16(0x4000), u8(64), u8(proto), u16(0), ip4b(src), ip4b(dst));
  hdr.writeUInt16BE(csum(hdr), 10);
  return B(hdr, payload);
}
function tcp(sp, dp, seq, ack, flags, win, payload) { return B(u16(sp), u16(dp), u32(seq), u32(ack), u8(0x50), u8(flags), u16(win), u16(0), u16(0), payload); }
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x0800), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f) => B(u32(1700001600 + Math.floor(f.t)), u32(Math.round((f.t % 1) * 1e6)), u32(f.b.length), u32(f.b.length), f.b)));
}

const C = '10.0.0.5', S = '10.0.0.9', M1 = 'aa:bb:cc:00:00:05', M2 = 'aa:bb:cc:00:00:09';
const frames = [
  { t: 0.00, b: eth(M2, M1, ip4(C, S, 6, tcp(50000, 80, 1000, 1, 0x18, 502, Buffer.alloc(100, 0x41)))) },
  { t: 0.05, b: eth(M1, M2, ip4(S, C, 6, tcp(80, 50000, 1, 1100, 0x10, 502, Buffer.alloc(0)))) },
  { t: 60.0, b: eth(M2, M1, ip4(C, S, 6, tcp(50000, 80, 1099, 1100, 0x10, 502, Buffer.alloc(0)))) },
  { t: 240.0, b: eth(M1, M2, ip4(S, C, 6, tcp(80, 50000, 1, 1100, 0x10, 0, Buffer.alloc(0)))) },
  { t: 300.0, b: eth(M2, M1, ip4(C, S, 6, tcp(50000, 80, 1099, 1100, 0x10, 0, Buffer.from([0x41])))) }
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'keep.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a repeat of the last acknowledged byte is a keepalive, not a retransmission', async () => {
  const { packets } = await load();
  assert.equal(packets[2].m.keepalive, true);
  assert.ok(!packets[2].m.retrans, 'a keepalive is not counted as a retransmission');
  assert.match(packets[2].m.info, /^\[TCP Keep-Alive\]/);
});

test('the same shape against a closed window is a zero window probe', async () => {
  const { packets } = await load();
  assert.equal(packets[4].m.zeroWinProbe, true);
  assert.ok(!packets[4].m.retrans);
  assert.match(packets[4].m.info, /^\[TCP ZeroWindowProbe\]/);
});

test('real data is neither', async () => {
  const { packets } = await load();
  assert.ok(!packets[0].m.keepalive && !packets[0].m.zeroWinProbe);
  assert.ok(!packets[1].m.keepalive && !packets[1].m.zeroWinProbe);
});
