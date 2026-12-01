'use strict';
/* Decoder depth: ICMP redirects. The gateway, the redirect kind, the quoted packet and the warning. */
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
function redirect(gw, code, orig) {
  const p = B(u8(5), u8(code), u16(0), ip4b(gw), orig);
  p.writeUInt16BE(csum(p), 2);
  return p;
}
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x0800), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}

const HOST = '10.0.0.5', ROUTER = '192.168.1.1', GW = '192.168.1.2', DNS = '8.8.8.8';
const quoted = ip4(HOST, DNS, 17, udp(51515, 53, Buffer.from([0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]))).slice(0, 28);
const frames = [
  eth('aa:bb:cc:00:00:05', 'aa:bb:cc:00:00:01', ip4(ROUTER, HOST, 1, redirect(GW, 1, quoted))),
  eth('aa:bb:cc:00:00:05', 'aa:bb:cc:00:00:01', ip4(ROUTER, HOST, 1, redirect(GW, 0, quoted)))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'redirect.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('the gateway and the redirect kind are decoded', async () => {
  const { packets } = await load();
  const i = packets[0].m.icmp;
  assert.equal(i.type, 5);
  assert.equal(i.gw, GW);
  assert.equal(i.rtype, 'Redirect for host');
  assert.equal(packets[1].m.icmp.rtype, 'Redirect for network');
});

test('the quoted packet gives the destination the redirect is about', async () => {
  const { packets } = await load();
  const o = packets[0].m.icmp.orig;
  assert.equal(o.src, HOST);
  assert.equal(o.dst, DNS);
  assert.equal(o.sp, 51515);
  assert.equal(o.dp, 53);
});

test('a redirect is flagged as a warning on the packet', async () => {
  const { packets } = await load();
  assert.equal(packets[0].m.warn, true);
  assert.equal(packets[0].m.warnKind, 'ICMP redirect');
  assert.match(packets[0].m.info, /Redirect to 192\.168\.1\.2/);
  assert.match(packets[0].m.info, /8\.8\.8\.8:53/);
});
