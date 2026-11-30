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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'filter-suggest.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('suggest: fields by prefix, operators after a field, values after an operator, logic after a value', async () => {
  const w = await boot(); const F = w.TabSharkFilterSuggest, S = (t, c) => Array.from(F.suggest(t, c).items);
  assert.deepEqual(S('tcp.p'), ['tcp.port']); assert.ok(S('tcp.fl').includes('tcp.flags.syn')); assert.ok(S('d').includes('dns') && S('d').includes('dns.qry.name'));
  assert.deepEqual(S('tcp.port '), ['==', '!=', '>', '<', '>=', '<=', 'contains']); assert.deepEqual(S('tcp.port !'), ['!=']);
  assert.ok(S('http.request.method == ').includes('"GET"')); assert.deepEqual(S('tcp.port == 80 '), ['&&', '||']); assert.deepEqual(S('tcp.port == 80 && ud'), ['udp', 'udp.srcport', 'udp.dstport', 'udp.port']);
  assert.deepEqual(S('tcp.port == "ab'), []); assert.ok(S('').includes('tcp')); assert.deepEqual(S('tcp'), ['tcp.srcport', 'tcp.dstport', 'tcp.port', 'tcp.len', 'tcp.seq', 'tcp.ack', 'tcp.window_size', 'tcp.flags.fin', 'tcp.flags.syn'].slice(0, 8)); w.close();
});
test('apply replaces only the token at the caret and keeps the rest', async () => {
  const w = await boot(); const F = w.TabSharkFilterSuggest, t = 'ip.addr == 1.2.3.4 && tcp.p || dns', c = 'ip.addr == 1.2.3.4 && tcp.p'.length, s = F.suggest(t, c);
  const r = F.apply(t, s, 'tcp.port'); assert.equal(r.text, 'ip.addr == 1.2.3.4 && tcp.port  || dns'.replace('port  ||', 'port  ||')); assert.equal(r.caret, 'ip.addr == 1.2.3.4 && tcp.port '.length); w.close();
});
test('every suggested field is understood by the real filter engine', async () => {
  const w = await boot(); const F = w.TabSharkFilterSuggest, App = w.TabSharkInternals, bad = [];
  F.FIELDS.forEach(f => { App.setFilter(f + ' == 1'); const err = w.document.getElementById('filter').classList.contains('bad') || /error|unknown|unexpected/i.test((w.document.getElementById('filter-msg') || { textContent: '' }).textContent); if (err) bad.push(f); });
  App.setFilter('nonsense.field == 1'); assert.ok(w.document.getElementById('filter-msg').textContent.length > 0, 'negative control must show an error');
  assert.deepEqual(bad, []); w.close();
});
test('keyboard: typing shows the list, Tab accepts the first item and the filter applies', async () => {
  const w = await boot(); const d = w.document, inp = d.getElementById('filter'), box = d.getElementById('filter-suggest');
  inp.value = 'tcp.po'; inp.setSelectionRange(6, 6); inp.dispatchEvent(new w.Event('input', { bubbles: true })); assert.equal(box.style.display, 'block'); assert.equal(box.children[0].textContent, 'tcp.port');
  inp.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })); assert.equal(inp.value, 'tcp.port ');
  assert.equal(box.children[0].textContent, '=='); w.close();
});
