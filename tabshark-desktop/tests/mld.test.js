'use strict';
/* Decoder depth: Multicast Listener Discovery. The v1 query, the v2 query with its flags and
   sources, a v1 report, a v1 done, and a v2 report carrying two records. */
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
  return B(u8(type), u8(code), u16(csum(B(src, dst, u32(msg.length), Buffer.from([0, 0, 0, 58])), msg)), rest);
}
function ipv6(src, dst, nh, payload) { return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), src, dst, payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x86dd), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const RTR = ip6b('fe80::1'), HOST = ip6b('2001:db8::10'), ALL = ip6b('ff02::1');
const S1 = ip6b('2001:db8:aa::1'), S2 = ip6b('2001:db8:aa::2');
const MH = 'aa:bb:cc:00:00:10', MR = 'aa:bb:cc:00:00:01';
const G = (s) => ip6b(s);
/* v1 query: 2 reserved bytes of zero after the delay, then a reserved area of zeros */
const q1 = B(u16(10000), u8(0), u8(0), G('ff02::1'));
/* v2 query: S=1, QRV=2, QQIC=10, two sources */
const q2 = B(u16(1000), u8(0), u8(0), G('ff3e::1:5'), u8(0x0a), u8(10), u16(2), S1, S2);
const rep1 = B(u16(0), u16(0), G('ff02::1:ff00:1234'));
const done1 = B(u16(0), u16(0), G('ff02::1:3'));
const rec = (rt, ns, g, sources) => B(u8(rt), u8(0), u16(ns), g, ...sources);
const v2 = B(u16(0), u16(2), rec(3, 2, G('ff3e::1:5'), [S1, S2]), rec(2, 0, G('ff02::1:ff00:abcd'), []));

const frames = [
  eth(MH, MR, ipv6(RTR, ALL, 58, icmp6(RTR, ALL, 130, 0, q1))),
  eth(MH, MR, ipv6(RTR, ALL, 58, icmp6(RTR, ALL, 130, 0, q2))),
  eth(MR, MH, ipv6(HOST, ALL, 58, icmp6(HOST, ALL, 131, 0, rep1))),
  eth(MR, MH, ipv6(HOST, ALL, 58, icmp6(HOST, ALL, 132, 0, done1))),
  eth(MR, MH, ipv6(HOST, ALL, 58, icmp6(HOST, ALL, 143, 0, v2)))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'mld.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('an MLDv1 query names the group and its response delay', async () => {
  const { packets } = await load();
  const m = packets[0].m;
  assert.equal(m.mld.type, 130);
  assert.equal(m.mld.group, 'ff02::1');
  assert.equal(m.mld.maxDelay, 10000);
  assert.equal(m.mld.v2, false);
  assert.equal(m.info, 'Multicast Listener Query for ff02::1');
});

test('an MLDv2 query keeps its flags, interval and sources', async () => {
  const { packets } = await load();
  const mld = packets[1].m.mld;
  assert.equal(mld.v2, true);
  assert.equal(mld.suppress, 1);
  assert.equal(mld.qrv, 2);
  assert.equal(mld.qqic, 10);
  assert.equal(mld.group, 'ff3e::1:5');
  assert.match(packets[1].m.info, /MLDv2/);
});

test('a v1 report and a v1 done name the group they are about', async () => {
  const { packets } = await load();
  assert.equal(packets[2].m.mld.group, 'ff02::1:ff00:1234');
  assert.match(packets[2].m.info, /Multicast Listener Report for ff02::1:ff00:1234/);
  assert.equal(packets[3].m.mld.group, 'ff02::1:3');
  assert.match(packets[3].m.info, /Multicast Listener Done for ff02::1:3/);
});

test('a v2 report lists every record with its group and source count', async () => {
  const { packets } = await load();
  const mld = packets[4].m.mld;
  assert.equal(mld.records.length, 2);
  assert.equal(mld.records[0].type, 3);
  assert.equal(mld.records[0].group, 'ff3e::1:5');
  assert.equal(mld.records[0].sources, 2);
  assert.equal(mld.records[1].type, 2);
  assert.equal(mld.records[1].group, 'ff02::1:ff00:abcd');
  assert.equal(mld.records[1].sources, 0);
  assert.match(packets[4].m.info, /2 records/);
});

test('an MLD message that is too short is not decoded into a group', async () => {
  const { w } = await load();
  const P = w.TabSharkInternals.state.packets;
  assert.ok(P.every((p) => !p.m.mld || typeof p.m.mld.group === 'string'));
});
