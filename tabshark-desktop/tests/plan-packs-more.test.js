'use strict';
/* The twenty tools added together: two for everyone, ten more for students, eight more for Pro. What they say has to be true. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src'), read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8'), tick = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['app.js', 'toolkit.js', 'kit.js', 'extras.js', 'findings.js', 'hunt.js', 'plan-tools.js', 'pack-free.js', 'pack-student.js', 'pack-student-lab.js', 'pack-pro.js', 'pack-pro-more.js', 'pack-github.js', 'pack-company.js', 'plan.js'];
const FREE = ['linkcheck', 'netexplain'], LAB = ['subnetgym', 'vlsmplan', 'tcplab', 'packetbuilder', 'packetjourney', 'routepick', 'binrace', 'mockexam', 'explainit', 'findfault'], PRO = ['iocmatch', 'detectrules', 'triage', 'allowlist', 'delaysplit', 'slacheck', 'lookalikes', 'capturecmd'], ALL = [...FREE, ...LAB, ...PRO];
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
const rng = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const num = (x) => x.split('.').reduce((a, b) => a * 256 + +b, 0);

test('two open for everyone, even with no plan known; the others only where the server says', async () => {
  const x = await boot({ plan: ent('free', []) }); for (const id of ALL) assert.equal(/pt-lock/.test(x.T.html(id)), !FREE.includes(id), id); x.w.close();
  const y = await boot({ plan: ent('student5', [...FREE, ...LAB]) }); for (const id of PRO) assert.match(y.T.html(id), /data-ts-upgrade="pro"/); for (const id of LAB) assert.doesNotMatch(y.T.html(id), /pt-lock/); y.w.close();
  const z = await boot({ sample: false }); z.w.TabSharkPlan.state.known = false; for (const id of ALL) assert.equal(/Checking your plan/.test(z.T.html(id)), !FREE.includes(id), id); z.w.close();
});
test('every one draws in both languages, and the server has the same words', async () => {
  for (const lang of ['en', 'ar']) { const x = await boot({ lang }); for (const id of ALL) { const h = x.open(id); assert.ok(h.textContent.length > 60, id); assert.ok(!/undefined|NaN|\[object/.test(h.textContent), id + h.textContent.slice(0, 300)); if (lang === 'ar') for (const b of h.querySelectorAll('button.btn.primary,button.btn:not(.pt-run)')) assert.match(b.textContent, /[\u0600-\u06ff]/, id + ' ' + b.textContent); } x.w.close(); }
  const x = await boot({ sample: false }); for (const id of [...FREE, ...LAB, 'capturecmd']) assert.doesNotMatch(x.T.html(id), /Open a capture first/, id); x.w.close();
});
test('subnetting: every answer agrees with a second way of counting, and the reader may write it loosely', async () => {
  const x = await boot({ sample: false }), S = x.t.subnetgym; let n = 0;
  for (let s = 1; s < 3000; s++) { const q = S.make(rng(s * 31), 1 + s % 3), m = / ([\d.]+)\/(\d+)\?$/.exec(q.q); assert.ok(q.a && q.why && !/NaN|undefined/.test(q.why + q.a), q.q); if (!m) continue; const z = 2 ** (32 - m[2]), a = num(m[1]) - num(m[1]) % z, v = num(q.a); n++; assert.equal(v, /network/.test(q.q) ? a : /broadcast/.test(q.q) ? a + z - 1 : /first/.test(q.q) ? a + 1 : a + z - 2, q.q); }
  assert.ok(n > 1000); assert.ok(S.same(' 192.168.1.0', '192.168.1.0') && S.same('١٢٦', '126') && S.same('27', '/27') && S.same('10.0.0.0', '10.0.0.0') && !S.same('10.0.0.1', '10.0.0.0') && !S.same('0', '10'));
  x.open('subnetgym'); x.set('subnetgym', 'a', '1.1.1.1'); x.press('subnetgym', 'check'); assert.match(x.host('subnetgym').textContent, /Not quite/); assert.match(x.w.localStorage.getItem('tabshark.mistakes.v1'), /subnetgym/); x.w.close();
});
test('VLSM: networks fit, start on their own boundary and never overlap', async () => {
  const x = await boot({ sample: false }), V = x.t.vlsmplan.plan; let r = V('192.168.10.77/24', 'A 60\nB: 25\nC,10\nlink 2');
  assert.deepEqual([...r.list].map((q) => q.name + q.p), ['A26', 'B27', 'C28', 'link30']); let at = r.base; for (const q of r.list) { const z = 2 ** (32 - q.p); assert.equal(q.a, at); assert.equal(q.a % z, 0); assert.ok(z - 2 >= q.n); at += z; }
  assert.ok(V('192.168.1.0/28', 'A 20').err && V('x', 'A 2').err && V('10.0.0.0/8', 'only a name').err && V('10.0.0.0/24', '').err); assert.equal(V('10.0.0.0/24', 'full 254').left, 0); x.w.close();
});
test('TCP: everything arrives once per choice, and a loss is mended the right way', async () => {
  const x = await boot({ sample: false }), S = x.t.tcplab.run;
  for (const n of [8, 12, 20, 30, 40]) for (const l of [0, 2, 4, 7, 10, 14, 18]) for (const w of [2, 4, 8, 16, 32]) { const r = [...S(n, l, w)], sent = r.flatMap((q) => [...q.sent]), k = [n, l, w].join(); assert.equal(r.at(-1).ack, n + 1, k); assert.equal(new Set(sent).size, n, k); assert.equal(sent.length, n + (l && l <= n ? 1 : 0), k); for (const q of r) assert.ok(q.sent.length <= Math.max(1, Math.min(q.cwnd, w)), k); const i = r.findIndex((q) => q.lost); if (i >= 0) { assert.equal(r[i].ack, l); assert.equal(r[i + 1].kind, r[i].dup >= 3 ? 'fast' : 'timeout', k); } }
  assert.deepEqual([...S(20, 0, 16)].map((q) => q.cwnd).slice(0, 5), [1, 2, 4, 8, 9]); x.w.close();
});
test('a built packet has right lengths and checksums, and what is typed is escaped', async () => {
  const x = await boot({ sample: false }), B = x.t.packetbuilder, base = { dm: '00:1a:2b:3c:4d:5e', sm: '3c-22-fb-7a-10-5e', si: '192.168.1.10', di: '93.184.216.34', ttl: '64', sp: '49152', dp: '80', flags: 'SYN', text: 'سلام hi!' };
  for (const kind of ['tcp', 'udp', 'icmp']) for (const text of ['', 'a', 'سلام hi!']) { const r = B.build({ ...base, kind, text }), b = [...r.bytes], ip = b.slice(14, 34), l4 = b.slice(34); assert.equal(B.sum16(ip), 0, kind); assert.equal(ip[2] * 256 + ip[3], b.length - 14); const ph = kind === 'icmp' ? [] : [...ip.slice(12, 20), 0, ip[9], l4.length >> 8, l4.length & 255]; assert.equal(B.sum16([...ph, ...l4]), 0, kind + text); let at = 0; for (const f of r.fields) { assert.equal(f.a, at); at = f.z; } assert.equal(at, b.length); }
  for (const bad of [{ si: '1.2.3' }, { di: '1.2.3.400' }, { ttl: '0' }, { sp: '70000' }, { dm: 'zz' }]) assert.ok(B.build({ ...base, kind: 'tcp', ...bad }).err, JSON.stringify(bad));
  const f = B.pcap(B.build({ ...base, kind: 'tcp' }).bytes); assert.equal(Buffer.from(f.slice(0, 4)).toString('hex'), 'd4c3b2a1'); assert.equal(new DataView(f.buffer, f.byteOffset).getUint32(32, true), f.length - 40);
  x.open('packetbuilder'); x.set('packetbuilder', 'text', '<img src=x>'); x.press('packetbuilder', 'go'); assert.equal(x.host('packetbuilder').querySelector('img'), null); x.press('packetbuilder', 'save'); assert.equal(x.saved.name, 'my-packet.pcap'); x.w.close();
});
test('journey: a switch changes nothing, a router changes hardware and TTL, NAT changes one IP too', async () => {
  const x = await boot({ sample: false }), J = x.t.packetjourney; assert.deepEqual([...J.moved(0, 1)], [false, false, false, false, false]); assert.deepEqual([...J.moved(1, 1)], [true, true, false, false, true]); assert.deepEqual([...J.moved(1, 2)], [true, true, false, false, true]); assert.deepEqual([...J.moved(2, 1)], [true, true, true, false, true]); assert.deepEqual([...J.moved(2, 3)], [true, true, false, true, true]);
  x.open('packetjourney'); for (const i of [0, 1, 4]) x.host('packetjourney').querySelector(`[data-g="${i}"]`).checked = true; x.press('packetjourney', 'go'); assert.match(x.host('packetjourney').textContent, /Exactly right/); x.w.close();
});
test('routes: the longest matching row is the answer, found a second way', async () => {
  const x = await boot({ sample: false }); for (let s = 1; s < 2000; s++) { const q = x.t.routepick.table(rng(s * 17)), a = num(q.at); let best = null; for (const r of q.rows) if (Math.floor(a / 2 ** (32 - r.p)) === Math.floor(r.n / 2 ** (32 - r.p)) && (!best || r.p > best.p)) best = r; assert.equal(q.w.via, best.via); assert.ok(q.hit.length >= 4); assert.equal(new Set([...q.rows].map((r) => r.via)).size, q.rows.length); }
  for (const q of x.t.routepick.make(rng(5))) assert.ok(new Set([...q.wrong].filter((w) => w !== q.right)).size >= 3); x.w.close();
});
test('number race: answers are read the way people write them', async () => {
  const x = await boot({ sample: false }), B = x.t.binrace; assert.ok(B.right('d2b', '101', '00000101') && B.right('d2h', '0xA', '0a') && B.right('b2d', '٥', '5') && !B.right('d2b', '102', '00000101') && !B.right('h2d', '', '0'));
  for (const m of ['d2b', 'b2d', 'd2h', 'h2d', 'mask']) for (let s = 1; s < 200; s++) { const q = B.make(rng(s), m); assert.ok(B.right(m, q.a, q.a), m + q.q); }
  x.open('binrace'); x.press('binrace', 'start'); x.set('binrace', 'a', 'zz'); x.press('binrace', 'check'); assert.match(x.host('binrace').textContent, /No: /); x.w.close();
});
test('mock exam: twenty questions, four different choices each, nothing told before the end', async () => {
  const x = await boot({ sample: false }); for (let s = 1; s < 400; s++) { const e = [...x.t.mockexam.make(rng(s * 97))]; assert.equal(e.length, 20); for (const q of e) { assert.equal(new Set(q.opts).size, 4, q.q + [...q.opts]); assert.ok(q.opts.includes(q.right) && q.why && !/undefined|NaN/.test(q.q + q.why + [...q.opts])); } }
  x.open('mockexam'); x.press('mockexam', 'start'); for (let i = 0; i < 19; i++) { x.host('mockexam').querySelector('.qz-opts button').click(); assert.doesNotMatch(x.host('mockexam').textContent, /Right\.|The answer: /); x.press('mockexam', 'next'); }
  x.press('mockexam', 'end'); assert.match(x.host('mockexam').textContent, /Press again/); x.press('mockexam', 'end'); assert.match(x.host('mockexam').querySelector('.qz-score').textContent, /^\d+ \/ 20$/); assert.equal(x.host('mockexam').querySelectorAll('.pt-rev').length, 20); x.press('mockexam', 'print'); assert.equal(x.saved.name, 'mock-exam.html'); assert.ok(!/<script|undefined/.test(x.saved[0])); x.w.close();
});
test('own words: a good answer is recognised in both languages and an empty one is not', async () => {
  const x = await boot({ sample: false }), E = x.t.explainit, hand = E.topics[0]; assert.deepEqual([...E.covers(hand, 'The client sends SYN, the server says SYN, ACK, then the client sends ACK, each with a sequence number')], [true, true, true, true]); assert.deepEqual([...E.covers(hand, 'nothing much')], [false, false, false, false]);
  assert.ok([...E.covers(E.topics.find((q) => q[0] === 'nat'), 'العناوين الخاصة مش شغالة بره والراوتر عنده جدول بورتات')].filter(Boolean).length >= 2);
  x.open('explainit'); x.set('explainit', 't', '<b>SYN</b> then SYN ACK then ACK'); x.press('explainit', 'see'); assert.match(x.host('explainit').textContent, /Covered: 3 of 4/); assert.equal(x.host('explainit').querySelector('textarea').value, '<b>SYN</b> then SYN ACK then ACK'); x.w.close();
});
test('faults: a check shows its output only when it is run, and the right cause is counted', async () => {
  const x = await boot({ sample: false }), F = x.t.findfault; assert.equal(F.faults.length, 10); for (const f of F.faults) for (const y of [f.t, f.a, f.y, ...f.w]) { assert.equal(y.length, 2); assert.match(y[1], /[\u0600-\u06ff]/); }
  const h = x.open('findfault'); assert.doesNotMatch(h.textContent, /169\.254/); h.querySelector('.pt-run').click(); assert.match(x.host('findfault').textContent, /169\.254/); [...x.host('findfault').querySelectorAll('.qz-opts button')].find((b) => /no address from DHCP/.test(b.textContent)).click(); assert.match(x.host('findfault').textContent, /with 1 check\./); assert.match(x.w.localStorage.getItem('tabshark.faults.v1'), /"0":1/); x.w.close();
});
test('links: whose site it is and what is wrong with it, and an ordinary link is not accused', async () => {
  const x = await boot({ sample: false }); x.open('linkcheck');
  const see = (u) => { x.set('linkcheck', 'u', u); x.press('linkcheck', 'go'); return x.host('linkcheck'); };
  for (const [u, own, say] of [['https://paypa1.com/login', 'paypa1.com', /looks like paypal\.com/], ['https://google.com@evil.example/x', 'evil.example', /There is an @/], ['http://192.168.1.5/a', '192.168.1.5', /a number, not a name/], ['https://bit.ly/abc', 'bit.ly', /short link/], ['https://facebook.com.login.example.net/', 'example.net', /belongs to example\.net/], ['https://xn--pple-43d.com', 'xn--pple-43d.com', /another alphabet/], ['http://shop.example.org', 'example.org', /no HTTPS/], ['https://a.example/get?url=https%3A%2F%2Fb.example.net%2F', 'a.example', /goes to example\.net/]]) { const t = see(u).textContent; assert.match(t, say, u + t); assert.ok(t.includes(own), u); }
  for (const u of ['https://www.google.com/search?q=a', 'https://github.com/a/b', 'https://www.google.com.eg/', 'https://tabshark.cv/features/', 'https://en.wikipedia.org/wiki/TCP']) assert.equal(see(u).querySelector('.lv2,.lv3'), null, u + see(u).textContent);
  assert.equal(see('"><img src=x onerror=alert(1)>').querySelector('img'), null); assert.match(see('javascript:alert(1)').textContent, /Do not open it/); x.w.close();
});
test('my network: Windows and Linux output is read, a wrong address is said first', async () => {
  const x = await boot({ sample: false }), E = x.t.netexplain.explain, say = (t) => E(t).notes.map((n) => n.t).join('\n');
  assert.match(say('Wireless LAN adapter Wi-Fi:\r\n\r\n   IPv4 Address. . . . . . . . . . . : 169.254.18.7\r\n   Subnet Mask . . . . . . . . . . . : 255.255.0.0\r\n   Default Gateway . . . . . . . . . :\r\n'), /169\.254|DHCP|router/i);
  const good = E('Wireless LAN adapter Wi-Fi:\r\n\r\n   IPv4 Address. . . . . . . . . . . : 192.168.1.10(Preferred)\r\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\r\n   Default Gateway . . . . . . . . . : 192.168.1.1\r\n   DNS Servers . . . . . . . . . . . : 192.168.1.1\r\n'); assert.ok(good.got && good.notes.length); assert.ok([...good.notes].every((n) => n.lv < 3));
  assert.ok(E('Pinging 1.1.1.1 with 32 bytes of data:\r\nRequest timed out.\r\nRequest timed out.\r\n\r\nPing statistics for 1.1.1.1:\r\n    Packets: Sent = 4, Received = 2, Lost = 2 (50% loss),\r\nApproximate round trip times in milli-seconds:\r\n    Minimum = 30ms, Maximum = 34ms, Average = 32ms\r\n').notes.some((n) => n.lv >= 2 && /50/.test(n.t)));
  const no = E('hello there'); assert.ok(!no || !no.got || !no.notes.length);
  x.w.TabSharkFree.open('subnetgym'); assert.equal(x.D.getElementById('xalone'), null, 'only a free tool opens in the window'); x.w.TabSharkFree.open('netexplain'); assert.ok(x.D.querySelector('#xalone [data-pt="netexplain"] textarea')); x.D.querySelector('#xalone .close').click(); assert.equal(x.D.getElementById('xalone'), null); x.w.close();
});
test('threat list: every way of breaking an address is read, and the hits are real', async () => {
  const x = await boot(), I = x.t.iocmatch, l = I.parse('hxxps://evil[.]com/a.php  1.2.3[.]4:443, 10.0.0.0/8\n# note 9.9.9.9\nE7D705A3286E19EA42F587B344EE6865\n*.bad.example  [2001:db8::1]\nda39a3ee5e6b4b0d3255bfef95601890afd80709');
  assert.deepEqual([...l.name], ['evil.com', 'bad.example']); assert.deepEqual([...l.ip], ['1.2.3.4', '2001:db8::1']); assert.equal(l.net.length, 1); assert.equal(l.hash.length, 1); assert.equal(l.other, 1);
  const p = x.P.find((q) => q.m.dnsNames && q.m.dnsNames.length), name = p.m.dnsNames[0], far = x.P.find((q) => q.m.tcp).m.ipDst, h = [...I.matches(name + '\n' + far + '\n203.0.113.254').hits];
  assert.ok(h.some((q) => q.kind === 'name' && q.what === name.toLowerCase()) && h.some((q) => q.what === far)); assert.ok(!h.some((q) => q.ioc === '203.0.113.254')); x.w.close();
});
test('rules: one per indicator, numbered, and nothing typed can break out of a rule', async () => {
  const x = await boot({ sample: false }), d = x.t.detectrules.detect, l = '1.2.3.4\nevil.example\n10.1.0.0/16\ne7d705a3286e19ea42f587b344ee6865', s = d({ l, kind: 'suricata', sid: '5000', name: 'a"; drop; \n x' }).trim().split('\n');
  assert.equal(s.length, 5); s.forEach((r, i) => { assert.match(r, new RegExp('^alert .*sid:' + (5000 + i) + '; rev:1;\\)$')); assert.equal((r.match(/"/g) || []).length % 2, 0); assert.equal((r.match(/msg:"[^"]*"/g) || []).length, 1); });
  assert.match(d({ l, kind: 'zeek', sid: '1', name: '' }), /1\.2\.3\.4\tIntel::ADDR/); const g = d({ l, kind: 'sigma', sid: '1', name: '' }); assert.match(g, /dst_ip\|cidr:\n {6}- '1\.2\.3\.4\/32'\n {6}- '10\.1\.0\.0\/16'/); assert.match(g, /id: [0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}/); assert.equal(d({ l: 'nothing', kind: 'sigma', sid: '', name: '' }), ''); x.w.close();
});
test('triage: a decision and its reason stay with this capture, and the report escapes them', async () => {
  const x = await boot(), T = x.t.triage; x.open('triage'); if (T.rows().length) { const s = x.host('triage').querySelector('select'), ev = (e) => e.dispatchEvent(new x.w.Event('change', { bubbles: true })); s.value = 'false'; ev(s); const i = x.host('triage').querySelector('input'); i.value = '<img src=x>'; ev(i); assert.equal(T.rows()[0].say, 'false'); assert.equal(T.rows()[0].why, '<img src=x>'); x.press('triage', 'save'); assert.ok(!x.saved[0].includes('<img src=x>')); assert.match(x.saved[0], /False alarm/); } else assert.match(x.host('triage').textContent, /no findings/); x.w.close();
});
test('allow list: what the device used is allowed, the rest is refused, on every firewall', async () => {
  const x = await boot(), A = x.t.allowlist; const host = Object.keys(x.T.facts().hosts).find((h) => A.needs(h).length), n = [...A.needs(host)]; assert.ok(n.length);
  for (const f of ['nft', 'ipt', 'cisco', 'mt']) { const r = A.allow(host, f); for (const s of n) assert.ok(r.includes(String(s.port)), f); assert.ok(/drop|DROP|deny/.test(r) && !/undefined/.test(r), f); const last = r.lastIndexOf(f === 'cisco' ? 'deny' : f === 'ipt' ? '-j DROP' : 'drop'); assert.ok(last > r.indexOf(String(n[0].port)), f); } x.w.close();
});
test('where the time went, and service levels: the parts are never negative and add up', async () => {
  const x = await boot(), s = [...x.t.delaysplit.split()]; assert.ok(s.length); for (const c of s) { assert.ok(c.net >= 0 && c.srv >= 0 && c.down >= 0); assert.ok(Math.abs(c.net + c.srv + c.down - c.all) < 1e-9); }
  const S = x.t.slacheck; assert.ok([...S.levels({ open: 0, wait: 0, fail: 0 })].some((q) => q.miss.length)); assert.ok([...S.levels({ open: 1e6, wait: 1e6, fail: 100 })].every((q) => !q.miss.length)); assert.equal(S.pct([3, 1, 2], 50), 2); assert.equal(S.pct([], 95), null); x.w.close();
});
test('names in disguise: a copy is found, the real one and an ordinary one are not', async () => {
  const x = await boot(), m = x.P.find((q) => q.m.dnsNames && q.m.dnsNames.length); const go = (n) => { m.m.dnsNames = [n]; x.w.TabSharkInternals.state.packets = x.P.slice(); return [...x.t.lookalikes.fakes()].map((q) => q.name + ' ' + q.why); };
  assert.ok(go('paypa1.com').includes('paypa1.com eye')); assert.ok(go('xk7q9zt2vbn4wp.com').includes('xk7q9zt2vbn4wp.com odd')); for (const n of ['www.paypal.com', 'weather.example.org', 'mail.google.com']) assert.ok(!go(n).some((q) => q.startsWith(n)), n); x.w.close();
});
test('capture command: right for each tool, and text that does not belong is refused', async () => {
  const x = await boot({ sample: false }), C = x.t.capturecmd.command, b = { tool: 'dumpcap', card: '', host: '10.0.0.5', port: '53', l4: 'udp', size: '100', files: '10', head: '' };
  assert.equal(C(b).run, 'dumpcap -i 1 -b filesize:100000 -b files:10 -w capture.pcapng -f "host 10.0.0.5 and udp port 53"'); assert.match(C({ ...b, tool: 'tcpdump' }).run, /^sudo tcpdump -i any -n -s 0 -C 100 -W 10 -w capture\.pcap 'host 10\.0\.0\.5 and udp port 53'$/); assert.match(C({ ...b, tool: 'pktmon' }).run, /filter add TabShark -i 10\.0\.0\.5 -t UDP -p 53/);
  for (const bad of [{ card: 'eth0; rm -rf' }, { host: '1.1.1.1 $(x)' }, { port: '99999' }, { size: '0' }, { files: '1' }]) assert.ok(C({ ...b, ...bad }).err, JSON.stringify(bad)); x.w.close();
});

/* ---- GitHub ---- */
const settle = () => tick(20);
async function hub(o = {}) {
  const x = await boot({ plan: ent('pro', ['github']), sample: o.sample, lang: o.lang }), calls = [];
  x.w.tabshark = { openExternal: (u) => { calls.push(['external', u]); } };
  x.w.TabSharkAccount.github = async (act, b) => { calls.push([act, b]); return (o.say || {})[act] || { repos: { ok: true, more: false, repos: [{ name: 'me/safe', private: true, write: true }, { name: 'me/site', private: false, write: true }, { name: 'x/read', private: false, write: false }] }, files: { ok: true, repo: { name: 'me/safe', private: true, write: true }, files: [{ path: 'a/<img src=x>.pcap', size: 10 }] }, save: { ok: true, path: 'p', url: 'https://github.com/me/safe/blob/main/p' } }[act]; };
  x.w.FileReader = class { readAsDataURL(b) { this.result = 'data:;base64,' + Buffer.from(b.text).toString('base64'); this.onload(); } };
  x.w.localStorage.setItem('ts-github', JSON.stringify({ link: 'g1.a.b', login: 'me', all: true }));
  return { ...x, calls };
}
test('GitHub is locked where the server has not opened it, and closed while a training file is open', async () => {
  const x = await boot({ plan: ent('basic', []) }); assert.match(x.T.html('github'), /data-ts-upgrade="pro"/); x.w.close();
  const y = await boot({ plan: ent('student5', ['github']) }); assert.match(y.open('github').textContent, /Connect your GitHub/);
  y.D.documentElement.classList.add('ts-exam'); y.T.redraw('github'); assert.match(y.host('github').textContent, /closed while a training file is open/); assert.equal(y.host('github').querySelector('[data-pa]'), null); y.w.close();
});
test('GitHub: a public repository asks first, a private one does not, and file names are escaped', async () => {
  const src = read('pack-github.js'); for (const lang of ['en', 'ar']) {
    const x = await hub({ lang }); x.w.localStorage.setItem('ts-github', JSON.stringify({ link: 'g1.a.b', login: 'me', all: true }));
    delete x.T.tools.github; x.w.eval(src); x.open('github'); await settle(); await settle();
    const pick = (k, v) => { const s = x.host('github').querySelector(`select[data-f-key="${k}"]`); s.value = v; s.dispatchEvent(new x.w.Event('change', { bubbles: true })); };
    pick('repo', 'me/safe'); await settle(); await settle(); assert.equal(x.host('github').querySelector('.gh-files img'), null); assert.match(x.host('github').querySelector('.gh-files').textContent, /<img src=x>/);
    x.host('github').querySelector('[data-t="save"]').click(); assert.doesNotMatch(x.host('github').querySelector('select[data-f-key="repo"]').textContent, /x\/read/);
    pick('repo', 'me/site'); pick('what', 'report'); x.press('github', 'save'); await settle(); assert.equal(x.calls.filter((c) => c[0] === 'save').length, 0);
    x.host('github').querySelector('[data-sure]').checked = true; x.press('github', 'save'); await settle(); await settle();
    const sent = x.calls.filter((c) => c[0] === 'save'); assert.equal(sent.length, 1); assert.equal(sent[0][1].open, true); assert.match(sent[0][1].path, /-report\.md$/); assert.match(Buffer.from(sent[0][1].data, 'base64').toString(), /^# TabShark sample capture/);
    x.w.close();
  }
});
