'use strict';
/* The toolbox from the keyboard alone: focus on open, Escape to close and give focus back,
   arrow keys through the tool list, Home and End, and Tab kept inside the dialog. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }

const SRC = path.join(__dirname, '..', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const B = (...xs) => Buffer.concat(xs.map((x) => Buffer.isBuffer(x) ? x : Buffer.from(x)));
const u16 = (n) => Buffer.from([(n >> 8) & 255, n & 255]);
const u32 = (n) => Buffer.from([(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);

function pcap() {
  const eth = B(Buffer.from([0xaa, 0xbb, 0xcc, 0, 0, 2]), Buffer.from([0xaa, 0xbb, 0xcc, 0, 0, 1]), u16(0x0800));
  const ip = B(Buffer.from([0x45, 0]), u16(28), u16(1), u16(0), Buffer.from([64, 17]), u16(0),
    Buffer.from([192, 168, 1, 2]), Buffer.from([192, 168, 1, 1]));
  const udp = B(u16(5000), u16(53), u16(8), u16(0));
  const frame = B(eth, ip, udp);
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, B(u32(1700000000), u32(0), u32(frame.length), u32(frame.length), frame));
}

async function boot() {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  for (const f of ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'kit.js', 'i18n.js']) w.eval(read(f));
  const buf = pcap();
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'keys.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return w;
}
const key = (w, el, k, opts) => {
  const e = new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, opts || {}));
  el.dispatchEvent(e);
  return e;
};

test('opening the toolbox puts the cursor in the search field', async () => {
  const w = await boot();
  const btn = w.document.getElementById('xb-toolbox');
  btn.focus(); btn.click();
  const box = w.document.getElementById('xtoolbox');
  assert.ok(box, 'the dialog opened');
  assert.equal(w.document.activeElement.className, 'xtbsearch', 'the search field has focus');
});

test('Escape closes it and gives focus back to the button that opened it', async () => {
  const w = await boot();
  const btn = w.document.getElementById('xb-toolbox');
  btn.focus(); btn.click();
  const box = w.document.getElementById('xtoolbox');
  key(w, box.querySelector('.xtbsearch'), 'Escape');
  assert.equal(w.document.getElementById('xtoolbox'), null, 'the dialog is gone');
  assert.equal(w.document.activeElement, btn, 'focus went back to the toolbox button');
});

test('the arrow keys walk the tool list and wrap at both ends', async () => {
  const w = await boot();
  w.document.getElementById('xb-toolbox').click();
  const box = w.document.getElementById('xtoolbox');
  const search = box.querySelector('.xtbsearch');
  const items = () => Array.prototype.slice.call(box.querySelectorAll('.xtbitem'));
  search.focus();
  key(w, search, 'ArrowDown');
  assert.equal(w.document.activeElement, items()[0], 'the first tool takes focus');
  key(w, w.document.activeElement, 'ArrowDown');
  assert.equal(w.document.activeElement, items()[1], 'the next one follows');
  key(w, w.document.activeElement, 'ArrowUp');
  assert.equal(w.document.activeElement, items()[0]);
  key(w, w.document.activeElement, 'ArrowUp');
  assert.equal(w.document.activeElement, items()[items().length - 1], 'up from the first wraps to the last');
});

test('Home and End jump to the first and last tool', async () => {
  const w = await boot();
  w.document.getElementById('xb-toolbox').click();
  const box = w.document.getElementById('xtoolbox');
  const search = box.querySelector('.xtbsearch');
  const items = () => Array.prototype.slice.call(box.querySelectorAll('.xtbitem'));
  search.focus(); key(w, search, 'ArrowDown');
  key(w, w.document.activeElement, 'End');
  assert.equal(w.document.activeElement, items()[items().length - 1]);
  key(w, w.document.activeElement, 'Home');
  assert.equal(w.document.activeElement, items()[0]);
});

test('Tab stays inside the dialog: the last control wraps to the first', async () => {
  const w = await boot();
  w.document.getElementById('xb-toolbox').click();
  const box = w.document.getElementById('xtoolbox');
  const all = Array.prototype.slice.call(box.querySelectorAll('button, input, select, textarea'));
  const last = all[all.length - 1], first = all[0];
  last.focus();
  key(w, last, 'Tab');
  assert.equal(w.document.activeElement, first, 'Tab from the last control wraps to the first');
  key(w, first, 'Tab', { shiftKey: true });
  assert.equal(w.document.activeElement, last, 'Shift+Tab from the first wraps to the last');
});
