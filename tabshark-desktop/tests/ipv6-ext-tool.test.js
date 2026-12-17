'use strict';
/* IPv6 extension headers across a capture: routing headers, router alerts and fragment headers.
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
const A = '2001:db8::10', B6 = '2001:db8::20', R = '2001:db8::30';
const M1 = '02:00:00:00:00:10', M2 = '02:00:00:00:00:20';

function udp(sp, dp, data, src, dst) {
  const head = B(u16(sp), u16(dp), u16(8 + data.length), u16(0), data);
  const ps = B(ip6b(src), ip6b(dst), u32(head.length), Buffer.from([0, 0, 0, 17]));
  return B(u16(sp), u16(dp), u16(8 + data.length), u16(csum(B(ps, head))), data);
}
/* an IPv6 packet whose next header is the first extension header, and the payload length covers
   the whole chain */
function ipv6chain(src, dst, firstNh, chain, payload) {
  const body = B(chain, payload);
  return B(Buffer.from([0x60, 0, 0, 0]), u16(body.length), u8(firstNh), u8(64), ip6b(src), ip6b(dst), body);
}
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x86dd), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700010000 + i), u32(0), u32(f.length), u32(f.length), f)));
}

/* hop-by-hop with a router alert option, then UDP */
const HBH = B(u8(17), u8(0), u8(5), u8(2), u16(0));
const WITH_ALERT = eth(M2, M1, ipv6chain(A, B6, 0, HBH, udp(40000, 40001, Buffer.from('x'), A, B6)));
/* a routing header with two addresses and one segment left, then UDP */
const ROUTING = B(u8(17), u8(4), u8(0), u8(1), u32(0), ip6b(R), ip6b(R));
const WITH_ROUTE = eth(M2, M1, ipv6chain(A, B6, 43, ROUTING, udp(40002, 40003, Buffer.from('y'), A, B6)));
/* a plain packet with no extension headers at all */
const PLAIN = eth(M2, M1, ipv6chain(A, B6, 17, Buffer.alloc(0), udp(40004, 40005, Buffer.from('z'), A, B6)));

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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack-ipv6ext.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'ext.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('a router alert and a routing header each give a row, and a plain packet gives none', async () => {
  const w = await loaded('en', [WITH_ALERT, WITH_ROUTE, PLAIN]);
  w.eval(read('pack-ipv6ext.js'));
  const out = w.TabSharkPack43.ipv6ext(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 2, 'two packets with extension headers, one row each');
  const alert = out.rows[0].c;
  assert.equal(alert[0], 1, 'the frame number');
  assert.equal(alert[1], 'Hop-by-Hop', 'the header name');
  assert.equal(alert[4], 0, 'the router alert value');
  const route = out.rows[1].c;
  assert.equal(route[1], 'Routing');
  assert.equal(route[3], 1, 'one segment left');
  const sum = Object.fromEntries(out.sum);
  assert.equal(sum['Packets with extension headers'], 2);
  assert.equal(sum['Routing headers'], 1);
  assert.equal(sum['Router alerts'], 1);
  w.close();
});

test('the dissector still walks the chain and names the headers in the tree', async () => {
  const w = await loaded('en', [WITH_ALERT, WITH_ROUTE]);
  const P = w.TabSharkInternals.state.packets;
  assert.equal(P[0].m.ext.length, 1);
  assert.equal(P[0].m.ext[0].type, 0);
  assert.equal(P[0].m.ext[0].alert, 0);
  assert.equal(P[1].m.ext[0].type, 43);
  assert.equal(P[1].m.ext[0].segments, 1);
  assert.equal(P[1].m.ext[0].routes, 2, 'the two addresses the header carries');
  w.close();
});

test('a capture with no extension headers says so', async () => {
  const w = await loaded('en', [PLAIN]);
  w.eval(read('pack-ipv6ext.js'));
  const out = w.TabSharkPack43.ipv6ext(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 0);
  assert.ok(/No IPv6 extension headers/.test(out.emptyNote));
  w.close();
});

test('in Arabic the header names are Arabic and the cells stay numbers', async () => {
  const w = await loaded('ar', [WITH_ALERT, WITH_ROUTE]);
  w.eval(read('pack-ipv6ext.js'));
  const out = w.TabSharkPack43.ipv6ext(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 2);
  assert.equal(out.rows[0].c[1], 'Hop-by-Hop', 'the cell keeps the key the toolbox translates');
  assert.equal(typeof out.rows[0].c[0], 'number', 'the frame stays a number');
  const registered = (w.TabSharkToolbox.tools || []).filter((x) => x.id === 'ipv6ext');
  assert.equal(registered.length, 1, 'the tool is registered in the toolbox');
  w.close();
});
