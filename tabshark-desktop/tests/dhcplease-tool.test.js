'use strict';
/* DHCP answers are broadcasts that hand a machine its address, lease and DNS servers. The tool has
   to follow each client by hardware address and show the answer it got. */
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
  for (const f of ['app.js', 'i18n.js', 'toolkit.js', 'kit.js', 'pack49.js', 'pack-dhcplease.js']) w.eval(read(f));
  return w;
}
const msg = (no, o) => ({ no, len: 340, m: { dhcp: Object.assign({ xid: 1, chaddr: '02:00:00:00:00:10', hostname: '',
  lease: 0, server: '', dns: [], yiaddr: '0.0.0.0', type: 1 }, o) } });

test('the tool is registered with Arabic text', () => {
  const w = load();
  const d = w.TabSharkToolbox.tools.filter((x) => x.id === 'dhcplease')[0];
  assert.ok(d, 'registered');
  assert.equal(d.n, 'Addresses handed out by DHCP');
  const src = read('pack-dhcplease.js');
  for (const ar of ['العناوين التي يمنحها DHCP', 'مدة الإجازة', 'خوادم DNS']) assert.ok(src.indexOf(ar) >= 0, ar);
});

test('one client, offer then ack, is one row carrying the address, lease and DNS', () => {
  const w = load();
  const out = w.TabSharkPack49.dhcplease([
    msg(1, { type: 1 }),
    msg(2, { type: 2, yiaddr: '192.168.1.42', server: '192.168.1.1', lease: 86400, hostname: 'laptop', dns: ['1.1.1.1', '8.8.8.8'] }),
    msg(3, { type: 5, yiaddr: '192.168.1.42', server: '192.168.1.1', lease: 86400, hostname: 'laptop', dns: ['1.1.1.1', '8.8.8.8'] })]);
  assert.equal(out.rows.length, 1);
  assert.equal(JSON.stringify(out.rows[0].c), JSON.stringify(['02:00:00:00:00:10', 'laptop', '192.168.1.42', '192.168.1.1', '1d', '1.1.1.1, 8.8.8.8']));
  assert.equal(out.rows[0].no, 3, 'the row points at the ACK');
  assert.equal(out.sum[2][1], 1, 'one client with an address, not one per offer and ack');
});

test('a lease length under an hour is shown in minutes and two clients stay apart', () => {
  const w = load();
  const out = w.TabSharkPack49.dhcplease([
    msg(1, { type: 5, chaddr: '02:00:00:00:00:10', yiaddr: '192.168.1.42', lease: 1800 }),
    msg(2, { type: 5, chaddr: '02:00:00:00:00:20', yiaddr: '192.168.1.43', lease: 7200 })]);
  assert.equal(out.rows.length, 2);
  const byMac = {};
  out.rows.forEach((r) => { byMac[r.c[0]] = r.c; });
  assert.equal(byMac['02:00:00:00:00:10'][4], '30m');
  assert.equal(byMac['02:00:00:00:00:20'][4], '2h');
  assert.equal(out.sum[2][1], 2, 'two clients, two addresses');
});
