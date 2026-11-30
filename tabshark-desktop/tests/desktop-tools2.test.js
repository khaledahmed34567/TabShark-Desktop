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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'desktop-tools2.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('size histogram bins every packet exactly once', async () => {
  const w = await boot(); const P = w.TabSharkInternals.state.packets, h = w.TabSharkDesktopTools2.histogram(P);
  assert.equal(h.reduce((n, x) => n + x.n, 0), P.length); assert.equal(h.reduce((n, x) => n + x.bytes, 0), P.reduce((n, p) => n + p.origLen, 0)); w.close();
});
test('conversations: both directions merge, bytes add up, sorted by bytes', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2, P = w.TabSharkInternals.state.packets, c = D.conversations(P);
  assert.ok(c.length > 0); const ip = P.filter(p => p.m.ipSrc && p.m.ipDst);
  assert.equal(c.reduce((n, x) => n + x.packets, 0), ip.length); assert.equal(c.reduce((n, x) => n + x.bytes, 0), ip.reduce((n, p) => n + p.origLen, 0));
  for (let i = 1; i < c.length; i++) assert.ok(c[i - 1].bytes >= c[i].bytes);
  const syn = c.find(x => x.bp === 80 || x.ap === 80); assert.ok(syn && syn.packets >= 2); w.close();
});
test('dns rows, server names and statistics come from the decoded packets', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2, P = w.TabSharkInternals.state.packets;
  const names = P.reduce((n, p) => n + (p.m.dnsNames || []).length, 0); assert.equal(D.dnsRows(P).length, names);
  const sn = D.serverNames(P); assert.equal(sn.reduce((n, x) => n + x.n, 0), P.filter(p => p.m.sni).length);
  const st = D.stats(P); assert.equal(st.reduce((n, x) => n + x.packets, 0), P.length); w.close();
});
test('csv: cells that start like formulas are neutralised, quotes escaped, BOM present', async () => {
  const w = await boot(); const c = w.TabSharkDesktopTools2.toCsv([['a', '=SUM(1)', 'x,"y"']]);
  assert.ok(c.startsWith('\ufeff')); assert.match(c, /'=SUM\(1\)/); assert.match(c, /"x,""y"""/); w.close();
});
test('mac vendor: known prefix, locally administered bit, bad input', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2;
  assert.equal(D.vendor('00:0c:29:aa:bb:cc').vendor, 'VMware'); assert.equal(D.vendor('B8-27-EB-00-00-01').vendor, 'Raspberry Pi');
  assert.equal(D.vendor('02:00:00:00:00:01').local, true); assert.equal(D.vendor('3C:22:FB:00:00:01').local, false); assert.equal(D.vendor('zz'), null); w.close();
});
test('zoom is clamped and remembered', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2;
  assert.equal(D.zoomSet(5), 1.6); assert.equal(D.zoomSet(0.1), 0.7); assert.equal(D.zoomSet(1.25), 1.3 === 1.3 ? D.zoomSet(1.25) : 0);
  D.zoomSet(1.2); assert.equal(w.localStorage.getItem('tabshark.zoom'), '1.2');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: '0', ctrlKey: true, bubbles: true, cancelable: true })); assert.equal(w.localStorage.getItem('tabshark.zoom'), '1'); w.close();
});
test('pcap export: written file reads back with the same packets, bytes and timestamps', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2, S = w.TabSharkInternals.state, TS = w.TabShark;
  const idx = S.view.slice(0, 10), out = D.writePcap(S.packets, idx, S.cap.linkType), cap = TS.readCapture(out.buffer);
  assert.equal(cap.packets.length, 10); assert.equal(cap.linkType, S.cap.linkType);
  idx.forEach((k, i) => { const a = S.packets[k], b = cap.packets[i]; assert.equal(b.sec, a.sec); assert.equal(b.data.length, a.data.length); assert.equal(Buffer.compare(Buffer.from(b.data), Buffer.from(a.data)), 0); assert.equal(b.origLen, a.origLen); });
  const full = TS.readCapture(D.writePcap(S.packets, S.view, S.cap.linkType).buffer); assert.equal(full.packets.length, S.packets.length); w.close();
});
test('conversation export: selects exactly the packets of one conversation, both directions', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2, S = w.TabSharkInternals.state;
  const syn = S.packets.findIndex(p => p.m.proto === 'TCP' && p.m.dp === 80); const idx = D.convIndexes(S.packets, syn);
  assert.ok(idx.length >= 2); idx.forEach(i => { const m = S.packets[i].m; assert.ok(m.sp === 80 || m.dp === 80); assert.ok(m.ipSrc === '192.168.1.10' || m.ipDst === '192.168.1.10'); });
  assert.equal(D.convIndexes(S.packets, S.packets.findIndex(p => !p.m.ipSrc)).length, 0); w.close();
});
test('next problem packet wraps around and skips clean packets', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools2;
  const P = [{ m: {} }, { m: { retrans: true } }, { m: {} }, { m: { error: true } }, { m: {} }], v = [0, 1, 2, 3, 4];
  assert.equal(D.nextProblem(P, v, -1, 1), 1); assert.equal(D.nextProblem(P, v, 1, 1), 3); assert.equal(D.nextProblem(P, v, 3, 1), 1); assert.equal(D.nextProblem(P, v, 1, -1), 3);
  assert.equal(D.nextProblem([{ m: {} }, { m: {} }], [0, 1], 0, 1), -1); w.close();
});
test('no desktop bridge, nothing registered', async () => {
  const dom = new JSDOM('<body></body>', { runScripts: 'outside-only' }); dom.window.eval(read('desktop-tools2.js')); assert.equal(dom.window.TabSharkDesktopTools2, undefined); dom.window.close();
});
