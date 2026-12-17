'use strict';
/* The protocol tree in Arabic: layer names, the frame line, its children, and the field labels
   the web build's dictionary covers. Anything without an entry stays English. */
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
  /* the app loads the Arabic tree dictionary with the shell; without it every row keeps its English */
  for (const f of ['app.js', 'i18n.js', 'pack36b.js']) w.eval(read(f));
  await w.TabSharkApp.loadSample();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return w;
}
const labels = (w) => Array.from(w.document.querySelectorAll('#tree .trow .tl')).map((e) => e.textContent);

test('the frame line is Arabic and has no parentheses around the counts', async () => {
  const w = await loaded('ar');
  w.TabSharkInternals.selectView(0, true);
  await tick(200);
  const first = labels(w)[0];
  assert.match(first, /^الإطار 1: /);
  assert.ok(first.includes('بايت على السلك'), 'bytes on wire in Arabic');
  assert.ok(!first.includes('('), 'no parentheses around a number plus an Arabic unit');
  w.close();
});

test('layer names are Arabic, and a layer keeps its data after the name', async () => {
  const w = await loaded('ar');
  w.TabSharkInternals.selectView(0, true);
  await tick(200);
  const all = labels(w).join('\n');
  assert.ok(all.includes('بروتوكول تحليل العناوين (طلب)'), 'the ARP layer name is Arabic');
  assert.ok(all.includes('إيثرنت II'), 'Ethernet II keeps its II');
  const eth = labels(w).find((s) => s.startsWith('إيثرنت II'));
  assert.ok(eth && eth.includes('ff:ff:ff:ff:ff:ff'), 'the addresses stay exactly as captured');
  assert.ok(eth.includes('\u2068'), 'the Latin tail is isolated so it cannot drag the Arabic name');
  w.close();
});

test('the frame children use the Arabic labels from the map', async () => {
  const w = await loaded('ar');
  w.TabSharkInternals.selectView(0, true);
  await tick(200);
  const all = labels(w);
  ['وقت الوصول', 'وقت الإيبوك', 'الوقت منذ أول حزمة', 'رقم الإطار', 'طول الإطار', 'الطول الملتقط', 'البروتوكولات داخل الإطار']
    .forEach((s) => assert.ok(all.includes(s), s + ' is present'));
  w.close();
});

test('field labels the dictionary covers are Arabic, captured text stays as captured', async () => {
  const w = await loaded('ar');
  w.TabSharkInternals.selectView(2, true);
  await tick(200);
  const all = labels(w);
  assert.ok(all.includes('منفذ المصدر'), 'Source Port is Arabic');
  assert.ok(all.includes('منفذ الوجهة'), 'Destination Port is Arabic');
  assert.ok(all.includes('مُعرِّف المعاملة'), 'Transaction ID is Arabic');
  assert.ok(all.includes('النوع'), 'Type is Arabic');
  assert.ok(all.some((s) => s.includes('example.com') && s.includes('النوع') && s.includes('الفئة')), 'a DNS answer keeps the name and translates the words around it');
  w.close();
});

test('an HTTP request line is a captured value and stays exactly as captured', async () => {
  const w = await loaded('ar');
  w.TabSharkInternals.selectView(7, true);
  await tick(200);
  const all = labels(w);
  assert.ok(all.some((s) => s.includes('GET / HTTP/1.1')), 'the request line is untouched');
  assert.ok(all.includes('طريقة الطلب'), 'the label beside it is Arabic');
  w.close();
});

test('in English the tree is untouched', async () => {
  const w = await loaded('en');
  w.TabSharkInternals.selectView(0, true);
  await tick(200);
  const all = labels(w);
  assert.ok(all[0].startsWith('Frame 1: '), 'the English frame line is unchanged');
  assert.ok(all.includes('Address Resolution Protocol (request)'));
  assert.ok(all.includes('Arrival Time'));
  w.close();
});

test('a right-to-left tree row does not translate values', async () => {
  const w = await loaded('ar');
  w.TabSharkInternals.selectView(0, true);
  await tick(200);
  const row = Array.from(w.document.querySelectorAll('#tree .trow')).find((r) => (r.querySelector('.tl') || {}).textContent === 'رقم الإطار');
  assert.ok(row, 'the frame number row is there');
  const shown = ((row.querySelector('.tv') || {}).textContent || '').replace(/[\u2066-\u2069]/g, '');
  assert.equal(shown, '1', 'the value is the number, not translated (the isolates around it are stripped here)');
  w.close();
});
