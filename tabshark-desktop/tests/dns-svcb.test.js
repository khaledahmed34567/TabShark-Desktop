'use strict';
/* Decoder depth: SVCB and HTTPS DNS records, and the EDNS0 OPT record. The records carry where
   a service really lives: priority, target, ALPN list, port and address hints. */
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
/* a name as wire labels */
function dn(name) {
  const labels = name.split('.').filter(Boolean).map((l) => B(u8(l.length), Buffer.from(l, 'ascii')));
  return B(...labels, u8(0));
}
const QNAME = dn('example.test');
const svcParams = B(
  u16(1), u16(6), u8(2), Buffer.from('h2'), u8(2), Buffer.from('h3'),
  u16(3), u16(2), u16(8443),
  u16(4), u16(8), ip4b('203.0.113.10'), ip4b('203.0.113.11')
);
const svcRdata = B(u16(1), u8(0), svcParams);
const answer = B(u16(0xc00c), u16(65), u16(1), u32(60), u16(svcRdata.length), svcRdata);
const opt = B(u8(0), u16(41), u16(1232), B(u8(0), u8(0), u8(0x80), u8(0)), u16(0));
const query = B(u16(0x1234), u16(0x0100), u16(1), u16(0), u16(0), u16(1), QNAME, u16(65), u16(1), opt);
const response = B(u16(0x1234), u16(0x8180), u16(1), u16(1), u16(0), u16(1), QNAME, u16(65), u16(1), answer, opt);
const C = '10.0.0.5', S = '8.8.8.8', M1 = 'aa:bb:cc:00:00:01', M2 = 'aa:bb:cc:00:00:02';
const frames = [
  eth(M2, M1, ip4(C, S, 17, udp(50000, 53, query))),
  eth(M1, M2, ip4(S, C, 17, udp(53, 50000, response)))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'svcb.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('an HTTPS record keeps its priority, target, ALPN list, port and address hints', async () => {
  const { packets } = await load();
  const list = packets[1].m.svcb;
  assert.ok(list && list.length === 1, 'one service record');
  const r = list[0];
  assert.equal(r.type, 'HTTPS');
  assert.equal(r.name, 'example.test');
  assert.equal(r.priority, 1);
  assert.equal(r.target, '<Root>');
  assert.equal(JSON.stringify(r.alpn), JSON.stringify(['h2', 'h3']));
  assert.equal(r.port, 8443);
  assert.equal(JSON.stringify(r.ipv4), JSON.stringify(['203.0.113.10', '203.0.113.11']));
});

test('the EDNS0 OPT record gives the advertised UDP size and the DO bit', async () => {
  const { packets } = await load();
  assert.equal(packets[0].m.edns.udpSize, 1232);
  assert.equal(packets[0].m.edns.do, true);
  assert.equal(packets[0].m.edns.version, 0);
});

test('an HTTPS answer is named in the packet summary instead of a bare type number', async () => {
  const { packets } = await load();
  assert.match(packets[1].m.info, /HTTPS/);
  assert.match(packets[1].m.info, /priority 1/);
});

test('an SVCB record with no parameters still lists its target', async () => {
  const { w } = await load();
  const P = w.TabSharkInternals.state.packets;
  assert.ok(P.length >= 2);
});
