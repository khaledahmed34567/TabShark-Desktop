'use strict';
/* Decoder depth: SNMP varbind object identifiers and the default-community warning. */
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
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700001800 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const tlv = (tag, val) => B(u8(tag), val.length < 128 ? u8(val.length) : B(u8(0x81), u8(val.length)), val);
const int = (n) => { const b = []; let v = n; do { b.unshift(v & 255); v >>= 8; } while (v); if (b[0] & 0x80) b.unshift(0); return tlv(0x02, Buffer.from(b)); };
const oid = (str) => { const parts = str.split('.').map(Number); const out = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i++) { let v = parts[i]; const stack = [v & 0x7f]; v >>= 7; while (v) { stack.unshift((v & 0x7f) | 0x80); v >>= 7; } out.push(...stack); }
  return tlv(0x06, Buffer.from(out)); };
const str = (s) => tlv(0x04, Buffer.from(s, 'ascii'));
const varbind = (o, v) => tlv(0x30, B(oid(o), v));
const req = tlv(0x30, B(int(1), str('public'), tlv(0xa0, B(int(7), int(0), int(0), tlv(0x30, B(varbind('1.3.6.1.2.1.1.3.0', tlv(0x43, Buffer.from([0, 0, 0, 0]))), varbind('1.3.6.1.2.1.1.5.0', str(''))))))));
const frames = [eth('aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:0a', ip4('10.0.0.10', '10.0.0.1', 17, udp(40000, 161, req)))];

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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'snmp.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('the varbind object identifiers are decoded', async () => {
  const { packets } = await load();
  const s = packets[0].m.snmp;
  assert.equal(s.community, 'public');
  assert.equal(s.pdu, 'GetRequest');
  assert.equal(JSON.stringify(s.oids), JSON.stringify(['1.3.6.1.2.1.1.3.0', '1.3.6.1.2.1.1.5.0']));
});

test('a default community string is flagged on the packet', async () => {
  const { packets } = await load();
  assert.equal(packets[0].m.warn, true);
  assert.equal(packets[0].m.warnKind, 'default SNMP community');
  assert.match(packets[0].m.info, /2 bindings/);
});
