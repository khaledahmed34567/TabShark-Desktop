'use strict';
/* Decoder depth: ARP address conflicts. Two hardware addresses claiming one address is flagged. */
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
const u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
const macB = (s) => Buffer.from(s.split(':').map((h) => parseInt(h, 16)));
const ip4b = (s) => Buffer.from(s.split('.').map((x) => parseInt(x, 10)));
const eth = (dst, src, payload) => B(macB(dst), macB(src), u16(0x0806), payload);
function arp(op, sha, spa, tha, tpa) {
  return B(u16(1), u16(0x0800), Buffer.from([6, 4]), u16(op), macB(sha), ip4b(spa), macB(tha), ip4b(tpa));
}
function pcap(frames) {
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, ...frames.map((f, i) => B(u32(1700000000 + i), u32(0), u32(f.length), u32(f.length), f)));
}

const BCAST = 'ff:ff:ff:ff:ff:ff', ZERO = '00:00:00:00:00:00';
const H5 = 'aa:bb:cc:00:00:05', R1 = 'aa:bb:cc:00:00:01', OTHER = 'aa:bb:cc:00:00:66';
const frames = [
  eth(BCAST, H5, arp(1, H5, '10.0.0.5', ZERO, '10.0.0.1')),
  eth(H5, R1, arp(2, R1, '10.0.0.1', H5, '10.0.0.5')),
  eth(BCAST, OTHER, arp(2, OTHER, '10.0.0.1', BCAST, '10.0.0.1')),
  eth(BCAST, R1, arp(1, R1, '10.0.0.1', ZERO, '10.0.0.7'))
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
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'arp.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, packets: w.TabSharkInternals.state.packets };
}

test('a request and a reply are told apart and described', async () => {
  const { packets } = await load();
  assert.equal(packets[0].m.arp.op, 1);
  assert.match(packets[0].m.info, /Who has 10\.0\.0\.1\? Tell 10\.0\.0\.5/);
  assert.equal(packets[1].m.arp.op, 2);
  assert.match(packets[1].m.info, /10\.0\.0\.1 is at aa:bb:cc:00:00:01/);
});

test('a second hardware address claiming one address is flagged on that packet', async () => {
  const { packets } = await load();
  assert.equal(packets[2].m.warn, true);
  assert.equal(packets[2].m.warnKind, 'ARP address conflict');
  assert.equal(packets[2].m.arp.conflict, R1);
  /* the info line keeps the plain "IP is at MAC" form the findings engine reads, so the conflict
     is carried on the decoded fields and the detail tree instead of being appended to it */
  assert.match(packets[2].m.info, /^Gratuitous ARP: 10\.0\.0\.1 announces itself at aa:bb:cc:00:00:66$/);
});

test('the first claim and a repeat by the same hardware address are not flagged', async () => {
  const { packets } = await load();
  assert.ok(!packets[0].m.warn);
  assert.ok(!packets[1].m.warn);
  assert.ok(!packets[3].m.warn, 'the same hardware address asking again is not a conflict');
});
