'use strict';
/* Filter history: the filter box remembers what you finished with, and the arrows walk it. */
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

async function loaded(seed) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', 'en');
    if (seed) w.localStorage.setItem('tabshark.filterHistory', seed);
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
  } });
  const w = dom.window;
  for (const f of ['app.js', 'i18n.js']) w.eval(read(f));
  await w.TabSharkApp.loadSample();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return w;
}

const key = (w, k) => {
  const box = w.document.getElementById('filter');
  box.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
};

test('enter stores the filter and arrow up brings it back', async () => {
  const w = await loaded();
  const box = w.document.getElementById('filter');
  box.value = 'udp'; key(w, 'Enter'); await tick(80);
  box.value = 'tcp'; key(w, 'Enter'); await tick(80);
  const stored = JSON.parse(w.localStorage.getItem('tabshark.filterHistory'));
  assert.equal(stored[0], 'tcp', 'most recent first');
  assert.equal(stored[1], 'udp');
  box.value = '';
  key(w, 'ArrowUp'); await tick(80);
  assert.equal(box.value, 'tcp', 'the newest filter comes back first');
  assert.equal(w.TabSharkInternals.state.filterText, 'tcp', 'and the list is filtered by it');
  key(w, 'ArrowUp'); await tick(80);
  assert.equal(box.value, 'udp', 'the older one next');
  w.close();
});

test('arrow down walks forward and gives the typed draft back', async () => {
  const w = await loaded();
  const box = w.document.getElementById('filter');
  box.value = 'dns'; key(w, 'Enter'); await tick(80);
  box.value = 'half-typed';
  key(w, 'ArrowUp'); await tick(60);
  assert.equal(box.value, 'dns');
  key(w, 'ArrowDown'); await tick(60);
  assert.equal(box.value, 'half-typed', 'the draft is restored');
  w.close();
});

test('an empty history leaves the box alone', async () => {
  const w = await loaded();
  const box = w.document.getElementById('filter');
  box.value = 'arp';
  key(w, 'ArrowUp'); await tick(60);
  assert.equal(box.value, 'arp');
  w.close();
});

test('a stored history from an earlier session is recalled', async () => {
  const w = await loaded(JSON.stringify(['http', 'icmp']));
  const box = w.document.getElementById('filter');
  key(w, 'ArrowUp'); await tick(80);
  assert.equal(box.value, 'http');
  w.close();
});

test('the same filter is not stored twice, and blanks are ignored', async () => {
  const w = await loaded(JSON.stringify(['tcp']));
  const box = w.document.getElementById('filter');
  box.value = 'tcp'; key(w, 'Enter'); await tick(60);
  box.value = '   '; key(w, 'Enter'); await tick(60);
  const stored = JSON.parse(w.localStorage.getItem('tabshark.filterHistory'));
  assert.equal(stored.length, 1, 'no duplicate, no blank');
  assert.equal(stored[0], 'tcp');
  w.close();
});
