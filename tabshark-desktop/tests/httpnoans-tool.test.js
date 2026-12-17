'use strict';
/* A request that is never answered leaves no error packet behind. The tool pairs requests with
   responses per connection and lists what is still waiting. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack52.js', 'pack-http-unanswered.js']) w.eval(read(f));
  return w;
}
const req = (no, src, sp, dst, dp, host, method, target) => ({ no, len: 300, m: { ipSrc: src, sp, ipDst: dst, dp,
  host, method, status: 0, info: method + ' ' + target + ' HTTP/1.1' } });
const res = (no, src, sp, dst, dp, status) => ({ no, len: 400, m: { ipSrc: src, sp, ipDst: dst, dp, host: '', method: '',
  status, info: 'HTTP/1.1 ' + status } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'httpnoans')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'HTTP requests with no response');
  const src = read('pack-http-unanswered.js');
  for (const ar of ['طلبات HTTP بلا رد', 'بلا رد', 'المسار']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('an answered request is not listed, an unanswered one is', () => {
  const w = load();
  const out = w.TabSharkPack52.httpnoans([
    req(1, '10.0.0.5', 51000, '10.0.0.9', 80, 'shop.example', 'GET', '/index.html'),
    res(2, '10.0.0.9', 80, '10.0.0.5', 51000, 200),
    req(3, '10.0.0.5', 51001, '10.0.0.9', 80, 'shop.example', 'GET', '/api/status')]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['shop.example', 'GET', '/api/status']));
  assert.equal(JSON.stringify(out.sum), JSON.stringify([['Requests', 2], ['Answered', 1], ['No response', 1], ['Share unanswered', '50%']]));
});

test('two requests on one connection are paired in order, so the second stays waiting', () => {
  const w = load();
  const out = w.TabSharkPack52.httpnoans([
    req(1, '10.0.0.5', 51000, '10.0.0.9', 80, 'a.example', 'GET', '/one'),
    req(2, '10.0.0.5', 51000, '10.0.0.9', 80, 'a.example', 'POST', '/two'),
    res(3, '10.0.0.9', 80, '10.0.0.5', 51000, 200)]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['a.example', 'POST', '/two']));
  assert.equal(out.rows[0].no, 2);
});

test('an error response still counts as an answer', () => {
  const w = load();
  const out = w.TabSharkPack52.httpnoans([
    req(1, '10.0.0.5', 51000, '10.0.0.9', 80, 'a.example', 'GET', '/gone'),
    res(2, '10.0.0.9', 80, '10.0.0.5', 51000, 404)]);
  assert.equal(out.rows.length, 0);
  assert.equal(out.sum[2][1], 0);
});
