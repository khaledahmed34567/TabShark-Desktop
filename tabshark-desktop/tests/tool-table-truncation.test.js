'use strict';
/* A tool table stops at 200 rows. A reader has to be told that, in the language they are reading,
   or the table quietly claims the capture has 200 rows in it. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js']) w.eval(read(f));
  await w.TabSharkApp.loadSample();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return w;
}

function register(w, count) {
  w.TabSharkKit.define({
    id: 'wide', n: 'Wide table', ar: 'جدول واسع', cols: ['A', 'B'],
    desc: 'A tool with many rows.', descAr: 'أداة بصفوف كثيرة.', tr: {},
    fn: function () {
      const rows = [];
      for (let i = 0; i < count; i++) rows.push({ c: [i + 1, 'x'] });
      return { rows: rows, sum: [], emptyNote: 'none' };
    }
  });
  return (w.TabSharkToolbox.tools || []).find((x) => x.id === 'wide');
}

test('a table longer than 200 rows says how many it is showing, in English', async () => {
  const w = await loaded('en');
  const tool = register(w, 250);
  const html = tool.out();
  assert.equal((html.match(/<tr>/g) || []).length, 201, '200 rows plus the header row');
  assert.ok(/Showing the first/.test(html), 'the note is there');
  assert.ok(/250/.test(html), 'and names the real total');
  w.close();
});

test('the same note is Arabic when the interface is Arabic, with the numbers isolated', async () => {
  const w = await loaded('ar');
  const tool = register(w, 250);
  const html = tool.out();
  assert.ok(/يُعرض أول/.test(html), 'the Arabic note is there');
  assert.ok(/\u2068250\u2069/.test(html), 'the total is isolated so it cannot drag the words');
  w.close();
});

test('a table of exactly 200 rows says nothing extra', async () => {
  const w = await loaded('en');
  const tool = register(w, 200);
  const html = tool.out();
  assert.equal((html.match(/<tr>/g) || []).length, 201, 'still 200 rows plus the header');
  assert.ok(!/Showing the first/.test(html), 'no note when nothing was cut');
  w.close();
});
