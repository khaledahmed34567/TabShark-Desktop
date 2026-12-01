'use strict';
/* The command palette, the shortcuts panel and go-to-packet from the keyboard: focus lands
   inside when they open, Escape closes and gives focus back, Tab stays inside, and the
   highlighted command is announced while the arrow keys move it. */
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
  const frame = B(eth, ip, B(u16(5000), u16(53), u16(8), u16(0)));
  const hdr = B(u32(0xa1b2c3d4), u16(2), u16(4), u32(0), u32(0), u32(65535), u32(1));
  return B(hdr, B(u32(1700000000), u32(0), u32(frame.length), u32(frame.length), frame));
}

async function boot(opts) {
  const files = (opts && opts.web) ? ['app.js', 'extras.js', 'i18n.js'] : ['app.js', 'extras.js', 'toolkit.js', 'desktop-tools.js', 'i18n.js'];
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
    w.tabshark = { openFile() {}, setTheme() {}, isDesktop: true };
  } });
  const w = dom.window;
  for (const f of files) w.eval(read(f));
  const buf = pcap();
  await w.TabSharkApp.loadBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), 'keys.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return w;
}
const ctrl = (w, el, key) => {
  const e = new w.KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
  el.dispatchEvent(e);
  return e;
};
const key = (w, el, k, opts) => el.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true, cancelable: true }, opts || {})));
const dlg = (w) => w.document.querySelector('.xdlg.xdt');

test('Ctrl+K opens the palette with the cursor in the search field, and Escape gives focus back', async () => {
  const w = await boot();
  const filter = w.document.getElementById('filter');
  filter.focus();
  ctrl(w, w.document, 'k');
  const box = dlg(w);
  assert.ok(box, 'the palette opened');
  assert.equal(w.document.activeElement.id, 'xdt-q', 'the search field has focus');
  key(w, w.document.activeElement, 'Escape');
  assert.equal(dlg(w), null, 'Escape closed it');
  assert.equal(w.document.activeElement, filter, 'focus went back to the filter bar');
});

test('the arrow keys move the highlighted command and the highlighted option is announced', async () => {
  const w = await boot();
  ctrl(w, w.document, 'k');
  const q = w.document.getElementById('xdt-q');
  assert.equal(q.getAttribute('aria-activedescendant'), 'xdt-o0', 'the first command is announced');
  key(w, q, 'ArrowDown');
  assert.equal(q.getAttribute('aria-activedescendant'), 'xdt-o1');
  key(w, q, 'ArrowUp');
  assert.equal(q.getAttribute('aria-activedescendant'), 'xdt-o0');
  key(w, q, 'End');
  const last = w.document.querySelectorAll('#xdt-l [role=option]').length - 1;
  assert.equal(q.getAttribute('aria-activedescendant'), 'xdt-o' + last, 'End goes to the last command');
  key(w, q, 'Home');
  assert.equal(q.getAttribute('aria-activedescendant'), 'xdt-o0', 'Home goes back to the first');
});

test('Ctrl+/ opens the shortcuts panel with focus inside it, and Escape gives focus back', async () => {
  const w = await boot();
  const filter = w.document.getElementById('filter');
  filter.focus();
  ctrl(w, w.document, '/');
  const box = dlg(w);
  assert.ok(box, 'the panel opened');
  assert.ok(box.contains(w.document.activeElement), 'focus is inside the dialog, not on the page behind it');
  key(w, w.document.activeElement, 'Escape');
  assert.equal(dlg(w), null);
  assert.equal(w.document.activeElement, filter, 'focus went back');
});

test('Ctrl+G opens one go-to dialog, not two, and Escape gives focus back', async () => {
  const w = await boot();
  const filter = w.document.getElementById('filter');
  filter.focus();
  ctrl(w, w.document, 'g');
  assert.equal(w.document.querySelectorAll('.xdlg').length, 1, 'only one dialog is open');
  assert.equal(w.document.activeElement.id, 'xdt-no', 'the packet number field has focus, not the page');
  key(w, w.document.activeElement, 'Escape');
  assert.equal(dlg(w), null, 'Escape closed it');
  assert.equal(w.document.activeElement, filter, 'focus went back to the filter bar');
});

test('Tab stays inside a dialog instead of walking into the page behind it', async () => {
  const w = await boot();
  ctrl(w, w.document, '/');
  const box = dlg(w);
  const all = Array.prototype.slice.call(box.querySelectorAll('button, input, select, textarea'));
  const last = all[all.length - 1], first = all[0];
  last.focus();
  key(w, last, 'Tab');
  assert.equal(w.document.activeElement, first, 'Tab from the last control wraps to the first');
  key(w, first, 'Tab', { shiftKey: true });
  assert.equal(w.document.activeElement, last, 'Shift+Tab from the first wraps to the last');
});

test('on the web, where the desktop tools are absent, Ctrl+G opens the app dialog and focus comes back', async () => {
  const w = await boot({ web: true });
  const filter = w.document.getElementById('filter');
  filter.focus();
  ctrl(w, w.document, 'g');
  assert.equal(w.document.querySelectorAll('.xdlg').length, 1, 'one dialog, the app one');
  assert.equal(w.document.activeElement.id, 'xgoto-n', 'its field has focus');
  key(w, w.document.activeElement, 'Escape');
  assert.equal(w.document.querySelectorAll('.xdlg').length, 0, 'Escape closed it');
  assert.equal(w.document.activeElement, filter, 'focus went back to the filter bar');
});
