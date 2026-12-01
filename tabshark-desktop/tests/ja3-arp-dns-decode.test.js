'use strict';
/* Decoder depth: JA3/JA3S fingerprints from a real Client Hello and Server Hello, ARP
   metadata (including gratuitous ARP), and DNS question names for the tunnel check.
   Every frame is built byte by byte here, so the real parser is what is tested. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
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
const u24 = (n) => Buffer.from([(n >> 16) & 255, (n >> 8) & 255, n & 255]);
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
function tcp(sp, dp, payload) {
  return B(u16(sp), u16(dp), u32(1000), u32(1), u8(0x50), u8(0x18), u16(64240), u16(0), u16(0), payload);
}
function udp(sp, dp, payload) {
  return B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload);
}
function eth(dst, src, type, payload) {
  return B(macB(dst), macB(src), u16(type), payload);
}
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  const recs = frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f));
  return B(hdr, ...recs);
}

const CIPHERS = [0x1301, 0x1302, 0xc02f];
function clientHello(sni, opts) {
  opts = opts || {};
  const ciphers = opts.ciphers || CIPHERS;
  const cs = B(u16(ciphers.length * 2), ...ciphers.map(u16));
  const exts = [];
  if (!opts.noExt) {
    const name = Buffer.from(sni);
    exts.push(B(u16(0), u16(name.length + 5), u16(name.length + 3), u8(0), u16(name.length), name));
    exts.push(B(u16(10), u16(6), u16(4), u16(29), u16(23)));
    exts.push(B(u16(11), u16(2), u8(1), u8(0)));
    const p1 = Buffer.from('h2'), p2 = Buffer.from('http/1.1');
    const list = B(u8(p1.length), p1, u8(p2.length), p2);
    exts.push(B(u16(16), u16(list.length + 2), u16(list.length), list));
    exts.push(B(u16(43), u16(5), u8(4), u16(0x0304), u16(0x0303)));
  }
  const extBlock = B(u16(exts.reduce((a, e) => a + e.length, 0)), ...exts);
  const body = B(u16(0x0303), Buffer.alloc(32, 7), u8(0), cs, u8(1), u8(0), extBlock);
  const hs = B(u8(1), u24(body.length), body);
  return B(u8(22), u16(0x0301), u16(hs.length), hs);
}
function serverHello(cipher) {
  const exts = [B(u16(43), u16(2), u16(0x0304))];
  const extBlock = B(u16(exts.reduce((a, e) => a + e.length, 0)), ...exts);
  const body = B(u16(0x0303), Buffer.alloc(32, 9), u8(0), u16(cipher), u8(0), extBlock);
  const hs = B(u8(2), u24(body.length), body);
  return B(u8(22), u16(0x0303), u16(hs.length), hs);
}
function arp(op, sha, spa, tha, tpa) {
  return B(u16(1), u16(0x0800), u8(6), u8(4), u16(op), macB(sha), ip(spa), macB(tha), ip(tpa));
}
function dnsQuery(name, type) {
  const labels = name.split('.').map((l) => B(u8(l.length), Buffer.from(l)));
  const q = B(...labels, u8(0), u16(type || 1), u16(1));
  return B(u16(0x1234), u16(0x0100), u16(1), u16(0), u16(0), u16(0), q);
}

const CLIENT = '10.0.0.5', CLIENT2 = '10.0.0.6', CLIENT3 = '10.0.0.7';
const WEB = '93.184.216.34', WEB2 = '93.184.216.35';
const LONG_NAME = 'k3j9x2m8q1z7w4t6v5b3n0p9s2d8f1g4.t.example.org';

const frames = [
  eth(WEB_MAC(), 'aa:bb:cc:00:00:05', 0x0800, ipv4(CLIENT, WEB, 6, tcp(51000, 443, clientHello('example.com')))),
  eth(WEB_MAC(), 'aa:bb:cc:00:00:06', 0x0800, ipv4(CLIENT2, WEB2, 6, tcp(51001, 443, clientHello('cdn.example.net')))),
  eth('aa:bb:cc:00:00:05', WEB_MAC(), 0x0800, ipv4(WEB, CLIENT, 6, tcp(443, 51000, serverHello(0x1301)))),
  /* near miss: a Client Hello with no extensions at all - still a Client Hello */
  eth(WEB_MAC(), 'aa:bb:cc:00:00:07', 0x0800, ipv4(CLIENT3, WEB, 6, tcp(51002, 443, clientHello('bare.example', { noExt: true })))),
  eth('ff:ff:ff:ff:ff:ff', 'aa:bb:cc:dd:ee:0a', 0x0806, arp(1, 'aa:bb:cc:dd:ee:0a', '192.168.1.10', '00:00:00:00:00:00', '192.168.1.50')),
  eth('aa:bb:cc:dd:ee:0a', 'aa:bb:cc:dd:ee:0b', 0x0806, arp(2, 'aa:bb:cc:dd:ee:0b', '192.168.1.50', 'aa:bb:cc:dd:ee:0a', '192.168.1.10')),
  /* the same address answered by a second MAC */
  eth('aa:bb:cc:dd:ee:0a', 'aa:bb:cc:dd:ee:0c', 0x0806, arp(2, 'aa:bb:cc:dd:ee:0c', '192.168.1.50', 'aa:bb:cc:dd:ee:0a', '192.168.1.10')),
  /* gratuitous announcement of the same address */
  eth('ff:ff:ff:ff:ff:ff', 'aa:bb:cc:dd:ee:0c', 0x0806, arp(2, 'aa:bb:cc:dd:ee:0c', '192.168.1.50', 'ff:ff:ff:ff:ff:ff', '192.168.1.50')),
  eth('aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:05', 0x0800, ipv4(CLIENT, '192.168.1.1', 17, udp(40000, 53, dnsQuery('www.example.com', 1)))),
  eth('aa:bb:cc:00:00:01', 'aa:bb:cc:00:00:05', 0x0800, ipv4(CLIENT, '192.168.1.1', 17, udp(40001, 53, dnsQuery(LONG_NAME, 16))))
];
function WEB_MAC() { return 'aa:bb:cc:00:00:99'; }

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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ja3-arp-dns.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

test('a Client Hello yields the JA3 string and its MD5, read from the real bytes', async () => {
  const { packets } = await load();
  const p = packets[0];
  assert.ok(p.m.ja3, 'JA3 present');
  const raw = '771,4865-4866-49199,0-10-11-16-43,29-23,0';
  assert.equal(p.m.ja3.raw, raw);
  assert.equal(p.m.ja3.hash, md5(raw));
  assert.equal(p.m.ja3.sni, 'example.com');
  assert.equal(p.m.ja3.alpn, 'h2,http/1.1');
  assert.equal(p.m.ja3.ver, 771);
  assert.equal(p.m.ja3.ciphers, 3);
  assert.equal(p.m.ja3.exts, 5);
  assert.ok(p.m.protos.includes('tls'));
});

test('a Server Hello yields JA3S from version, chosen cipher and extensions', async () => {
  const { packets } = await load();
  const s = packets[2].m.ja3s;
  assert.ok(s, 'JA3S present');
  assert.equal(s.raw, '771,4865,43');
  assert.equal(s.hash, md5('771,4865,43'));
  assert.equal(packets[2].m.ja3, undefined, 'the server side is not a client fingerprint');
});

test('a Client Hello without extensions still fingerprints instead of failing', async () => {
  const { packets } = await load();
  const bare = packets[3];
  assert.ok(bare.m.ja3, 'no crash, still a Client Hello');
  assert.equal(bare.m.ja3.exts, 0);
  assert.equal(bare.m.ja3.raw, '771,4865-4866-49199,,,');
  assert.equal(bare.m.ja3.sni, '');
});

test('ARP keeps sender and target addresses, and flags a gratuitous announcement', async () => {
  const { packets } = await load();
  const req = packets[4].m.arp;
  assert.equal(req.op, 1);
  assert.equal(req.spa, '192.168.1.10');
  assert.equal(req.tpa, '192.168.1.50');
  assert.equal(req.grat, false);
  const reply = packets[5].m.arp;
  assert.equal(reply.op, 2);
  assert.equal(reply.sha, 'aa:bb:cc:dd:ee:0b');
  const grat = packets[7].m.arp;
  assert.equal(grat.spa, '192.168.1.50');
  assert.equal(grat.tpa, '192.168.1.50');
  assert.equal(grat.grat, true);
  assert.match(packets[7].m.info, /Gratuitous/);
  assert.ok(packets[4].m.protos.includes('arp'));
});

test('DNS questions carry the name and type the tunnel check needs', async () => {
  const { packets } = await load();
  assert.equal(packets[8].m.dnsNames[0], 'www.example.com');
  assert.equal(packets[8].m.dns.qtype, 'A');
  assert.equal(packets[9].m.dnsNames[0], LONG_NAME);
  assert.equal(packets[9].m.dns.qtype, 'TXT');
  assert.equal(packets[9].m.dns.qr, 0);
});
