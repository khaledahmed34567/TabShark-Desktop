'use strict';
/* IPv6 addresses that answer from more than one MAC: the duplicate and spoofing case.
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

const H1 = '2001:db8::10', H2 = '2001:db8::20', H9 = '2001:db8::99';
const M1 = '02:00:00:00:00:10', M2 = '02:00:00:00:00:20', M3 = '02:00:00:00:00:30';
const ALL6 = 'ff02::1', MCALL = '33:33:00:00:00:01';

function icmp6to(type, src, dst, body) {
  const s = ip6b(src), d = ip6b(dst);
  const head = B(u8(type), u8(0), u16(0), body);
  const pseudo = B(s, d, u32(head.length), Buffer.from([0, 0, 0, 58]));
  return B(u8(type), u8(0), u16(csum(B(pseudo, head))), body);
}
function ipv6(src, dst, nh, payload) { return B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), ip6b(src), ip6b(dst), payload); }
function eth(dst, src, payload) { return B(macB(dst), macB(src), u16(0x86dd), payload); }
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700005000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const echo = (src, dst) => ipv6(src, dst, 58, icmp6to(128, src, dst, B(u16(0x1234), u16(1), Buffer.from('x'))));
const naBody = (flags, tgt) => B(u32(flags), ip6b(tgt));
const optTLLA = (mac) => B(u8(2), u8(1), macB(mac));

/* H2 answers from its own MAC twice, then the same address answers from a second MAC */
const OK1 = eth(M1, M2, echo(H2, H1));
const OK2 = eth(M1, M2, echo(H2, H1));
const CLASH = eth(M1, M3, echo(H2, H1));
const OTHER = eth(M1, M1, echo(H9, H1));
const CLAIM = eth(MCALL, M3, ipv6(H9, ALL6, 58, icmp6to(136, H9, ALL6, B(naBody(0xa0000000, H2), optTLLA(M3)))));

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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack-conflicts.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'clash.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('one address behind two MACs is the row, and a single-MAC address is not', async () => {
  const w = await loaded('en', [OK1, OK2, CLASH, OTHER]);
  w.eval(read('pack-conflicts.js'));
  const out = w.TabSharkPack39.conflicts(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 1, 'only the address with two MACs is listed');
  const row = out.rows[0].c;
  assert.equal(row[0], H2, 'the clashing address');
  assert.ok(row[1].includes(M2) && row[1].includes(M3), 'both MACs are named');
  assert.equal(row[2], 2, 'two distinct MACs');
  assert.equal(row[3], 1, 'first frame');
  assert.equal(row[4], 3, 'last frame');
  const sum = Object.fromEntries(out.sum);
  assert.equal(sum['IPv6 addresses seen'], 2, 'H2 and H9');
  assert.equal(sum['Answers from one MAC'], 1);
  assert.equal(sum['Answers from more than one MAC'], 1);
  w.close();
});

test('a neighbour advertisement claiming an address from another MAC is caught too', async () => {
  const w = await loaded('en', [OK1, CLAIM]);
  w.eval(read('pack-conflicts.js'));
  const out = w.TabSharkPack39.conflicts(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].c[0], H2, 'the advertised target, not the sender');
  assert.equal(out.rows[0].c[2], 2, 'two MACs answer for it');
  w.close();
});

test('a clean capture reports no conflicts and says what a row would mean', async () => {
  const w = await loaded('en', [OK1, OK2, OTHER]);
  w.eval(read('pack-conflicts.js'));
  const out = w.TabSharkPack39.conflicts(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 0);
  assert.ok(/belongs to one interface/.test(out.emptyNote));
  w.close();
});

test('in Arabic the tool has its own words and its cells stay addresses and numbers', async () => {
  const w = await loaded('ar', [OK1, CLASH, OTHER]);
  w.eval(read('pack-conflicts.js'));
  const out = w.TabSharkPack39.conflicts(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 1);
  assert.equal(out.rows[0].c[0], H2, 'the cell is the address, not prose');
  assert.equal(JSON.stringify(out.rows[0].tr), '[0,1]', 'address and MAC cells are never translated');
  const registered = (w.TabSharkToolbox.tools || []).filter((x) => x.id === 'conflicts');
  assert.equal(registered.length, 1, 'the tool is registered in the toolbox');
  w.close();
});
