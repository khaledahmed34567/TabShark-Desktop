'use strict';
/* Statistics, Follow TCP Stream and Export CSV, run against the real page and the sample capture in jsdom. */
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
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
    } });
  const w = dom.window;
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  w.eval(read('app.js')); w.eval(read('extras.js')); w.eval(read('i18n.js'));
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

test('statistics add up to the whole capture', async () => {
  const w = await loaded();
  const pk = w.TabSharkInternals.state.packets;
  const s = w.TabSharkExtras.stats(pk);
  assert.equal(s.packets, pk.length);
  assert.equal(s.protos.reduce((a, r) => a + r.packets, 0), pk.length);
  assert.equal(s.bytes, pk.reduce((a, p) => a + p.origLen, 0));
  assert.ok(s.problems.retrans >= 1, 'sample has a retransmission');
  assert.ok(s.problems.reset >= 1, 'sample has a reset');
  assert.ok(s.top.length >= 1);
});

test('follow stream rebuilds the HTTP request and response once, without the retransmission', async () => {
  const w = await loaded();
  const pk = w.TabSharkInternals.state.packets;
  const get = pk.find(p => p.m.method === 'GET');
  const res = w.TabSharkExtras.follow(pk, get);
  const txt = w.TabSharkExtras.streamText(res);
  assert.match(txt, /^GET \/ HTTP\/1\.1\r\nHost: example\.com/);
  assert.match(txt, /HTTP\/1\.1 200 OK/);
  assert.match(txt, /<h1>Example Domain<\/h1>/);
  assert.equal(res.chunks[0].side, 'c');
  assert.equal(res.chunks[1].side, 's');
  assert.equal(res.gaps, 0);
  const total = pk.filter(p => p.m.tcp && p.m.sp === get.m.sp && p.m.dp === 80 || p.m.tcp && p.m.dp === get.m.sp && p.m.sp === 80)
    .reduce((a, p) => a + (p.m.retrans ? 0 : p.m.tcp.len), 0);
  assert.equal(res.bytes.c + res.bytes.s, total);
});

test('follow stream ignores retransmitted data in the TLS stream', async () => {
  const w = await loaded();
  const pk = w.TabSharkInternals.state.packets;
  const re = pk.find(p => p.m.retrans);
  const res = w.TabSharkExtras.follow(pk, re);
  const sent = pk.filter(p => p.m.tcp && !p.m.retrans && p.m.tcp.len && p.m.ipSrc === re.m.ipSrc && p.m.sp === re.m.sp && p.m.dp === re.m.dp)
    .reduce((a, p) => a + p.m.tcp.len, 0);
  const rec = res.bytes.c + res.bytes.s;
  assert.ok(rec > 0);
  assert.ok(res.bytes[res.client === re.m.ipSrc + ':' + re.m.sp ? 'c' : 's'] <= sent);
});

test('follow stream marks a gap and handles non-TCP', () => {
  const w = boot();
  const X = w.TabSharkExtras;
  const mk = (no, seq, len, side) => ({ no, rel_t: no, rel: { seq }, data: new Uint8Array(len).fill(65 + no),
    m: { tcp: { len, ps: 0, pe: len }, ipSrc: side ? '1.1.1.1' : '2.2.2.2', ipDst: side ? '2.2.2.2' : '1.1.1.1', sp: side ? 1000 : 80, dp: side ? 80 : 1000, flags: 16, retrans: false } });
  const pk = [mk(1, 0, 3, 1), mk(2, 10, 3, 1), mk(3, 0, 4, 0)];
  const r = X.follow(pk, pk[0]);
  assert.equal(r.gaps, 1);
  assert.equal(r.chunks.filter(c => c.gap).length, 1);
  assert.equal(X.follow(pk, { m: { tcp: null } }), null);
});

test('CSV: header, one row per displayed packet, quoting and formula safety', async () => {
  const w = await loaded();
  const st = w.TabSharkInternals.state, X = w.TabSharkExtras;
  const csv = X.toCSV(st.packets, st.view);
  const lines = csv.replace(/^\ufeff/, '').trim().split('\r\n');
  assert.equal(lines[0], 'No.,Time,Source,Destination,Protocol,Length,Info');
  assert.equal(lines.length, 1 + st.view.length);
  const fake = [{ no: 1, rel_t: 0, origLen: 5, m: { src: 'a', dst: 'b', proto: 'DNS', info: '=cmd|"x", y' } }];
  const row = X.toCSV(fake, [0]).trim().split('\r\n')[1];
  assert.equal(row, `1,0.000000,a,b,DNS,5,"'=cmd|""x"", y"`);
});

test('buttons: statistics dialog opens, follow dialog needs a TCP packet and shows the stream', async () => {
  const w = await loaded();
  const d = w.document;
  d.getElementById('xb-stats').click();
  assert.ok(d.getElementById('xstats'));
  assert.match(d.getElementById('xstats').textContent, /Capture statistics/);
  d.querySelector('#xstats [data-xclose]').click();
  assert.equal(d.getElementById('xstats'), null);
  const st = w.TabSharkInternals.state;
  const udp = st.packets.findIndex(p => p.m.l4 === 'udp');
  w.TabSharkInternals.selectView(st.view.indexOf(udp), false);
  d.getElementById('xb-follow').click();
  assert.equal(d.getElementById('xfollow'), null);
  const get = st.packets.findIndex(p => p.m.method === 'GET');
  w.TabSharkInternals.selectView(st.view.indexOf(get), false);
  d.getElementById('xb-follow').click();
  assert.match(d.getElementById('xfollow').textContent, /GET \/ HTTP\/1\.1/);
  d.querySelector('#xfollow [data-xfilter]').click();
  assert.equal(d.getElementById('xfollow'), null);
  assert.match(d.getElementById('filter').value, /tcp\.port == 80/);
  assert.ok(st.view.length >= 8 && st.view.length < st.packets.length);
});

test('Arabic: buttons and dialogs are in Arabic', async () => {
  const w = await loaded('ar');
  const d = w.document;
  assert.equal(d.getElementById('xb-stats').textContent, 'إحصائيات');
  assert.equal(d.getElementById('xb-csv').textContent, 'تصدير CSV');
  d.getElementById('xb-stats').click();
  assert.match(d.getElementById('xstats').textContent, /إحصائيات الالتقاط/);
  assert.match(d.getElementById('xstats').textContent, /البروتوكولات/);
});

test('export CSV button downloads the displayed packets', async () => {
  const w = await loaded();
  let name = null;
  w.HTMLAnchorElement.prototype.click = function () { name = this.download; };
  w.document.getElementById('xb-csv').click();
  assert.equal(name, 'TabShark sample capture-packets.csv');
});

test('statistics list the DNS names, HTTP hosts and TLS server names', async () => {
  const w = await loaded();
  const s = w.TabSharkExtras.stats(w.TabSharkInternals.state.packets);
  assert.ok(s.hosts.dns.some(h => h.name === 'example.com'));
  assert.ok(s.hosts.http.some(h => h.name === 'example.com'));
  assert.ok(s.hosts.sni.length >= 1);
  w.document.getElementById('xb-stats').click();
  assert.match(w.document.getElementById('xstats').textContent, /example\.com/);
});

test('time column cycles: relative, since previous, UTC clock', async () => {
  const w = await loaded();
  const d = w.document, I = w.TabSharkInternals, pk = I.state.packets;
  const cell = n => d.querySelectorAll('#vrows .row')[n].querySelector('.c-time').textContent;
  assert.equal(cell(1), pk[1].rel_t.toFixed(6));
  d.getElementById('xb-time').click();
  assert.equal(I.state.timeMode, 'delta');
  assert.equal(cell(1), (pk[1].rel_t - pk[0].rel_t).toFixed(6));
  assert.equal(cell(0), '0.000000');
  d.getElementById('xb-time').click();
  assert.equal(I.state.timeMode, 'utc');
  assert.match(cell(1), /^\d\d:\d\d:\d\d\.\d{6}$/);
  assert.equal(cell(1), new Date(pk[1].sec * 1000).toISOString().slice(11, 19) + '.' + String(Math.floor(pk[1].nsec / 1000)).padStart(6, '0'));
  d.getElementById('xb-time').click();
  assert.equal(I.state.timeMode, 'rel');
  assert.equal(d.getElementById('xb-time').textContent, 'Time: relative');
});

test('saved filters: save, apply, delete, no duplicates, survive bad storage', async () => {
  const w = await loaded();
  const d = w.document, S = w.TabSharkExtras.SavedFilters;
  w.localStorage.setItem('tabshark.filters', '{not json');
  assert.equal(JSON.stringify(S.load()), JSON.stringify([]));
  w.TabSharkInternals.setFilter('dns');
  d.getElementById('xb-filters').click();
  d.querySelector('#xfilters [data-fsave]').click();
  d.querySelector('#xfilters [data-fsave]').click();
  assert.equal(JSON.stringify(S.load()), JSON.stringify(['dns']));
  w.TabSharkInternals.setFilter('tcp.port == 80');
  d.querySelector('#xfilters [data-fsave]').click();
  assert.equal(JSON.stringify(S.load()), JSON.stringify(['tcp.port == 80', 'dns']));
  w.TabSharkInternals.setFilter('');
  d.querySelector('#xfilters [data-fi="1"]').click();
  assert.equal(d.getElementById('filter').value, 'dns');
  assert.equal(d.getElementById('xfilters'), null);
  assert.ok(w.TabSharkInternals.state.view.length < w.TabSharkInternals.state.packets.length);
  d.getElementById('xb-filters').click();
  d.querySelector('#xfilters [data-fdel="0"]').click();
  assert.equal(JSON.stringify(S.load()), JSON.stringify(['dns']));
  S.add('   '); assert.equal(JSON.stringify(S.load()), JSON.stringify(['dns']));
  w.TabSharkInternals.setFilter('');
  d.querySelector('#xfilters [data-fsave]').click();
  assert.equal(JSON.stringify(S.load()), JSON.stringify(['dns']));
});

test('Arabic: new buttons and names section are in Arabic', async () => {
  const w = await loaded('ar');
  const d = w.document;
  assert.equal(d.getElementById('xb-filters').textContent, 'الفلاتر المحفوظة');
  assert.equal(d.getElementById('xb-time').textContent, 'الوقت: نسبي');
  d.getElementById('xb-time').click();
  assert.equal(d.getElementById('xb-time').textContent, 'الوقت: منذ السابقة');
  d.getElementById('xb-stats').click();
  assert.match(d.getElementById('xstats').textContent, /الأسماء الظاهرة/);
  assert.match(d.getElementById('xstats').textContent, /أسماء DNS/);
});

test('save as pcap: the file re-opens with the same displayed packets', async () => {
  const w = await loaded();
  const I = w.TabSharkInternals, st = I.state, X = w.TabSharkExtras;
  I.setFilter('tcp');
  assert.ok(st.view.length > 3 && st.view.length < st.packets.length);
  const buf = X.toPcap(st.packets, st.view, st.cap.linkType);
  const cap = w.TabShark.readCapture(buf);
  assert.equal(cap.packets.length, st.view.length);
  assert.equal(cap.linkType, st.cap.linkType);
  assert.equal(cap.nano, true);
  st.view.forEach((idx, k) => {
    const a = st.packets[idx], b = cap.packets[k];
    assert.equal(b.sec, a.sec); assert.equal(b.nsec, a.nsec); assert.equal(b.origLen, a.origLen);
    assert.equal(Buffer.from(b.data).toString('hex'), Buffer.from(a.data).toString('hex'));
  });
  let name = null;
  w.HTMLAnchorElement.prototype.click = function () { name = this.download; };
  w.document.getElementById('xb-pcap').click();
  assert.equal(name, 'TabShark sample capture-filtered.pcap');
  I.setFilter('port == 99999');
  name = null;
  w.document.getElementById('xb-pcap').click();
  assert.equal(name, null);
});

test('go to packet: selects it, refuses hidden and missing numbers, Ctrl+G opens the box', async () => {
  const w = await loaded();
  const d = w.document, I = w.TabSharkInternals, st = I.state, X = w.TabSharkExtras;
  assert.equal(X.gotoPacket(9), true);
  assert.equal(st.packets[st.sel].no, 9);
  assert.equal(X.gotoPacket(9999), false);
  I.setFilter('dns');
  assert.equal(X.gotoPacket(9), false);
  I.setFilter('');
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'g', ctrlKey: true, bubbles: true }));
  const box = d.getElementById('xgoto'); assert.ok(box);
  box.querySelector('#xgoto-n').value = '12';
  box.querySelector('form').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
  assert.equal(st.packets[st.sel].no, 12);
  assert.equal(d.getElementById('xgoto'), null);
});

test('hex dump format and the Copy hex button', async () => {
  const w = await loaded();
  const X = w.TabSharkExtras;
  const dump = X.hexDump(Uint8Array.from([0x47, 0x45, 0x54, 0x20, 0x2f, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0x41]));
  const lines = dump.split('\n');
  assert.equal(lines.length, 2);
  assert.equal(lines[0], '0000  47 45 54 20 2f 00 01 02  03 04 05 06 07 08 09 0a  GET /...........');
  assert.match(lines[1], /^0010  0b 41 {15}/);
  assert.ok(lines[1].endsWith(' .A'));
  assert.ok(w.document.getElementById('xb-copyhex'));
  let copied = null;
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => { copied = t; return Promise.resolve(); } }, configurable: true });
  w.document.getElementById('xb-copyhex').click();
  assert.equal(copied, X.hexDump(w.TabSharkInternals.state.packets[w.TabSharkInternals.state.sel].data));
});

test('Arabic: save as pcap, go to packet and copy hex labels', async () => {
  const w = await loaded('ar');
  const d = w.document;
  assert.equal(d.getElementById('xb-pcap').textContent, 'حفظ كملف pcap');
  assert.equal(d.getElementById('xb-goto').textContent, 'اذهب إلى حزمة');
  assert.equal(d.getElementById('xb-copyhex').textContent, 'نسخ السداسي');
  d.getElementById('xb-goto').click();
  assert.match(d.getElementById('xgoto').textContent, /اذهب إلى حزمة/);
  assert.equal(d.querySelector('#xgoto-n').getAttribute('placeholder'), 'رقم الحزمة');
});

test('marks: toggle, filter by frame.marked, next mark wraps, pcap export of marked only', async () => {
  const w = await loaded();
  const d = w.document, I = w.TabSharkInternals, st = I.state, X = w.TabSharkExtras;
  w.TabSharkInternals.selectView(2, false);
  assert.equal(X.toggleMark(), true);
  assert.equal(st.packets[st.sel].marked, true);
  assert.ok(d.querySelector('#vrows .row.marked'));
  I.selectView(8, false);
  X.toggleMark();
  I.selectView(0, false);
  I.setFilter('frame.marked');
  assert.equal(st.view.length, 2);
  assert.equal(X.toPcap(st.packets, st.view, st.cap.linkType).byteLength > 24, true);
  I.setFilter('');
  assert.equal(X.nextMark(), true);
  assert.equal(st.sel, 2);
  assert.equal(X.nextMark(), true);
  assert.equal(st.sel, 8);
  assert.equal(X.nextMark(), true);
  assert.equal(st.sel, 2, 'wraps around');
  I.setFilter('frame.marked');
  I.selectView(0, false);
  X.toggleMark();
  assert.equal(st.view.length, 1, 'unmarking removes it from a marked-only view');
  I.selectView(0, false);
  d.getElementById('plist').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'm', bubbles: true }));
  assert.equal(st.view.length, 0, 'M key unmarks the selected packet');
  assert.equal(X.nextMark(), false);
});

test('problems list shows every flagged packet and jumps to it, clearing a hiding filter', async () => {
  const w = await loaded();
  const d = w.document, I = w.TabSharkInternals, st = I.state, X = w.TabSharkExtras;
  const list = X.problems(st.packets);
  assert.equal(list.length, st.packets.filter(p => p.m.error).length);
  assert.ok(list.length >= 3);
  assert.ok(list.some(r => r.kind === 'Retransmission') && list.some(r => r.kind === 'TCP Reset'));
  I.setFilter('arp');
  d.getElementById('xb-prob').click();
  const rows = d.querySelectorAll('#xprob tbody tr');
  assert.equal(rows.length, list.length);
  rows[rows.length - 1].click();
  assert.equal(d.getElementById('xprob'), null);
  assert.equal(st.packets[st.sel].no, list[list.length - 1].no);
  assert.equal(d.getElementById('filter').value, '');
});

test('save stream data: exact payload bytes per direction', async () => {
  const w = await loaded();
  const st = w.TabSharkInternals.state, X = w.TabSharkExtras;
  const get = st.packets.find(p => p.m.method === 'GET');
  const res = X.follow(st.packets, get);
  const c = X.sideBytes(res, 'c'), s = X.sideBytes(res, 's');
  assert.equal(c.length, res.bytes.c);
  assert.equal(s.length, res.bytes.s);
  assert.match(Buffer.from(c).toString(), /^GET \/ HTTP\/1\.1\r\nHost: example\.com/);
  assert.match(Buffer.from(s).toString(), /<\/html>$/);
  w.TabSharkInternals.selectView(st.view.indexOf(st.packets.indexOf(get)), false);
  let name = null;
  w.HTMLAnchorElement.prototype.click = function () { name = this.download; };
  w.document.getElementById('xb-follow').click();
  w.document.querySelector('#xfollow [data-xsave="s"]').click();
  assert.equal(name, 'TabShark sample capture-server.bin');
});

test('Arabic: mark, next mark, problems list', async () => {
  const w = await loaded('ar');
  const d = w.document;
  assert.equal(d.getElementById('xb-mark').textContent, 'علّم');
  assert.equal(d.getElementById('xb-nextmark').textContent, 'العلامة التالية');
  d.getElementById('xb-prob').click();
  assert.match(d.getElementById('xprob').textContent, /قائمة المشاكل/);
  assert.match(d.getElementById('xprob').textContent, /النوع/);
});

test('timeline buckets cover every packet and are stable for a one-instant capture', async () => {
  const w = await loaded();
  const pk = w.TabSharkInternals.state.packets, X = w.TabSharkExtras;
  const tl = X.timeline(pk, 40);
  assert.equal(tl.length, 40);
  assert.equal(tl.reduce((a, b) => a + b, 0), pk.length);
  assert.ok(tl[0] >= 1 && tl[39] >= 1, 'first and last packet land in the first and last slot');
  const same = [{ rel_t: 5 }, { rel_t: 5 }, { rel_t: 5 }];
  const t2 = X.timeline(same, 10);
  assert.equal(t2[0], 3);
  assert.equal(X.timeline([], 10).reduce((a, b) => a + b, 0), 0);
  w.document.getElementById('xb-stats').click();
  assert.equal(w.document.querySelectorAll('#xstats .xchart rect').length, 40);
});

test('summary text is accurate and Copy summary copies it', async () => {
  const w = await loaded();
  const pk = w.TabSharkInternals.state.packets, X = w.TabSharkExtras;
  const txt = X.summaryText(pk, 'x.pcap');
  const lines = txt.split('\n');
  assert.equal(lines[0], 'TabShark summary: x.pcap');
  assert.match(lines[1], new RegExp('^Packets: ' + pk.length + ', bytes: ' + pk.reduce((a, p) => a + p.origLen, 0) + ', duration: '));
  assert.match(txt, /Problems: 1 retransmissions, 1 resets, 1 other/);
  assert.match(txt, /DNS names: example\.com \(2\)/);
  let copied = null;
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => { copied = t; return Promise.resolve(); } }, configurable: true });
  w.document.getElementById('xb-stats').click();
  w.document.querySelector('#xstats [data-xsum]').click();
  assert.equal(copied.split('\n')[0], 'TabShark summary: TabShark sample capture.pcap');
});

test('Arabic: problem kinds and the chart title are translated', async () => {
  const w = await loaded('ar');
  const d = w.document;
  d.getElementById('xb-prob').click();
  const t1 = d.getElementById('xprob').textContent;
  assert.match(t1, /إعادة ضبط TCP/); assert.match(t1, /إعادة إرسال/); assert.match(t1, /DNS: الاسم غير موجود/);
  d.getElementById('xb-stats').click();
  assert.match(d.getElementById('xstats').textContent, /حركة المرور عبر الزمن/);
  assert.match(d.getElementById('xstats').textContent, /نسخ الملخص/);
});
