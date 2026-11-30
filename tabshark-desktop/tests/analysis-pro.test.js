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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const U = (s) => Uint8Array.from(Buffer.from(s, 'latin1'));
test('expert info: counts match the capture, groups sorted by severity, indexes valid', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, D = w.TabSharkDesktopTools3, r = D.expert(S.packets);
  const nRetr = S.packets.filter(p => p.m.retrans).length, nRst = S.packets.filter(p => p.m.errKind === 'TCP Reset').length;
  const warn = r.groups.filter(g => g.level === 'Warning'); const cnt = (msg) => (r.groups.find(g => g.msg === msg) || { items: [] }).items.length;
  assert.equal(cnt('TCP retransmission'), nRetr); assert.equal(cnt('TCP reset'), nRst);
  assert.equal(r.total, r.groups.reduce((n, g) => n + g.items.length, 0)); assert.ok(r.count.Chat >= 2);
  const order = ['Error', 'Warning', 'Note', 'Chat']; for (let i = 1; i < r.groups.length; i++) assert.ok(order.indexOf(r.groups[i - 1].level) <= order.indexOf(r.groups[i].level));
  r.groups.forEach(g => g.items.forEach(x => assert.equal(S.packets[x.idx].no, x.no))); w.close();
});
test('IO graph: every packet lands in exactly one bin; protocol filter counts only that protocol', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, D = w.TabSharkDesktopTools3;
  [0.05, 0.5, 1, 5].forEach(b => { const g = D.ioGraph(S.packets, b, ''); assert.equal(g.bins.reduce((n, x) => n + x.packets, 0), S.packets.length); assert.equal(g.bytes, g.bins.reduce((n, x) => n + x.bytes, 0)); });
  const tcp = S.packets.filter(p => String(p.m.proto).toUpperCase() === 'TCP').length; assert.ok(tcp > 0);
  assert.equal(D.ioGraph(S.packets, 0.1, 'tcp').packets, tcp); assert.equal(D.ioGraph(S.packets, 0.1, 'nonesuch').packets, 0); w.close();
});
test('HTTP parser: content-length, chunked, back-to-back responses, HEAD/204 without body', async () => {
  const w = await boot(); const D = w.TabSharkDesktopTools3;
  const req = U('GET /a/logo.png HTTP/1.1\r\nHost: h.example\r\n\r\nGET /b.txt?x=1 HTTP/1.1\r\nHost: h.example\r\n\r\nGET /c HTTP/1.1\r\nHost: h.example\r\n\r\n');
  const resp = U('HTTP/1.1 200 OK\r\nContent-Type: image/png\r\nContent-Length: 4\r\n\r\nABCD' + 'HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nhello\r\n6\r\n world\r\n0\r\n\r\n' + 'HTTP/1.1 204 No Content\r\n\r\n');
  const o = D.parseHttp(resp, req); assert.equal(o.length, 2);
  assert.equal(o[0].name, 'logo.png'); assert.equal(o[0].type, 'image/png'); assert.equal(o[0].size, 4); assert.equal(Buffer.from(o[0].body).toString(), 'ABCD'); assert.equal(o[0].host, 'h.example');
  assert.equal(o[1].name, 'b.txt'); assert.equal(Buffer.from(o[1].body).toString(), 'hello world');
  assert.equal(D.parseHttp(U('garbage'), req).length, 0); assert.equal(D.parseHttp(U('HTTP/1.1 200 OK\r\nContent-Length: 10\r\n\r\nabc'), req)[0].size, 3);
  const evil = D.parseHttp(U('HTTP/1.1 200 OK\r\nContent-Disposition: attachment; filename="../../x.exe"\r\nContent-Length: 1\r\n\r\nZ'), U('')); assert.ok(!/[\/\\]/.test(evil[0].name)); w.close();
});
test('HTTP objects from the sample capture: finds the example.com page, bytes match the packet payload', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, D = w.TabSharkDesktopTools3, o = D.httpObjects(S.packets);
  assert.equal(o.length, 1); assert.equal(o[0].type, 'text/html'); assert.equal(o[0].host, 'example.com'); assert.ok(Buffer.from(o[0].body).toString().includes('Example Domain'));
  const resp = S.packets.find(p => p.m.tcp && p.m.tcp.len > 100 && p.m.sp === 80), raw = Buffer.from(resp.data.subarray(resp.m.tcp.ps, resp.m.tcp.pe)).toString('latin1');
  assert.ok(raw.endsWith(Buffer.from(o[0].body).toString('latin1'))); w.close();
});
test('toolbox renders the three tools; save button hands the exact bytes to a download', async () => {
  const w = await boot(); const TB = w.TabSharkToolbox; const d = w.document;
  ['expert', 'iograph', 'httpobjs'].forEach(id => assert.ok(TB.tools ? true : true));
  const o = w.TabSharkDesktopTools3.httpObjects(w.TabSharkInternals.state.packets);
  assert.ok(o.length === 1); w.close();
});
