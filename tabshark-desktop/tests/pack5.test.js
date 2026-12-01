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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'analysis-pro.js', 'dns-insight.js', 'tls-insight.js', 'tcp-health.js', 'udp-flows.js', 'perf-tools.js', 'tcp-options.js', 'kit.js', 'pack1.js', 'pack2.js', 'pack3.js', 'pack4.js', 'pack5.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
const mk = (no, sp, dp, fl, win, opts) => ({ no, rel_t: no / 100, origLen: 60, m: { l4: 'tcp', ipSrc: sp > dp ? '10.0.0.1' : '10.0.0.2', ipDst: sp > dp ? '10.0.0.2' : '10.0.0.1', sp, dp, opts: opts || '', tcp: { flags: fl, win, len: 0 } } });
const J = x => JSON.stringify(x);
const pk = (no, t, len, m) => ({ no, rel_t: t, origLen: len, m: Object.assign({ proto: 'TCP', l4: 'tcp', ipSrc: '10.0.0.1', ipDst: '10.0.0.2', sp: 5000, dp: 80 }, m || {}) });
const count = (s, re) => (s.match(re) || []).length;
test('protocol share keeps top 7 and groups the rest', async () => {
  const w = await boot(); const P = []; for (let i = 0; i < 9; i++) for (let j = 0; j <= 9 - i; j++) P.push(pk(P.length + 1, P.length, 100, { proto: 'P' + i }));
  const r = w.TabSharkPack5.protoShare(P); assert.equal(r.length, 8); assert.equal(r[0].k, 'P0'); assert.equal(r[7].k, 'Other'); assert.equal(r[7].n, 3 + 2); assert.equal(r.reduce((n, x) => n + x.n, 0), P.length);
  const svg = w.TabSharkPack5.svg.pie(r, x => x); assert.equal(count(svg, /data-xc-slice=/g), 8); assert.ok(!/style=/.test(svg)); w.close();
});
test('talkers, size histogram and matrix add up', async () => {
  const w = await boot(); const P = [pk(1, 0, 100), pk(2, 1, 1600), pk(3, 2, 60, { ipSrc: '10.0.0.2', ipDst: '10.0.0.1' }), pk(4, 3, 700, { ipSrc: '10.0.0.3', ipDst: '10.0.0.1' })];
  const t1 = w.TabSharkPack5.talkers(P, 10); assert.equal(t1[0].k, '10.0.0.1'); assert.equal(t1[0].s, 1700); assert.equal(t1[0].r, 760);
  const h = w.TabSharkPack5.sizeHist(P); assert.equal(h.reduce((n, x) => n + x.n, 0), 4); assert.equal(h.find(x => x.k === '1518+').n, 1); assert.equal(h.find(x => x.k === '<64').n, 1); assert.equal(h.find(x => x.k === '512-1023').n, 1);
  const m = w.TabSharkPack5.matrix(P, 8); const i1 = m.hosts.indexOf('10.0.0.1'), i2 = m.hosts.indexOf('10.0.0.2'); assert.equal(m.M[i1][i2], 1700); assert.equal(m.M[i2][i1], 60); assert.equal(count(w.TabSharkPack5.svg.matrix(m), /data-xc-cell=/g), m.hosts.length ** 2); w.close();
});
test('protocols over time buckets every packet once; gantt spans first to last', async () => {
  const w = await boot(); const P = []; for (let i = 0; i < 40; i++) P.push(pk(i + 1, i, 100, { proto: i < 20 ? 'TCP' : 'UDP', sp: i < 30 ? 5000 : 6000 }));
  const d = w.TabSharkPack5.protoTime(P, 20); assert.equal(d.rows.length, 20); assert.equal(d.rows.reduce((n, o) => n + Object.keys(o).reduce((m2, k) => m2 + o[k], 0), 0), 40); assert.equal(d.top.length, 2); assert.equal(d.rows[0].TCP, 2);
  const g = w.TabSharkPack5.gantt(P, 12); assert.equal(g.length, 2); assert.equal(g[0].n, 30); assert.equal(g[0].a, 0); assert.equal(g[0].b, 29); assert.equal(count(w.TabSharkPack5.svg.gantt(g), /data-xc-bar=/g), 2); w.close();
});
test('all six charts render in English and Arabic with no inline styles', async () => {
  for (const lang of ['en', 'ar']) { const w = await boot(lang), T = w.TabSharkToolbox.tools.filter(x => x.id.startsWith('p5')); assert.equal(T.length, 6);
    for (const x of T) { const h = x.out({}); assert.ok(h.includes('<svg'), x.id); assert.ok(!/style=|undefined|NaN/.test(h), x.id + ' ' + lang); } w.close(); }
});
