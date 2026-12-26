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
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'toolbox-more.js', 'hunt.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
/* synthetic capture builder */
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
const ids = r => r.findings.map(f => f.id);

test('every detector fires on the synthetic capture', () => {
  const w = boot(); const r = w.TabSharkHunt.analyze(build());
  for (const id of ['portscan', 'sweep', 'synflood', 'beacon', 'dnstunnel', 'clear', 'oddport', 'upload', 'twomacs', 'bigping', 'resets', 'oldtls']) assert.ok(ids(r).includes(id), id + ' missing: ' + ids(r));
  assert.equal(r.level, 'high'); assert.ok(r.score >= 60 && r.score <= 100);
  assert.ok(r.findings[0].sev === 'high', 'sorted high first');
});
test('details are right', () => {
  const w = boot(); const r = w.TabSharkHunt.analyze(build()); const f = id => r.findings.find(x => x.id === id);
  assert.deepEqual([f('portscan').args.src, f('portscan').args.dst, f('portscan').args.n], ['10.0.0.5', '10.0.0.9', 25]);
  assert.equal(f('sweep').args.n, 12);
  assert.equal(f('synflood').args.dst, '10.0.0.80'); assert.equal(f('synflood').args.n, 150);
  assert.equal(f('beacon').args.dst, '198.51.100.7'); assert.equal(f('beacon').args.port, 8443); assert.ok(Math.abs(f('beacon').args.every - 30) < 1);
  assert.equal(f('dnstunnel').args.dom, 'evil.example'); assert.equal(f('dnstunnel').args.n, 30);
  assert.equal(f('upload').args.src, '10.0.0.50'); assert.ok(f('upload').args.up >= 2000000);
  assert.equal(f('twomacs').args.ip, '10.0.0.60');
  assert.equal(f('resets').args.ip, '10.0.0.80');
  assert.ok(r.findings.every(x => x.pkts[0] > 0 && x.filter), 'every finding has evidence and a filter');
});
test('normal traffic is not flagged', () => {
  const w = boot(); const r = w.TabSharkHunt.analyze(build());
  assert.ok(!r.findings.some(x => x.id === 'beacon' && x.args.src === '10.0.0.21'), 'irregular flow is not a beacon');
  assert.ok(!r.findings.some(x => x.id === 'dnstunnel' && x.args.dom !== 'evil.example'));
  assert.ok(!r.findings.some(x => x.id === 'dnslong'));
  assert.ok(!r.findings.some(x => x.id === 'portscan' && x.args.src !== '10.0.0.5'));
  const quiet = [];
  for (let i = 0; i < 12; i++) quiet.push({ no: i + 1, rel_t: i * 1.7, origLen: 80, m: { ipv: 4, ipSrc: '192.168.1.10', ipDst: '192.168.1.1', ethSrc: 'aa:bb:cc:dd:ee:01', l4: 'udp', sp: 5000, dp: 9999 + (i % 2), tcp: null, flags: 0, dnsNames: [] } });
  const q = w.TabSharkHunt.analyze(quiet.map((p, i) => Object.assign(p, { rel_t: [0, 0.4, 3, 3.1, 9, 9.5, 20, 21, 40, 41, 80, 81][i] })));
  assert.equal(q.level, 'clean'); assert.equal(q.score, 0);
});
test('strict mode finds more than normal on a small scan', () => {
  const w = boot(); const P = [];
  for (let i = 0; i < 6; i++) P.push({ no: i + 1, rel_t: i, origLen: 60, m: { ipv: 4, ipSrc: '10.0.0.5', ipDst: '10.0.0.9', tcp: true, flags: 2, l4: 'tcp', sp: 40000 + i, dp: 2000 + i, ethSrc: 'aa:aa:aa:aa:aa:05', dnsNames: [] } });
  assert.ok(!w.TabSharkHunt.analyze(P, 'normal').findings.some(x => x.id === 'portscan'));
  assert.ok(w.TabSharkHunt.analyze(P, 'strict').findings.some(x => x.id === 'portscan'));
});
test('empty capture and real sample do not crash', async () => {
  const w = boot(); assert.equal(w.TabSharkHunt.analyze([]).level, 'none');
  w.document.getElementById('btn-sample').click();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await new Promise(r => setTimeout(r, 50));
  const r = w.TabSharkHunt.analyze(w.TabSharkInternals.state.packets); assert.ok(r.packets > 20); assert.ok(Array.isArray(r.findings));
});
test('tool appears first in the Toolbox, renders in English and Arabic without raw values', async () => {
  for (const lang of ['en', 'ar']) {
    const w = boot(lang); w.TabSharkInternals.state.packets = build();
    const el = w.TabSharkToolbox.open('hunt');
    assert.match(el.querySelector('.xtblist h4').textContent, lang === 'en' ? /Threat hunting/ : /كشف التهديدات/);
    const out = el.querySelector('.xtbout').textContent;
    assert.doesNotMatch(out, /undefined|NaN|\[object/);
    assert.match(out, lang === 'en' ? /Port scan/ : /مسح منافذ/);
    assert.match(out, lang === 'en' ? /High risk/ : /خطر مرتفع/);
    assert.ok(el.querySelectorAll('.xfinding').length >= 10);
    el.querySelector('.xfinding [data-f]').click();
  }
});
test('clean capture says so honestly; markup in names is not executed; report copies as text', () => {
  const w = boot(); const P = [{ no: 1, rel_t: 0, origLen: 60, m: { ipv: 4, ipSrc: '10.0.0.1', ipDst: '10.0.0.2', l4: 'udp', sp: 1, dp: 2, dnsNames: [], tcp: null, flags: 0, ethSrc: 'aa:aa:aa:aa:aa:01' } }];
  w.TabSharkInternals.state.packets = P;
  const el = w.TabSharkToolbox.open('hunt');
  assert.match(el.querySelector('.xtbout').textContent, /does not prove/);
  const evil = [];
  for (let i = 0; i < 30; i++) evil.push({ no: i + 1, rel_t: i, origLen: 70, m: { ipv: 4, ipSrc: '10.0.0.30', ipDst: '10.0.0.1', l4: 'udp', sp: 5, dp: 53, flags: 0, tcp: null, ethSrc: 'aa:aa:aa:aa:aa:30', dnsNames: ['<img src=x onerror=alert(1)>' + i + 'zq8x7w6v5u4t3s2r1.<b>.evil.example'] } });
  w.TabSharkInternals.state.packets = evil;
  const el2 = w.TabSharkToolbox.open('hunt'); assert.equal(el2.querySelectorAll('.xtbout img').length, 0);
  const r = w.TabSharkHunt.analyze(build()); const txt = w.TabSharkHunt.report(r);
  assert.match(txt, /^TabShark threat hunt\nRisk: High risk/); assert.ok(!/<|undefined/.test(txt));
});
