'use strict';
/* Decoder depth: the original packet inside an ICMP error, and SNMP v2c / v3 over UDP 161.
   Frames are built byte by byte so the real parser is tested. */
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
const ip = (s) => Buffer.from(s.split('.').map(Number));
const macB = (s) => Buffer.from(s.split(':').map((h) => parseInt(h, 16)));

function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}
function ipv4(src, dst, proto, payload) {
  const hdr = B(Buffer.from([0x45, 0]), u16(20 + payload.length), u16(1), u16(0), u8(64), u8(proto), u16(0), ip(src), ip(dst));
  return B(hdr.subarray(0, 10), u16(csum(hdr)), hdr.subarray(12), payload);
}
function udp(sp, dp, payload) { return B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload); }
function eth(dst, src, type, payload) { return B(macB(dst), macB(src), u16(type), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  const recs = frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f));
  return B(hdr, ...recs);
}
function failedUdp(src, dst, sp, dp) { return ipv4(src, dst, 17, udp(sp, dp, Buffer.alloc(8, 0x41))); }
function icmpErr(type, code, rest, orig) {
  const body = B(u8(type), u8(code), u16(0), rest, orig);
  return B(u8(type), u8(code), u16(csum(body)), rest, orig);
}
function berLen(n) { return n < 128 ? u8(n) : B(u8(0x81), u8(n)); }
function tlv(tag, value) { return B(u8(tag), berLen(value.length), value); }
const snmpV2 = tlv(0x30, B(
  tlv(0x02, u8(1)),
  tlv(0x04, Buffer.from('public')),
  tlv(0xa0, B(tlv(0x02, u32(0x2b2b2b2b)), tlv(0x02, u8(0)), tlv(0x02, u8(0)), tlv(0x30, Buffer.alloc(0))))
));
const snmpV3 = tlv(0x30, B(
  tlv(0x02, u8(3)),
  tlv(0x30, B(tlv(0x04, Buffer.from('80004fb805')), tlv(0x04, Buffer.alloc(0)), tlv(0x04, Buffer.alloc(0))))
));
const garbage = B(u8(0x99), u8(0x01), u8(0x00), u8(0x00), u8(0x00), u8(0x00), u8(0x00), u8(0x00), u8(0x00), u8(0x00));

const frames = [
  eth('aa:bb:cc:00:00:05', 'aa:bb:cc:00:00:01', 0x0800, ipv4('192.168.1.1', '10.0.0.5', 1,
    icmpErr(3, 3, Buffer.alloc(4, 0), failedUdp('10.0.0.5', '8.8.8.8', 52344, 53)))),
  eth('aa:bb:cc:00:00:05', 'aa:bb:cc:00:00:01', 0x0800, ipv4('192.168.1.1', '10.0.0.5', 1,
    /* type 3 code 4: two unused bytes, then the next-hop MTU, then the original packet */
    icmpErr(3, 4, B(u16(0), u16(1400)), failedUdp('10.0.0.5', '1.1.1.1', 40000, 443)))),
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:03', 0x0800, ipv4('10.0.0.9', '10.0.0.2', 17, udp(40100, 161, snmpV2))),
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:03', 0x0800, ipv4('10.0.0.9', '10.0.0.2', 17, udp(40101, 161, snmpV3))),
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:03', 0x0800, ipv4('10.0.0.9', '10.0.0.2', 17, udp(40102, 161, garbage)))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'icmp-snmp.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('an ICMP port unreachable is read back to the DNS query that failed', async () => {
  const { packets } = await load();
  const p = packets[0];
  assert.ok(p.m.icmp, 'ICMP metadata present');
  assert.equal(p.m.icmp.type, 3);
  assert.equal(p.m.icmp.code, 3);
  const o = p.m.icmp.orig;
  assert.ok(o, 'the original packet is decoded');
  assert.equal(o.src, '10.0.0.5');
  assert.equal(o.dst, '8.8.8.8');
  assert.equal(o.proto, 17);
  assert.equal(o.sp, 52344);
  assert.equal(o.dp, 53);
  assert.match(p.m.info, /10\.0\.0\.5:52344 -> 8\.8\.8\.8:53/);
});

test('fragmentation needed keeps its own name and the original flow', async () => {
  const { packets } = await load();
  const o = packets[1].m.icmp.orig;
  assert.equal(packets[1].m.icmp.code, 4);
  assert.equal(o.dp, 443);
  assert.equal(o.dst, '1.1.1.1');
});

test('SNMP v2c gives the version, the community string and the PDU type', async () => {
  const { packets } = await load();
  const s = packets[2].m.snmp;
  assert.ok(s, 'SNMP decoded');
  assert.equal(s.verName, 'v2c');
  assert.equal(s.community, 'public');
  assert.equal(s.pdu, 'GetRequest');
  assert.equal(s.reqid, 0x2b2b2b2b);
  assert.ok(packets[2].m.protos.includes('snmp'));
  assert.match(packets[2].m.info, /SNMP v2c GetRequest/);
});

test('SNMP v3 is recognised but has no readable community', async () => {
  const { packets } = await load();
  const s = packets[3].m.snmp;
  assert.ok(s, 'v3 decoded');
  assert.equal(s.verName, 'v3');
  assert.equal(s.community, '');
  assert.equal(s.pdu, 'v3 message');
});

test('a payload on port 161 that is not BER stays plain data', async () => {
  const { packets } = await load();
  assert.equal(packets[4].m.snmp, undefined);
  assert.equal(packets[4].m.proto, 'UDP');
});
