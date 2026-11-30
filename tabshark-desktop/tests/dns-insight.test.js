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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'dns-insight.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('DNS insight on the sample: pairs match, latency from timestamps, NXDOMAIN counted as failed', async () => {
  const w = await boot(); const S = w.TabSharkInternals.state, A = w.TabSharkDnsInsight.analyze(S.packets);
  const dnsQ = S.packets.filter(p => p.m.proto === 'DNS' && /query 0x/.test(p.m.info) && !/response/.test(p.m.info)).length, dnsR = S.packets.filter(p => p.m.proto === 'DNS' && /response/.test(p.m.info));
  assert.equal(A.queries, dnsQ); assert.ok(A.queries >= 1); assert.equal(A.answered + A.unanswered, A.queries);
  A.rows.filter(r => r.ms !== null).forEach(r => { const q = S.packets.find(p => p.no === r.q), s = S.packets.find(p => p.no === r.r); assert.ok(Math.abs(r.ms - (s.rel_t - q.rel_t) * 1000) < 1e-6); assert.ok(r.ms >= 0); });
  assert.equal(A.failed, dnsR.filter(p => p.m.error).length); w.close();
});
test('DNS insight: unanswered query, orphan response, id mismatch kept apart (synthetic)', async () => {
  const w = await boot(); const mk = (no, t, info, src, dst, name, err) => ({ no, rel_t: t, m: { proto: 'DNS', info, ipSrc: src, ipDst: dst, dnsNames: [name], dns: { qtype: 'A' }, error: !!err, errKind: err ? 'DNS No such name' : undefined } });
  const P = [mk(1, 0, 'Standard query 0x0001 A a.com', '10.0.0.1', '10.0.0.2', 'a.com'), mk(2, 0.01, 'Standard query 0x0002 A b.com', '10.0.0.1', '10.0.0.2', 'b.com'), mk(3, 0.05, 'Standard query response 0x0002 No such name A b.com', '10.0.0.2', '10.0.0.1', 'b.com', true), mk(4, 0.2, 'Standard query response 0x0009 A z.com A 1.1.1.1', '10.0.0.2', '10.0.0.1', 'z.com')];
  const A = w.TabSharkDnsInsight.analyze(P); assert.equal(A.queries, 2); assert.equal(A.unanswered, 1); assert.equal(A.failed, 1); assert.equal(A.rows.find(r => r.name === 'b.com').status, 'No such name'); assert.ok(Math.abs(A.rows.find(r => r.name === 'b.com').ms - 40) < 1e-6);
  assert.equal(A.rows.find(r => r.name === 'z.com').status, 'Response without query'); assert.equal(A.rows.find(r => r.name === 'a.com').status, 'No response'); w.close();
});
test('toolbox renders the DNS table with totals', async () => {
  const w = await boot(); const tool = w.TabSharkToolbox.tools.find(x => x.id === 'dnsinsight'), h = tool.out({});
  assert.ok(h.includes('example.com')); assert.ok(/data-xdi="Queries">[1-9]/.test(h)); assert.ok(h.includes('data-xdi-go')); w.close();
});
