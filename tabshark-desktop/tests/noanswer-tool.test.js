'use strict';
/* One-way conversations: the tool must find conversations where nothing came back, must not flag a
   conversation that did answer (positive control), and must rank by what was sent into the silence. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack65.js', 'pack-one-way-conversations.js']) w.eval(read(f));
  return w;
}
/* packets built by hand so the test owns the truth, not the capture */
function pk(src, sport, dst, dport, len, t, proto) {
  return { len: len, ts: t, _m: { ipSrc: src, sp: sport, ipDst: dst, dp: dport, proto: proto || 'TCP' } };
}
const dis = (p) => ({ m: p._m });

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'noanswer')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'One-way conversations');
  const src = read('pack-one-way-conversations.js');
  for (const ar of ['محادثات بلا رد', 'لم يرد', 'الحزم']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('positive control: a conversation that got an answer is NOT reported', () => {
  const w = load();
  const T = w.TabSharkPack65;
  const answered = [pk('10.0.0.5', 40000, '10.0.0.9', 80, 100, 1), pk('10.0.0.9', 80, '10.0.0.5', 40000, 900, 2)];
  assert.equal(T.oneway(answered, dis).length, 0, 'both directions present means answered');
});

test('a conversation where nothing came back is found, with what was sent', () => {
  const w = load();
  const T = w.TabSharkPack65;
  const packs = [pk('10.0.0.5', 51000, '93.184.216.34', 443, 300, 1), pk('10.0.0.5', 51000, '93.184.216.34', 443, 500, 2.5)];
  const rows = T.oneway(packs, dis);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].talker, '10.0.0.5:51000');
  assert.equal(rows[0].silent, '93.184.216.34:443');
  assert.equal(rows[0].packets, 2);
  assert.equal(rows[0].bytes, 800);
  assert.equal(Math.round(rows[0].seconds * 1000) / 1000, 1.5, 'the wait is the span of the capture for that conversation');
});

test('the heaviest silence is ranked first', () => {
  const w = load();
  const T = w.TabSharkPack65;
  const packs = [pk('10.0.0.5', 1, '1.1.1.1', 53, 10, 1),
                 pk('10.0.0.5', 2, '2.2.2.2', 443, 4000, 1), pk('10.0.0.5', 2, '2.2.2.2', 443, 4000, 2)];
  const rows = T.oneway(packs, dis);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].silent, '2.2.2.2:443');
  assert.equal(rows[1].silent, '1.1.1.1:53');
});

test('the panel says so when every conversation was answered', () => {
  const w = load();
  const A = w.TabSharkInternals;
  const packs = [pk('10.0.0.5', 40000, '10.0.0.9', 80, 100, 1), pk('10.0.0.9', 80, '10.0.0.5', 40000, 900, 2)];
  A.dissect = dis;
  A.state.packets = packs;
  const html = w.TabSharkPack65.render();
  assert.ok(html.indexOf('Every conversation in this capture got an answer.') >= 0, 'honest empty state');
});

test('the panel lists a silent conversation with a button to isolate it', () => {
  const w = load();
  const A = w.TabSharkInternals;
  A.dissect = dis;
  A.state.packets = [pk('10.0.0.5', 51000, '93.184.216.34', 443, 300, 1), pk('10.0.0.5', 51000, '93.184.216.34', 443, 500, 2.5)];
  const html = w.TabSharkPack65.render();
  assert.ok(html.indexOf('10.0.0.5:51000') >= 0);
  assert.ok(html.indexOf('93.184.216.34:443') >= 0);
  assert.ok(html.indexOf('data-oa="10.0.0.5:51000|93.184.216.34:443"') >= 0);
  assert.ok(html.indexOf('nobody') >= 0 || html.indexOf('got no answer') >= 0);
});

test('the capture itself is never modified', () => {
  const w = load();
  const A = w.TabSharkInternals;
  A.dissect = dis;
  const packs = [pk('10.0.0.5', 51000, '93.184.216.34', 443, 300, 1)];
  A.state.packets = packs;
  w.TabSharkPack65.render();
  assert.equal(A.state.packets.length, 1);
  assert.equal(A.state.packets[0].len, 300);
});
