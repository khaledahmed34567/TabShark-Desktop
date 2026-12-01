'use strict';
/* Decoder depth: the IPv6 extension chain. Hop-by-hop options with a router alert, a
   routing header with segments left, a first fragment and a later fragment, and an option
   that claims more bytes than the header holds. Frames are built byte by byte. */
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
function ip6b(s) {
  const parts = s.split('::');
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length > 1 ? (parts[1] ? parts[1].split(':') : []) : null;
  const groups = tail === null ? head : head.concat(new Array(8 - head.length - tail.length).fill('0'), tail);
  return Buffer.from(groups.flatMap((g) => { const v = parseInt(g, 16); return [v >> 8, v & 255]; }));
}
function ipv6raw(src, dst, nh, payload) {
  return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), src, dst, payload);
}
function udp(sp, dp, payload) { return B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x86dd), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const A = ip6b('2001:db8::1'), C = ip6b('2001:db8::2'), R = ip6b('2001:db8::9');
const MAC_A = 'aa:bb:cc:00:00:01', MAC_C = 'aa:bb:cc:00:00:02';
const body = Buffer.alloc(8, 0x41);
/* hop-by-hop, 8 bytes: next header 17, length 0, then a router alert and padding */
const hbh = B(u8(17), u8(0), u8(5), u8(2), u16(0), u8(1), u8(0));
/* routing header type 4, one address, segments left 1: (2 + 1) * 8 = 24 bytes */
const rh = B(u8(17), u8(2), u8(4), u8(1), u32(0), R);
/* fragment header, offset 0 and more fragments set */
const frag0 = B(u8(17), u8(0), u16(0x0001), u32(0x11223344));
/* fragment header at 1480 bytes: 185 eight-byte units, last fragment */
const fragN = B(u8(17), u8(0), u16((185 << 3)), u32(0x11223344));
/* a hop-by-hop option that claims 8 bytes when only 2 remain */
const cutOpt = B(u8(17), u8(0), u8(1), u8(8), u8(0), u8(0));

const frames = [
  eth(MAC_C, MAC_A, ipv6raw(A, C, 0, B(hbh, udp(5000, 53, body)))),
  eth(MAC_C, MAC_A, ipv6raw(A, C, 43, B(rh, udp(5001, 53, body)))),
  eth(MAC_C, MAC_A, ipv6raw(A, C, 44, B(frag0, udp(5002, 53, body)))),
  eth(MAC_C, MAC_A, ipv6raw(A, C, 44, B(fragN, Buffer.alloc(24, 0x42)))),
  eth(MAC_C, MAC_A, ipv6raw(A, C, 0, B(cutOpt, udp(5003, 53, body))))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ipv6-ext.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a hop-by-hop router alert is read and the UDP behind it still decodes', async () => {
  const { packets } = await load();
  const p = packets[0];
  assert.equal(p.m.ipv, 6);
  assert.equal(p.m.ext.length, 1);
  assert.equal(p.m.ext[0].type, 0);
  assert.equal(p.m.ext[0].name, 'Hop-by-Hop');
  assert.equal(p.m.ext[0].alert, 0, 'router alert 0 is multicast listener');
  assert.equal(p.m.proto, 'UDP', 'the chain is followed to the transport header');
  assert.equal(p.m.dp, 53);
});

test('a routing header gives its segments left and the address it carries', async () => {
  const { packets } = await load();
  const e = packets[1].m.ext[0];
  assert.equal(e.type, 43);
  assert.equal(e.name, 'Routing');
  assert.equal(e.segments, 1);
  assert.equal(e.routes, 1);
  assert.equal(packets[1].m.proto, 'UDP');
});

test('a first fragment is followed through to the transport header', async () => {
  const { packets } = await load();
  const e = packets[2].m.ext[0];
  assert.equal(e.type, 44);
  assert.equal(e.frag.offset, 0);
  assert.equal(e.frag.more, 1);
  assert.equal(packets[2].m.proto, 'UDP', 'offset zero means the transport header is here');
});

test('a later fragment says where it belongs and does not pretend to be a transport header', async () => {
  const { packets } = await load();
  const p = packets[3];
  assert.ok(p.m.frag, 'the fragment is recorded');
  assert.equal(p.m.frag.offset, 1480);
  assert.equal(p.m.frag.more, 0);
  assert.match(p.m.info, /Fragmented IPv6 protocol \(off=1480\)/);
  assert.notEqual(p.m.proto, 'UDP');
});

test('an option claiming more bytes than the header holds is cut short', async () => {
  const { packets } = await load();
  const p = packets[4];
  assert.equal(p.m.ext.length, 1, 'the header itself is still decoded');
  assert.equal(p.m.ext[0].alert, null, 'no router alert is invented');
  assert.equal(p.m.ipSrc, '2001:db8::1', 'the packet survives a broken option');
});
