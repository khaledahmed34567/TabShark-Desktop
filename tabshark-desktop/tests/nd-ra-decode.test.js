'use strict';
/* Decoder depth: IPv6 neighbour discovery. Neighbour solicitation and advertisement,
   router advertisement and solicitation, the link-layer option inside them, and an
   option that is cut short. Frames are built byte by byte. */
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
function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}
/* ICMPv6 checksums cover a pseudo header: both addresses, the length, and next header 58. */
function icmp6(src, dst, type, code, body) {
  const msg = B(u8(type), u8(code), u16(0), body);
  const pseudo = B(src, dst, u32(msg.length), Buffer.from([0, 0, 0, 58]));
  return B(u8(type), u8(code), u16(csum(B(pseudo, msg))), body);
}
function ipv6pkt(src, dst, nh, payload) {
  return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), src, dst, payload);
}
function eth(dst, src, type, payload) { return B(macB(dst), macB(src), u16(type), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const llOpt = (type, mac) => B(u8(type), u8(1), macB(mac));
const ROUTER = ip6b('fe80::1'), HOST = ip6b('fe80::2'), HOST3 = ip6b('fe80::3');
const MC_ALL = ip6b('ff02::1'), MC_SOL = ip6b('ff02::1:ff00:2');
const MAC_R = 'aa:bb:cc:00:00:01', MAC_H = 'aa:bb:cc:00:00:02', MAC_H3 = 'aa:bb:cc:00:00:03';

/* 135 neighbour solicitation: target address, then the sender's link-layer address as an option */
const ns = eth('33:33:ff:00:00:02', MAC_H, 0x86dd, ipv6pkt(HOST, MC_SOL, 58,
  icmp6(HOST, MC_SOL, 135, 0, B(u32(0), HOST3, llOpt(1, MAC_H)))));
/* 136 neighbour advertisement: Router, Solicited and Override set, target link-layer option */
const na = eth(MAC_H, MAC_R, 0x86dd, ipv6pkt(ROUTER, HOST, 58,
  icmp6(ROUTER, HOST, 136, 0, B(u32(0xe0000000), HOST3, llOpt(2, MAC_H3)))));
/* 134 router advertisement: hop limit, flags, lifetimes, then the router's link-layer address */
const ra = eth('33:33:00:00:00:01', MAC_R, 0x86dd, ipv6pkt(ROUTER, MC_ALL, 58,
  icmp6(ROUTER, MC_ALL, 134, 0, B(u8(64), u8(0x80), u16(1800), u32(30000), u32(1000), llOpt(1, MAC_R)))));
/* 135 with no option at all: nothing to read, and nothing to guess */
const nsBare = eth('33:33:ff:00:00:02', MAC_H, 0x86dd, ipv6pkt(HOST, MC_SOL, 58,
  icmp6(HOST, MC_SOL, 135, 0, B(u32(0), HOST3))));
/* 135 whose option header claims 8 bytes but only 4 follow: cut short, must not throw */
const nsCut = eth('33:33:ff:00:00:02', MAC_H, 0x86dd, ipv6pkt(HOST, MC_SOL, 58,
  icmp6(HOST, MC_SOL, 135, 0, B(u32(0), HOST3, u8(1), u8(1), u16(0)))));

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
  const buf = pcap([ns, na, ra, nsBare, nsCut]);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'nd-ra.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a neighbour solicitation gives the target it asks about and the sender MAC', async () => {
  const { packets } = await load();
  const p = packets[0];
  assert.equal(p.m.ipv, 6);
  assert.ok(p.m.protos.includes('icmpv6'));
  const n = p.m.icmp6;
  assert.equal(n.type, 135);
  assert.equal(n.name, 'Neighbor Solicitation');
  assert.equal(n.target, 'fe80::3');
  assert.equal(n.mac, MAC_H);
  assert.match(p.m.info, /Neighbor Solicitation for fe80::3 at aa:bb:cc:00:00:02/);
});

test('a neighbour advertisement gives the flags and the target MAC', async () => {
  const { packets } = await load();
  const n = packets[1].m.icmp6;
  assert.equal(n.type, 136);
  assert.equal(n.flags, 7, 'router, solicited and override are all set');
  assert.equal(n.target, 'fe80::3');
  assert.equal(n.mac, MAC_H3, 'the target link-layer option is the answer');
  assert.match(packets[1].m.info, /Neighbor Advertisement fe80::3 at aa:bb:cc:00:00:03/);
});

test('a router advertisement gives hop limit, lifetime and the router MAC', async () => {
  const { packets } = await load();
  const n = packets[2].m.icmp6;
  assert.equal(n.type, 134);
  assert.ok(n.router, 'router block decoded');
  assert.equal(n.router.hop, 64);
  assert.equal(n.router.lifetime, 1800);
  assert.equal(n.router.managed, 1);
  assert.equal(n.router.mac, MAC_R);
  assert.match(packets[2].m.info, /Router Advertisement hop limit=64, lifetime=1800s/);
});

test('a solicitation with no option leaves the MAC empty rather than guessing', async () => {
  const { packets } = await load();
  assert.equal(packets[3].m.icmp6.mac, '');
  assert.equal(packets[3].m.icmp6.target, 'fe80::3');
});

test('an option cut short is not read past the end of the frame', async () => {
  const { packets } = await load();
  assert.equal(packets[4].m.icmp6.mac, '', 'a half option yields no MAC');
  assert.equal(packets[4].m.icmp6.type, 135);
  assert.ok(packets[4].m.ipSrc, 'the rest of the packet still decoded');
});
