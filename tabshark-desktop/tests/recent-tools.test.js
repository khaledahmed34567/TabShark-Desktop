'use strict';
/* The toolbox lists every tool the packs register. A reader who used a tool a minute ago should
   not have to search for it again, so the last few picks come first. A search hides that block:
   a query is about finding, not about history. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function load() {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.TextEncoder = TextEncoder;
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.fetch = () => Promise.reject(new Error('blocked'));
      w.XMLHttpRequest = function () {};
    } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js', 'toolkit.js']) w.eval(read(f));
  return w;
}
function pickTool(w, id) {
  w.TabSharkToolbox.open();
  const d = w.document;
  const btn = d.querySelector('.xtblist [data-tool="' + id + '"]');
  assert.ok(btn, 'the tool is in the list: ' + id);
  btn.click();
  return d;
}

test('a picked tool comes back at the top of the list next time', () => {
  const w = load();
  pickTool(w, 'protocols');
  w.TabSharkToolbox.open();
  const heads = [...w.document.querySelectorAll('.xtblist h4')].map((h) => h.textContent);
  assert.equal(heads[0], 'Recently used', 'the recent block is first');
  const firstBtn = w.document.querySelector('.xtblist [data-tool]');
  assert.equal(firstBtn.getAttribute('data-tool'), 'protocols');
});

test('the newest pick leads and a repeat does not duplicate', () => {
  const w = load();
  pickTool(w, 'protocols');
  pickTool(w, 'convs');
  pickTool(w, 'protocols');
  w.TabSharkToolbox.open();
  const ids = [...w.document.querySelectorAll('.xtblist [data-tool]')].slice(0, 3).map((b) => b.getAttribute('data-tool'));
  assert.equal(JSON.stringify(ids.slice(0, 2)), JSON.stringify(['protocols', 'convs']));
  assert.equal(ids.filter((x) => x === 'protocols').length, 1, 'no duplicate of the same tool');
});

test('searching hides the recent block', () => {
  const w = load();
  pickTool(w, 'protocols');
  w.TabSharkToolbox.open();
  const d = w.document, inp = d.querySelector('.xtbsearch');
  inp.value = 'dns'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  const heads = [...d.querySelectorAll('.xtblist h4')].map((h) => h.textContent);
  assert.equal(heads.indexOf('Recently used'), -1, 'no recent block while searching');
});

test('a tool that no longer exists is dropped from the recent list', () => {
  const w = load();
  w.localStorage.setItem('tabshark.recentTools', JSON.stringify(['gone-tool', 'protocols']));
  w.TabSharkToolbox.open();
  const ids = [...w.document.querySelectorAll('.xtblist [data-tool]')].map((b) => b.getAttribute('data-tool'));
  assert.equal(ids.indexOf('gone-tool'), -1);
  assert.equal(ids.indexOf('protocols'), 0);
});
