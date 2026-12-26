'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', lang || 'en');
    } });
  const w = dom.window;
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
const tick = ms => new Promise(r => setTimeout(r, ms));
async function loaded(lang) {
  const w = boot(lang);
  w.document.getElementById('btn-sample').click();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  assert.ok(w.TabSharkInternals.state.packets.length > 20);
  return w;
}
const bad = /undefined|NaN|\[object/;

test('there are 70+ tools in total and the new groups exist', async () => {
  const w = await loaded(); const tl = w.TabSharkToolbox.tools;
  assert.ok(tl.length >= 70, 'total ' + tl.length);
  assert.ok(tl.filter(x => x.g === 'p').length >= 8); assert.ok(tl.filter(x => x.g === 's').length >= 8);
  assert.equal(new Set(tl.map(x => x.id)).size, tl.length, 'ids unique');
});
test('packet formats are exact', async () => {
  const w = await loaded(), M = w.TabSharkToolbox.more, p = w.TabSharkInternals.state.packets[0];
  const hex = M.formatPacket(p, 'hex stream'); assert.equal(hex.length, p.data.length * 2);
  assert.equal(Buffer.from(hex, 'hex').equals(Buffer.from(p.data)), true);
  assert.equal(Buffer.from(M.formatPacket(p, 'Base64'), 'base64').equals(Buffer.from(p.data)), true);
  assert.match(M.formatPacket(p, 'C array'), new RegExp('packet\\[' + p.data.length + '\\]'));
  assert.equal(M.formatPacket(p, 'Python bytes'), 'packet = bytes.fromhex("' + hex + '")');
  assert.equal(JSON.parse(M.formatPacket(p, 'JSON summary')).number, p.no);
  assert.equal(M.formatPacket(p, 'hex dump').split('\n').length, Math.ceil(p.data.length / 16));
});
test('byte inspector, entropy, strings', async () => {
  const w = await loaded(), M = w.TabSharkToolbox.more, fake = { data: new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x41]) };
  const r = M.inspect(fake, 0, 4); assert.equal(r.hex, '01 02 03 04'); assert.equal(r.be, 16909060); assert.equal(r.le, 67305985); assert.equal(r.left, 1);
  assert.equal(M.inspect(fake, 99, 1), null);
  assert.equal(M.entropy(new Uint8Array(100)), 0); const all = new Uint8Array(256).map((_, i) => i); assert.ok(Math.abs(M.entropy(all) - 8) < 1e-9);
  assert.deepEqual(JSON.parse(JSON.stringify(M.strings(new Uint8Array([0, 72, 101, 108, 108, 111, 0, 65, 66, 0]), 4))), ['Hello']);
});
test('IPv4 header checksum verification is right, and detects a corrupted header', async () => {
  const w = await loaded(), M = w.TabSharkToolbox.more;
  const hdr = [0x45, 0, 0, 0x73, 0, 0, 0x40, 0, 0x40, 0x11, 0xb8, 0x61, 0xc0, 0xa8, 0, 1, 0xc0, 0xa8, 0, 0xc7];
  const d = new Uint8Array(14 + 20 + 8); d.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0], 0); d.set(hdr, 14);
  assert.equal(M.ipChecksum({ data: d }).valid, true);
  d[30] ^= 1; assert.equal(M.ipChecksum({ data: d }).valid, false);
  assert.equal(M.ipChecksum({ data: new Uint8Array(10) }), null);
});
test('explain describes handshake packets, notes persist per packet, health in range', async () => {
  const w = await loaded(), M = w.TabSharkToolbox.more, P = w.TabSharkInternals.state.packets;
  const syn = P.find(p => p.m.tcp && (p.m.flags & 2) && !(p.m.flags & 16)); assert.ok(syn);
  assert.match(M.explain(syn).join(' '), /SYN/); const sa = P.find(p => p.m.tcp && (p.m.flags & 18) === 18); if (sa) assert.match(M.explain(sa).join(' '), /SYN\+ACK/);
  const dns = P.find(p => p.m.dns); assert.match(M.explain(dns).join(' '), /DNS/);
  M.setNote(5, 'look at this'); assert.equal(M.getNote(5), 'look at this'); M.setNote(5, ''); assert.equal(M.getNote(5), '');
  const h = M.health(P); assert.ok(h.score >= 0 && h.score <= 100); assert.ok(M.analysisText(P).includes('Packets: ' + P.length));
  assert.ok(M.streams(P).length >= 1); assert.deepEqual(JSON.parse(JSON.stringify(M.dupes([P[0], P[0]].map((p, i) => ({ no: i + 1, data: p.data }))))), [{ no: 2, of: 1 }]);
});
test('every tool renders clean output with a packet selected, and with nothing selected', async () => {
  const w = await loaded(), d = w.document; w.TabSharkInternals.selectView(0, true);
  d.getElementById('xb-toolbox').click(); const dlg = d.getElementById('xtoolbox');
  for (const tool of w.TabSharkToolbox.tools) { dlg.querySelector('[data-tool="' + tool.id + '"]').click(); const o = dlg.querySelector('.xtbout').innerHTML; assert.ok(!bad.test(o), tool.id + ': ' + o.slice(0, 160)); }
  const w2 = boot(); w2.document.getElementById('xb-toolbox').click(); const d2 = w2.document.getElementById('xtoolbox');
  for (const tool of w2.TabSharkToolbox.tools) { d2.querySelector('[data-tool="' + tool.id + '"]').click(); assert.ok(!bad.test(d2.querySelector('.xtbout').innerHTML), tool.id); }
  d2.querySelector('[data-tool="copyas"]').click(); assert.match(d2.querySelector('.xtbout').textContent, /Open a capture first|Select a packet/);
});
test('typing a note saves it and it shows in All my notes with a jump button', async () => {
  const w = await loaded(), d = w.document; w.TabSharkInternals.selectView(2, true);
  const no = w.TabSharkInternals.state.packets[w.TabSharkInternals.state.view[2]].no;
  d.getElementById('xb-toolbox').click(); let dlg = d.getElementById('xtoolbox'); dlg.querySelector('[data-tool="note"]').click();
  const ta = dlg.querySelector('textarea'); ta.value = 'suspicious reset'; ta.dispatchEvent(new w.Event('input', { bubbles: true }));
  dlg.querySelector('[data-tool="allnotes"]').click(); assert.match(dlg.querySelector('.xtbout').textContent, /suspicious reset/);
  dlg.querySelector('.xtbout [data-no="' + no + '"]').click(); assert.equal(d.getElementById('xtoolbox'), null);
  assert.equal(w.TabSharkInternals.state.packets[w.TabSharkInternals.state.view[w.TabSharkInternals.state.sel]].no, no);
  d.getElementById('xb-toolbox').click(); dlg = d.getElementById('xtoolbox'); dlg.querySelector('[data-tool="note"]').click(); assert.equal(dlg.querySelector('textarea').value, 'suspicious reset');
});
test('recent filters are remembered; glossary searches in English and Arabic', async () => {
  const w = await loaded(), d = w.document, f = d.getElementById('filter');
  f.value = 'tcp.port == 80'; w.TabSharkInternals.applyFilter('tcp.port == 80'); f.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter' })); await tick(20);
  d.getElementById('xb-toolbox').click(); const dlg = d.getElementById('xtoolbox'); dlg.querySelector('[data-tool="recent"]').click();
  assert.match(dlg.querySelector('.xtbout').textContent, /tcp\.port == 80/);
  dlg.querySelector('[data-tool="glossary"]').click(); const q = dlg.querySelector('[data-k="q"]'); q.value = 'syn'; q.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match(dlg.querySelector('.xtbout').textContent, /opens a connection/);
  const wa = await loaded('ar'); wa.document.getElementById('xb-toolbox').click(); const da = wa.document.getElementById('xtoolbox'); da.querySelector('[data-tool="glossary"]').click();
  assert.match(da.querySelector('.xtbout').textContent, /علم TCP لفتح اتصال/); assert.match(da.textContent, /الحزمة المحددة/);
});
