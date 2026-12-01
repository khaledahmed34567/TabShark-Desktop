'use strict';
/* Decoder depth: DHCP/BOOTP over UDP 67/68, and 802.1Q / 802.1ad VLAN tags (including QinQ).
   Frames are built byte by byte here so the real parser is what is being tested. */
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
const zeros = (n) => Buffer.alloc(n);

function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}

/* BOOTP/DHCP body. opts is a list of [code, Buffer] in wire order. */
function bootp(o) {
  const fixed = B(
    u8(o.op || 1), u8(1), u8(6), u8(0),
    u32(o.xid || 0x3903f326), u16(0), u16(o.flags || 0x8000),
    ip(o.ciaddr || '0.0.0.0'), ip(o.yiaddr || '0.0.0.0'), ip(o.siaddr || '0.0.0.0'), ip(o.giaddr || '0.0.0.0'),
    macB(o.mac || 'aa:bb:cc:dd:ee:01'), zeros(10),
    zeros(64), zeros(128)
  );
  const cookie = o.badCookie ? u32(0x63825364) : u32(0x63825363);
  const parts = (o.opts || []).map(([code, val]) => B(u8(code), u8(val.length), val));
  return B(fixed, cookie, ...parts, u8(255));
}

function udp(sp, dp, payload) {
  const len = 8 + payload.length;
  return B(u16(sp), u16(dp), u16(len), u16(0), payload);
}

function ipv4(src, dst, proto, payload, opts) {
  opts = opts || {};
  const hdr = B(Buffer.from([0x45, 0]), u16(20 + payload.length), u16(opts.id || 1), u16(opts.frag || 0), u8(64), u8(proto), u16(0), ip(src), ip(dst));
  const withCsum = B(hdr.subarray(0, 10), u16(csum(hdr)), hdr.subarray(12));
  return B(withCsum, payload);
}

/* tags: [{tpid, pcp, vid}] outermost first */
function eth(dstMac, srcMac, tags, etherType, payload) {
  const tagBytes = tags.map((t) => B(u16(t.tpid || 0x8100), u16(((t.pcp || 0) << 13) | (t.vid & 0xfff))));
  return B(macB(dstMac), macB(srcMac), ...tagBytes, u16(etherType), payload);
}

function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  const recs = frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f));
  return B(hdr, ...recs);
}

const DHCP_CLIENT = 'aa:bb:cc:dd:ee:01';
const disc = bootp({ op: 1, xid: 0x1111, mac: DHCP_CLIENT, opts: [[53, u8(1)], [12, Buffer.from('laptop-1')], [61, B(u8(1), macB(DHCP_CLIENT))]] });
const offer = bootp({ op: 2, xid: 0x1111, yiaddr: '192.168.1.50', siaddr: '192.168.1.1', mac: DHCP_CLIENT, opts: [[53, u8(2)], [54, ip('192.168.1.1')], [51, u32(86400)], [1, ip('255.255.255.0')], [3, ip('192.168.1.1')], [6, ip('192.168.1.1')]] });
const request = bootp({ op: 1, xid: 0x1111, mac: DHCP_CLIENT, opts: [[53, u8(3)], [50, ip('192.168.1.50')], [54, ip('192.168.1.1')]] });
const ack = bootp({ op: 2, xid: 0x1111, yiaddr: '192.168.1.50', mac: DHCP_CLIENT, opts: [[53, u8(5)], [54, ip('192.168.1.1')], [51, u32(86400)], [15, Buffer.from('home.lan')]] });

const _trunc = bootp({ op: 1, xid: 0x2222, mac: DHCP_CLIENT, opts: [[53, u8(1)]] });
const truncOpt = B(_trunc.subarray(0, _trunc.length - 1), u8(12), u8(40), Buffer.from('short'));

const frames = [
  eth('ff:ff:ff:ff:ff:ff', DHCP_CLIENT, [], 0x0800, ipv4('0.0.0.0', '255.255.255.255', 17, udp(68, 67, disc))),
  eth(DHCP_CLIENT, 'aa:bb:cc:00:00:01', [], 0x0800, ipv4('192.168.1.1', '192.168.1.50', 17, udp(67, 68, offer))),
  eth('ff:ff:ff:ff:ff:ff', DHCP_CLIENT, [], 0x0800, ipv4('0.0.0.0', '255.255.255.255', 17, udp(68, 67, request))),
  eth(DHCP_CLIENT, 'aa:bb:cc:00:00:01', [], 0x0800, ipv4('192.168.1.1', '192.168.1.50', 17, udp(67, 68, ack))),
  /* near miss: DHCP ports but the magic cookie is wrong - must stay a plain UDP payload */
  eth('ff:ff:ff:ff:ff:ff', DHCP_CLIENT, [], 0x0800, ipv4('0.0.0.0', '255.255.255.255', 17, udp(68, 67, bootp({ op: 1, badCookie: true, mac: DHCP_CLIENT, opts: [[53, u8(1)]] })))),
  /* near miss: an option that claims more bytes than the packet holds (replaces the end marker) */
  eth('ff:ff:ff:ff:ff:ff', DHCP_CLIENT, [], 0x0800, ipv4('0.0.0.0', '255.255.255.255', 17, udp(68, 67, truncOpt))),
  /* one 802.1Q tag, priority 5, VLAN 100 */
  eth('aa:bb:cc:00:00:02', 'aa:bb:cc:dd:ee:02', [{ tpid: 0x8100, pcp: 5, vid: 100 }], 0x0800, ipv4('10.0.100.5', '10.0.100.9', 1, Buffer.from([8, 0, 0, 0, 0, 1, 0, 1]))),
  /* QinQ: provider tag 200 outside customer tag 100 */
  eth('aa:bb:cc:00:00:03', 'aa:bb:cc:dd:ee:03', [{ tpid: 0x88a8, pcp: 2, vid: 200 }, { tpid: 0x8100, pcp: 0, vid: 100 }], 0x0800, ipv4('10.0.100.5', '10.0.100.9', 1, Buffer.from([8, 0, 0, 0, 0, 1, 0, 2]))),
  /* near miss: a tag header cut off mid-way */
  B(macB('aa:bb:cc:00:00:04'), macB('aa:bb:cc:dd:ee:04'), u16(0x8100), Buffer.from([0x00]))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'dhcp-vlan.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('DHCP discover, offer, request and ack decode with the fields a lease needs', async () => {
  const { packets } = await load();
  const dh = packets.filter((p) => p.m && p.m.dhcp);
  assert.equal(dh.length, 5, 'four DHCP messages plus the option-truncated near miss');
  const names = dh.map((p) => p.m.dhcp.name);
  assert.equal(JSON.stringify(names), JSON.stringify(['Discover', 'Offer', 'Request', 'ACK', 'Discover']));
  assert.equal(dh[1].m.dhcp.yiaddr, '192.168.1.50');
  assert.equal(dh[1].m.dhcp.server, '192.168.1.1');
  assert.equal(dh[1].m.dhcp.lease, 86400);
  assert.equal(dh[3].m.dhcp.domain, 'home.lan');
  assert.equal(dh[0].m.dhcp.hostname, 'laptop-1');
  assert.equal(dh[0].m.dhcp.chaddr, DHCP_CLIENT);
  assert.match(dh[1].m.info, /DHCP Offer/);
  assert.ok(dh[1].m.protos.includes('dhcp'));
});

test('a wrong magic cookie and a truncated option are near misses, not crashes', async () => {
  const { packets } = await load();
  const bad = packets[4];
  assert.equal(bad.m.dhcp, undefined, 'bad magic cookie is not treated as DHCP');
  const trunc = packets[5];
  assert.equal(trunc.m.dhcp.name, 'Discover');
  assert.ok(trunc.m.dhcp, 'truncated option still decodes the message');
});

test('802.1Q and 802.1ad tags are read, QinQ keeps both IDs, a cut tag is a malformed frame', async () => {
  const { packets } = await load();
  const vlan = packets[6];
  assert.equal(vlan.m.vlan, 100);
  assert.equal(JSON.stringify(vlan.m.vlanStack), JSON.stringify([100]));
  assert.equal(vlan.m.vlans[0].pcp, 5);
  const qinq = packets[7];
  assert.equal(JSON.stringify(qinq.m.vlanStack), JSON.stringify([200, 100]), 'outer provider tag then inner customer tag');
  assert.equal(qinq.m.vlan, 100, 'the inner tag is the VLAN the host is in');
  assert.equal(qinq.m.vlans[0].tpid, 0x88a8);
  const cut = packets[8];
  assert.equal(cut.m.vlans, undefined);
  assert.equal(cut.m.error, true, 'a tag cut off mid-way is flagged, not decoded');
});
