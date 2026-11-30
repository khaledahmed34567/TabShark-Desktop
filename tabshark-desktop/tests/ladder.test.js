'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', lang || 'en');
    } });
  const w = dom.window;
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'hunt.js', 'netmap.js', 'story.js', 'ladder.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
function build() {
  const P = []; let no = 0;
  const add = (t, m, len) => P.push({ no: ++no, rel_t: t, sec: Math.floor(t), nsec: 0, origLen: len || 60, capLen: len || 60, m: Object.assign({ ipv: 4, tcp: null, flags: 0, sp: 0, dp: 0, l4: '', proto: '', info: '', dnsNames: [] }, m) });
  const SYN = { tcp: true, flags: 2, l4: 'tcp' };
  /* port scan: 10.0.0.5 -> 10.0.0.9, 25 ports */
  for (let i = 0; i < 25; i++) add(1 + i * 0.01, Object.assign({ ipSrc: '10.0.0.5', ipDst: '10.0.0.9', sp: 40000 + i, dp: 1000 + i, ethSrc: 'aa:aa:aa:aa:aa:05' }, SYN));
  /* host sweep: 10.0.0.6 -> 12 hosts */
  for (let i = 0; i < 12; i++) add(2 + i * 0.01, Object.assign({ ipSrc: '10.0.0.6', ipDst: '10.0.1.' + (10 + i), sp: 41000, dp: 445, ethSrc: 'aa:aa:aa:aa:aa:06' }, SYN));
  /* syn flood on 10.0.0.9:80 from 150 spoofed sources */
  for (let i = 0; i < 150; i++) add(3 + i * 0.001, Object.assign({ ipSrc: '203.0.113.' + (i % 250), ipDst: '10.0.0.80', sp: 30000 + i, dp: 80, ethSrc: 'bb:bb:bb:bb:bb:01' }, SYN));
  /* beacon: every 30 s, 10 times, to 198.51.100.7:8443 */
  for (let i = 0; i < 10; i++) add(10 + i * 30 + (i % 2 ? 0.2 : -0.2), Object.assign({ ipSrc: '10.0.0.20', ipDst: '198.51.100.7', sp: 50000 + i, dp: 8443, ethSrc: 'aa:aa:aa:aa:aa:20' }, SYN));
  /* a human-like irregular flow that must NOT be flagged */
  [1, 4, 5, 19, 22, 60, 61, 130].forEach((t, i) => add(t, Object.assign({ ipSrc: '10.0.0.21', ipDst: '93.184.216.34', sp: 51000 + i, dp: 443, ethSrc: 'aa:aa:aa:aa:aa:21' }, SYN)));
  /* DNS tunnel: 30 random subdomains of evil.example */
  const rnd = i => { let s = ''; const a = 'abcdefghijklmnopqrstuvwxyz0123456789'; let x = i * 7919 + 13; for (let k = 0; k < 28; k++) { x = (x * 1103515245 + 12345) & 0x7fffffff; s += a[x % a.length]; } return s; };
  for (let i = 0; i < 30; i++) add(20 + i, { ipSrc: '10.0.0.30', ipDst: '10.0.0.1', l4: 'udp', sp: 50000 + i, dp: 53, proto: 'DNS', dnsNames: [rnd(i) + '.t.evil.example'], ethSrc: 'aa:aa:aa:aa:aa:30' });
  /* normal DNS must not be flagged */
  ['example.com', 'www.google.com', 'mail.google.com', 'cdn.example.com'].forEach((n, i) => add(5 + i, { ipSrc: '10.0.0.31', ipDst: '10.0.0.1', l4: 'udp', sp: 52000 + i, dp: 53, proto: 'DNS', dnsNames: [n], ethSrc: 'aa:aa:aa:aa:aa:31' }));
  /* telnet + odd port + old TLS */
  add(40, { ipSrc: '10.0.0.40', ipDst: '10.0.0.41', tcp: true, flags: 16, l4: 'tcp', sp: 50100, dp: 23, ethSrc: 'aa:aa:aa:aa:aa:40' });
  add(41, { ipSrc: '10.0.0.40', ipDst: '10.0.0.42', tcp: true, flags: 16, l4: 'tcp', sp: 50101, dp: 4444, ethSrc: 'aa:aa:aa:aa:aa:40' });
  add(42, { ipSrc: '10.0.0.40', ipDst: '10.0.0.43', tcp: true, flags: 16, l4: 'tcp', sp: 50102, dp: 443, proto: 'TLSv1.0', info: 'Client Hello (TLSv1.0)', ethSrc: 'aa:aa:aa:aa:aa:40' });
  /* upload: 10.0.0.50 -> 8.8.4.4, 2 MB out, 10 KB back */
  for (let i = 0; i < 20; i++) add(50 + i, { ipSrc: '10.0.0.50', ipDst: '8.8.4.4', tcp: true, flags: 16, l4: 'tcp', sp: 50200, dp: 443, ethSrc: 'aa:aa:aa:aa:aa:50' }, 110000);
  add(71, { ipSrc: '8.8.4.4', ipDst: '10.0.0.50', tcp: true, flags: 16, l4: 'tcp', sp: 443, dp: 50200, ethSrc: 'cc:cc:cc:cc:cc:01' }, 10000);
  /* one IP, two MACs */
  add(72, { ipSrc: '10.0.0.60', ipDst: '10.0.0.1', l4: 'udp', sp: 1, dp: 9, ethSrc: 'aa:aa:aa:aa:aa:60' });
  add(73, { ipSrc: '10.0.0.60', ipDst: '10.0.0.1', l4: 'udp', sp: 1, dp: 9, ethSrc: 'de:ad:be:ef:00:60' });
  /* big pings and resets */
  for (let i = 0; i < 4; i++) add(80 + i, { ipSrc: '10.0.0.70', ipDst: '10.0.0.1', l4: 'icmp', ethSrc: 'aa:aa:aa:aa:aa:70' }, 600);
  for (let i = 0; i < 25; i++) add(90 + i, { ipSrc: '10.0.0.80', ipDst: '10.0.0.5', tcp: true, flags: 4, l4: 'tcp', sp: 80, dp: 40000 + i, ethSrc: 'aa:aa:aa:aa:aa:80' });
  P.sort((a, b) => a.rel_t - b.rel_t); P.forEach((p, i) => { p.no = i + 1; });
  return P;
}


test('ladder: conversations grouped by endpoints, problem ones first; diagram has one arrow per packet with data-no', () => {
  const w = boot('en'); const L = w.TabSharkLadder; assert.ok(L);
  const P = build(), c = L.conversations(P, 8);
  assert.ok(c.length > 3 && c.length <= 8);
  assert.ok(c[0].bad > 0, 'conversations with resets or retransmissions come first');
  assert.equal(L.conversations([], 8).length, 0);
  const svg = L.diagram(c[0], 60);
  assert.equal((svg.match(/class="xl-row /g) || []).length, Math.min(60, c[0].pkts.length));
  assert.match(svg, /data-no="\d+"/); assert.match(svg, /RST/); assert.match(svg, /class="xl-row bad"/);
});
test('ladder: retransmissions are drawn as problems and flags are named', () => {
  const w = boot('en'); const L = w.TabSharkLadder;
  const mk = (no, t, ex, from) => ({ no, rel_t: t, origLen: 60, capLen: 60, m: Object.assign({ ipv: 4, tcp: { len: 0 }, ipSrc: from ? '1.1.1.1' : '2.2.2.2', ipDst: from ? '2.2.2.2' : '1.1.1.1', sp: from ? 5000 : 80, dp: from ? 80 : 5000, l4: 'tcp', flags: 2 }, ex) });
  const P = [mk(1, 0, { flags: 2 }, true), mk(2, 0.02, { flags: 18 }, false), mk(3, 0.04, { flags: 16 }, true), mk(4, 0.05, { flags: 24, tcp: { len: 120 } }, true), mk(5, 1.1, { flags: 24, tcp: { len: 120 }, retrans: true }, true)];
  const svg = L.diagram(L.conversations(P, 8)[0], 60);
  assert.match(svg, /SYN,ACK/); assert.match(svg, /PSH,ACK · 120 B/); assert.equal((svg.match(/xl-row bad/g) || []).length, 1); assert.match(svg, /retransmission/); assert.match(svg, /xl-row setup/);
});
test('ladder: tool is in Visual tools, renders pickers and views in Arabic, escapes markup, needs a capture, picker switches the view', () => {
  const w = boot('ar'); const T = w.TabSharkToolbox, tool = T.tools.find(x => x.id === 'ladder'); assert.ok(tool); assert.equal(tool.g, 'v');
  assert.match(tool.out({ max: '60 packets' }), /افتح|Open a capture/);
  const P = build(); P[0].m.ipSrc = '<img src=x onerror=alert(1)>'; w.TabSharkInternals.state.packets = P;
  const html = tool.out({ max: '30 packets' }); assert.ok(!/<img/.test(html)); assert.match(html, /xladwrap/); assert.match(html, /اختر محادثة/);
  const host = w.document.createElement('div'); host.innerHTML = tool.out({ max: '30 packets' }); w.document.body.appendChild(host);
  const picks = host.querySelectorAll('.xl-pick'); assert.ok(picks.length > 2);
  picks[2].click();
  assert.equal(host.querySelectorAll('.xl-view:not([hidden])').length, 1); assert.equal(host.querySelector('.xl-view:not([hidden])').getAttribute('data-lad-view'), '2'); assert.ok(picks[2].classList.contains('on') && !picks[0].classList.contains('on'));
  const noTcp = []; w.TabSharkInternals.state.packets = [{ no: 1, rel_t: 0, origLen: 60, m: { ipSrc: '1.1.1.1', ipDst: '2.2.2.2', l4: 'udp' } }];
  assert.match(tool.out({ max: '30 packets' }), /لا توجد محادثات TCP/);
});
