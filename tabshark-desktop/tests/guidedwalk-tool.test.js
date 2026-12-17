'use strict';
/* The step-by-step read: it must count the real capture, walk four steps, and end on the filter
   that matches what is actually broken. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack57.js', 'pack-guided-walkthrough.js']) w.eval(read(f));
  return w;
}
const dissect = (p) => ({ m: p.m });

function pk(m, i, len) { return { m, rel_t: (i || 0) * 0.5, len: len || 100, origLen: len || 100, no: (i || 0) + 1 }; }
const cap = [
  pk({ ipSrc: '10.0.0.5', ipDst: '10.0.0.9', dp: 443, proto: 'TCP' }, 0, 500),
  pk({ ipSrc: '10.0.0.9', ipDst: '10.0.0.5', dp: 51000, proto: 'TCP' }, 1, 400),
  pk({ ipSrc: '10.0.0.6', ipDst: '10.0.0.1', dp: 53, proto: 'UDP', dns: { qr: 1, rc: 3 } }, 2, 90),
  pk({ ipSrc: '10.0.0.5', ipDst: '10.0.0.9', dp: 443, proto: 'TCP', tcp: { flags: 4 } }, 3, 60)
];

test('the tool is registered and carries Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'guidedwalk')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Read a capture step by step');
  const src = read('pack-guided-walkthrough.js');
  for (const ar of ['اقرأ الالتقاط خطوة بخطوة', 'من أين تبدأ', 'ما الذي فشل', 'طبّق الفلتر']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('it counts the open capture', () => {
  const w = load();
  const f = w.TabSharkPack57.build(cap, dissect, 'lab.pcap');
  assert.equal(f.packets, 4);
  assert.equal(f.bytes, 1050);
  assert.equal(f.hostCount, 4);
  assert.equal(f.dnsFail, 1);
  assert.equal(f.resets, 1);
  assert.equal(f.topPairs[0].n, 3, 'the pair seen in three packets comes first');
  assert.equal(f.topServices[0].k, '10.0.0.9:443');
  assert.equal(f.dur, 1.5);
});

test('a client source port is not reported as a service', () => {
  const w = load();
  const f = w.TabSharkPack57.build(cap, dissect, 'lab.pcap');
  const keys = f.topServices.map((r) => r.k);
  assert.ok(keys.indexOf('10.0.0.9:443') >= 0, 'the contacted port is a service');
  assert.equal(keys.indexOf('10.0.0.5:51000'), -1, 'the ephemeral port is not');
  assert.equal(f.serviceCount, 2, 'only 443 and 53 are services');
});

test('the recommendation follows what is actually broken', () => {
  const w = load();
  const P = w.TabSharkPack57;
  const withReset = P.build(cap, dissect, 'a');
  assert.equal(P.recommend(withReset).filter, 'tcp.flags.rst');
  const dnsOnly = P.build([pk({ ipSrc: '1.1.1.1', ipDst: '2.2.2.2', dp: 53, dns: { qr: 1, rc: 2 } })], dissect, 'b');
  assert.equal(P.recommend(dnsOnly).filter, 'dns');
  const retransOnly = P.build([pk({ ipSrc: '1.1.1.1', ipDst: '2.2.2.2', dp: 80, tcp: { flags: 16 }, retrans: true })], dissect, 'c');
  assert.equal(P.recommend(retransOnly).filter, 'tcp.analysis.retransmission');
  const httpOnly = P.build([pk({ ipSrc: '1.1.1.1', ipDst: '2.2.2.2', dp: 80, status: 500 })], dissect, 'd');
  assert.equal(P.recommend(httpOnly).filter, 'http');
  const clean = P.build([pk({ ipSrc: '1.1.1.1', ipDst: '2.2.2.2', dp: 80, tcp: { flags: 16 } })], dissect, 'e');
  assert.equal(P.recommend(clean).filter, 'ip.addr == 1.1.1.1');
});

test('the four steps render and the last one offers the filter', () => {
  const w = load();
  const P = w.TabSharkPack57;
  const f = P.build(cap, dissect, 'lab.pcap');
  const steps = P.steps(f);
  assert.equal(steps.length, 4);
  assert.equal(JSON.stringify(steps.map((s) => s.key)), '["what","who","broke","next"]');
  const first = P.render(f, 0);
  assert.ok(first.indexOf('1 / 4') >= 0, 'step counter');
  assert.ok(first.indexOf('data-gx-next') >= 0, 'next button');
  assert.ok(first.indexOf('lab.pcap') >= 0, 'the file name is used');
  const last = P.render(f, 3);
  assert.ok(last.indexOf('data-gx-apply="tcp.flags.rst"') >= 0, 'the reset filter is offered');
  assert.ok(last.indexOf('data-gx-next') < 0, 'no next on the last step');
});

test('the last step applies the filter to the app', () => {
  const w = load();
  const d = w.document;
  const f = w.TabSharkPack57.build(cap, dissect, 'lab.pcap');
  const main = d.createElement('section');
  main.className = 'xtbmain';
  main.innerHTML = '<div class="xtbout">' + w.TabSharkPack57.render(f, 3) + '</div>';
  d.body.appendChild(main);
  main.querySelector('[data-gx-apply]').click();
  assert.equal(w.TabSharkInternals.state.filterText, 'tcp.flags.rst');
});

test('with no capture open it asks for one instead of failing', () => {
  const w = load();
  const html = w.TabSharkPack57.panel();
  assert.ok(html.indexOf('Open a capture first') >= 0);
});
