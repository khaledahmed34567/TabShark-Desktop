'use strict';
/* The IPv6 neighbours a capture shows: who was asked for, who answered, and who never did.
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
const M1 = '02:00:00:00:00:10', M2 = '02:00:00:00:00:20';
const SOL20 = 'ff02::1:ff00:20', SOL99 = 'ff02::1:ff00:99', ALL = 'ff02::1';
const MC20 = '33:33:ff:00:00:20', MC99 = '33:33:ff:00:00:99', MCALL = '33:33:00:00:00:01';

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
  return B(hdr, ...frames.map((f, i) => B(u32(1700004000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
/* type 1 is a source link-layer address in a solicitation, type 2 a target one in an advertisement */
const optLLA = (mac, type) => B(u8(type || 1), u8(1), macB(mac));
const nsBody = (tgt) => B(u32(0), ip6b(tgt));
const naBody = (flags, tgt) => B(u32(flags), ip6b(tgt));

const SOLICIT_20 = eth(MC20, M1, ipv6(H1, SOL20, 58, icmp6to(135, H1, SOL20, B(nsBody(H2), optLLA(M1)))));
const ANSWER_20 = eth(M1, M2, ipv6(H2, H1, 58, icmp6to(136, H2, H1, B(naBody(0x60000000, H2), optLLA(M2, 2)))));
const SOLICIT_99 = eth(MC99, M1, ipv6(H1, SOL99, 58, icmp6to(135, H1, SOL99, B(nsBody(H9), optLLA(M1)))));
const ANNOUNCE_20 = eth(MCALL, M2, ipv6(H2, ALL, 58, icmp6to(136, H2, ALL, B(naBody(0xa0000000, H2), optLLA(M2, 2)))));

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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack-nd.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'nd.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('neighbor solicitation and advertisement carry the target address and its MAC', async () => {
  const w = await loaded('en', [SOLICIT_20, ANSWER_20]);
  const P = w.TabSharkInternals.state.packets;
  assert.equal(P.length, 2);
  assert.equal(P[0].m.icmp6.type, 135);
  assert.equal(P[0].m.icmp6.target, H2, 'the solicitation names the target');
  assert.equal(P[0].m.icmp6.mac, M1, 'the solicitation carries the asker link-layer address');
  assert.equal(P[1].m.icmp6.type, 136);
  assert.equal(P[1].m.icmp6.target, H2);
  assert.equal(P[1].m.icmp6.mac, M2, 'the advertisement carries the owner MAC');
  assert.ok(P[1].m.info.includes(H2) && P[1].m.info.includes(M2), 'the summary says who answered for what');
  w.close();
});

test('the neighbors tool puts each neighbour on one line, with the unanswered ones visible', async () => {
  const w = await loaded('en', [SOLICIT_20, ANSWER_20, SOLICIT_99, ANNOUNCE_20]);
  w.eval(read('pack-nd.js'));
  const out = w.TabSharkPack38.neighbors(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 2, 'two neighbours: the one that answered and the one that did not');
  const answered = out.rows.find((r) => r.c[0] === H2).c;
  assert.equal(answered[1], M2, 'the answering MAC');
  assert.equal(answered[2], 1, 'asked once');
  assert.equal(answered[3], 2, 'answered twice, once solicited and once announced');
  assert.equal(answered[4], 1, 'it announced itself as a router');
  const silent = out.rows.find((r) => r.c[0] === H9).c;
  assert.equal(silent[1], '', 'no MAC: nobody answered');
  assert.equal(silent[2], 1, 'asked once');
  assert.equal(silent[3], 0, 'never answered');
  const sum = Object.fromEntries(out.sum);
  assert.equal(sum['Neighbors seen'], 2);
  assert.equal(sum['Answered'], 1);
  assert.equal(sum['Never answered'], 1);
  assert.equal(sum['Announced as a router'], 1);
  w.close();
});

test('a capture without neighbor discovery says so instead of showing an empty table', async () => {
  const w = await loaded('en', [ANSWER_20]);
  w.eval(read('pack-nd.js'));
  const out = w.TabSharkPack38.neighbors(w.TabSharkInternals.state.packets.slice(0, 0));
  assert.equal(out.rows.length, 0);
  assert.ok(/Neighbor Solicitation/.test(out.emptyNote), 'the empty note names what to look for');
  w.close();
});

test('in Arabic the tool has its own words and the cells stay addresses and numbers', async () => {
  const w = await loaded('ar', [SOLICIT_20, ANSWER_20, SOLICIT_99]);
  w.eval(read('pack-nd.js'));
  const out = w.TabSharkPack38.neighbors(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 2);
  assert.equal(typeof out.rows[0].c[0], 'string', 'the neighbour cell is the address, not prose');
  assert.equal(out.rows[0].c[2], 1, 'the counts stay numbers');
  assert.equal(JSON.stringify(out.rows[0].tr), '[0,1]', 'address and MAC cells are never translated');
  const registered = (w.TabSharkToolbox.tools || []).filter((x) => x.id === 'neighbors');
  assert.equal(registered.length, 1, 'the tool is registered in the toolbox');
  w.close();
});
