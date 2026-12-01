'use strict';
/* Decoder depth: TLS alert level and description decoded by name. */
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
const tcp = (sp, dp, seq, ack, payload) => B(u16(sp), u16(dp), u32(seq), u32(ack), u8(0x50), u8(0x18), u16(502), u16(0), u16(0), payload);
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x0800), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700001900 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const alert = (lvl, desc) => B(u8(21), u16(0x0303), u16(2), u8(lvl), u8(desc));
const C = '10.0.0.5', S = '93.184.216.34', M1 = 'aa:bb:cc:00:00:05', M2 = 'aa:bb:cc:00:00:99';
const frames = [
  eth(M2, M1, ip4(C, S, 6, tcp(50000, 443, 1000, 1, alert(1, 0)))),
  eth(M1, M2, ip4(S, C, 6, tcp(443, 50000, 1, 1007, alert(2, 40)))),
  eth(M1, M2, ip4(S, C, 6, tcp(443, 50000, 1, 1007, alert(2, 70))))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'alert.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a close_notify warning is named', async () => {
  const { packets } = await load();
  const a = packets[0].m.tlsAlert;
  assert.equal(a.level, 1);
  assert.equal(a.levelName, 'warning');
  assert.equal(a.name, 'close_notify');
});

test('fatal alerts are named and marked as errors', async () => {
  const { packets } = await load();
  assert.equal(packets[1].m.tlsAlert.name, 'handshake_failure');
  assert.equal(packets[1].m.tlsAlert.levelName, 'fatal');
  assert.equal(packets[1].m.error, true);
  assert.equal(packets[2].m.tlsAlert.name, 'protocol_version');
  assert.match(packets[2].m.info, /Alert fatal: protocol_version/);
});
