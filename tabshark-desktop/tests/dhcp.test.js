'use strict';
/* Decoder depth: the DHCP parameter request list and client identifier are decoded by name. */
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
const udp = (sp, dp, payload) => B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload);
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x0800), payload);
const opt = (code, val) => B(u8(code), u8(val.length), val);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700001700 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const CL = 'aa:bb:cc:00:00:05', BCAST = 'ff:ff:ff:ff:ff:ff';
const options = B(opt(53, Buffer.from([1])), opt(55, Buffer.from([1, 3, 6, 15])), opt(61, Buffer.from([1].concat(Array.from(macB(CL))))), u8(255));
const body = B(u8(1), u8(1), u8(6), u8(0), u32(0x1234), u16(0), u16(0x8000), ip4b('0.0.0.0'), ip4b('0.0.0.0'), ip4b('0.0.0.0'), ip4b('0.0.0.0'), macB(CL), Buffer.alloc(10), Buffer.alloc(192), u32(0x63825363), options);
const frames = [eth(BCAST, CL, ip4('0.0.0.0', '255.255.255.255', 17, udp(68, 67, body)))];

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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'dhcp.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('the parameter request list is decoded into option names', async () => {
  const { packets } = await load();
  const h = packets[0].m.dhcp;
  assert.equal(JSON.stringify(h.requested_options), JSON.stringify(['Subnet Mask', 'Router', 'Domain Name Server', 'Domain Name']));
});

test('the client identifier is shown as the hardware address it carries', async () => {
  const { packets } = await load();
  assert.equal(packets[0].m.dhcp.clientId, 'Ethernet aa:bb:cc:00:00:05');
});
