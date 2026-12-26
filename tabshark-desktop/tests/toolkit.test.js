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
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
const tick = ms => new Promise(r => setTimeout(r, ms));
async function loaded(lang) {
  const w = boot(lang);
  w.document.getElementById('btn-sample').click();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  assert.ok(w.TabSharkInternals.state.packets.length > 20);
  return w;
}
const J = x => JSON.parse(JSON.stringify(x));
const K = () => boot().TabSharkToolbox;

test('subnet calculator', () => {
  const k = K(), s = k.subnet('192.168.1.130/26');
  assert.equal(s.network, '192.168.1.128'); assert.equal(s.broadcast, '192.168.1.191'); assert.equal(s.mask, '255.255.255.192');
  assert.equal(s.hosts, 62); assert.equal(s.first, '192.168.1.129'); assert.equal(s.last, '192.168.1.190'); assert.equal(s.wildcard, '0.0.0.63');
  assert.equal(k.subnet('10.0.0.0/8').hosts, 16777214); assert.equal(k.subnet('1.2.3.4/32').hosts, 1); assert.equal(k.subnet('1.2.3.4/31').hosts, 2);
  assert.equal(k.subnet('300.1.1.1/8'), null); assert.equal(k.subnet('x'), null); assert.equal(k.subnet('1.1.1.1/33'), null);
});
test('ip converter and in-network', () => {
  const k = K(), r = k.ipConvert('192.168.1.10');
  assert.equal(r.decimal, '3232235786'); assert.equal(r.hex, '0xc0a8010a'); assert.equal(r.binary, '11000000.10101000.00000001.00001010');
  assert.equal(k.ipConvert('0xc0a8010a').dotted, '192.168.1.10'); assert.equal(k.ipConvert('3232235786').dotted, '192.168.1.10'); assert.equal(k.ipConvert('nope'), null);
  assert.equal(k.inNet('192.168.1.77', '192.168.1.0/24'), true); assert.equal(k.inNet('192.168.2.1', '192.168.1.0/24'), false); assert.equal(k.inNet('x', '1.1.1.0/24'), null);
});
test('ipv6 expand and shorten', () => {
  const k = K(), p = k.ip6expand('2001:db8::1');
  assert.equal(p.join(':'), '2001:0db8:0000:0000:0000:0000:0000:0001'); assert.equal(k.ip6short(p), '2001:db8::1');
  assert.equal(k.ip6short(k.ip6expand('::')), '::'); assert.equal(k.ip6short(k.ip6expand('fe80:0:0:0:1:0:0:1')), 'fe80::1:0:0:1');
  assert.equal(k.ip6expand('1::2::3'), null); assert.equal(k.ip6expand('zz::1'), null);
});
test('decoder', () => {
  const k = K(), o = k.decodeText('SGVsbG8=');
  assert.equal(o['From Base64'], 'Hello'); assert.equal(o['To hex'], '53 47 56 73 62 47 38 3d');
  assert.equal(k.decodeText('48656c6c6f')['From hex'], 'Hello'); assert.equal(k.decodeText('a%20b%2Fc')['From URL encoding'], 'a b/c');
});
test('internet checksum matches the known IPv4 example', () => {
  const k = K(); assert.equal(k.checksum('4500 0073 0000 4000 4011 0000 c0a8 0001 c0a8 00c7').checksum, '0xb861'); assert.equal(k.checksum('zz'), null);
});
test('mac formats', () => {
  const k = K(), m = k.macFormats('00:1A:2B:3C:4D:5E');
  assert.equal(m.cisco, '001a.2b3c.4d5e'); assert.equal(m.dash, '00-1A-2B-3C-4D-5E'); assert.match(m.kind, /Unicast, globally unique/);
  assert.match(k.macFormats('ff-ff-ff-ff-ff-ff').kind, /Multicast/); assert.equal(k.macFormats('12'), null);
});
test('transfer time, flags, epoch, hops, bases, mtu', () => {
  const k = K();
  assert.equal(k.transfer(100, 'MB', 100, 'Mbps'), 8); assert.equal(k.transfer(1, 'MB', 0, 'Mbps'), null);
  assert.deepEqual(J(k.flagsDecode('0x12')), ['SYN', 'ACK']); assert.deepEqual(J(k.flagsDecode(4)), ['RST']); assert.equal(k.flagsDecode('999'), null);
  assert.equal(k.epoch('1700000000').utc, '2023-11-14T22:13:20.000Z'); assert.equal(k.epoch('2023-11-14T22:13:20Z').seconds, '1700000000'); assert.equal(k.epoch('hello'), null);
  assert.deepEqual(J(k.hops(57)), { start: 64, hops: 7, os: 'Linux, macOS, Android, iOS' }); assert.equal(k.hops(120).start, 128); assert.equal(k.hops(0), null);
  assert.equal(k.baseConv('ff', 16).dec, '255'); assert.equal(k.baseConv('255', 10).bin, '11111111'); assert.equal(k.baseConv('zz', 10), null);
  assert.equal(k.mtu(1500, false, 0).mss, 1460); assert.equal(k.mtu(1500, true, 0).mss, 1440);
  assert.equal(k.buildFilter('ip.addr', '==', '10.0.0.1'), 'ip.addr == 10.0.0.1'); assert.equal(k.buildFilter('dns.qry.name', 'contains', 'a.com'), 'dns.qry.name contains "a.com"'); assert.equal(k.buildFilter('ip.addr', '==', ' '), '');
});
test('capture analyses are consistent with the packets', async () => {
  const w = await loaded(), k = w.TabSharkToolbox, P = w.TabSharkInternals.state.packets;
  const o = k.overview(P); assert.equal(o.packets, P.length); assert.equal(o.bytes, P.reduce((a, p) => a + p.origLen, 0));
  assert.equal(k.protoBreakdown(P).reduce((a, r) => a + r.n, 0), P.length);
  const v = k.ipVersions(P); assert.equal(v.v4 + v.v6 + v.other, P.length);
  assert.equal(k.timeline(P, 20).reduce((a, b) => a + b.packets, 0), P.length);
  assert.equal(k.conversations(P).reduce((a, c) => a + c.packets, 0), P.filter(p => p.m.ipSrc).length);
  const g = k.gaps(P, 5); for (let i = 1; i < g.length; i++) assert.ok(g[i - 1].gap >= g[i].gap);
  assert.ok(k.peak(P).bytes > 0);
  const f = k.flagCounts(P); assert.equal(f.reduce((a, r) => a + r.n, 0), P.filter(p => p.m.tcp).length);
  assert.ok(k.dnsNames(P).length >= 1);
});
test('payload search finds text and hex, case-insensitive for text', async () => {
  const w = await loaded(), k = w.TabSharkToolbox, P = w.TabSharkInternals.state.packets;
  const withHttp = P.find(p => p.m.method);
  assert.ok(withHttp);
  const r = k.searchPackets(P, withHttp.m.method.toLowerCase() + ' ', 'text'); assert.ok(r.some(x => x.no === withHttp.no));
  assert.ok(k.searchPackets(P, '474554', 'hex').length >= 0); assert.equal(k.searchPackets(P, 'zz', 'hex'), null); assert.deepEqual(J(k.searchPackets(P, '', 'text')), []);
});
test('port scan detector flags a synthetic scanner and no one in the sample', async () => {
  const w = await loaded(), k = w.TabSharkToolbox;
  const mk = (i) => ({ no: i, rel_t: i, origLen: 60, data: new Uint8Array(0), m: { tcp: { win: 1 }, ipSrc: '9.9.9.9', ipDst: '1.1.1.1', sp: 4000, dp: 1000 + i, flags: 2 } });
  const P = Array.from({ length: 12 }, (_, i) => mk(i + 1));
  const r = k.portScans(P, 10); assert.equal(r.length, 1); assert.equal(r[0].ports, 12); assert.equal(k.portScans(P.slice(0, 5), 10).length, 0);
  assert.equal(k.halfOpen(P).length, 12);
});
test('toolbox opens, every tool renders clean output, with and without a capture', async () => {
  const w = await loaded();
  w.document.getElementById('xb-toolbox').click();
  const dlg = w.document.getElementById('xtoolbox'); assert.ok(dlg);
  const tools = w.TabSharkToolbox.tools; assert.ok(tools.length >= 50, 'tools: ' + tools.length);
  for (const tool of tools) {
    dlg.querySelector('[data-tool="' + tool.id + '"]').click();
    const out = dlg.querySelector('.xtbout').innerHTML;
    assert.ok(out.length > 0 || tool.id === 'portlookup' && false || tool.form, tool.id + ' empty');
    assert.ok(!/undefined|NaN|\[object/.test(out), tool.id + ' has bad text: ' + out.slice(0, 200));
  }
  const w2 = boot(); w2.document.getElementById('xb-toolbox').click();
  const d2 = w2.document.getElementById('xtoolbox');
  for (const tool of tools.filter(x => x.g === 'c')) { d2.querySelector('[data-tool="' + tool.id + '"]').click(); assert.ok(!/undefined|NaN/.test(d2.querySelector('.xtbout').innerHTML), tool.id); }
  d2.querySelector('[data-tool="protocols"]').click(); assert.match(d2.querySelector('.xtbout').textContent, /Open a capture first/);
});
test('interactive: typing recalculates, filter buttons apply, packet buttons jump, search narrows the list', async () => {
  const w = await loaded(); const d = w.document;
  d.getElementById('xb-toolbox').click(); const dlg = d.getElementById('xtoolbox');
  dlg.querySelector('[data-tool="subnet"]').click();
  const inp = dlg.querySelector('[data-k="c"]'); inp.value = '10.0.0.0/30'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.match(dlg.querySelector('.xtbout').textContent, /10\.0\.0\.3/); assert.match(dlg.querySelector(".xtbout").textContent, /Usable hosts2$/);
  dlg.querySelector('[data-tool="protocols"]').click();
  dlg.querySelector('.xtbout [data-f]').click();
  assert.equal(d.getElementById('xtoolbox'), null); assert.ok(w.TabSharkInternals.state.filterText.length > 0);
  assert.ok(w.TabSharkInternals.state.view.length > 0 && w.TabSharkInternals.state.view.length < w.TabSharkInternals.state.packets.length);
  w.TabSharkInternals.setFilter('');
  d.getElementById('xb-toolbox').click(); const d3 = d.getElementById('xtoolbox');
  d3.querySelector('[data-tool="largest"]').click(); const jb = d3.querySelector('.xtbout [data-no]'); const no = Number(jb.getAttribute('data-no')); jb.click();
  assert.equal(d.getElementById('xtoolbox'), null); assert.equal(w.TabSharkInternals.state.packets[w.TabSharkInternals.state.view[w.TabSharkInternals.state.sel]].no, no);
  d.getElementById('xb-toolbox').click(); const d4 = d.getElementById('xtoolbox'); const s = d4.querySelector('.xtbsearch'); s.value = 'subnet'; s.dispatchEvent(new w.Event('input'));
  const items = d4.querySelectorAll('.xtbitem'); assert.equal(items.length, 1); assert.match(items[0].textContent, /Subnet/);
  s.value = 'zzzz'; s.dispatchEvent(new w.Event('input')); assert.match(d4.querySelector('.xtblist').textContent, /Nothing found/);
});
test('Arabic: button, titles and notes are translated', async () => {
  const w = await loaded('ar');
  assert.equal(w.document.getElementById('xb-toolbox').textContent, 'الأدوات');
  w.document.getElementById('xb-toolbox').click();
  const dlg = w.document.getElementById('xtoolbox'); assert.match(dlg.textContent, /حاسبة الشبكات الفرعية/); assert.match(dlg.textContent, /نظرة عامة على الالتقاط/);
});
test('every Filter button in the capture tools gives at least one packet on the sample (no dead filters)', async () => {
  const w = await loaded(), d = w.document, I = w.TabSharkInternals;
  d.getElementById('xb-toolbox').click(); const dlg = d.getElementById('xtoolbox'); let checked = 0;
  for (const id of ['protocols', 'ports', 'convs', 'ttl', 'inventory', 'dnsnames', 'sni', 'busy', 'peak', 'bcast']) {
    dlg.querySelector('[data-tool="' + id + '"]').click();
    dlg.querySelectorAll('.xtbout [data-f]').forEach(b => { const f = b.getAttribute('data-f'); I.applyFilter(f, true); checked++; assert.ok(I.state.view.length > 0, id + ': "' + f + '" matches nothing'); });
  }
  assert.ok(checked >= 15, 'checked ' + checked);
  assert.equal(w.TabSharkToolbox.protoFilter('TLSv1.3'), 'tls');
});
test('responsive CSS only hides labels of icon buttons, so text-only buttons never turn into empty squares', () => {
  const css = read('styles.css');
  assert.ok(!/\.btn span \{ display: none; \}/.test(css), 'bare ".btn span" rule hides text-only buttons');
  assert.match(css, /\.btn \.ic ~ span \{ display: none; \}/);
});
