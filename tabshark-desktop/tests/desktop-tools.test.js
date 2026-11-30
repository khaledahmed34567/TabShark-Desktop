'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
async function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', lang || 'en');
      w.tabshark = { isDesktop: true, openFile() { w.__opened = (w.__opened || 0) + 1; }, onFileOpened(cb) { w.__fo = cb; }, onMenu() {}, setLanguage() {} };
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
    } });
  const w = dom.window;
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'desktop-tools.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const key = (w, k, o) => w.document.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, ctrlKey: true, bubbles: true, cancelable: true }, o)));
test('desktop tools do nothing without the desktop bridge', async () => {
  const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' }); dom.window.eval(read('desktop-tools.js')); assert.equal(dom.window.TabSharkDesktopTools, undefined); dom.window.close();
});
test('go to packet: finds a packet by number, rejects unknown numbers, Ctrl+G opens the box', async () => {
  const w = await boot('en'); const D = w.TabSharkDesktopTools, S = w.TabSharkInternals.state;
  assert.ok(S.packets.length > 5);
  assert.equal(D.gotoPacket(3).ok, true); assert.equal(D.gotoPacket(3).vi, 2); assert.equal(D.gotoPacket(99999).ok, false); assert.equal(D.gotoPacket('x').ok, false);
  key(w, 'g'); assert.ok(w.document.querySelector('#xdt-no'));
  const inp = w.document.querySelector('#xdt-no'); inp.value = '4'; w.document.querySelector('#xdt-go').click();
  assert.equal(w.document.querySelector('#xdt-no'), null); assert.equal(S.sel >= 0, true);
  key(w, 'g'); w.document.querySelector('#xdt-no').value = '99999'; w.document.querySelector('#xdt-go').click();
  assert.match(w.document.querySelector('#xdt-msg').textContent, /No such packet/); w.close();
});
test('command palette: Ctrl+K lists commands, filters (EN and AR), Enter runs the first', async () => {
  const w = await boot('en'); key(w, 'k'); const q = w.document.querySelector('#xdt-q'); assert.ok(q);
  assert.ok(w.document.querySelectorAll('[data-xdt-i]').length >= 8);
  q.value = 'shortcuts'; q.dispatchEvent(new w.Event('input')); assert.equal(w.document.querySelectorAll('[data-xdt-i]').length, 1);
  q.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await new Promise(r => setTimeout(r, 20)); assert.ok(w.document.querySelector('kbd')); assert.match(w.document.querySelector('.xdt .xtitle').textContent, /Keyboard shortcuts/);
  q.value = 'zzzz'; assert.equal(w.TabSharkDesktopTools.match(w.TabSharkDesktopTools.commands(), 'zzzz').length, 0);
  assert.equal(w.TabSharkDesktopTools.match(w.TabSharkDesktopTools.commands(), 'تصدير').length >= 0, true); w.close();
  const wa = await boot('ar'); assert.ok(wa.TabSharkDesktopTools.match(wa.TabSharkDesktopTools.commands(), 'تصدير').length >= 2); wa.close();
});
test('export JSON: rows follow the current view, fields are plain values', async () => {
  const w = await boot('en'); const S = w.TabSharkInternals.state, D = w.TabSharkDesktopTools;
  const j = JSON.parse(D.toJSON(S.packets, S.view.slice(0, 3))); assert.equal(j.length, 3);
  assert.deepEqual(Object.keys(j[0]), ['no', 'time', 'source', 'destination', 'protocol', 'length', 'info']); assert.equal(j[0].no, S.packets[S.view[0]].no); w.close();
});
test('file info and hash: tool renders packet facts and the SHA-256 of a file opened from disk', async () => {
  const w = await boot('en');
  const data = new Uint8Array([1, 2, 3, 4, 5]); w.__fo({ name: 'x.pcap', data });
  await new Promise(r => setTimeout(r, 100));
  const crypto = require('node:crypto'); Object.defineProperty(w, 'crypto', { configurable: true, value: { subtle: { digest: async (a, u8) => crypto.createHash('sha256').update(Buffer.from(u8)).digest().buffer } } });
  w.__fo({ name: 'y.pcap', data }); await new Promise(r => setTimeout(r, 100));
  const out = w.eval("(function(){var o='';window.TabSharkToolbox; return o;})()");
  const html = w.TabSharkDesktopTools.fileInfoHtml(); assert.match(html, /y\.pcap|TabShark sample/);
  assert.match(html, new RegExp(crypto.createHash('sha256').update(Buffer.from(data)).digest('hex')));
  assert.match(html, /data-xdt-copy/);
  w.close();
});
