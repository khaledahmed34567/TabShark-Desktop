'use strict';
/* Decoder depth: ICMPv6 errors read back to the IPv6 packet that caused them.
   Destination unreachable, packet too big with its MTU, hop limit exceeded, and a quoted
   packet that is cut short. Frames are built byte by byte. */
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
function icmp6(src, dst, type, code, rest) {
  const msg = B(u8(type), u8(code), u16(0), rest);
  const pseudo = B(src, dst, u32(msg.length), Buffer.from([0, 0, 0, 58]));
  return B(u8(type), u8(code), u16(csum(B(pseudo, msg))), rest);
}
function ipv6pkt(src, dst, nh, payload) { return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), src, dst, payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x86dd), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const HOST = ip6b('2001:db8::10'), SRV = ip6b('2001:db8::20'), RTR = ip6b('fe80::1'), DST = ip6b('2001:db8:ffff::1');
const MH = 'aa:bb:cc:00:00:10', MR = 'aa:bb:cc:00:00:01';
const udpTo = (sp, dp) => B(u16(sp), u16(dp), u16(8 + 4), u16(0), Buffer.alloc(4, 0x41));
const tcpTo = (sp, dp, flags) => B(u16(sp), u16(dp), u32(0), u32(0), u8(0x50), u8(flags), u16(1024), u16(0), u16(0));
/* the quoted packets: a UDP datagram and a TCP SYN */
const quotedUdp = ipv6pkt(HOST, DST, 17, udpTo(52344, 443));
const quotedTcp = ipv6pkt(HOST, DST, 6, tcpTo(40000, 443, 0x02));

const frames = [
  /* 1 destination unreachable, code 4 port unreachable, quoting the UDP datagram */
  eth(MH, MR, ipv6pkt(RTR, HOST, 58, icmp6(RTR, HOST, 1, 4, B(u32(0), quotedUdp)))),
  /* 2 packet too big with MTU 1280, quoting the TCP SYN */
  eth(MH, MR, ipv6pkt(RTR, HOST, 58, icmp6(RTR, HOST, 2, 0, B(u32(1280), quotedTcp)))),
  /* 3 hop limit exceeded in transit, quoting the UDP datagram again */
  eth(MH, MR, ipv6pkt(RTR, HOST, 58, icmp6(RTR, HOST, 3, 0, B(u32(0), quotedUdp)))),
  /* 4 an error whose quoted packet is cut to 20 bytes: nothing to read back */
  eth(MH, MR, ipv6pkt(RTR, HOST, 58, icmp6(RTR, HOST, 1, 3, B(u32(0), quotedUdp.subarray(0, 20)))))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'icmp6-errors.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a port unreachable is read back to the UDP flow that failed', async () => {
  const { packets } = await load();
  const p = packets[0], e = p.m.icmp6;
  assert.equal(e.type, 1);
  assert.equal(e.reason, 'port unreachable');
  assert.ok(e.orig, 'the quoted packet is decoded');
  assert.equal(e.orig.src, '2001:db8::10');
  assert.equal(e.orig.dst, '2001:db8:ffff::1');
  assert.equal(e.orig.proto, 17);
  assert.equal(e.orig.sp, 52344);
  assert.equal(e.orig.dp, 443);
  assert.equal(p.m.error, true);
  assert.match(p.m.info, /2001:db8::10:52344 -> 2001:db8:ffff::1:443/);
});

test('packet too big keeps its MTU and the TCP flow it quoted', async () => {
  const { packets } = await load();
  const e = packets[1].m.icmp6;
  assert.equal(e.type, 2);
  assert.equal(e.mtu, 1280);
  assert.equal(e.reason, 'packet too big');
  assert.match(packets[1].m.info, /packet too big, MTU 1280/);
  assert.equal(e.orig.proto, 6);
  assert.equal(e.orig.sp, 40000);
  assert.equal(e.orig.dp, 443);
  assert.equal(e.orig.flags, 0x02, 'the TCP flags of the quoted packet are kept');
});

test('hop limit exceeded is named and read back', async () => {
  const { packets } = await load();
  const e = packets[2].m.icmp6;
  assert.equal(e.type, 3);
  assert.equal(e.reason, 'hop limit exceeded in transit');
  assert.equal(e.orig.dp, 443);
});

test('an error whose quoted packet is cut short keeps the reason and claims no flow', async () => {
  const { packets } = await load();
  const p = packets[3], e = p.m.icmp6;
  assert.equal(e.reason, 'address unreachable');
  assert.equal(e.orig, null, 'no flow is invented from 20 bytes');
  assert.equal(p.m.error, true);
});

test('a neighbour solicitation is still not an error', async () => {
  const { packets } = await load();
  assert.notEqual(packets[0].m.icmp6.type, 135);
  const nd = packets.map((p) => p.m.icmp6 && p.m.icmp6.type);
  assert.ok(!nd.includes(135), 'nothing in this capture is a solicitation');
});
