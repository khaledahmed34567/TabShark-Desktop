'use strict';
/* Pack 96: IPv6 address types, DNS answer TTLs, CNAME chains, DNSSEC use and TLS handshake time.
   DNS frames are built byte by byte, over IPv6, so the real decoder fills in what the tools read. */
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
function ip6b(s) {
  const parts = s.split('::');
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length > 1 ? (parts[1] ? parts[1].split(':') : []) : null;
  const groups = tail === null ? head : head.concat(new Array(8 - head.length - tail.length).fill('0'), tail);
  return Buffer.from(groups.flatMap((g) => { const v = parseInt(g, 16); return [v >> 8, v & 255]; }));
}
const name = (n) => n === '' ? u8(0) : B(...n.split('.').map((l) => B(u8(l.length), Buffer.from(l))), u8(0));
const rr = (n, type, ttl, rdata, cls) => B(name(n), u16(type), u16(cls || 1), u32(ttl), u16(rdata.length), rdata);
function dns(id, flags, qn, qt, answers, extra, ar) {
  return B(u16(id), u16(flags), u16(1), u16(answers.length), u16(0), u16(ar || 0), name(qn), u16(qt), u16(1), ...answers, ...(extra || []));
}
const udp = (sp, dp, p) => B(u16(sp), u16(dp), u16(8 + p.length), u16(0), p);
const ipv6 = (src, dst, p) => B(Buffer.from([0x60, 0, 0, 0]), u16(p.length), u8(17), u8(64), ip6b(src), ip6b(dst), p);
const eth = (dst, src, p) => B(macB(dst), macB(src), u16(0x86dd), p);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const MAC_C = '00:11:22:33:44:55', MAC_S = 'aa:bb:cc:00:00:09';
/* client 2001:db8::211:22ff:fe33:4455 is the EUI-64 form of 00:11:22:33:44:55 */
const CL = '2001:db8::211:22ff:fe33:4455', SV = 'fe80::1', CL_PRIV = 'fd00::7c3a:91d2:5b6e:e401';
const q = (id, qn, qt, extra, ar, src, mac) => eth(MAC_S, mac || MAC_C, ipv6(src || CL, SV, udp(40000, 53, dns(id, 0x0100, qn, qt, [], extra, ar))));
const a = (id, flags, qn, qt, ans, extra) => eth(MAC_C, MAC_S, ipv6(SV, CL, udp(53, 40000, dns(id, flags, qn, qt, ans, extra))));
const OPT_DO = rr('', 41, 0x00008000, Buffer.alloc(0), 4096);
const frames = [
  q(1, 'www.example.test', 1, [OPT_DO], 1),
  a(1, 0x81a0, 'www.example.test', 1, [
    rr('www.example.test', 5, 30, name('edge.cdn.example.test')),
    rr('edge.cdn.example.test', 5, 20, name('a1.cdn.example.test')),
    rr('a1.cdn.example.test', 5, 3600, name('b2.cdn.example.test')),
    rr('b2.cdn.example.test', 5, 300, name('c3.cdn.example.test')),
    rr('c3.cdn.example.test', 1, 60, Buffer.from([192, 0, 2, 7]))
  ]),
  q(2, 'loop.example.test', 1, [], 0, CL_PRIV, 'aa:aa:aa:00:00:01'),
  a(2, 0x8180, 'loop.example.test', 1, [rr('loop.example.test', 5, 0, name('l2.example.test')), rr('l2.example.test', 5, 0, name('loop.example.test'))]),
  q(3, 'signed.example.test', 48, []),
  a(3, 0x8180, 'signed.example.test', 48, [rr('signed.example.test', 46, 86400, Buffer.alloc(20))])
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
  for (const f of ['app.js', 'i18n.js', 'pack96.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'p96.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, P: w.TabSharkInternals.state.packets, T: w.TabSharkPack96 };
}

test('IPv6 types: a MAC-built interface ID is flagged, a random one is not, link-local is kept apart', async () => {
  const { P, T } = await load();
  const r = T.v6types(P);
  const by = {}; r.rows.forEach((x) => { by[x.c[0]] = x.c; });
  assert.equal(by[CL][1], 'Global');
  assert.equal(by[CL][2], 'Built from the device MAC (EUI-64)');
  assert.equal(by[CL_PRIV][1], 'Unique local');
  assert.equal(by[CL_PRIV][2], 'Random-looking (privacy or opaque)');
  assert.equal(by['fe80::1'][1], 'Link-local');
  assert.equal(by['fe80::1'][2], 'Low number (set by hand or by DHCPv6)');
  assert.equal(r.sum[2][1], 1);
});

test('DNS TTLs: shortest and longest per name and type, with the notes', async () => {
  const { P, T } = await load();
  const r = T.dnsttl(P);
  const by = {}; r.rows.forEach((x) => { by[x.c[0] + '|' + x.c[1]] = x.c; });
  assert.equal(by['www.example.test|CNAME'][2], 30);
  assert.equal(by['www.example.test|CNAME'][5], 'Under 60 s: re-asked very often');
  assert.equal(by['loop.example.test|CNAME'][5], 'TTL 0: not cached at all');
  assert.equal(by['a1.cdn.example.test|CNAME'][2], 3600);
  assert.equal(by['signed.example.test|RRSIG'][5], 'A day or more: slow to change');
  assert.equal(r.sum[0][1], 3);
});

test('CNAME chains: hop count, the end of the chain, loops and long chains', async () => {
  const { P, T } = await load();
  const r = T.cname(P);
  const by = {}; r.rows.forEach((x) => { by[x.c[0]] = x.c; });
  assert.equal(by['www.example.test'][1], 4);
  assert.equal(by['www.example.test'][2], 'c3.cdn.example.test');
  assert.equal(by['www.example.test'][3], 1);
  assert.equal(by['www.example.test'][5], 'Long chain: each hop is another lookup');
  assert.equal(by['loop.example.test'][5], 'Loop: an alias points back to itself');
  assert.equal(r.sum[1][1], 4);
});

test('DNSSEC: DO bit, AD flag and signature records are counted per server', async () => {
  const { P, T } = await load();
  const r = T.dnssec(P);
  assert.equal(r.rows.length, 1);
  const c = r.rows[0].c;
  assert.equal(c[0], 'fe80::1');
  assert.equal(c[1], 3, 'three questions');
  assert.equal(c[2], 1, 'one carried the DO bit');
  assert.equal(c[3], 3);
  assert.equal(c[4], 1, 'one reply carried the AD flag');
  assert.equal(c[5], 1, 'one reply carried an RRSIG');
});

test('TLS handshake time: Client Hello to Server Hello and to the first data, per connection', async () => {
  const { w } = await load();
  const T = w.TabSharkPack96;
  const mk = (no, t, src, dst, sp, dp, info, sni) => ({ no, rel_t: t, m: { proto: 'TLSv1.3', ipSrc: src, ipDst: dst, sp, dp, tcp: { flags: 24 }, info, sni } });
  const P = [
    mk(1, 1.0, '10.0.0.1', '10.0.0.9', 50000, 443, 'Client Hello (SNI=a.test)', 'a.test'),
    mk(2, 1.25, '10.0.0.9', '10.0.0.1', 443, 50000, 'Server Hello'),
    mk(3, 1.30, '10.0.0.9', '10.0.0.1', 443, 50000, 'Application Data'),
    mk(4, 2.0, '10.0.0.1', '10.0.0.8', 50001, 443, 'Client Hello'),
    mk(5, 3.0, '10.0.0.1', '10.0.0.7', 50002, 443, 'Client Hello'),
    mk(6, 3.9, '10.0.0.7', '10.0.0.1', 443, 50002, 'Server Hello')
  ];
  const r = T.tlstime(P);
  const by = {}; r.rows.forEach((x) => { by[x.c[2] + ':' + x.c[1]] = x.c; });
  assert.equal(by['443:a.test'][3], '250.0 ms');
  assert.equal(by['443:a.test'][4], '300.0 ms');
  assert.equal(by['443:10.0.0.8'][6], 'No Server Hello seen');
  assert.match(by['443:10.0.0.7'][6], /^Slow/);
  assert.equal(r.sum[0][1], 3);
  assert.equal(r.sum[1][1], 2);
});

test('empty captures give empty rows and the note, not an error', async () => {
  const { w } = await load();
  const T = w.TabSharkPack96;
  for (const k of ['v6types', 'dnsttl', 'cname', 'dnssec', 'tlstime']) {
    const r = T[k]([]);
    assert.equal(r.rows.length, 0); assert.ok(r.emptyNote);
  }
});
