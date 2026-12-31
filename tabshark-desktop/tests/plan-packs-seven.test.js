'use strict';
/* The seven tools of pack-more.js. What they say has to be true. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src'), read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8'), tick = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['app.js', 'toolkit.js', 'kit.js', 'extras.js', 'findings.js', 'hunt.js', 'plan-tools.js', 'pack-free.js', 'pack-student.js', 'pack-student-lab.js', 'pack-pro.js', 'pack-pro-more.js', 'pack-github.js', 'pack-company.js', 'pack-more.js', 'plan.js'];
const NEW = { cleanview: 'all', filterread: 'lab', packethunt: 'lab', speedlimit: 'pro', captrend: 'pro', filtertrans: 'pro', handover: 'team' }, ALL = Object.keys(NEW);
const ent = (plan, open) => ({ ok: true, plan, plan_name: plan, capabilities: { captures_per_day: 5 }, limits: { app: { plan_tools: [...ALL, 'github'].map((id) => ({ id, open: open.includes(id) })) } } });
async function boot(o = {}) {
  const ar = o.lang === 'ar', saved = [], html = read('index.html').replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, '').replace(/<html lang="en">/, `<html lang="${ar ? 'ar' : 'en'}"${ar ? ' class="ar"' : ''}>`);
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.ResizeObserver = class { observe() {} disconnect() {} }; w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {}; w.localStorage.setItem('tabshark.lang', o.lang || 'en'); w.fetch = () => Promise.reject(new Error('blocked')); Object.defineProperty(w, 'crypto', { value: require('node:crypto').webcrypto, configurable: true });
    w.Blob = class { constructor(p) { this.text = p.join(''); this.parts = p; } }; w.URL.createObjectURL = (b) => { saved.push(b.text); saved.parts = b.parts; return 'blob:x'; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = function () { saved.name = this.download; };
  } });
  const w = dom.window; w.TabSharkAccount = { session: () => ({ uid: 'u1' }), entitlements: async () => o.plan || ent('all', ALL), isVerified: () => true };
  delete w.MutationObserver; w.MutationObserver = undefined; for (const f of FILES) w.eval(read(f));
  await tick(30); if (o.sample !== false) await w.TabSharkApp.loadSample();
  const T = w.TabSharkPlanTools, D = w.document, host = (id) => D.querySelector(`[data-pt="${id}"]`);
  return { w, D, T, saved, host, t: T.tools, P: w.TabSharkInternals.state.packets, open: (id) => { w.TabSharkToolbox.open(id); return host(id); }, press: (id, act) => D.querySelector(`[data-pt="${id}"] [data-pa="${id}:${act}"]`).click(), set: (id, k, v) => { D.querySelector(`[data-pt="${id}"] [data-f-key="${k}"]`).value = v; } };
}

test('each opens where the server says, and the noise tool for everyone', async () => {
  const x = await boot({ plan: ent('free', []) }); for (const id of ALL) { assert.equal(x.t[id].group, NEW[id]); assert.equal(/pt-lock/.test(x.T.html(id)), id !== 'cleanview', id); } x.w.close();
});
test('all of them draw in both languages, with nothing left unfilled', async () => {
  for (const lang of ['en', 'ar']) { const x = await boot({ lang }); for (const id of ALL) { const h = x.open(id); assert.ok(h.textContent.length > 60, id); assert.ok(!/undefined|NaN|\[object/.test(h.textContent), id + h.textContent.slice(0, 300)); if (lang === 'ar') for (const b of h.querySelectorAll('button.btn')) assert.match(b.textContent, /[\u0600-\u06ff]/, id); } x.w.close(); }
});
test('noise: the counts are the filter\'s own, and hiding removes exactly those packets', async () => {
  const x = await boot(), I = x.w.TabSharkInternals, c = x.t.cleanview, l = c.noise(); assert.ok(l.length); for (const n of l) assert.equal(n.n, x.P.filter(I.compileFilter(n.f)).length);
  const f = c.without(l), all = l.map((n) => I.compileFilter(n.f)); assert.deepEqual(x.P.filter(I.compileFilter(f)).map((p) => p.no), x.P.filter((p) => !all.some((g) => g(p))).map((p) => p.no));
  x.open('cleanview'); x.D.querySelector('[data-pt="cleanview"] [data-k]').click(); x.D.querySelector('[data-pt="cleanview"] [data-k]').dispatchEvent(new x.w.Event('change', { bubbles: true })); assert.ok(x.host('cleanview')); x.w.close();
});
test('a filter read as a tree means what it meant', async () => {
  const x = await boot(), I = x.w.TabSharkInternals, R = x.t.filterread, L = ['tcp', '!arp', 'tcp.flags.syn && !tcp.flags.ack', 'dns or (tls and tcp.len > 100)', 'not (udp || icmp) && frame.len >= 60', 'ip.addr != 192.168.1.10', '"GET" && http', 'dns.qry.name contains "a"', '!!tcp', 'retransmission || error', 'tcp.flags.syn == 1 && tcp.flags.ack == 0'];
  for (const f of L) { const t = R.text(R.tree(f)), a = x.P.filter(I.compileFilter(f)).map((p) => p.no), b = x.P.filter(I.compileFilter(t)).map((p) => p.no); assert.deepEqual(b, a, f + ' -> ' + t); assert.ok(R.words(R.tree(f)).length > 3); }
  assert.equal(R.words(R.tree('tcp.flags.syn && !tcp.flags.ack')), 'the SYN flag is on, and the ACK flag is off'); assert.equal(R.words(R.tree('tcp.port == 443 || !(dns && udp)')), 'the TCP port on either side is 443, or it is not true that (it is DNS, and it is UDP)');
  x.open('filterread'); x.set('filterread', 'f', 'tcp.port =='); x.press('filterread', 'go'); assert.match(x.host('filterread').textContent, /not written right/); x.set('filterread', 'f', '<img src=x>'); x.press('filterread', 'go'); assert.equal(x.host('filterread').querySelector('img'), null); x.w.close();
});
test('the hunt: every goal has its packet, a miss is explained, and the tip leads there', async () => {
  const x = await boot(), I = x.w.TabSharkInternals, g = x.t.packethunt.goals(); assert.ok(g.length > 5);
  for (const q of g) { const p = x.P.find((y) => y.no === q.no); assert.ok(q.ok(p), q.q); assert.ok(I.compileFilter(q.tip)(p), q.q + ' ' + q.tip); }
  x.open('packethunt'); x.set('packethunt', 'no', '999999'); x.press('packethunt', 'check'); assert.match(x.host('packethunt').textContent, /no packet with this number/);
  for (let i = 0; i < 6; i++) { const q = g.find((y) => x.host('packethunt').textContent.includes(y.q)); x.set('packethunt', 'no', String(q.no)); x.press('packethunt', 'check'); assert.match(x.host('packethunt').textContent, /Found it/); x.press('packethunt', 'next'); } assert.match(x.host('packethunt').textContent, /6 \/ 6/); x.w.close();
});
test('the speed limit: each cause, from packets made for it', async () => {
  const x = await boot(), S = x.w.TabSharkInternals.state, C = '10.0.0.1', V = '203.0.113.5';
  const make = (o) => { const P = []; let no = 0; const add = (t, up, flags, seq, ack, len, win, more = {}) => P.push({ no: ++no, rel_t: t, origLen: 54 + len, sec: 1, nsec: 0, m: { ipSrc: up ? C : V, ipDst: up ? V : C, sp: up ? 5000 : 80, dp: up ? 80 : 5000, flags, l4: 'tcp', proto: 'TCP', opts: flags & 2 ? 'MSS=1460 WS=' + o.ws : '', dnsNames: [], protos: [], tcp: { seq: seq >>> 0, ack: ack >>> 0, len, win }, ...more } });
    const I = 4294967290, J = 1000; add(0, 1, 2, I, 0, 0, 64000); add(.05, 0, 18, J, I + 1, 0, 64000); add(.05, 1, 16, I + 1, J + 1, 0, o.win); add(.051, 1, 24, I + 1, J + 1, 100, o.win); let t = .1, s = J + 1;
    for (let r = 0; r < 20; r++) { for (let k = 0; k < o.burst; k++) { add(t, 0, 16, s, I + 101, 1000, 500, o.lose && k === 1 && r % 3 === 0 ? { retrans: false } : {}); s += 1000; t += .0001; } if (o.lose && r % 2) add(t, 0, 16, s - 1000, I + 101, 1000, 500, { retrans: true }); add(t + .002, 1, 16, I + 101, s, 0, o.zero && r === 5 ? 0 : o.win); t += o.gap; } return P; };
  const why = (o) => { S.packets = make({ ws: 1, win: 64000, burst: 4, gap: .003, ...o }); const l = x.t.speedlimit.flows(20000); assert.equal(l.length, 1); return l[0]; };
  const a = why({ win: 4000 }); assert.equal(a.why, 'win'); assert.equal(a.x.bytes, 80000); assert.ok(Math.abs(a.rtt - .05) < 1e-9); assert.ok(Math.abs(a.top - 80000) < 1); assert.equal(why({ lose: 1 }).why, 'loss'); assert.equal(why({ zero: 1 }).why, 'zero'); assert.equal(why({ gap: .5 }).why, 'app'); assert.equal(why({}).why, 'path');
  assert.equal(why({ ws: 8, win: 500 }).why, 'win'); assert.equal(why({ ws: 128, win: 500 }).x.win, 64000); x.w.close();
});
test('the days: numbers kept once for each capture, and only a real jump is called unusual', async () => {
  const x = await boot(), C = x.t.captrend, m = C.measure(); assert.ok(m.n === x.P.length && m.retr >= 0 && m.dns >= 0); x.open('captrend'); x.press('captrend', 'add'); assert.equal(JSON.parse(x.w.localStorage.getItem('tabshark.trend.v1')).length, 1); assert.ok(x.D.querySelector('[data-pa="captrend:add"]').disabled); x.press('captrend', 'csv'); assert.match(x.saved.at(-1), /sent again %/);
  const M = ['retr', '', '', '%', .5], l = (...v) => v.map((r) => ({ retr: r })); assert.equal(C.odd(l(1, 1, 1, 5), M), 1); assert.equal(C.odd(l(1, 1, 1, 1.9), M), null); assert.equal(C.odd(l(0, 0, 0, .4), M), null); assert.equal(C.odd(l(1, 9), M), null);
  x.press('captrend', 'wipe'); assert.equal(JSON.parse(x.w.localStorage.getItem('tabshark.trend.v1')).length, 1); x.press('captrend', 'wipe'); assert.equal(JSON.parse(x.w.localStorage.getItem('tabshark.trend.v1')).length, 0); x.w.close();
});
test('the filter for tcpdump and Wireshark', async () => {
  const x = await boot({ sample: false }), F = x.t.filtertrans, d = (f) => F.dump(f).ok; assert.equal(d('ip.addr == 10.0.0.1 && tcp.port == 443'), 'ip host 10.0.0.1 and tcp port 443'); assert.equal(d('tcp.flags.syn && !tcp.flags.ack'), 'tcp[tcpflags] & tcp-syn != 0 and not (tcp[tcpflags] & tcp-ack != 0)'); assert.equal(d('tcp.flags.syn == 0'), '(tcp and not (tcp[tcpflags] & tcp-syn != 0))'); assert.equal(d('dns.qry.name contains "x"'), ''); assert.deepEqual([...F.dump('tcp && http.host == "a b"').no], ['http.host == "a b"']);
  assert.equal(d("ip.addr == 1.1.1.1';reboot"), ''); assert.equal(F.shark('ip.addr != 1.2.3.4').ok, '!(ip.addr == 1.2.3.4)'); assert.equal(F.shark('port == 53').ok, '(tcp.port == 53 || udp.port == 53)'); assert.equal(F.shark('http.host == example.com').ok, 'http.host == "example.com"'); x.w.close();
});
test('the handover note says what the findings say', async () => {
  const x = await boot(); x.open('handover'); x.set('handover', 'to', 'Mona'); x.set('handover', 'next', '<b>call</b>'); x.press('handover', 'make'); const t = x.host('handover').querySelector('pre').textContent; assert.match(t, /To: Mona/); assert.match(t, /<b>call<\/b>/); assert.equal(x.host('handover').querySelector('pre b'), null); assert.equal((t.match(/^- \[/gm) || []).length, Math.min(6, x.T.facts().findings.length)); x.press('handover', 'md'); assert.match(x.saved.at(-1), /^# Handover/); x.w.close();
});
