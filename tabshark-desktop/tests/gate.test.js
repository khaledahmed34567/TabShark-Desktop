'use strict';
/* The plan rules in front of the files and the buttons (gate.js), the link between the app and the site, and
   the verification code on a report. The real page is loaded; only the account and the server are played. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const SAMPLE = fs.readFileSync(path.join(__dirname, '..', 'samples', 'tabshark-sample.pcap'));
const FILES = ['app.js', 'extras.js', 'findings.js', 'share.js', 'toolkit.js', 'toolbox-more.js', 'kit.js', 'inapp-pages.js', 'pack-compare-captures.js', 'plans-page.js', 'plan.js', 'qr.js', 'seal.js', 'gate.js', 'desktop.js', 'shell.js'];

const PLUS_OPEN = ['summary', 'longest', 'community', 'sharing', 'tcphealth', 'udp', 'throughput', 'jitter', 'tcpoptions', 'addrrange', 'servers', 'balance', 'threats', 'dns', 'tls', 'stealth', 'tcpseq', 'security', 'pdf', 'toolbox', 'filters', 'timefmt', 'goto', 'mark', 'nextmark'];
const PRO_OPEN = PLUS_OPEN.concat(['stats', 'follow', 'csv', 'pcap', 'problems', 'insights']);
const answer = (id, name, perDay, mb, open) => ({ ok: true, plan: id, plan_name: name, capabilities: { captures_per_day: perDay, mb_per_capture: mb },
  limits: { app: { tools: [], features: [], bar: PRO_OPEN.map((x) => ({ id: x, open: open.includes(x) })) } } });
const FREE = answer('free', 'Free', 1, 5, []), PLUS = answer('basic', 'Plus', 50, 25, PLUS_OPEN), PRO = answer('pro', 'Pro', 200, 100, PRO_OPEN);

async function boot(o = {}) {
  const html = read('index.html').replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, '').replace('<html lang="en">', '<html lang="' + (o.lang || 'en') + '"' + (o.lang === 'ar' ? ' class="ar"' : '') + '>');
  const x = { sizes: [], opened: [], online: o.online !== false, plan: o.plan || PRO, server: o.server || null, digest: '' };
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.HTMLCanvasElement.prototype.getContext = () => new Proxy({}, { get: (t, k) => t[k] || (() => {}), set: () => true });
    w.localStorage.setItem('tabshark.lang', o.lang || 'en');
    if (o.cache) w.localStorage.setItem('tabshark.plan.v1', JSON.stringify(o.cache));
    w.fetch = () => Promise.reject(new Error('blocked'));
    Object.defineProperty(w, 'crypto', { value: crypto.webcrypto, configurable: true });
    w.tabshark = { isDesktop: true, openFile() {}, openExternal: (u) => { x.opened.push(u); }, copyText: (t) => { x.copied = t; }, onFileOpened: (f) => { x.file = f; }, onMenu() {}, onLink: (f) => { x.link = f; } };
  } });
  const w = dom.window; x.w = w; x.d = w.document; let used = 0;
  w.TabSharkAccount = { session: () => ({ uid: 'u1', refreshToken: 'r', email: 'a@example.com' }), isVerified: () => true, deviceId: () => 'abcdef12',
    entitlements: async () => { if (!x.online) throw new Error('offline'); return x.plan; },
    countCapture: async (size) => { if (!x.online) return null; if (x.server) return x.server(size); x.sizes.push(size);
      const max = x.plan.capabilities.captures_per_day; return used >= max ? { ok: false, error: 'daily_limit', left: 0 } : { ok: true, left: max - ++used }; },
    sealDigest: async (d) => { if (!x.online) return null; x.digest = d; return { ok: true, sig: 'SIG', at: 7, code: 'TS-1234-ABCD' }; },
    appHome: async () => x.home || null };
  for (const f of FILES) w.eval(read(f));
  await tick(40);
  x.S = w.TabSharkInternals.state;
  x.open = async (data, name) => { x.file({ name: name || 'x.pcap', data: new Uint8Array(data || SAMPLE) }); await tick(160); };
  x.card = () => { const g = x.d.getElementById('ts-gate'); return g && g.classList.contains('on') ? g.textContent : ''; };
  return x;
}

const shut = async (x) => { await tick(80); x.w.close(); };

test('free: one file a day, its four facts, and the analyzer never sees it', async () => {
  const x = await boot({ plan: FREE });
  await x.open();
  assert.match(x.card(), /File details[\s\S]*x\.pcap[\s\S]*Packets27/);
  assert.equal(x.S.packets.length, 0); assert.deepEqual(x.sizes, [SAMPLE.length]);
  await x.open(); assert.match(x.card(), /used today's capture/); assert.equal(x.sizes.length, 1, 'known to be used up: not asked again');
  x.d.getElementById('empty-sample').click(); await tick(30);
  assert.match(x.card(), /Analysis needs a plan/); assert.equal(x.S.packets.length, 0, 'the sample needs a plan too');
  await shut(x);
});

test('free: a file that is too big or not a capture is refused and not counted', async () => {
  const x = await boot({ plan: FREE, lang: 'ar' });
  await x.open(Buffer.from('this is not a capture file, only text')); assert.match(x.card(), /متحسبش عليك/);
  await x.open(Buffer.alloc(5 * 1048576 + 1)); assert.match(x.card(), /أكبر من 5 ميجا/);
  assert.equal(x.sizes.length, 0); await shut(x);
});

test('a paid plan opens the capture and counts it; the server has the last word', async () => {
  const x = await boot({ plan: PLUS });
  await x.open(); assert.equal(x.S.packets.length, 27); assert.equal(x.card(), ''); assert.equal(x.w.TabSharkGate.left(), 49);
  await x.open(Buffer.alloc(25 * 1048576 + 1), 'big.pcap'); assert.match(x.card(), /too big for your plan[\s\S]*25 MB/); assert.equal(x.S.name, 'x.pcap');
  x.server = () => ({ ok: false, error: 'daily_limit', left: 0 });
  await x.open(SAMPLE, 'y.pcap'); assert.match(x.card(), /captures are used up/); assert.equal(x.S.name, 'x.pcap');
  await shut(x);
});

test('an unknown plan opens nothing, and trying again finishes what was asked', async () => {
  const x = await boot({ online: false });
  await x.open(); assert.match(x.card(), /could not check your plan/); assert.equal(x.S.packets.length, 0);
  x.online = true; x.d.querySelector('#ts-gate [data-again]').click(); await tick(200);
  assert.equal(x.S.packets.length, 27); assert.equal(x.card(), ''); await shut(x);
});

test('without a connection a plan read today still works, and those captures are counted later', async () => {
  const cache = { uid: 'u1', plan: 'basic', name: 'Plus', at: Date.now() - 3600000, open: PLUS_OPEN, caps: { captures_per_day: 2, mb_per_capture: 25 } };
  const x = await boot({ online: false, cache });
  await x.open(); assert.equal(x.S.packets.length, 27);
  await x.open(SAMPLE, 'two.pcap'); assert.equal(x.S.name, 'two.pcap');
  await x.open(SAMPLE, 'three.pcap'); assert.equal(x.S.name, 'two.pcap', 'the daily limit holds offline'); assert.match(x.card(), /used up/);
  x.online = true; x.plan = PLUS; await x.w.TabSharkPlan.refresh(true); await tick(60);
  assert.equal(x.sizes.length, 2, 'both were counted'); assert.equal(x.w.localStorage.getItem('ts.app.pending'), null);
  await shut(x);
  const old = await boot({ online: false, cache: Object.assign({}, cache, { at: Date.now() - 25 * 3600000 }) });
  await old.open(); assert.equal(old.S.packets.length, 0, 'an answer over a day old is not a plan'); await shut(old);
});

test('each button opens on the plans it is sold with, by mouse and by keyboard', async () => {
  for (const [plan, id, open] of [[PLUS, 'xb-stats', 0], [PLUS, 'xb-csv', 0], [PLUS, 'xb-goto', 1], [PLUS, 'xb-toolbox', 1], [PRO, 'xb-stats', 1], [PRO, 'xb-goto', 1]]) {
    const x = await boot({ plan }); await x.open();
    assert.ok(x.d.getElementById(id), id); x.d.getElementById(id).click(); await tick(20);
    assert.equal(/This opens with/.test(x.card()), !open, plan.plan + ' ' + id);
    if (!open) { x.d.querySelector('#ts-gate [data-need]').click(); assert.deepEqual(x.opened, ['https://tabshark.cv/pricing?need=pro&from=app']); }
    await shut(x);
  }
  const x = await boot({ plan: FREE });
  x.d.dispatchEvent(new x.w.KeyboardEvent('keydown', { key: 'g', ctrlKey: true, bubbles: true, cancelable: true })); await tick(20);
  assert.match(x.card(), /Go to packet[\s\S]*Plus/); await shut(x);
});

test('a plan that is only an API key counts as Free in the app', async () => {
  const x = await boot({ plan: Object.assign({}, answer('key18', 'Key 18', 0, 0, []), {}) });
  assert.equal(x.w.TabSharkPlan.allows(), false); await shut(x);
});

test('the start screen shows the plan, what is left today and what each plan opens', async () => {
  for (const [lang, re, from] of [['en', /Your plan[\s\S]*Plus[\s\S]*Largest file25 MB/, /From Pro/], ['ar', /باقتك[\s\S]*بلس/, /من باقة برو/]]) {
    const x = await boot({ plan: PLUS, lang }), el = x.d.getElementById('ts-planbox');
    assert.match(el.textContent, re); assert.match(el.textContent, from);
    assert.equal(el.querySelectorAll('.tp-go').length, 1);
    el.querySelector('.tp-go').click(); assert.deepEqual(x.opened, ['https://tabshark.cv/pricing?need=pro&from=app']);
    await shut(x);
  }
});

test('the security report carries a code signed over its numbers, and the server only gets a hash', async () => {
  const x = await boot({ plan: PRO }); await x.open();
  const box = x.d.createElement('div'); x.d.body.appendChild(box);
  await x.w.TabSharkInternals.sealInto(box, 3);
  assert.match(box.textContent, /TS-1234-ABCD/); assert.match(x.digest, /^[A-Za-z0-9_-]{43}$/);
  const url = box.querySelector('a').href, m = /#(1~sec~27~.*)\.7\.SIG$/.exec(url);
  assert.equal(crypto.createHash('sha256').update(m[1]).digest('base64url'), x.digest);
  assert.ok(m[1].endsWith('~3~' + crypto.createHash('sha256').update(SAMPLE).digest().subarray(0, 16).toString('base64url')));
  x.online = false; const none = x.d.createElement('div'); x.d.body.appendChild(none); await x.w.TabSharkInternals.sealInto(none, 3); assert.equal(none.textContent, '');
  await shut(x);
});

test('a link from the site opens a page or a tool, or reads the plan again', async () => {
  const x = await boot({ plan: FREE });
  x.plan = PRO; x.link({ go: 'refresh' }); await tick(40);
  assert.equal(x.w.TabSharkPlan.name(), 'Pro'); assert.ok(x.d.querySelector('#xpage[data-kind="account"]'));
  x.link({ go: 'plans' }); assert.ok(x.d.querySelector('#xpage[data-kind="plans"]')); x.w.TabSharkPages.close();
  x.link({ go: 'tool', id: 'nosuchtool' }); assert.equal(x.d.getElementById('xtoolbox'), null);
  x.link({ go: 'tool', id: 'comparecaps' }); assert.ok(x.d.getElementById('xtoolbox')); await shut(x);
});

test('the account page shows the invite from the site and copies its link; an invited account sees none', async () => {
  const x = await boot({ plan: PRO });
  const home = { ok: true, plan: 'pro', until: '2027-01-26T00:00:00Z', renews: true, captures: { left: 198, limit: 200, mb: 100 }, invite: { url: 'https://api-v1.tabshark.cv/invite/abc', left: 2 }, opens: { library: true, api: true } };
  x.home = home; x.w.TabSharkPages.open('account'); await tick(30);
  const el = x.d.getElementById('xp-home'); assert.match(el.textContent, /198 \/ 200[\s\S]*Invite three people[\s\S]*2 \/ 3/);
  assert.equal(x.w.TabSharkGate.left(), 198);
  el.querySelector('[data-xp-copy]').click(); assert.equal(x.copied, home.invite.url);
  [...el.querySelectorAll('[data-xp-url]')].filter((b) => /library/.test(b.textContent))[0].click(); assert.deepEqual(x.opened, ['https://tabshark.cv/library']);
  x.w.TabSharkPages.close(); x.home = Object.assign({}, home, { invite: null, opens: {} }); x.w.TabSharkPages.open('account'); await tick(30);
  assert.ok(!/Invite/.test(x.d.getElementById('xp-home').textContent)); await shut(x);
});

test('a saved capture opens again without a new count, and only with a plan', async () => {
  const x = await boot({ plan: PRO });
  assert.equal(await x.w.TabSharkApp.requireAccount(() => 'ran', { again: true }), 'ran'); assert.equal(x.sizes.length, 0); await shut(x);
  const y = await boot({ plan: FREE });
  assert.equal(await y.w.TabSharkApp.requireAccount(() => 'ran', { again: true }), undefined); await shut(y);
});

test('main.js accepts only the links it knows', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const re = eval(/const LINK_RE = (.*);/.exec(src)[1]);
  for (const ok of ['tabshark://open', 'tabshark://refresh/', 'tabshark://tool/labquiz', 'TABSHARK://Account']) assert.match(ok, re);
  for (const bad of ['tabshark://file/etc/passwd', 'tabshark://open?x=1', 'tabshark://tool/../x', 'https://tabshark.cv', 'tabshark://open --flag', 'x tabshark://open']) assert.doesNotMatch(bad, re);
});

test('the packet list carries its quick filters, the bar names the file, and a filter still works from there', async () => {
  const x = await boot({ plan: PRO }); await x.open(SAMPLE, 'office.pcap'); await tick(30);
  const chips = x.d.getElementById('chips'); assert.ok(chips.closest('#pane-list .pane-head'));
  chips.querySelector('[data-f="dns"]').click(); await tick(200);
  assert.ok(x.S.view.length > 0 && x.S.view.length < 27); await shut(x);
});

test('an Arabic layer line keeps every address in its own order', async () => {
  const x = await boot({ plan: PRO, lang: 'ar' }); x.w.eval(read('pack36b.js'));
  assert.equal(x.w.TabSharkTreeAr.label('Ethernet II, Src: a4:2b, Dst: 3c:22'), 'إيثرنت II، المصدر: \u2068a4:2b\u2069، الوجهة: \u20683c:22\u2069');
  assert.match(x.w.TabSharkTreeAr.label('Transmission Control Protocol, Src Port: 80, Dst Port: 5, Seq: 1, Ack: 2, Len: 0'), /منفذ المصدر.*التسلسل.*الطول/); await shut(x);
});

test('the assistant asks before the first question, sends stand-ins only, and shows the real addresses here', async () => {
  const x = await boot({ plan: PRO }); await x.open(SAMPLE, 'client-secret.pcap'); await tick(30);
  const sent = []; x.w.TabSharkAccount.askAssistant = async b => { if (b.tool === 'status') return { ok: true, limit: 10, left: 5 }; sent.push(b); return { ok: true, text: 'Look at HOST_1.\n- <b>step</b>', limit: 10, left: 4 }; };
  if (!x.w.TabSharkAssistant) x.w.eval(read('assistant.js')); await tick(20);
  const d = x.d, b = d.getElementById('btn-ai'); assert.ok(b && !b.hidden); b.click();
  assert.ok(d.querySelector('#asst-hi .as-card')); assert.ok(!d.getElementById('asst')); assert.equal(sent.length, 0); d.querySelector('#asst-hi .pri').click(); assert.ok(!d.getElementById('asst-hi'));
  b.click(); b.click(); assert.ok(!d.getElementById('asst-hi'), 'the welcome shows once');
  d.querySelector('#asst .as-quick button').click(); await tick(30);
  assert.equal(sent.length, 1); assert.match(sent[0].data, /packets 27/); assert.ok(!/\d+\.\d+\.\d+\.\d+|example\.com|client-secret/.test(JSON.stringify(sent[0])), sent[0].data);
  assert.match(d.querySelector('#asst .as-lim').textContent, /4 of 10/); assert.equal(d.querySelectorAll('#asst .as-bar i.on').length, 4); assert.equal(d.querySelectorAll('#asst .as-bar i').length, 10);
  const a = d.querySelector('#asst .as-a'); assert.match(a.querySelector('bdi').textContent, /^\d+\.\d+\.\d+\.\d+$/); assert.equal(a.querySelector('li b'), null, 'an answer is text, never markup');
  const m = x.w.TabSharkAssistant.mask;
  for (const [s, leak] of [['call +20 102 331 1470', /331/], ['id 30706181234567', /3070/], ['C:\\Users\\someone\\a.pcap', /someone/], ['/home/someone/x', /someone/], ['http://u:p@h.example.com/reset?token=abc', /abc|u:p|example/], ['password: hunter2', /hunter/], ['mail me@site.org', /me@/], ['SN-4A7F-2291', /4A7F/], ['31.2001, 29.9187', /2001/]]) assert.ok(!leak.test(m(s)), m(s));
  assert.equal(m('tcp.port 443'), 'tcp.port 443'); await shut(x);
});

test('Free has no assistant: no button, and nothing opens it', async () => {
  const x = await boot({ plan: PRO }); await x.open(SAMPLE, 'a.pcap'); await tick(30);
  if (!x.w.TabSharkAssistant) x.w.eval(read('assistant.js')); await tick(20);
  const b = x.d.getElementById('btn-ai'); assert.equal(b.hidden, false);
  x.w.TabSharkPlan.allows = () => false; x.d.dispatchEvent(new x.w.CustomEvent('tabshark:plan')); assert.equal(b.hidden, true);
  x.w.TabSharkAssistant.open(); assert.ok(!x.d.getElementById('asst-hi') && !x.d.getElementById('asst')); await shut(x);
});
