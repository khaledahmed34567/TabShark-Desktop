'use strict';
/* Decoder depth: the Router Advertisement options that actually configure an IPv6 host.
   Prefix information with its lifetimes and flags, the MTU, and the DNS servers. Frames are
   built byte by byte so the test owns every field it checks. */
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
function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}
const ROUTER = '2001:db8::1';
const ALL_NODES = 'ff02::1';
const ROUTER_MAC = 'aa:bb:cc:00:00:01';

function icmp6(type, body) {
  const src = ip6b(ROUTER), dst = ip6b(ALL_NODES);
  const head = B(u8(type), u8(0), u16(0), body);
  const pseudo = B(src, dst, u32(head.length), Buffer.from([0, 0, 0, 58]));
  const full = B(u8(type), u8(0), u16(csum(B(pseudo, head))), body);
  return full;
}
function ipv6(src, dst, nh, payload) { return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), ip6b(src), ip6b(dst), payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x86dd), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const optLLAddr = () => B(u8(1), u8(1), macB(ROUTER_MAC));
const optMTU = (mtu) => B(u8(5), u8(1), u16(0), u32(mtu));
const optPrefix = (prefix, plen, valid, pref) => B(u8(3), u8(4), u8(plen), u8(0xc0), u32(valid), u32(pref), u32(0), ip6b(prefix));
const optRDNSS = (lifetime, addrs) => B(u8(25), u8(2 + addrs.length), u16(0), u32(lifetime), ...addrs.map(ip6b));

function raFrame() {
  const body = B(u8(64), u8(0x80), u16(1800), u32(30000), u32(1000),
    optLLAddr(), optMTU(1500), optPrefix('2001:db8:1::', 64, 2592000, 604800), optRDNSS(600, ['2001:db8::53']));
  return eth('33:33:00:00:00:01', ROUTER_MAC, ipv6(ROUTER, ALL_NODES, 58, icmp6(134, body)));
}

async function loaded(lang, frames) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', lang || 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  /* the app loads the Arabic tree dictionary with the shell; without it every row keeps its English */
  for (const f of ['app.js', 'i18n.js', 'pack36b.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ra.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('the router advertisement options are decoded, not skipped', async () => {
  const w = await loaded('en', [raFrame()]);
  const m = w.TabSharkInternals.state.packets[0].m;
  assert.equal(m.proto, 'ICMPv6');
  assert.ok(m.icmp6 && m.icmp6.router, 'the router block is there');
  const r = m.icmp6.router;
  assert.equal(r.hop, 64);
  assert.equal(r.lifetime, 1800);
  assert.equal(r.prefixes.length, 1, 'one prefix option');
  assert.equal(r.prefixes[0].prefix, '2001:db8:1::');
  assert.equal(r.prefixes[0].plen, 64);
  assert.equal(r.prefixes[0].valid, 2592000);
  assert.equal(r.prefixes[0].pref, 604800);
  assert.equal(r.prefixes[0].onlink, 1);
  assert.equal(r.prefixes[0].auto, 1);
  assert.equal(r.mtu, 1500);
  assert.equal(r.dns.length, 1, 'one DNS server');
  assert.equal(r.dns[0].addr, '2001:db8::53');
  assert.equal(r.dns[0].lifetime, 600);
  w.close();
});

test('the tree shows the prefix, its lifetimes, the MTU and the DNS server', async () => {
  const w = await loaded('en', [raFrame()]);
  const all = Array.from(w.document.querySelectorAll('#tree .trow')).map((r) => r.textContent);
  assert.ok(all.some((s) => s.includes('Prefix information')), 'the prefix option is a row');
  assert.ok(all.some((s) => s.includes('Prefix length')), 'the prefix length is a row');
  assert.ok(all.some((s) => s.includes('Valid lifetime')), 'the valid lifetime is a row');
  assert.ok(all.some((s) => s.includes('Preferred lifetime')), 'the preferred lifetime is a row');
  assert.ok(all.some((s) => s.includes('MTU') && s.includes('1500')), 'the MTU is a row');
  assert.ok(all.some((s) => s.includes('Recursive DNS servers')), 'the RDNSS option is a row');
  assert.ok(all.some((s) => s.includes('DNS server') && s.includes('2001:db8::53')), 'the DNS server is a row');
  w.close();
});

test('the packet summary says what the advertisement actually offers', async () => {
  const w = await loaded('en', [raFrame()]);
  const m = w.TabSharkInternals.state.packets[0].m;
  assert.ok(m.info.includes('prefix'), 'the summary names the prefix');
  assert.ok(m.info.includes('2001:db8:1::/64'));
  assert.ok(m.info.includes('MTU 1500'));
  assert.ok(m.info.includes('DNS 2001:db8::53'));
  w.close();
});

test('in Arabic the new rows use the agreed wording', async () => {
  const w = await loaded('ar', [raFrame()]);
  const all = Array.from(w.document.querySelectorAll('#tree .trow')).map((r) => r.textContent);
  assert.ok(all.some((s) => s.includes('معلومات البادئة')), 'the prefix option is Arabic');
  assert.ok(all.some((s) => s.includes('على الوصلة')), 'the on-link flag sentence is Arabic');
  assert.ok(all.some((s) => s.includes('خوادم DNS التكرارية')), 'the RDNSS row is Arabic');
  assert.ok(all.some((s) => s.includes('مدة الصلاحية')), 'the valid lifetime is Arabic');
  w.close();
});

test('the toolkit tool puts each router offer on one line', async () => {
  const w = await loaded('en', [raFrame()]);
  w.eval(read('pack37.js'));
  const P = w.TabSharkInternals.state.packets;
  const out = w.TabSharkPack37.routers(P);
  assert.equal(out.rows.length, 1, 'one prefix, one row');
  const row = out.rows[0].c;
  assert.equal(row[0], '2001:db8::1', 'the router address');
  assert.equal(row[1], '2001:db8:1::/64', 'the prefix it offers');
  assert.equal(row[2], 2592000, 'the valid lifetime');
  assert.equal(row[3], 604800, 'the preferred lifetime');
  assert.equal(row[4], 1500, 'the MTU');
  assert.equal(row[5], '2001:db8::53', 'the DNS server');
  assert.equal(out.sum[0][1], 1, 'one router');
  assert.equal(out.sum[1][1], 1, 'one prefix');
  w.close();
});

test('in Arabic the tool cells carry their unit, and MTU stays a bare number', async () => {
  const w = await loaded('ar', [raFrame()]);
  w.eval(read('pack37.js'));
  const out = w.TabSharkPack37.routers(w.TabSharkInternals.state.packets);
  const row = out.rows[0].c;
  assert.equal(row[2], '2592000 ثانية', 'the valid lifetime carries its unit');
  assert.equal(row[3], '604800 ثانية', 'the preferred lifetime too');
  assert.equal(row[4], 1500, 'MTU stays a number: it is an SI symbol');
  w.close();
});
