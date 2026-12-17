'use strict';
/* A number and its unit are one value, and a reader reads the unit. The parenthesised form the
   IPv4 and TCP header-length rows use, "20 bytes (5)", carries a count of 32-bit words in the
   parentheses, so the unit is translated and the count stays a bare number. ms is an SI symbol
   and stays as it is. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }

const IS_APP = fs.existsSync(path.join(__dirname, '..', 'src'));
const SRC = IS_APP ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

function arI18n() {
  const dom = new JSDOM('<html lang="ar" class="ar" dir="rtl"><body></body></html>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.localStorage.setItem('tabshark.lang', 'ar');
  } });
  /* the units come from the Arabic tree dictionary the app loads with the shell */
  dom.window.eval(read('i18n.js')); dom.window.eval(read('pack36b.js'));
  return dom.window;
}

const strip = (s) => String(s).replace(/[\u2066-\u2069]/g, '');

test('a value carries its unit in Arabic, and ms stays ms', () => {
  const w = arI18n();
  const V = w.TabSharkI18n.treeValue;
  assert.equal(strip(V('1800 seconds')), '1800 ثانية');
  assert.equal(strip(V('142 bytes')), '142 بايت');
  assert.equal(strip(V('1136 bits')), '1136 بت');
  assert.equal(strip(V('142 bytes (1136 bits)')), '142 بايت (1136 بت)');
  assert.equal(strip(V('20 bytes (5)')), '20 بايت (5)', 'the parenthesised word count stays a bare number');
  assert.equal(V('30000 ms'), null, 'ms is not translated');
  w.close();
});

test('the header-length row translates its unit and keeps the bit pattern', () => {
  const w = arI18n();
  const out = w.TabSharkI18n.treeLabel('0100 .... = Header Length: 20 bytes (5)');
  assert.ok(out, 'the row has an Arabic label');
  assert.ok(!/bytes/.test(strip(out)), 'no English unit is left in the row');
  assert.ok(/20 بايت \(5\)/.test(strip(out)), 'the value reads "20 بايت (5)"');
  w.close();
});
