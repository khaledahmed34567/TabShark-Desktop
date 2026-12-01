'use strict';
/* Decoder depth: QUIC headers. An Initial, an Initial with a token, a Handshake, a Retry, a
   short header, and a UDP packet on 443 that is not QUIC at all. */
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
function udp(sp, dp, payload) { return B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x0800), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const C = '10.0.0.5', S = '93.184.216.34', M1 = 'aa:bb:cc:00:00:01', M2 = 'aa:bb:cc:00:00:02';
const DCID = Buffer.from('8394c8f03e515708', 'hex');
const SCID = Buffer.from('1122334455667788', 'hex');
const v2 = (n) => u16(0x4000 | n);
const initial = B(u8(0xc0), u32(1), u8(8), DCID, u8(8), SCID, u8(0), v2(64), u8(0), Buffer.alloc(30, 0xaa));
const initialTok = B(u8(0xc0), u32(1), u8(8), DCID, u8(0), u8(4), Buffer.from('deadbeef', 'hex'), v2(20), u8(0), Buffer.alloc(10, 0xbb));
const handshake = B(u8(0xe0), u32(1), u8(8), DCID, u8(8), SCID, v2(40), u8(0), Buffer.alloc(20, 0xcc));
const retry = B(u8(0xf0), u32(1), u8(8), DCID, u8(8), SCID, Buffer.alloc(16, 0xdd));
const shortHdr = B(u8(0x41), DCID, Buffer.alloc(12, 0xee));
const notQuic = B(u8(0x00), u8(0x11), u8(0x22), u8(0x33), u8(0x44), u8(0x55), u8(0x66), u8(0x77));

const frames = [
  eth(M2, M1, ip4(C, S, 17, udp(51000, 443, initial))),
  eth(M2, M1, ip4(C, S, 17, udp(51000, 443, initialTok))),
  eth(M1, M2, ip4(S, C, 17, udp(443, 51000, handshake))),
  eth(M1, M2, ip4(S, C, 17, udp(443, 51000, retry))),
  eth(M2, M1, ip4(C, S, 17, udp(51000, 443, shortHdr))),
  eth(M2, M1, ip4(C, S, 17, udp(51000, 443, notQuic)))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'quic.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('an Initial keeps its version, connection IDs and packet number length', async () => {
  const { packets } = await load();
  const q = packets[0].m.quic;
  assert.equal(q.long, true);
  assert.equal(q.version, 1);
  assert.equal(q.versionName, 'QUIC v1');
  assert.equal(q.type, 'Initial');
  assert.equal(q.dcid, '8394c8f03e515708');
  assert.equal(q.scid, '1122334455667788');
  assert.equal(q.tokenLen, 0);
  assert.equal(q.pnLen, 1);
  assert.equal(packets[0].m.proto, 'QUIC');
  assert.match(packets[0].m.info, /QUIC Initial, QUIC v1/);
});

test('an Initial with a token records the token length', async () => {
  const { packets } = await load();
  const q = packets[1].m.quic;
  assert.equal(q.type, 'Initial');
  assert.equal(q.tokenLen, 4);
  assert.equal(q.scidLen, 0);
});

test('a Handshake and a Retry are told apart from an Initial', async () => {
  const { packets } = await load();
  assert.equal(packets[2].m.quic.type, 'Handshake');
  assert.equal(packets[3].m.quic.type, 'Retry');
  assert.equal(packets[2].m.quic.dcid, '8394c8f03e515708');
});

test('a short header keeps its spin bit, key phase and packet number length', async () => {
  const { packets } = await load();
  const q = packets[4].m.quic;
  assert.equal(q.long, false);
  assert.equal(q.spin, 0);
  assert.equal(q.keyPhase, 0);
  assert.equal(q.pnLen, 2);
  assert.match(packets[4].m.info, /short header/);
});

test('a UDP packet on 443 that is not QUIC stays plain data', async () => {
  const { packets } = await load();
  assert.equal(packets[5].m.quic, undefined);
  assert.notEqual(packets[5].m.proto, 'QUIC');
});
