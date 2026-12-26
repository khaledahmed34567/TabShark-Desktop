'use strict';
/* Accessibility: packet rows read as sentences, and tree items say whether they are open. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }

const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));

async function loaded(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', lang || 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  for (const f of ['app.js', 'i18n.js']) w.eval(read(f));
  await w.TabSharkApp.loadSample();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return w;
}

test('each packet row carries a spoken label with its number, protocol and endpoints', async () => {
  const w = await loaded('en');
  const rows = w.document.querySelectorAll('#vrows .row');
  assert.ok(rows.length > 3, 'rows are rendered');
  const label = rows[0].getAttribute('aria-label');
  assert.match(label, /^Packet 1, /);
  assert.ok(label.includes(' to '), 'endpoints are joined with a word');
  assert.equal(rows[0].getAttribute('role'), 'row');
});

test('the selected row says it is selected', async () => {
  const w = await loaded('en');
  w.TabSharkInternals.selectView(1, true);
  await tick(120);
  const rows = Array.from(w.document.querySelectorAll('#vrows .row'));
  const sel = rows.filter((r) => r.getAttribute('aria-selected') === 'true');
  assert.equal(sel.length, 1, 'exactly one row is selected');
});

test('in Arabic the label uses Arabic words', async () => {
  const w = await loaded('ar');
  const rows = w.document.querySelectorAll('#vrows .row');
  assert.match(rows[0].getAttribute('aria-label'), /^حزمة 1، /);
  assert.ok(rows[0].getAttribute('aria-label').includes(' إلى '));
});

test('tree items with children say whether they are open', async () => {
  const w = await loaded('en');
  w.TabSharkInternals.selectView(0, true);
  await tick(200);
  const items = Array.from(w.document.querySelectorAll('#tree [role="treeitem"]'));
  assert.ok(items.length > 2, 'the tree is built');
  const withState = items.filter((r) => r.hasAttribute('aria-expanded'));
  assert.ok(withState.length > 0, 'openable items expose aria-expanded');
  withState.forEach((r) => assert.ok(['true', 'false'].includes(r.getAttribute('aria-expanded'))));
  items.forEach((r) => assert.ok(r.getAttribute('aria-label'), 'every item has a label'));
});

test('a signed-out window opens nothing at all', async () => {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js']) w.eval(read(f));
  /* The gate is on the control, so this presses the control the way a person would. */
  const btn = w.document.getElementById('btn-sample');
  assert.ok(btn, 'the sample button exists');
  btn.dispatchEvent(new w.Event('click'));
  await tick(300);
  assert.equal(w.TabSharkInternals.state.packets.length, 0, 'nothing was parsed');
  assert.equal(w.document.querySelectorAll('#vrows .row').length, 0, 'no rows appeared');
});
