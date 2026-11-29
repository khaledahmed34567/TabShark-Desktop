'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path');
let JSDOM; try { ({ JSDOM } = require('jsdom')); } catch (e) { ({ JSDOM } = require('/tmp/TabShark-Desktop/tabshark-desktop/node_modules/jsdom')); }
const SRC = fs.existsSync(path.join(__dirname, '..', 'src')) ? path.join(__dirname, '..', 'src') : path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8'); const tick = ms => new Promise(r => setTimeout(r, ms));
async function load(file) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, ''); const net = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', 'en');
    w.fetch = (...a) => { net.push('fetch'); return Promise.reject(new Error('blocked')); }; w.XMLHttpRequest = function () { net.push('xhr'); };
  } });
  const w = dom.window; for (const f of ['app.js', 'extras.js', 'findings.js']) w.eval(read(f));
  const b = fs.readFileSync(file); await w.TabSharkApp.loadBuffer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), 'problem-test.pcap');
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  return { w, net };
}
const FIX = path.join(__dirname, 'fixtures', 'problem-test.pcap');
test('findings: every planted problem is found, with severity, EN and AR text, and no password value is copied', async () => {
  const { w, net } = await load(FIX); const A = w.TabSharkInternals, f = A.findings(A.state.packets), by = id => f.filter(x => x.id === id);
  assert.equal(A.state.packets.length, 226);
  assert.equal(by('cleartext')[0].sev, 'critical'); assert.match(by('cleartext')[0].t.en, /HTTP, FTP/);
  const scan = by('scan')[0]; assert.equal(scan.count, 20); assert.equal(scan.sev, 'high'); assert.match(scan.ev('en'), /22, 80, 443/);
  assert.equal(by('beacon').length, 1); assert.match(by('beacon')[0].t.en, /203\.0\.113\.66:4444/);
  assert.equal(by('arp').length, 1); assert.match(by('arp')[0].ev('en'), /de:ad:be:ef:00:66/);
  assert.equal(by('tunnel').length, 1); assert.equal(by('tunnel')[0].count, 5);
  assert.equal(by('retrans')[0].count, 4); assert.equal(by('reset')[0].count, 22); assert.equal(by('dnsfail')[0].count, 9); assert.equal(by('http')[0].count, 4);
  assert.equal(by('icmp')[0].count, 2); assert.equal(by('tls')[0].count, 1); assert.equal(by('malformed')[0].count, 1);
  f.forEach(x => { for (const k of ['t', 'what', 'rec']) { assert.ok(x[k].en && x[k].ar, x.id + ' ' + k); assert.match(x[k].ar, /[\u0600-\u06FF]/); } });
  const all = JSON.stringify(f.map(x => [x.t, x.what, x.rec, x.ev('en'), x.ev('ar')])); assert.ok(!/Winter2026|Backup#2026/.test(all), 'no password values in findings');
  assert.deepEqual(f.map(x => x.sev), f.map(x => x.sev).slice().sort((a, b) => ['critical', 'high', 'medium', 'low', 'info'].indexOf(a) - ['critical', 'high', 'medium', 'low', 'info'].indexOf(b)), 'sorted by severity');
  assert.deepEqual(net, []);
});
test('findings: the built-in sample capture does not raise security alarms (no false positives for critical or high)', async () => {
  const { w } = await load(FIX); const A = w.TabSharkInternals; await w.TabSharkApp.loadSample(); for (let i = 0; i < 40; i++) await tick(25);
  const f = A.findings(A.state.packets); assert.ok(!f.some(x => x.sev === 'critical' || x.sev === 'high'), JSON.stringify(f.map(x => x.id)));
});
