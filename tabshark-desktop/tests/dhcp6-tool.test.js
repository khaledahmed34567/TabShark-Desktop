'use strict';
/* DHCPv6 read as an exchange: one line per transaction, with the client, the addresses and the
   DNS servers that arrived across its messages. Frames are built byte by byte. */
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
  const groups = tail === null
    ? head.concat(new Array(Math.max(0, 8 - head.length)).fill('0'))
    : head.concat(new Array(8 - head.length - tail.length).fill('0'), tail);
  return Buffer.from(groups.flatMap((g) => { const v = parseInt(g, 16); return [v >> 8, v & 255]; }));
}
function csum(buf) {
  let s = 0;
  for (let i = 0; i + 1 < buf.length; i += 2) s += (buf[i] << 8) | buf[i + 1];
  if (buf.length % 2) s += buf[buf.length - 1] << 8;
  while (s >> 16) s = (s & 0xffff) + (s >> 16);
  return (~s) & 0xffff;
}
const CLIENT = 'fe80::10', SERVER = 'fe80::1', ALLSRV = 'ff02::1:2';
const MC = '33:33:00:01:00:02', M1 = '02:00:00:00:00:10', M2 = '02:00:00:00:00:01';
const XID = 0x123456;
const DUID_C = B(u16(3), u16(1), macB(M1));
const DUID_S = B(u16(3), u16(1), macB(M2));

const opt = (code, val) => B(u16(code), u16(val.length), val);
const iaAddr = (addr, pref, valid) => opt(5, B(ip6b(addr), u32(pref), u32(valid)));
const iaNa = (sub) => opt(3, B(u32(1), u32(3600), u32(5400), sub));

function dhcp6(type, opts) { return B(u8(type), u32(XID).subarray(1), opts); }
function udp6(src, dst, sp, dp, payload) {
  const head = B(u16(sp), u16(dp), u16(8 + payload.length), u16(0), payload);
  const ps = B(ip6b(src), ip6b(dst), u32(head.length), Buffer.from([0, 0, 0, 17]));
  return B(u16(sp), u16(dp), u16(8 + payload.length), u16(csum(B(ps, head))), payload);
}
const ipv6 = (src, dst, nh, payload) => B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), ip6b(src), ip6b(dst), payload);
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x86dd), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700009000 + i), u32(0), u32(f.length), u32(f.length), f)));
}

const SOLICIT = eth(MC, M1, ipv6(CLIENT, ALLSRV, 17, udp6(CLIENT, ALLSRV, 546, 547, dhcp6(1, opt(1, DUID_C)))));
const ADVERTISE = eth(M1, M2, ipv6(SERVER, CLIENT, 17, udp6(SERVER, CLIENT, 547, 546, dhcp6(2, B(opt(1, DUID_C), opt(2, DUID_S), iaNa(iaAddr('2001:db8:1::100', 3600, 7200)))))));
const REQUEST = eth(MC, M1, ipv6(CLIENT, ALLSRV, 17, udp6(CLIENT, ALLSRV, 546, 547, dhcp6(3, B(opt(1, DUID_C), opt(2, DUID_S), iaNa(iaAddr('2001:db8:1::100', 3600, 7200)))))));
const REPLY = eth(M1, M2, ipv6(SERVER, CLIENT, 17, udp6(SERVER, CLIENT, 547, 546, dhcp6(7, B(opt(1, DUID_C), opt(2, DUID_S), iaNa(iaAddr('2001:db8:1::100', 3600, 7200)), opt(23, ip6b('2001:db8::53')))))));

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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'dhcp6.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('a solicit, advertise, request and reply give one row per client, with the address and its lifetimes', async () => {
  const w = await loaded('en', [SOLICIT, ADVERTISE, REQUEST, REPLY]);
  w.eval(read('pack19.js'));
  const out = w.TabSharkPack19.dhcp6(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 1, 'one client, one row');
  const row = out.rows[0].c;
  assert.equal(row[0], '02:00:00:00:00:10', 'the client, by its DUID');
  assert.equal(row[1], '2001:db8:1::100', 'the address it was given');
  assert.equal(row[2], '3600s / 7200s', 'preferred and valid lifetimes travel with the address');
  assert.ok(row[3].includes('2001:db8::53'), 'the DNS server from the reply');
  assert.match(row[4], /answered \(4\)/, 'four messages, and the exchange ended in an address');
  const sum = Object.fromEntries(out.sum);
  assert.equal(sum['DHCPv6 messages'], 4);
  assert.equal(sum['Clients'], 1);
  assert.equal(sum['Addresses handed out'], 1, 'the same address is counted once');
  w.close();
});

test('two messages of one exchange still make one row, and the lifetimes are shown', async () => {
  const w = await loaded('en', [SOLICIT, ADVERTISE]);
  w.eval(read('pack19.js'));
  const out = w.TabSharkPack19.dhcp6(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].c[2], '3600s / 7200s', 'the lifetimes, not a message count');
  assert.match(out.rows[0].c[4], /answered \(2\)/, 'the two messages of that exchange');
  assert.equal(Object.fromEntries(out.sum)['DHCPv6 messages'], 2);
  w.close();
});

test('a capture without DHCPv6 says so instead of showing an empty table', async () => {
  const w = await loaded('en', [SOLICIT]);
  w.eval(read('pack19.js'));
  const out = w.TabSharkPack19.dhcp6([]);
  assert.equal(out.rows.length, 0);
  assert.ok(/No DHCPv6/.test(out.emptyNote));
  w.close();
});

test('in Arabic the tool has its own words and its cells stay ids, addresses and numbers', async () => {
  const w = await loaded('ar', [SOLICIT, ADVERTISE, REPLY]);
  w.eval(read('pack19.js'));
  const out = w.TabSharkPack19.dhcp6(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].c[0], '02:00:00:00:00:10', 'the client id stays an id');
  assert.equal(JSON.stringify(out.rows[0].tr), '[1]', 'the address cell stays a raw address, never translated');
  const registered = (w.TabSharkToolbox.tools || []).filter((x) => x.id === 'p19dhcp6');
  assert.equal(registered.length, 1, 'the tool is registered in the toolbox once');
  w.close();
});
