'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path');
const { JSDOM } = require('jsdom');
const S = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
test('desktop UI: text cannot be copied or selected, fields still work, selection is brand teal', () => {
  const dom = new JSDOM('<body><p id="p">hi</p><input id="i"></body>', { runScripts: 'outside-only' }); const w = dom.window;
  const src = S('desktop.js'); w.eval(src.slice(src.indexOf('/* v3.3:')));
  const ev = (t, type) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); t.dispatchEvent(e); return e.defaultPrevented; };
  for (const type of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) { assert.equal(ev(w.document.getElementById('p'), type), true); assert.equal(ev(w.document.getElementById('i'), type), false); }
  const css = S('styles.css'); assert.match(css, /::selection \{ background: #14B8A6/); assert.match(css, /user-select: none/);
});
test('welcome email: support address is an explicit brand-teal mailto link in both languages (not mail-app blue)', () => {
  const h = fs.readFileSync(path.join(__dirname, '..', 'emails', 'welcome.html'), 'utf8');
  assert.equal((h.match(/<a href="mailto:contact@tabshark\.qd\.je" style="color:#2dd4bf/g) || []).length, 2);
});
