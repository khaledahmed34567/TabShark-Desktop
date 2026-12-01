'use strict';
/* Decoder depth: IPv4 options. Record route, timestamps in both flag modes, a loose source
   route, a router alert, NOP padding and an option with a broken length. */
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
/* an IPv4 header whose options must already be padded to a multiple of four bytes */
function ip4(src, dst, proto, opts, payload) {
  const ihl = 20 + opts.length;
  const hdr = B(u8(0x40 | (ihl / 4)), u8(0), u16(ihl + payload.length), u16(1), u16(0x4000), u8(64), u8(proto), u16(0), ip4b(src), ip4b(dst), opts);
  hdr.writeUInt16BE(csum(hdr), 10);
  return B(hdr, payload);
}
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x0800), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const UDP = B(u16(5000), u16(443), u16(12), u16(0), Buffer.alloc(4, 0x41));
const M1 = 'aa:bb:cc:00:00:01', M2 = 'aa:bb:cc:00:00:02';
/* record route: type 7, length 15, pointer 12, three addresses */
const rr = B(u8(7), u8(15), u8(12), ip4b('10.0.0.1'), ip4b('10.0.0.2'), ip4b('10.0.0.3'), u8(0));
/* timestamp, flag 0: two timestamps */
const ts0 = B(u8(68), u8(12), u8(13), u8(0), u32(1000), u32(2000));
/* timestamp, flag 1: one address and its timestamp */
const ts1 = B(u8(68), u8(12), u8(5), u8(1), ip4b('10.0.0.9'), u32(3000));
/* loose source route with two addresses */
const lsrr = B(u8(131), u8(11), u8(8), ip4b('192.0.2.1'), ip4b('192.0.2.2'), u8(0));
/* router alert, value 0 */
const ra = B(u8(148), u8(4), u16(0));
/* NOP, NOP, end of list, then padding */
const nops = B(u8(1), u8(1), u8(0), u8(0));
/* an option that claims to be 40 bytes long inside a 4 byte space */
const bad = B(u8(99), u8(40), u8(0), u8(0));

const frames = [
  eth(M2, M1, ip4('10.0.0.5', '10.0.0.9', 17, rr, UDP)),
  eth(M2, M1, ip4('10.0.0.5', '10.0.0.9', 17, ts0, UDP)),
  eth(M2, M1, ip4('10.0.0.5', '10.0.0.9', 17, ts1, UDP)),
  eth(M2, M1, ip4('10.0.0.5', '10.0.0.9', 17, lsrr, UDP)),
  eth(M2, M1, ip4('10.0.0.5', '224.0.0.22', 17, ra, UDP)),
  eth(M2, M1, ip4('10.0.0.5', '10.0.0.9', 17, nops, UDP)),
  eth(M2, M1, ip4('10.0.0.5', '10.0.0.9', 17, bad, UDP))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ip4opts.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a record route lists the routers the packet went through', async () => {
  const { packets } = await load();
  const o = packets[0].m.ip4opts[0];
  assert.equal(o.type, 7);
  assert.equal(o.name, 'Record Route');
  assert.equal(JSON.stringify(o.addrs), JSON.stringify(['10.0.0.1', '10.0.0.2', '10.0.0.3']));
  assert.equal(o.pointer, 12);
  assert.match(packets[0].m.info, /IPv4 options: Record Route/);
});

test('timestamps are read in both modes', async () => {
  const { packets } = await load();
  const t0 = packets[1].m.ip4opts[0];
  assert.equal(t0.type, 68);
  assert.equal(t0.flag, 0);
  assert.equal(t0.entries.length, 2);
  assert.equal(t0.entries[0].ts, 1000);
  const t1 = packets[2].m.ip4opts[0];
  assert.equal(t1.flag, 1);
  assert.equal(t1.entries[0].addr, '10.0.0.9');
  assert.equal(t1.entries[0].ts, 3000);
});

test('a source route is decoded and flagged, because it tells routers where to send the packet', async () => {
  const { packets } = await load();
  const o = packets[3].m.ip4opts[0];
  assert.equal(o.type, 131);
  assert.equal(o.name, 'Loose Source Route');
  assert.equal(JSON.stringify(o.addrs), JSON.stringify(['192.0.2.1', '192.0.2.2']));
  assert.equal(packets[3].m.warn, true);
  assert.equal(packets[3].m.warnKind, 'source route');
});

test('a router alert shows its value', async () => {
  const { packets } = await load();
  const o = packets[4].m.ip4opts[0];
  assert.equal(o.type, 148);
  assert.equal(o.value, 0);
});

test('NOP padding and the end of list are read without inventing options', async () => {
  const { packets } = await load();
  const list = packets[5].m.ip4opts;
  assert.equal(list.length, 3, 'two NOPs and the end of list');
  assert.equal(list[0].type, 1);
  assert.equal(list[2].type, 0);
});

test('an option with a broken length is reported, not guessed at', async () => {
  const { packets } = await load();
  const o = packets[6].m.ip4opts[0];
  assert.equal(o.type, 99);
  assert.equal(o.bad, true);
  assert.equal(packets[6].m.warn, undefined, 'a bad length is not a source route');
});
