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
      w.tabshark = { isDesktop: true, openFile() {}, onFileOpened() {}, onMenu() {}, setLanguage() {} };
      w.URL.createObjectURL = (b) => { w.__blob = b; return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
    } });
  const w = dom.window;
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'stream-plus.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const U = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));
test('hex dump format and ascii column', async () => {
  const w = await boot(); const S = w.TabSharkStreamPlus, d = S.hexDump(U('GET / HTTP/1.1\r\nHost: x'));
  const L = d.split('\n'); assert.equal(L.length, 2); assert.equal(L[0], '00000000  47 45 54 20 2f 20 48 54  54 50 2f 31 2e 31 0d 0a  |GET / HTTP/1.1..|'); assert.ok(L[1].startsWith('00000010  48 6f 73 74 3a 20 78 ') && L[1].endsWith('|Host: x|')); w.close();
});
test('build: direction filter, search counts every case-insensitive match, bytes tally', async () => {
  const w = await boot(); const S = w.TabSharkStreamPlus, res = { chunks: [{ side: 'c', bytes: U('GET /a HTTP/1.1\r\nHost: Example.com\r\n\r\n') }, { gap: 5 }, { side: 's', bytes: U('HTTP/1.1 200 OK\r\n\r\nexample EXAMPLE') }] };
  const all = S.build(res, { dir: 'both', mode: 'text', q: 'example' }); assert.equal(all.matches, 3); assert.equal(all.segments.length, 3);
  const c = S.build(res, { dir: 'c', mode: 'text', q: '' }); assert.equal(c.segments.length, 1); assert.equal(c.segments[0].side, 'c'); assert.equal(c.bytes.s, 0);
  const s = S.build(res, { dir: 's', mode: 'text', q: 'EXAMPLE' }); assert.equal(s.matches, 2); s.segments[0].marks.forEach(m => assert.equal(s.segments[0].text.slice(m[0], m[1]).toLowerCase(), 'example'));
  assert.equal(S.build(res, { mode: 'hex', q: '47 45 54' }).matches, 1); w.close();
});
test('toolbox: sample stream, text and hex, search highlights, non-TCP shows message', async () => {
  const w = await boot(); const d = w.document, I = w.TabSharkInternals, S = I.state, TB = w.TabSharkToolbox, tool = TB.tools.find(x => x.id === 'streamplus');
  I.selectView(S.view.indexOf(0), false); assert.ok(tool.out({}).includes('Select a TCP packet first'));
  const i = S.packets.findIndex(p => p.m.tcp && p.m.dp === 80); S.sel = i;
  const t1 = tool.out({ mode: 'text', dir: 'both', q: 'example' }); assert.ok(t1.includes('GET / HTTP/1.1')); assert.ok(t1.includes('<mark>')); assert.ok(/data-xsp-n="[1-9]/.test(t1));
  const t2 = tool.out({ mode: 'hex', dir: 'c', q: '' }); assert.ok(t2.includes('47 45 54 20 2f 20')); assert.ok(!t2.includes('HTTP/1.1 200'));
  const t3 = tool.out({ mode: 'text', dir: 's', q: 'zzzz' }); assert.ok(t3.includes('data-xsp-n="0"')); assert.ok(t3.includes('200 OK')); assert.ok(!t3.includes('GET / HTTP')); w.close();
});
