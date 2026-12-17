'use strict';
/* ICMP errors read as one list: who complained, what about, and which flow it was.
   Frames are built byte by byte so the test owns every field it checks. */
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
const M1 = '02:00:00:00:00:10', M2 = '02:00:00:00:00:20';
const H4A = '10.0.0.5', H4B = '10.0.0.9';
const H6A = '2001:db8::10', H6B = '2001:db8::20';

function ipv4(src, dst, proto, payload) {
  const h = B(Buffer.from([0x45, 0]), u16(20 + payload.length), u16(0x1234), u16(0), u8(64), u8(proto), u16(0), ip4b(src), ip4b(dst));
  return B(h.subarray(0, 10), u16(csum(h)), h.subarray(12), payload);
}
const udp4 = (sp, dp, data) => B(u16(sp), u16(dp), u16(8 + data.length), u16(0), data);
const ipv6 = (src, dst, nh, payload) => B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), ip6b(src), ip6b(dst), payload);
const udp6 = (sp, dp, data) => B(u16(sp), u16(dp), u16(8 + data.length), u16(0), data);
function icmp6(type, code, body, src, dst, word) {
  const head = B(u8(type), u8(code), u16(0), u32(word || 0), body);
  const pseudo = B(ip6b(src), ip6b(dst), u32(head.length), Buffer.from([0, 0, 0, 58]));
  return B(u8(type), u8(code), u16(csum(B(pseudo, head))), u32(word || 0), body);
}
function icmp4(type, code, body) {
  const h = B(u8(type), u8(code), u16(0), u32(0), body);
  return B(h.subarray(0, 2), u16(csum(h)), h.subarray(4));
}
const eth = (dst, src, type, payload) => B(macB(dst), macB(src), u16(type), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700006000 + i), u32(0), u32(f.length), u32(f.length), f)));
}

const Q4 = ipv4(H4A, H4B, 17, udp4(40000, 40001, Buffer.from('query', 'ascii')));
const Q6 = ipv6(H6A, H6B, 17, udp6(40002, 40003, Buffer.from('query6', 'ascii')));
const UNREACH = eth(M1, M2, 0x0800, ipv4(H4B, H4A, 1, icmp4(3, 3, Q4)));
const TOOBIG = eth(M1, M2, 0x86dd, ipv6(H6B, H6A, 58, icmp6(2, 0, Q6, H6B, H6A, 1280)));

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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack-icmperrors.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'errors.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('an IPv4 unreachable and an IPv6 too-big each give a row about the flow that caused them', async () => {
  const w = await loaded('en', [eth(M2, M1, 0x0800, Q4), UNREACH, eth(M2, M1, 0x86dd, Q6), TOOBIG]);
  w.eval(read('pack-icmperrors.js'));
  const out = w.TabSharkPack40.icmperrors(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 2, 'two error reports');
  const v4 = out.rows[0].c;
  assert.equal(v4[0], H4B, 'the reporter');
  assert.equal(v4[1], 'Destination Unreachable', 'the error name');
  assert.equal(v4[2], 3, 'the code');
  assert.equal(v4[3], H4A, 'the original source');
  assert.equal(v4[4], H4B, 'the original destination');
  assert.equal(v4[5], 'UDP', 'the original protocol');
  const v6 = out.rows[1].c;
  assert.equal(v6[1], 'Packet Too Big');
  assert.equal(v6[3], H6A, 'the IPv6 flow it was about');
  assert.equal(v6[4], H6B);
  assert.equal(v6[5], 'UDP');
  const sum = Object.fromEntries(out.sum);
  assert.equal(sum['Error reports'], 2);
  assert.equal(sum['Reporters'], 2);
  assert.equal(sum['Flows complained about'], 2);
  w.close();
});

test('the packet itself is still decoded as an error, and the row points at its frame', async () => {
  const w = await loaded('en', [UNREACH, TOOBIG]);
  w.eval(read('pack-icmperrors.js'));
  const P = w.TabSharkInternals.state.packets;
  assert.ok(P[0].m.error, 'the ICMP packet is marked as an error');
  assert.ok(P[0].m.icmp.orig, 'the quoted packet is parsed');
  const out = w.TabSharkPack40.icmperrors(P);
  assert.equal(out.rows[0].no, 1, 'the row carries the frame number');
  assert.equal(out.rows[1].idx, 1, 'and the index the table jumps to');
  w.close();
});

test('a capture without ICMP errors says so instead of showing an empty table', async () => {
  const w = await loaded('en', [eth(M2, M1, 0x0800, Q4)]);
  w.eval(read('pack-icmperrors.js'));
  const out = w.TabSharkPack40.icmperrors(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 0);
  assert.ok(/No ICMP errors/.test(out.emptyNote));
  w.close();
});

test('in Arabic the tool has its own words and its cells stay addresses and numbers', async () => {
  const w = await loaded('ar', [UNREACH, TOOBIG]);
  w.eval(read('pack-icmperrors.js'));
  const out = w.TabSharkPack40.icmperrors(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 2);
  assert.equal(out.rows[0].c[1], 'Destination Unreachable', 'the cell keeps the name the toolbox translates');
  assert.equal(JSON.stringify(out.rows[0].tr), '[0,3,4]', 'addresses are never translated');
  const registered = (w.TabSharkToolbox.tools || []).filter((x) => x.id === 'icmperrors');
  assert.equal(registered.length, 1, 'the tool is registered in the toolbox');
  w.close();
});
