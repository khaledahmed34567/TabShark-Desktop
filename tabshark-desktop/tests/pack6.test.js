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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'pack6.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const pk = (no, t, len, m) => ({ no, rel_t: t, origLen: len, m: Object.assign({ proto: 'TCP', l4: 'tcp', protos: ['frame', 'eth', 'ip', 'tcp'], ipSrc: '10.0.0.1', ipDst: '10.0.0.2', sp: 5000, dp: 80, ethSrc: '08:00:27:aa:bb:cc', ethDst: 'ff:ff:ff:ff:ff:ff' }, m || {}) });
test('macs: vendor hint, random bit, multicast, broadcast', async () => {
  const w = await boot(); const P = [pk(1, 0, 60), pk(2, 1, 60, { ethSrc: 'da:a1:19:00:00:01', ethDst: '01:00:5e:00:00:fb' }), pk(3, 2, 60, { ethSrc: 'b8:27:eb:11:22:33', ethDst: '3c:22:fb:7a:10:5e' })];
  const R = w.TabSharkPack6.macs(P), g = mac => R.rows.find(r => r.c[0] === mac).c;
  assert.equal(g('08:00:27:aa:bb:cc')[1], 'Global (manufacturer)'); assert.equal(g('08:00:27:aa:bb:cc')[2], 'VirtualBox'); assert.equal(g('da:a1:19:00:00:01')[1], 'Private or random'); assert.equal(g('01:00:5e:00:00:fb')[1], 'Multicast'); assert.equal(g('ff:ff:ff:ff:ff:ff')[1], 'Broadcast'); assert.equal(g('b8:27:eb:11:22:33')[2], 'Raspberry Pi'); assert.equal(R.sum[1][1], 1); w.close();
});
test('hier builds the tree with exact counts', async () => {
  const w = await boot(); const P = [pk(1, 0, 100), pk(2, 1, 200, { protos: ['frame', 'eth', 'ip', 'tcp', 'http'] }), pk(3, 2, 50, { protos: ['frame', 'eth', 'arp'] })];
  const R = w.TabSharkPack6.hier(P), g = name => R.rows.find(r => r.c[0].trim() === name).c; assert.equal(g('frame')[1], 3); assert.equal(g('eth')[1], 3); assert.equal(g('ip')[1], 2); assert.equal(g('tcp')[3], 300); assert.equal(g('http')[1], 1); assert.equal(g('arp')[1], 1); assert.equal(g('frame')[2], '100.0%'); assert.ok(R.rows.find(r => r.c[0].trim() === 'http').c[0].startsWith('\u00a0'.repeat(12))); w.close();
});
test('idle finds the longest silence and where it started', async () => {
  const w = await boot(); const P = [pk(1, 0, 60), pk(2, 1, 60), pk(3, 9, 60), pk(4, 10, 60), pk(5, 5, 60, { sp: 6000 })];
  const R = w.TabSharkPack6.idle(P); assert.equal(R.rows.length, 1); assert.equal(R.rows[0].c[2], '8.000'); assert.equal(R.rows[0].c[3], '1.000'); assert.equal(R.rows[0].no, 3); w.close();
});
test('conversation filters are valid and the button applies them', async () => {
  const w = await boot(); const R = w.TabSharkPack6.convfilters([pk(1, 0, 60), pk(2, 1, 60), pk(3, 2, 60, { ipSrc: '10.0.0.2', ipDst: '10.0.0.1', sp: 80, dp: 5000 })]);
  assert.equal(R.rows[0].f, 'ip.addr == 10.0.0.1 && ip.addr == 10.0.0.2 && tcp.port == 5000 && tcp.port == 80'); assert.equal(R.rows[0].c[1], 3);
  const S = w.TabSharkInternals.state, h = w.TabSharkToolbox.tools.find(x => x.id === 'p6convfilters').out({}); assert.ok(h.includes('data-xk-filter="ip.addr =='));
  const first = S.packets.find(p => p.m.l4 === 'tcp'), m = first.m, f = 'ip.addr == ' + m.ipSrc + ' && ip.addr == ' + m.ipDst + ' && tcp.port == ' + m.sp + ' && tcp.port == ' + m.dp;
  const b = w.document.createElement('button'); b.setAttribute('data-xk-filter', f); w.document.body.appendChild(b); b.click(); assert.equal(w.document.getElementById('filter').value, f); assert.ok(S.view.length > 0 && S.view.length < S.packets.length); assert.ok(S.view.every(i => S.packets[i].m.l4 === 'tcp')); w.close();
});
test('size by protocol and halves', async () => {
  const w = await boot(); const P = [pk(1, 0, 100), pk(2, 1, 300), pk(3, 2, 50, { proto: 'UDP' }), pk(4, 3, 70, { proto: 'UDP', ipSrc: '10.0.0.9' })];
  const S = w.TabSharkPack6.sizebyproto(P); assert.equal(S.rows[0].c.join(','), 'TCP,2,100,200.0,300'); assert.equal(S.rows[1].c.join(','), 'UDP,2,50,60.0,70');
  const H = w.TabSharkPack6.halves(P); assert.equal(H.rows[0].c.join(','), 'Packets,2,2,0'); assert.equal(H.rows[1].c.join(','), 'Bytes,400,120,-280'); assert.equal(H.sum[0][1], 1); assert.equal(H.sum[1][1], 1); w.close();
});
test('all six pack6 tools render on the sample in English and Arabic', async () => {
  for (const lang of ['en', 'ar']) { const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p6')); assert.equal(T.length, 6);
    for (const x of T) { const h = x.out({}); assert.ok(h.length > 60, x.id); assert.ok(!/undefined|NaN|Infinity/.test(h), x.id + ' ' + lang); } w.close(); }
});
