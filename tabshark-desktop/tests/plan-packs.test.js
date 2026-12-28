'use strict';
/* The seventeen tools that belong to one kind of plan: who can open them, and that what they say about a capture is true. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['app.js', 'toolkit.js', 'kit.js', 'extras.js', 'findings.js', 'hunt.js', 'plan-tools.js', 'pack-free.js', 'pack-student.js', 'pack-pro.js', 'pack-company.js', 'plan.js'];
const LAB = ['filterdrill', 'nextpacket', 'headertrainer', 'labreport', 'flashcards', 'mistakes', 'studyplan'], PRO = ['baseline', 'casetimeline', 'blockrules', 'indicators', 'attackmap'], TEAM = ['companyreport', 'zonecheck', 'assetregister', 'controls', 'teamkit'], ALL = [...LAB, ...PRO, ...TEAM];
const ent = (plan, open) => ({ ok: true, plan, plan_name: plan, capabilities: { captures_per_day: 5 }, limits: { app: { plan_tools: ALL.map((id) => ({ id, open: open.includes(id) })) } } });

async function boot(o = {}) {
  const ar = o.lang === 'ar';
  const html = read('index.html').replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, '').replace(/<html lang="en">/, `<html lang="${ar ? 'ar' : 'en'}"${ar ? ' class="ar"' : ''}>`);
  const saved = [];
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', o.lang || 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); Object.defineProperty(w, 'crypto', { value: require('node:crypto').webcrypto, configurable: true });
    w.Blob = class { constructor(p) { this.text = p.join(''); } }; w.URL.createObjectURL = (b) => { saved.push(b.text); return 'blob:x'; }; w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () { saved.name = this.download; };
  } });
  const w = dom.window; w.TabSharkAccount = { session: () => ({ uid: 'u1' }), entitlements: async () => o.plan || ent('company5', ALL), isVerified: () => true };
  delete w.MutationObserver; w.MutationObserver = undefined; for (const f of FILES) w.eval(read(f));
  await tick(30); if (o.sample !== false) await w.TabSharkApp.loadSample();
  const T = w.TabSharkPlanTools, D = w.document;
  const open = (id) => { w.TabSharkToolbox.open(id); return D.querySelector(`[data-pt="${id}"]`); };
  const press = (id, act) => D.querySelector(`[data-pt="${id}"] [data-pa="${id}:${act}"]`).click();
  return { w, D, T, open, press, saved, P: w.TabSharkInternals.state.packets, host: (id) => D.querySelector(`[data-pt="${id}"]`), set: (id, k, v) => { D.querySelector(`[data-pt="${id}"] [data-f-key="${k}"]`).value = v; } };
}
/* a capture written in code: the packets a test needs and nothing else */
function pk(no, t, m, len = 60) { const tcp = m.flags !== undefined ? { seq: 1, ack: 0, win: 1000, len: m.len || 0, flags: m.flags, ps: 0, pe: 0 } : null; return { no, sec: 1795080600 + Math.floor(t), nsec: 0, rel_t: t, origLen: len, capLen: len, data: new Uint8Array(len), rel: {}, m: { protos: [], proto: tcp ? 'TCP' : 'UDP', info: '', src: m.ipSrc, dst: m.ipDst, ttl: 64, l4: tcp ? 'tcp' : 'udp', sp: 50000, dp: 443, ethSrc: '02:00:00:00:00:01', ethDst: '02:00:00:00:00:02', dnsNames: [], host: '', method: '', status: 0, sni: '', dns: null, ...m, flags: m.flags || 0, tcp } }; }
const use = (x, list) => { x.w.TabSharkInternals.state.packets = list; return list; };

test('each tool opens on the plans the server names, and a plan that is not known opens none', async () => {
  for (const [plan, open] of [[ent('student5', LAB), LAB], [ent('pro', PRO), PRO], [ent('company5', [...PRO, ...TEAM]), [...PRO, ...TEAM]], [ent('basic', []), []]]) {
    const x = await boot({ plan });
    for (const id of ALL) { const h = x.T.html(id); assert.equal(/pt-lock/.test(h), !open.includes(id), plan.plan + ' ' + id); if (!open.includes(id)) assert.match(h, new RegExp('data-ts-upgrade="' + (LAB.includes(id) ? 'lab' : PRO.includes(id) ? 'pro' : 'company5') + '"')); }
    x.w.close();
  }
  const x = await boot({ sample: false }); x.w.TabSharkPlan.state.known = false;
  for (const id of ALL) assert.match(x.T.html(id), /Checking your plan/); x.w.close();
});

test('an older server that names none of them keeps them locked', async () => {
  const x = await boot({ plan: { ok: true, plan: 'pro', plan_name: 'Pro', capabilities: { captures_per_day: 5 }, limits: { app: {} } } });
  for (const id of ALL) assert.match(x.T.html(id), /pt-lock/); x.w.close();
});

test('every tool draws in both languages, with no English sentence left in Arabic and no capture needed for two', async () => {
  for (const lang of ['en', 'ar']) {
    const x = await boot({ lang });
    for (const id of ALL) {
      const h = x.open(id); assert.ok(h.textContent.length > 60, id); assert.ok(!/undefined|NaN|\[object/.test(h.textContent), id + ': ' + h.textContent.slice(0, 300));
      if (lang === 'ar') { const n = h.querySelector('.note').textContent; assert.match(n, /[\u0600-\u06ff]/, id); for (const b of h.querySelectorAll('button.btn')) assert.match(b.textContent, /[\u0600-\u06ff]/, id + ' ' + b.textContent); }
    }
    x.w.close();
  }
  const x = await boot({ sample: false });
  for (const id of ALL) assert.equal(/Open a capture first/.test(x.T.html(id)), !['flashcards', 'mistakes', 'studyplan', 'teamkit'].includes(id), id); x.w.close();
});

test('filter drills: every stored answer is right by its own check, and another way to write it is right too', async () => {
  const x = await boot(), S = x.w.TabSharkStudentTools, l = S.drills();
  assert.ok(l.length >= 8, String(l.length));
  for (const d of l) assert.equal(S.judge(d, d.a).ok, true, d.a);
  const d = l.find((q) => q.a === 'dns');
  assert.equal(S.judge(d, 'udp.port == 53 && dns').ok, true); assert.equal(S.judge(d, 'udp').ok, false); assert.equal(S.judge(d, 'ip.addr ==').bad, true); assert.equal(S.judge(d, '').bad, true);
  x.open('filterdrill'); x.set('filterdrill', 'f', l[0].a); x.press('filterdrill', 'check'); assert.match(x.host('filterdrill').textContent, /Right\./); x.press('filterdrill', 'next'); assert.match(x.host('filterdrill').textContent, /Task 2/);
  x.w.close();
});

test('questions have one right answer among different choices, and the score counts it', async () => {
  const x = await boot();
  for (const id of ['nextpacket', 'headertrainer']) {
    for (let s = 1; s < 25; s++) { let n = s; const qs = x.T.tools[id].make(() => (n = (n * 16807) % 2147483647) / 2147483647); assert.ok(qs.length >= 4, id); for (const q of qs) { assert.ok(q.right && q.why && !/undefined/.test(q.right + q.why + q.q), JSON.stringify(q)); assert.ok(q.wrong.filter((v) => v !== q.right).length >= 1); } }
    x.open(id); let right = 0, n = 0;
    while (x.host(id).querySelector('.qz-opts')) { const h = x.host(id); h.querySelector('.qz-opts button').click(); if (/Right\./.test(x.host(id).textContent)) right++; n++; x.press(id, 'next'); assert.ok(n < 20); }
    assert.equal(x.host(id).querySelector('.qz-score').textContent, right + ' / ' + n);
  }
  x.w.close();
});

test('header trainer: the marked bytes are the bytes of the field that is named', async () => {
  const x = await boot(), S = x.w.TabSharkStudentTools, p = x.P.find((q) => q.m.proto === 'TCP'), l = S.leaves(p);
  const f = l.find((q) => /Source Port/i.test(q.label)); assert.ok(f, l.map((q) => q.label).join());
  assert.equal(p.data[f.a] * 256 + p.data[f.a + 1], p.m.sp); assert.equal(f.z - f.a, 2); x.w.close();
});

test('lab report: filled from the capture, and what is typed is escaped and kept', async () => {
  const x = await boot(); x.open('labreport'); x.set('labreport', 'name', '<img src=x>'); x.set('labreport', 'saw', 'The DNS answer came first'); x.press('labreport', 'save');
  const d = x.saved[0]; assert.ok(!d.includes('<img src=x>')); assert.ok(d.includes('The DNS answer came first') && d.includes('<td>' + x.P.length + '</td>') && d.includes('49722')); assert.ok(!/<script|https?:\/\//.test(d));
  assert.match(x.w.localStorage.getItem('tabshark.labreport.v1'), /The DNS answer/); x.w.close();
});

test('flash cards: a known card leaves today, one that was not known stays', async () => {
  const x = await boot(), F = x.T.tools.flashcards, n = F.due().length; assert.equal(n, F.deck.length); assert.equal(new Set(F.deck.map((c) => c[0])).size, n);
  x.open('flashcards'); const a = F.due()[0][0]; x.press('flashcards', 'flip'); x.press('flashcards', 'yes'); assert.equal(F.due().length, n - 1); assert.ok(!F.due().some((c) => c[0] === a));
  const b = F.due()[0][0]; x.press('flashcards', 'flip'); x.press('flashcards', 'no'); assert.equal(F.due().length, n - 1); assert.notEqual(F.due()[0][0], b, 'the card goes to the end'); x.w.close();
});

test('normal picture: the same capture is learned once, and only what is new is listed', async () => {
  const x = await boot(), B = x.T.tools.baseline; assert.equal(B.against(), null); assert.equal(B.learn(), true); assert.equal(B.learn(), false); assert.equal(B.against().out.length, 0);
  use(x, x.P.concat(pk(900, 9, { ipSrc: '192.168.1.99', ipDst: '203.0.113.9', flags: 2, dp: 8443 }), pk(901, 9.1, { ipSrc: '192.168.1.99', ipDst: '203.0.113.9', dp: 53, sp: 50001, dnsNames: ['new.example.net'] })));
  const o = [...B.against().out].map((q) => q.k + ' ' + q.what); assert.ok(o.includes('device 192.168.1.99') && o.includes('service TCP 8443') && o.includes('name new.example.net'), o.join()); x.w.close();
});

test('timeline: in order, every event on a packet that exists', async () => {
  const x = await boot(), e = [...x.T.tools.casetimeline.events()]; assert.ok(e.length > 3); e.forEach((v, i) => { assert.ok(x.P.some((p) => p.no === v.no)); if (i) assert.ok(e[i - 1].no <= v.no); });
  x.open('casetimeline'); x.press('casetimeline', 'csv'); assert.equal(x.saved[0].trim().split('\r\n').length, e.length + 1); x.w.close();
});

test('block rules: only an address or a name goes in, and each rule has its undo', async () => {
  const x = await boot(), R = x.T.tools.blockrules.rules;
  for (const bad of ['', '1.2.3', '1.2.3.4; rm -rf /', '1.2.3.4\nreboot', '$(id)', 'a b.com', '999.1.1.1', "x'.com", '-evil.com', '1.2.3.4/0']) for (const p of ['win', 'ipt', 'nft', 'cisco', 'mt', 'hosts', 'dnsm']) assert.ok(R(bad, '', p).err, bad + ' ' + p);
  for (const p of ['win', 'ipt', 'nft', 'cisco', 'mt']) { const r = R('203.0.113.9', '443', p); assert.ok(r.on.includes('203.0.113.9') && r.on.includes('443') && r.off, p); assert.ok(R('bad.example.com', '', p).err); assert.ok(R('203.0.113.9', '70000', p).err); assert.ok(R('203.0.113.9', '1;x', p).err); }
  assert.match(R('2001:db8::1', '', 'ipt').on, /ip6tables/); assert.match(R('2001:db8::1', '', 'nft').on, /ip6 daddr/); assert.ok(R('203.0.113.9', '', 'hosts').err); assert.equal(R('Bad.Example.com', '', 'hosts').on, '0.0.0.0 bad.example.com');
  x.open('blockrules'); x.set('blockrules', 'val', '192.168.1.1'); x.press('blockrules', 'make'); assert.match(x.host('blockrules').textContent, /inside your network/); x.w.close();
});

test('indicators: the STIX file is well formed and the text cannot be clicked', async () => {
  const x = await boot(), I = x.T.tools.indicators, l = I.list(); assert.ok([...l].some((q) => q.value === '93.184.216.34') && [...l].some((q) => q.type === 'domain')); assert.ok(![...l].some((q) => /^192\.168\./.test(q.value)));
  const b = JSON.parse(I.stix(l)); assert.equal(b.type, 'bundle'); for (const o of b.objects) { assert.match(o.id, /^indicator--[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); assert.match(o.pattern, /^\[(ipv4-addr|ipv6-addr|domain-name):value = '[^']+'\]$/); assert.equal(o.spec_version, '2.1'); }
  x.open('indicators'); x.host('indicators').querySelectorAll('[data-ioc]').forEach((c) => { c.checked = true; }); x.press('indicators', 'txt'); assert.match(x.saved[0], /93\[\.\]184/); assert.ok(!/\d\.\d/.test(x.saved[0])); x.w.close();
});

test('ATT&CK: a port scan points to T1046, a quiet capture points to nothing', async () => {
  const x = await boot(); use(x, Array.from({ length: 30 }, (_, i) => pk(i + 1, i / 10, { ipSrc: '10.0.0.5', ipDst: '10.0.0.9', flags: 2, dp: 8000 + i }))); const m = [...x.T.tools.attackmap.map()]; assert.deepEqual(m.map((q) => q.id), ['T1046']); assert.equal(m[0].no, 1);
  use(x, [pk(1, 0, { ipSrc: '10.0.0.5', ipDst: '10.0.0.9', flags: 2 })]); assert.equal(x.T.tools.attackmap.map().length, 0); x.w.close();
});

test('company report: the logo has to be a picture, and names are escaped', async () => {
  const x = await boot(), R = x.T.tools.companyreport.report; let d = R({ company: 'A <b>& B', logo: 'data:image/png;base64,iVBORw0KGgo=', mark: 'confidential', summary: 'x' }); assert.ok(d.includes('A &lt;b&gt;&amp; B') && d.includes('src="data:image/png;base64,iVBORw0KGgo="') && d.includes('Confidential')); d = R({ logo: 'data:image/svg+xml;base64,AAAA"><script>' }); assert.ok(!/<img|<script/.test(d)); x.w.close();
});

test('zones: the smallest network wins, what is not allowed is listed, mistakes are named by line', async () => {
  const x = await boot(), Z = x.T.tools.zonecheck;
  use(x, [pk(1, 0, { ipSrc: '10.1.0.5', ipDst: '10.2.0.9', flags: 2, dp: 443 }), pk(2, 1, { ipSrc: '10.1.0.5', ipDst: '10.2.0.9', flags: 2, dp: 3389 }), pk(3, 2, { ipSrc: '10.1.0.7', ipDst: '8.8.8.8', dp: 53, l4: 'udp' }), pk(4, 3, { ipSrc: '10.1.0.5', ipDst: '10.1.0.6', flags: 2, dp: 445 }), pk(5, 3, { ipSrc: '172.16.0.1', ipDst: '10.1.0.6', flags: 2, dp: 22 })]);
  const z = 'Office = 10.1.0.0/16\nServers = 10.2.0.0/16\nGuest = 10.1.0.7'; let r = Z.check({ zones: z, rules: 'office -> Servers: 443' });
  assert.deepEqual([...r.bad].map((b) => [b.a, b.b, b.p.port]), [['Office', 'Servers', 3389], ['Guest', 'Internet', 53]]); assert.deepEqual([...r.lost], ['172.16.0.1']);
  r = Z.check({ zones: z, rules: 'Office -> Servers: any\nGuest -> Internet: 53' }); assert.equal(r.bad.length, 0);
  assert.match(Z.check({ zones: 'Office = 10.1.0.0/33', rules: '' }).err, /line 1/); assert.match(Z.check({ zones: z + '\noffice = 1.1.1.1', rules: '' }).err, /line 4.*already/); assert.match(Z.check({ zones: z, rules: 'Office -> Nowhere: 1' }).err, /Nowhere/); assert.match(Z.check({ zones: z, rules: 'Office -> Servers: 99999' }).err, /line 1/);
  assert.equal(Z.check({ zones: 'All = 0.0.0.0/0', rules: '' }).bad.length, 0); x.w.close();
});

test('asset register: IP or MAC, quoted cells, headings skipped, formulas kept as text', async () => {
  const x = await boot(), A = x.T.tools.assetregister, r = A.readCsv('address,name\n192.168.1.10,"Desk, 1",Mona\nA4-2B-B0-11-C3-90;Router\nnonsense,x\n192.168.1.10,again'); assert.equal(r.list.length, 2); assert.equal(r.skipped, 1); assert.equal(r.list[0].name, 'Desk, 1'); assert.equal(r.list[1].id, 'a4:2b:b0:11:c3:90');
  x.w.localStorage.setItem('tabshark.assets.v1', JSON.stringify([...r.list, { id: '10.9.9.9', name: '=cmd()' }])); const c = A.census(); assert.ok([...c.known].some((k) => k.h.ip === '192.168.1.10')); assert.deepEqual([...c.away].map((a) => a.id), ['10.9.9.9']);
  x.open('assetregister'); x.press('assetregister', 'csv'); assert.match(x.saved[0], /10\.9\.9\.9,'=cmd\(\)/); x.press('assetregister', 'add'); assert.equal(A.census().unknown.length, 0); x.w.close();
});

test('controls: a quiet encrypted capture shows nothing against it, Telnet does, and nothing is ever called a pass', async () => {
  const x = await boot(), C = x.T.tools.controls; const st = (en) => [...C.list()].find((c) => c.t[0] === en).state;
  use(x, [pk(1, 0, { ipSrc: '10.0.0.5', ipDst: '10.0.0.9', flags: 2 }), pk(2, 1, { ipSrc: '10.0.0.5', ipDst: '10.0.0.9', flags: 24, len: 20, proto: 'TLSv1.3', info: 'Client Hello' })]);
  assert.equal(st('Data is encrypted on the wire'), 'ok'); assert.equal(st('No insecure services'), 'ok'); assert.equal(st('Remote administration is encrypted'), 'none'); assert.equal(st('Networks are separated'), 'none');
  use(x, [pk(1, 0, { ipSrc: '10.0.0.5', ipDst: '10.0.0.9', flags: 2, dp: 23 })]); assert.equal(st('No insecure services'), 'bad'); assert.equal(st('Remote administration is encrypted'), 'bad'); assert.equal(st('Data is encrypted on the wire'), 'bad'); assert.ok(!/\bpass(ed)?\b|compliant/i.test(x.T.html('controls'))); x.w.close();
});

test('team kit: what one device saves another opens, and a kit that was tampered with cannot get in', async () => {
  const a = await boot(); a.w.localStorage.setItem('tabshark.zones.v1', JSON.stringify({ zones: 'Office = 192.168.1.0/24', rules: '' })); a.w.localStorage.setItem('tabshark.assets.v1', JSON.stringify([{ id: '192.168.1.10', name: 'Desk' }])); a.w.localStorage.setItem('tabshark.watchrules.v1', JSON.stringify([{ name: 'Resets', filter: 'tcp.flags.rst', min: 1 }])); a.w.TabSharkExtras.SavedFilters.add('dns'); a.T.tools.baseline.learn();
  a.open('teamkit'); a.press('teamkit', 'save'); const file = a.saved[0]; const b = await boot(), K = b.T.tools.teamkit, g = K.take(file);
  assert.deepEqual([g.zones, g.assets, g.rules, g.filters, g.baseline], [1, 1, 1, 1, 1]); assert.equal(b.T.tools.baseline.against().out.length, 0); assert.equal(K.take(file).rules, 0, 'nothing is added twice');
  assert.equal(K.take('{"a":1}'), null); assert.equal(K.take('nope'), null);
  const bad = K.take(JSON.stringify({ kind: 'tabshark-team-kit', v: 1, rules: [{ name: 'x', filter: 'nope ==', min: 1 }, null, 7], filters: ['bad ==', 5], assets: [{ id: '<img>' }, null], zones: { zones: 'broken', rules: '' }, baseline: { devices: 'x' }, brand: { company: 'C', logo: 'javascript:1' } })); assert.deepEqual([bad.zones, bad.assets, bad.rules, bad.filters, bad.baseline], [0, 0, 0, 0, 0]); assert.equal(JSON.parse(b.w.localStorage.getItem('tabshark.brand.v1')).logo, '');
  a.w.close(); b.w.close();
});

test('nothing in these files reaches the network', () => {
  for (const f of ['plan-tools.js', 'pack-free.js', 'pack-student.js', 'pack-pro.js', 'pack-company.js']) assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|innerText = /.test(read(f)), f);
});

test('a missed question goes in the notebook, comes back, and leaves after two right days', async () => {
  const x = await boot(), KEY = x.T.MISS, get = () => JSON.parse(x.w.localStorage.getItem(KEY) || '[]');
  x.open('mistakes'); assert.match(x.host('mistakes').textContent, /Nothing here yet/);
  x.open('headertrainer'); const h = x.host('headertrainer'), q = h.querySelector('h4').textContent;
  let wrong = null; for (const b of h.querySelectorAll('.qz-opts button')) { b.click(); wrong = !/Right\./.test(x.host('headertrainer').textContent); break; }
  if (!wrong) { while (!get().length) { x.press('headertrainer', 'next'); const o = x.host('headertrainer').querySelectorAll('.qz-opts button'); o[o.length - 1].click(); } }
  const m = get()[0]; assert.equal(get().length, 1); assert.ok(m.opts.includes(m.right)); assert.match(m.pre, /\u0001[^\u0002]+\u0002/); assert.ok(!/</.test(m.pre)); assert.ok(q);
  const answer = (ok) => { const b = [...x.host('mistakes').querySelectorAll('.qz-opts button')].find((o) => (o.textContent === m.right) === ok); b.click(); };
  x.open('mistakes'); assert.ok(x.host('mistakes').querySelector('mark')); answer(false); assert.equal(get()[0].n, 0); x.press('mistakes', 'next');
  answer(true); assert.equal(get()[0].n, 1); x.press('mistakes', 'next'); assert.match(x.host('mistakes').textContent, /all for today/);
  { const l = get(); l[0].due--; x.w.localStorage.setItem(KEY, JSON.stringify(l)); } x.T.redraw('mistakes'); answer(true); assert.equal(get().length, 0); assert.match(x.host('mistakes').textContent, /leaves the notebook/); x.press('mistakes', 'next'); assert.match(x.host('mistakes').textContent, /Nothing here yet/);
  x.open('filterdrill'); x.press('filterdrill', 'answer'); assert.equal(get()[0].src, 'filterdrill');
  x.open('mistakes'); x.press('mistakes', 'flip'); assert.ok(x.host('mistakes').textContent.includes(get()[0].right)); x.press('mistakes', 'no'); assert.equal(get().length, 1);
  x.w.localStorage.setItem(KEY, JSON.stringify([{ k: 'a', src: 'zz', q: '<img src=x onerror=1>', pre: '<b>x</b>', right: '<i>r</i>', why: '<u>', n: 0, due: 0 }])); x.press('mistakes', 'next'); assert.equal(x.host('mistakes').querySelectorAll('img,i,u').length, 0);
  x.press('mistakes', 'print'); assert.ok(!/<img/.test(x.saved.at(-1)));
  x.w.localStorage.setItem(KEY, '{"bad":1}'); x.T.redraw('mistakes'); x.w.close();
});

test('study plan: every topic has a day, nothing lands on a day off or on the exam, and review days follow', async () => {
  const x = await boot(), S = x.w.TabSharkStudentTools, plus = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  for (let t = 1; t <= 14; t++) for (const len of [1, 2, 3, 5, 8, 13, 21, 40, 120]) for (const off of [[], [5], [5, 6]]) {
    const topics = Array.from({ length: t }, (_, i) => 'T' + i), from = '2027-02-20', to = plus(from, len), l = S.spread(topics, from, to, off);
    const free = Array.from({ length: len }, (_, i) => plus(from, i)).filter((d) => !off.includes(new Date(d + 'T12:00:00Z').getUTCDay()));
    assert.equal(l.length > 0, free.length > 0, [t, len, off].join()); if (!l.length) continue;
    const days = l.map((d) => d.d); assert.deepEqual([...days], [...new Set(days)].sort()); assert.ok(days.every((d) => free.includes(d)));
    const got = l.filter((d) => d.kind === 'learn').flatMap((d) => [...d.t]); assert.deepEqual([...new Set(got)], topics, [t, len, off].join()); assert.ok(l.every((d) => d.t.length));
    if (free.length >= 3) assert.equal(l.at(-1).kind, 'final'); if (free.length >= 3) assert.equal(l.length, free.length, 'an idle day ' + [t, len, off].join());
  }
  x.open('studyplan'); x.press('studyplan', 'make'); assert.match(x.host('studyplan').textContent, /Choose the exam date/);
  const now = new x.w.Date(), key = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
  x.set('studyplan', 'exam', key(20)); x.set('studyplan', 'off', 'none'); x.press('studyplan', 'course'); assert.equal(x.host('studyplan').querySelector('[data-f-key=exam]').value, key(20)); x.set('studyplan', 'time', '23:30'); x.press('studyplan', 'make');
  assert.equal(x.host('studyplan').querySelectorAll('.pt-day').length, 20); assert.match(x.host('studyplan').textContent, /20 days to the exam/);
  const box = x.host('studyplan').querySelector('.pt-day input'); box.checked = true; box.dispatchEvent(new x.w.Event('change', { bubbles: true })); assert.match(x.host('studyplan').textContent, /Done: 1 of 20/);
  x.press('studyplan', 'ics'); const c = x.saved.at(-1); assert.equal(x.saved.name, 'study-plan.ics'); assert.equal((c.match(/BEGIN:VEVENT/g) || []).length, 20); assert.ok(c.includes('DTSTART;VALUE=DATE:' + key(20).replace(/-/g, '')));
  for (const l of c.split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75, l); assert.ok(!/[^\r]\n/.test(c)); assert.match(c, new RegExp('DTSTART:' + key(1).replace(/-/g, '') + 'T233000\r\nDTEND:' + key(2).replace(/-/g, '') + 'T003000'));
  /* three days pass with nothing ticked: what is left is spread again from today */
  const p = JSON.parse(x.w.localStorage.getItem('tabshark.studyplan.v1')); p.days.forEach((d, i) => { d.d = key(i - 3); }); p.exam = key(17); p.done = { [key(-3)]: 1 }; x.w.localStorage.setItem('tabshark.studyplan.v1', JSON.stringify(p));
  x.T.redraw('studyplan'); x.press('studyplan', 'move'); const m = JSON.parse(x.w.localStorage.getItem('tabshark.studyplan.v1')); assert.ok(m.days.every((d) => d.d >= key(0) || m.done[d.d])); assert.ok(m.topics.every((t) => m.days.some((d) => d.kind === 'learn' && d.t.includes(t)))); assert.ok(!x.host('studyplan').querySelector('[data-pa$=":move"]'));
  x.press('studyplan', 'edit'); x.set('studyplan', 'topics', '<img src=x>'); x.press('studyplan', 'make'); assert.equal(x.host('studyplan').querySelectorAll('img').length, 0); x.press('studyplan', 'print'); assert.ok(!/<img/.test(x.saved.at(-1))); x.w.close();
});
