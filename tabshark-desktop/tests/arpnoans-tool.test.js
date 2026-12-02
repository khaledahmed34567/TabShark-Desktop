'use strict';
/* An ARP request that nobody answers is how a dead host or a stale address looks on the wire.
   The tool has to list the addresses that were asked for and never answered. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack50.js']) w.eval(read(f));
  return w;
}
const ask = (no, spa, tpa) => ({ no, len: 42, m: { arp: { op: 1, sha: '02:00:00:00:00:10', spa, tha: '00:00:00:00:00:00', tpa, grat: false } } });
const say = (no, spa, sha) => ({ no, len: 42, m: { arp: { op: 2, sha, spa, tha: '02:00:00:00:00:10', tpa: '10.0.0.5', grat: false } } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'arpnoans')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Addresses nobody answered for');
  const src = read('pack50.js');
  for (const ar of ['عناوين لم يجب عنها أحد', 'العنوان المطلوب', 'بلا إجابة']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('an answered address is not reported, an unanswered one is', () => {
  const w = load();
  const out = w.TabSharkPack50.arpnoans([
    ask(1, '10.0.0.5', '10.0.0.1'), say(2, '10.0.0.1', '02:00:00:00:00:01'),
    ask(3, '10.0.0.5', '10.0.0.9')]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['10.0.0.9', '10.0.0.5', 1]));
  assert.equal(JSON.stringify(out.sum.slice(0, 5)), JSON.stringify([['Addresses asked for', 2], ['Requests', 2],
    ['Replies', 1], ['Never answered', 1], ['Questions with no answer', 1]]));
});

test('one asker asking three times is one row, and a second asker gets its own row', () => {
  const w = load();
  const out = w.TabSharkPack50.arpnoans([
    ask(1, '10.0.0.5', '10.0.0.9'), ask(2, '10.0.0.5', '10.0.0.9'), ask(3, '10.0.0.5', '10.0.0.9'),
    ask(4, '10.0.0.6', '10.0.0.9')]);
  assert.equal(out.rows.length, 2);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['10.0.0.9', '10.0.0.5', 3]));
  assert.equal(JSON.stringify(out.rows[1].c), JSON.stringify(['10.0.0.9', '10.0.0.6', 1]));
  assert.equal(out.sum[0][1], 1, 'one address was asked for');
  assert.equal(out.sum[4][1], 4, 'four questions went unanswered');
});

test('a gratuitous announcement is counted apart and never treated as a request', () => {
  const w = load();
  const out = w.TabSharkPack50.arpnoans([
    { no: 1, len: 42, m: { arp: { op: 1, sha: '02:00:00:00:00:10', spa: '10.0.0.7', tha: '00:00:00:00:00:00', tpa: '10.0.0.7', grat: true } } }]);
  assert.equal(out.rows.length, 0);
  assert.equal(out.sum[5][1], 1);
});
