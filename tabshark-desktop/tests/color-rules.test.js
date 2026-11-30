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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'color-rules.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  w.TabSharkApp.loadSample(); for (let i = 0; i < 40 && !(w.TabSharkInternals.state.packets || []).length; i++) await new Promise(r => setTimeout(r, 50));
  return w;
}
test('rule parsing and matching on the sample capture', async () => {
  const w = await boot(); const C = w.TabSharkColorRules, P = w.TabSharkInternals.state.packets;
  assert.equal(C.parseRule('proto:dns').kind, 'proto'); assert.equal(C.parseRule('error').kind, 'error'); assert.equal(C.parseRule('port:99999x'), null); assert.equal(C.parseRule('nonsense'), null); assert.equal(C.parseRule('ip:'), null);
  const n = (rule) => P.filter(p => C.matches(C.parseRule(rule), p)).length;
  assert.equal(n('proto:dns'), P.filter(p => p.m.proto === 'DNS').length); assert.ok(n('proto:dns') > 0);
  assert.equal(n('error'), P.filter(p => p.m.error).length); assert.ok(n('error') > 0);
  assert.equal(n('port:80'), P.filter(p => p.m.sp === 80 || p.m.dp === 80).length); assert.ok(n('port:80') > 0);
  assert.equal(n('ip:192.168.1.10'), P.filter(p => p.m.ipSrc === '192.168.1.10' || p.m.ipDst === '192.168.1.10').length); assert.ok(n('info:example') > 0); w.close();
});
test('first matching rule wins; unknown colour is ignored', async () => {
  const w = await boot(); const C = w.TabSharkColorRules, p = { m: { proto: 'DNS', info: 'x' } };
  assert.equal(C.pick([{ kind: 'proto', value: 'dns', color: 'red' }, { kind: 'info', value: 'x', color: 'blue' }], p).color, 'red');
  assert.equal(C.pick([{ kind: 'proto', value: 'dns', color: 'nope' }, { kind: 'info', value: 'x', color: 'blue' }], p).color, 'blue'); w.close();
});
test('rows are painted after render, only matching rows, and survive re-render', async () => {
  const w = await boot(); const C = w.TabSharkColorRules, d = w.document, S = w.TabSharkInternals.state;
  Object.defineProperty(d.getElementById('plist'), 'clientHeight', { value: 900, configurable: true });
  C.setRules([{ kind: 'proto', value: 'dns', color: 'green' }, { kind: 'error', value: '', color: 'red' }]);
  w.TabSharkInternals.renderRows(); await new Promise(r => setTimeout(r, 50));
  const rows = [...d.querySelectorAll('#vrows .row')]; assert.ok(rows.length > 5);
  rows.forEach(r => { const p = S.packets[S.view[Number(r.dataset.v)]], exp = C.pick(C.getRules(), p); assert.equal(r.getAttribute('data-color'), exp ? exp.color : null); if (exp) assert.ok(r.style.background.includes('rgba')); else assert.equal(r.style.background, ''); });
  assert.ok(rows.some(r => r.getAttribute('data-color') === 'green') && rows.some(r => !r.getAttribute('data-color')));
  C.setRules([]); w.TabSharkInternals.renderRows(); await new Promise(r => setTimeout(r, 50)); assert.equal(d.querySelectorAll('#vrows [data-color]').length, 0); w.close();
});
test('toolbox UI: add through the form, persists to storage, delete removes it', async () => {
  const w = await boot(); const d = w.document, C = w.TabSharkColorRules; w.TabSharkToolbox.open('colorrules');
  d.getElementById('xcr-rule').value = 'bogus'; d.querySelector('[data-xcr-add]').click(); assert.ok(d.getElementById('xcr-msg').textContent.length > 0); assert.equal(C.getRules().length, 0);
  d.getElementById('xcr-rule').value = 'proto:tcp'; d.getElementById('xcr-color').value = 'blue'; d.querySelector('[data-xcr-add]').click();
  assert.equal(C.getRules().length, 1); assert.deepEqual(JSON.parse(w.localStorage.getItem('tabshark.colorrules')).map(r => r.kind + ':' + r.value + ':' + r.color), ['proto:tcp:blue']);
  assert.ok(d.querySelector('.xtbout').textContent.includes('proto:tcp')); d.querySelector('[data-xcr-del]').click(); assert.equal(C.getRules().length, 0); assert.equal(w.localStorage.getItem('tabshark.colorrules'), '[]'); w.close();
});
