'use strict';
/* Decoder depth: DHCPv6. Message type and transaction id, DUIDs, identity associations
   with nested addresses and lifetimes, DNS servers, the option request list, a status
   code, a relay wrapper, and an option cut short. Frames are built byte by byte. */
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
const u24 = (n) => Buffer.from([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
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
function udp6(src, dst, sp, dp, payload) {
  const body = B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload);
  const pseudo = B(src, dst, u32(body.length), Buffer.from([0, 0, 0, 17]));
  return B(u16(sp), u16(dp), u16(8 + payload.length), u16(csum(B(pseudo, body))), payload);
}
function ipv6pkt(src, dst, payload) { return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(17), u8(64), src, dst, payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x86dd), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const opt6 = (code, value) => B(u16(code), u16(value.length), value);
const duidLL = (mac) => B(u16(3), u16(1), macB(mac));
const XID = 0x2f3a1b;

/* Solicit: client DUID, an identity association with no address yet, and the option request list */
const solicit = B(u8(1), u24(XID),
  opt6(1, duidLL('aa:bb:cc:00:00:02')),
  opt6(3, B(u32(0x00000001), u32(0), u32(0))),
  opt6(6, B(u16(23), u16(24))),
  opt6(8, u16(0)));
/* Advertise: server DUID, an identity association holding an address with its lifetimes, DNS servers */
const advertise = B(u8(2), u24(XID),
  opt6(2, duidLL('aa:bb:cc:00:00:01')),
  opt6(1, duidLL('aa:bb:cc:00:00:02')),
  opt6(3, B(u32(0x00000001), u32(1800), u32(2880),
    opt6(5, B(ip6b('2001:db8::100'), u32(3600), u32(7200))))),
  opt6(23, B(ip6b('2001:4860:4860::8888'), ip6b('2001:4860:4860::8844'))),
  opt6(24, B(Buffer.from([4]), Buffer.from('corp'), Buffer.from([3]), Buffer.from('net'), Buffer.from([0]))));
/* Reply carrying a status code instead of an address */
const reply = B(u8(7), u24(XID),
  opt6(2, duidLL('aa:bb:cc:00:00:01')),
  opt6(3, B(u32(0x00000001), u32(0), u32(0), opt6(13, B(u16(2), Buffer.from('no addresses'))))));
/* Relay-forward: hop count, link address, peer address, then the wrapped options */
const relay = B(u8(12), u8(0), ip6b('2001:db8:1::1'), ip6b('fe80::2'), opt6(18, Buffer.from('gi0/1')));
/* An option whose length runs past the end of the message: cut short, must not throw */
const cut = B(u8(1), u24(XID), opt6(1, duidLL('aa:bb:cc:00:00:02')), B(u16(23), u16(64), Buffer.alloc(4)));

const CLI = ip6b('fe80::2'), SRV = ip6b('ff02::1:2');
const frames = [
  eth('33:33:00:01:00:02', 'aa:bb:cc:00:00:02', ipv6pkt(CLI, SRV, udp6(CLI, SRV, 546, 547, solicit))),
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:01', ipv6pkt(ip6b('fe80::1'), CLI, udp6(ip6b('fe80::1'), CLI, 547, 546, advertise))),
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:01', ipv6pkt(ip6b('fe80::1'), CLI, udp6(ip6b('fe80::1'), CLI, 547, 546, reply))),
  eth('aa:bb:cc:00:00:09', 'aa:bb:cc:00:00:01', ipv6pkt(ip6b('2001:db8:1::9'), SRV, udp6(ip6b('2001:db8:1::9'), SRV, 547, 547, relay))),
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:00:00:01', ipv6pkt(ip6b('fe80::1'), CLI, udp6(ip6b('fe80::1'), CLI, 547, 546, cut)))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'dhcp6.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a solicit gives its message type, transaction id, client DUID and what it asked for', async () => {
  const { packets } = await load();
  const d6 = packets[0].m.dhcp6;
  assert.ok(d6, 'DHCPv6 decoded');
  assert.equal(d6.type, 1);
  assert.equal(d6.name, 'Solicit');
  assert.equal(d6.xid, XID);
  assert.match(d6.clientId, /^DUID-LL Ethernet aa:bb:cc:00:00:02$/);
  assert.equal(JSON.stringify(d6.oro), JSON.stringify([23, 24]), 'the option request list is kept');
  assert.equal(d6.iaid, 1);
  assert.ok(packets[0].m.protos.includes('dhcp6'));
  assert.match(packets[0].m.info, /DHCPv6 Solicit/);
});

test('an advertise carries the address with both lifetimes, and the DNS servers', async () => {
  const { packets } = await load();
  const d6 = packets[1].m.dhcp6;
  assert.equal(d6.name, 'Advertise');
  assert.match(d6.serverId, /^DUID-LL Ethernet aa:bb:cc:00:00:01$/);
  assert.equal(d6.addrs.length, 1);
  assert.equal(d6.addrs[0].addr, '2001:db8::100');
  assert.equal(d6.addrs[0].preferred, 3600);
  assert.equal(d6.addrs[0].valid, 7200);
  assert.equal(d6.t1, 1800);
  assert.equal(d6.t2, 2880);
  assert.equal(JSON.stringify(d6.dns), JSON.stringify(['2001:4860:4860::8888', '2001:4860:4860::8844']));
  assert.equal(JSON.stringify(d6.domain), JSON.stringify(['corp.net']));
  assert.match(packets[1].m.info, /2001:db8::100/);
});

test('a reply with a status code says why there is no address', async () => {
  const { packets } = await load();
  const d6 = packets[2].m.dhcp6;
  assert.equal(d6.name, 'Reply');
  assert.equal(d6.status, 'NoAddrsAvail');
  assert.equal(d6.addrs.length, 0);
  assert.match(packets[2].m.info, /NoAddrsAvail/);
});

test('a relay-forward is read as a relay, not as a message type 12 with options at once', async () => {
  const { packets } = await load();
  const d6 = packets[3].m.dhcp6;
  assert.equal(d6.type, 12);
  assert.equal(d6.name, 'Relay-forward');
  assert.equal(d6.addrs.length, 0);
});

test('an option that runs past the end is cut short instead of reading past the frame', async () => {
  const { packets } = await load();
  const d6 = packets[4].m.dhcp6;
  assert.ok(d6, 'the message still decodes');
  assert.match(d6.clientId, /DUID-LL/, 'the good option before it is kept');
  assert.equal(d6.dns.length, 0, 'the truncated DNS option contributes nothing');
});
