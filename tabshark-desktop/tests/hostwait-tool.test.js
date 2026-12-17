'use strict';
/* Servers that made you wait: the wait must be measured from the first packet to the first reply,
   summed per server, and ranked. Positive control: a server that answers instantly must rank below
   a slow one, and a connection that never answered must not be counted as a wait. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack66.js', 'pack-servers-that-waited.js']) w.eval(read(f));
  return w;
}
function pk(src, sport, dst, dport, t, proto) {
  return { len: 100, ts: t, _m: { ipSrc: src, sp: sport, ipDst: dst, dp: dport, proto: proto || 'TCP', l4: /udp|dns|mdns/i.test(proto || '') ? 'udp' : 'tcp' } };
}
const dis = (p) => ({ m: p._m });

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'hostwait')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Servers that made you wait');
  const src = read('pack-servers-that-waited.js');
  for (const ar of ['خوادم جعلتك تنتظر', 'الخادم', 'إجمالي الانتظار']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('positive control: the wait is the gap to the first reply, and the slow server ranks first', () => {
  const w = load();
  const T = w.TabSharkPack66;
  const packs = [
    pk('10.0.0.5', 40001, '1.1.1.1', 443, 1.0), pk('1.1.1.1', 443, '10.0.0.5', 40001, 1.05),   // 50 ms
    pk('10.0.0.5', 40002, '2.2.2.2', 443, 1.0), pk('2.2.2.2', 443, '10.0.0.5', 40002, 3.00)    // 2 s
  ];
  const rows = T.waits(packs, dis);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].server, '2.2.2.2');
  assert.equal(Math.round(rows[0].total * 100) / 100, 2);
  assert.equal(rows[1].server, '1.1.1.1');
  assert.equal(Math.round(rows[1].total * 100) / 100, 0.05);
});

test('the total adds up across a server\'s connections and keeps the worst one', () => {
  const w = load();
  const T = w.TabSharkPack66;
  const packs = [
    pk('10.0.0.5', 40001, '2.2.2.2', 443, 0), pk('2.2.2.2', 443, '10.0.0.5', 40001, 0.2),
    pk('10.0.0.5', 40003, '2.2.2.2', 443, 1), pk('2.2.2.2', 443, '10.0.0.5', 40003, 1.6)
  ];
  const rows = T.waits(packs, dis);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].conns, 2);
  assert.equal(Math.round(rows[0].total * 100) / 100, 0.8);
  assert.equal(Math.round(rows[0].worst * 100) / 100, 0.6);
});

test('a connection that never answered is not counted as a wait', () => {
  const w = load();
  const T = w.TabSharkPack66;
  const packs = [pk('10.0.0.5', 40001, '3.3.3.3', 443, 0), pk('10.0.0.5', 40001, '3.3.3.3', 443, 5)];
  assert.equal(T.waits(packs, dis).length, 0, 'silence is a different fault, pack65 owns it');
});

test('UDP traffic is left out: there is no first reply to time', () => {
  const w = load();
  const T = w.TabSharkPack66;
  const packs = [pk('10.0.0.5', 5353, '8.8.8.8', 53, 0, 'UDP'), pk('8.8.8.8', 53, '10.0.0.5', 5353, 0.4, 'UDP')];
  assert.equal(T.waits(packs, dis).length, 0);
});

test('the panel names the slowest far end and offers a filter button per server', () => {
  const w = load();
  const A = w.TabSharkInternals;
  A.dissect = dis;
  A.state.packets = [pk('10.0.0.5', 40001, '2.2.2.2', 443, 0), pk('2.2.2.2', 443, '10.0.0.5', 40001, 2.5)];
  const html = w.TabSharkPack66.render();
  assert.ok(html.indexOf('The slowest far end is') >= 0);
  assert.ok(html.indexOf('2.2.2.2') >= 0);
  assert.ok(html.indexOf('data-hw="2.2.2.2"') >= 0);
  assert.ok(html.indexOf('2.5 s') >= 0);
});

test('an empty capture state is honest and the capture is never modified', () => {
  const w = load();
  const A = w.TabSharkInternals;
  A.dissect = dis;
  A.state.packets = [];
  assert.ok(w.TabSharkPack66.render().indexOf('Open a capture first.') >= 0);
  A.state.packets = [pk('10.0.0.5', 40001, '2.2.2.2', 443, 0), pk('2.2.2.2', 443, '10.0.0.5', 40001, 2.5)];
  w.TabSharkPack66.render();
  assert.equal(A.state.packets.length, 2);
});

test('an HTTP conversation and a TLS conversation both count, by the transport underneath', () => {
  const w = load();
  const T = w.TabSharkPack66;
  const packs = [
    /* the app labels these HTTP and TLS, and both ride on TCP */
    pk('10.0.0.5', 52000, '93.184.216.34', 80, 0.0, 'HTTP'), pk('93.184.216.34', 80, '10.0.0.5', 52000, 0.5, 'HTTP'),
    pk('10.0.0.5', 52001, '151.101.1.69', 443, 1.0, 'TLS'), pk('151.101.1.69', 443, '10.0.0.5', 52001, 3.0, 'TLS')
  ];
  const rows = T.waits(packs, dis);
  const by = {};
  rows.forEach((r) => { by[r.server] = Math.round(r.total * 100) / 100; });
  assert.equal(by['93.184.216.34'], 0.5, 'HTTP must not be dropped');
  assert.equal(by['151.101.1.69'], 2, 'TLS must not be dropped');
});

test('a UDP conversation is still left out even when the label is not TCP', () => {
  const w = load();
  const T = w.TabSharkPack66;
  const p = (s, sp, d, dp, t, proto) => ({ len: 100, ts: t, _m: { ipSrc: s, sp, ipDst: d, dp, proto, l4: 'udp' } });
  const packs = [p('10.0.0.5', 5353, '8.8.8.8', 53, 0, 'DNS'), p('8.8.8.8', 53, '10.0.0.5', 5353, 0.4, 'DNS')];
  assert.equal(T.waits(packs, dis).length, 0);
});

test('the panel never prints a dead 0 s total for a real wait on HTTP traffic', () => {
  const w = load();
  const A = w.TabSharkInternals;
  A.dissect = dis;
  A.state.packets = [pk('10.0.0.5', 52000, '93.184.216.34', 80, 0.0, 'HTTP'), pk('93.184.216.34', 80, '10.0.0.5', 52000, 2.5, 'HTTP')];
  const html = w.TabSharkPack66.render();
  assert.ok(html.indexOf('2.5 s') >= 0, 'the wait is on screen');
  assert.ok(html.indexOf('costing ⁨0⁩ s') < 0, 'no dead zero in the verdict');
});
