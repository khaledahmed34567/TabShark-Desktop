'use strict';
/* IPv6 multicast groups from MLD: who joined what, how many queries, and who left.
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
const H1 = '2001:db8::10', H2 = '2001:db8::11', RTR = '2001:db8::1';
const M1 = '02:00:00:00:00:10', M2 = '02:00:00:00:00:11', MR = '02:00:00:00:00:01';
const G1 = 'ff02::1:3', G2 = 'ff02::fb', ALL = 'ff02::1', MCALL = '33:33:00:00:00:01';

function icmp6to(type, src, dst, body) {
  const s = ip6b(src), d = ip6b(dst);
  const head = B(u8(type), u8(0), u16(0), body);
  const pseudo = B(s, d, u32(head.length), Buffer.from([0, 0, 0, 58]));
  return B(u8(type), u8(0), u16(csum(B(pseudo, head))), body);
}
const ipv6 = (src, dst, nh, payload) => B(Buffer.from([0x60, 0, 0, 0]), u16(payload.length), u8(nh), u8(64), ip6b(src), ip6b(dst), payload);
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x86dd), payload);
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700007000 + i), u32(0), u32(f.length), u32(f.length), f)));
}
const mldV1 = (type, group) => B(u16(type === 130 ? 1000 : 0), u16(0), ip6b(group));
function mldV2(records) {
  let r = B(u16(0), u16(records.length));
  records.forEach((x) => { r = B(r, u8(x.type), u8(0), u16(0), ip6b(x.group)); });
  return r;
}
const QUERY = eth(MCALL, MR, ipv6(RTR, ALL, 58, icmp6to(130, RTR, ALL, mldV1(130, G1))));
const JOIN1 = eth(MCALL, M1, ipv6(H1, G1, 58, icmp6to(131, H1, G1, mldV1(131, G1))));
const JOIN2 = eth(MCALL, M2, ipv6(H2, ALL, 58, icmp6to(143, H2, ALL, mldV2([{ type: 1, group: G1 }, { type: 1, group: G2 }]))));
const LEAVE1 = eth(MCALL, M1, ipv6(H1, ALL, 58, icmp6to(132, H1, ALL, mldV1(132, G1))));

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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack-mld.js']) w.eval(read(f));
  const buf = pcap(frames);
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'mld.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(150);
  return w;
}

test('MLD joins, an MLDv2 report and a leave each land on the right group and host', async () => {
  const w = await loaded('en', [QUERY, JOIN1, JOIN2, LEAVE1]);
  w.eval(read('pack-mld.js'));
  const out = w.TabSharkPack41.mld(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 4, 'the query row for G1, then G1 from H1, G1 from H2 and G2 from H2');
  const q1 = out.rows.find((r) => r.c[0] === G1 && r.c[1] === '').c;
  assert.equal(q1[2], 1, 'the query sits on its own row: nobody reported it');
  const g1h1 = out.rows.find((r) => r.c[0] === G1 && r.c[1] === H1).c;
  assert.equal(g1h1[2], 0, 'queries are counted on the query row, not against a host');
  assert.equal(g1h1[3], 1, 'H1 joined once');
  assert.equal(g1h1[4], 1, 'and left once');
  const g2h2 = out.rows.find((r) => r.c[0] === G2).c;
  assert.equal(g2h2[1], H2, 'the MLDv2 reporter');
  assert.equal(g2h2[3], 1, 'the v2 allow record counts as a join');
  const sum = Object.fromEntries(out.sum);
  assert.equal(sum['Groups'], 2);
  assert.equal(sum['Hosts reporting'], 2);
  assert.equal(sum['Queries'], 1);
  w.close();
});

test('the dissector still names the MLD messages in the packet list', async () => {
  const w = await loaded('en', [QUERY, JOIN1, JOIN2, LEAVE1]);
  const P = w.TabSharkInternals.state.packets;
  assert.ok(P[0].m.info.includes('Multicast Listener Query'));
  assert.ok(P[2].m.info.includes('Report v2'));
  assert.ok(P[3].m.info.includes('Done'));
  assert.ok(P[1].m.mld && P[1].m.mld.group === G1, 'the parsed MLD block carries the group');
  w.close();
});

test('a capture without MLD says so instead of showing an empty table', async () => {
  const w = await loaded('en', [JOIN1]);
  w.eval(read('pack-mld.js'));
  const out = w.TabSharkPack41.mld([]);
  assert.equal(out.rows.length, 0);
  assert.ok(/No Multicast Listener/.test(out.emptyNote));
  w.close();
});

test('in Arabic the tool has its own words and its cells stay addresses and numbers', async () => {
  const w = await loaded('ar', [JOIN1, JOIN2]);
  w.eval(read('pack-mld.js'));
  const out = w.TabSharkPack41.mld(w.TabSharkInternals.state.packets);
  assert.equal(out.rows.length, 3, 'G1 from H1, G1 from H2 and G2 from H2');
  assert.equal(out.rows[0].c[0], G1, 'the cell is the group address, not prose');
  assert.equal(JSON.stringify(out.rows[0].tr), '[0,1]', 'addresses are never translated');
  const registered = (w.TabSharkToolbox.tools || []).filter((x) => x.id === 'mld');
  assert.equal(registered.length, 1, 'the tool is registered in the toolbox');
  w.close();
});
