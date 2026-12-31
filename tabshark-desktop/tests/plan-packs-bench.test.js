'use strict';
/* The eleven hand-worked tools of the student pass. Every answer is checked against a second way of getting it. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src'), read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8'), tick = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['app.js', 'toolkit.js', 'kit.js', 'extras.js', 'findings.js', 'hunt.js', 'plan-tools.js', 'pack-free.js', 'pack-student.js', 'pack-student-lab.js', 'pack-student-bench.js', 'pack-pro.js', 'pack-pro-more.js', 'pack-github.js', 'pack-company.js', 'pack-more.js', 'plan.js'];
const ALL = ['ipv6gym', 'checksumlab', 'crclab', 'delaylab', 'switchlab', 'arqlab', 'ospflab', 'natlab', 'fraglab', 'acllab', 'keylab'];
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
const each = (t, n, f) => { const r = rng(4242); for (let i = 0; i < n; i++) { const v = t.rand(r), o = t.solve(v); if (!o.err) f(v, o); } };
test('they open for the student pass and for nobody else', async () => {
  const a = await boot({ plan: ent('student5', ALL), sample: false }), b = await boot({ plan: ent('pro', []), sample: false }); for (const id of ALL) { assert.equal(a.t[id].group, 'lab'); assert.ok(!/pt-lock/.test(a.T.html(id)), id); assert.ok(/pt-lock/.test(b.T.html(id)), id); } a.w.close(); b.w.close();
});
test('both sides of every tool, in both languages: asked, answered right and wrong, and worked out', async () => {
  for (const lang of ['en', 'ar']) { const x = await boot({ lang, sample: false }); for (const id of ALL) {
    x.open(id); const clean = () => { const h = x.host(id); assert.ok(!/undefined|NaN|Infinity|\[object/.test(h.textContent), id + ' ' + h.textContent.slice(0, 400)); return h; };
    for (let i = 0; i < 12; i++) { clean(); x.set(id, 'a', '#'); x.press(id, 'check'); const right = clean().querySelector('[role="status"] bdi').textContent; assert.ok(right.length); x.press(id, 'next'); }
    const s = JSON.parse(x.w.localStorage.getItem('tabshark.mistakes.v1') || '[]'); assert.ok(!/undefined/.test(JSON.stringify(s)));
    x.press(id, 'skip'); x.press(id, 'mine'); assert.ok(clean().querySelectorAll('.pt-steps li').length > 0, id); x.press(id, 'eg'); assert.equal(clean().querySelector('[role="alert"]'), null, id);
    for (const k of clean().querySelectorAll('[data-f-key]')) if (k.tagName !== 'SELECT') k.value = '<img src=x>'; x.press(id, 'go'); assert.ok(clean().querySelector('[role="alert"]'), id); assert.equal(clean().querySelector('img'), null);
  } x.w.close(); }
});
test('a right answer counts, in Arabic digits too', async () => {
  const x = await boot({ sample: false }), t = x.t.fraglab; x.open('fraglab'); for (let i = 0; i < 4; i++) { const h = x.host('fraglab'), n = h.querySelector('.pt-work').textContent.match(/of (\d+) bytes, with.*is (\d+) bytes/), o = t.solve({ n: n[1], m: n[2] }), a = o.ask.find((q) => q[0] === h.querySelector('h4').textContent); x.set('fraglab', 'a', a[1].replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d])); x.press('fraglab', 'check'); assert.match(x.host('fraglab').textContent, /Right\./); x.press('fraglab', 'next'); } assert.match(x.host('fraglab').textContent, /In a row: 4\. Best: 4/); x.w.close();
});
test('IPv6 agrees with the URL standard, and EUI-64 with the known example', async () => {
  const x = await boot({ sample: false }), t = x.t.ipv6gym; each(t, 300, (v, o) => { assert.equal('[' + o.ask[0][1] + ']', new URL('http://[' + v.ip + ']').hostname, v.ip); const big = (s) => BigInt('0x' + s.split(':').join('')), p = BigInt(v.p), want = (big(v.ip) >> (128n - p)) << (128n - p); assert.equal(new URL('http://[' + want.toString(16).padStart(32, '0').match(/.{4}/g).join(':') + ']').hostname, '[' + o.ask[1][1].split('/')[0] + ']'); assert.ok(o.ask[1][2](want.toString(16).padStart(32, '0').match(/.{4}/g).join(':'))); });
  assert.equal(t.solve({ ip: '::1', p: '64', mac: '00-1B-44-11-3A-B7' }).ask[2][1], 'fe80::21b:44ff:fe11:3ab7'); for (const b of ['1::2::3', '1:2:3:4:5:6:7', ':::', '12345::', '1:2:3:4:5:6:7:8::']) assert.ok(t.solve({ ip: b, p: '64', mac: '00:1b:44:11:3a:b7' }).err, b); x.w.close();
});
test('checksum and CRC', async () => {
  const x = await boot({ sample: false }), c = x.t.checksumlab, k = x.t.crclab; assert.equal(c.solve(c.eg).ask[0][1], 'b861');
  each(c, 200, (v, o) => { const w = v.h.replace(/ /g, '').match(/.{4}/g).map((y) => parseInt(y, 16)); w[5] = parseInt(o.ask[0][1], 16); let s = w.reduce((a, b) => a + b, 0); while (s > 65535) s = (s & 65535) + (s >> 16); assert.equal(s, 65535); });
  assert.equal(k.solve({ d: '1101011011', g: '10011' }).ask[0][1], '1110'); each(k, 300, (v, o) => { let m = BigInt('0b' + o.ask[1][1]); const g = BigInt('0b' + v.g), n = v.g.length; while (m.toString(2).length >= n && m) m ^= g << BigInt(m.toString(2).length - n); assert.equal(m, 0n); assert.ok(o.ask[1][1].startsWith(v.d)); assert.equal(o.ask[0][1].length, n - 1); }); x.w.close();
});
test('delays', async () => {
  const x = await boot({ sample: false }), a = x.t.delaylab.solve({ s: '1500', r: '100', d: '200', n: '3' }).ask; assert.deepEqual([...a].map((q) => q[1]), ['0.12', '1', '3.36', '200000']); assert.ok(a[2][2]('3.36') && a[2][2]('٣٫٣٧') && !a[2][2]('3.5') && !a[2][2]('')); x.w.close();
});
test('the switch, against a second switch', async () => {
  const x = await boot({ sample: false }), P = { A: 1, B: 2, C: 3, D: 4, E: 4 }; each(x.t.switchlab, 400, (v, o) => { const tab = new Map(); let out; for (const l of v.f.split('\n')) { const [s, d] = l.split(' > '), i = P[s]; tab.set(s, i); out = tab.has(d) ? (tab.get(d) === i ? [] : [tab.get(d)]) : [1, 2, 3, 4].filter((p) => p !== i); } assert.equal(o.ask[0][1], out.join(', ') || '0', v.f); assert.equal(o.ask[1][1], String(tab.size)); assert.ok(o.ask[0][2]([...out].reverse().join(' ') || '0')); }); x.w.close();
});
test('what is sent again, against a small simulation', async () => {
  const x = await boot({ sample: false }); each(x.t.arqlab, 300, (v, o) => { const n = +v.n, w = v.m === 'sw' ? 1 : +v.w, k = +v.k; let sent = 0, base = 1, lost = false; const got = new Set();
    while (base <= n) { const top = Math.min(n, base + w - 1); if (v.m === 'gbn') { let need = base, f = base, hole = false; for (; f <= Math.min(n, need + w - 1); f++) { sent++; if (f === k && !lost) { lost = true; hole = true; } else if (!hole) need = f + 1; } base = need; } else { for (let f = base; f <= top; f++) if (!got.has(f)) { sent++; if (f === k && !lost) lost = true; else got.add(f); } while (got.has(base)) base++; } }
    assert.equal(o.ask[0][1], String(sent), JSON.stringify(v)); const b = +o.ask[1][1], need = v.m === 'sr' ? 2 * w : w + 1; assert.ok(2 ** b >= need && 2 ** (b - 1) < need); }); x.w.close();
});
test('the shortest path, against every pair at once', async () => {
  const x = await boot({ sample: false }), t = x.t.ospflab; assert.equal(t.solve(t.eg).cost, 13); each(t, 200, (v, o) => { const N = 'ABCDEF'.split(''), D = {}; for (const a of N) for (const b of N) D[a + b] = a === b ? 0 : 1e9; for (const l of v.e.split('\n')) { const [a, b, c] = l.split(' '); D[a + b] = D[b + a] = +c; } const E = { ...D }; for (const k of N) for (const a of N) for (const b of N) D[a + b] = Math.min(D[a + b], D[a + k] + D[k + b]); assert.equal(o.cost, D[v.s + v.t]); if (o.ask[1]) { const p = o.ask[1][1].split(' '); assert.equal(p.slice(1).reduce((s, n, i) => s + E[p[i] + n], 0), o.cost); } }); assert.ok(t.solve({ e: 'A B 1\nC D 1', s: 'A', t: 'C' }).err); x.w.close();
});
test('NAT, fragments, access lists and keys', async () => {
  const x = await boot({ sample: false }), nat = x.t.natlab, fr = x.t.fraglab, ac = x.t.acllab, k = x.t.keylab;
  assert.equal(nat.solve(nat.eg).ask[0][1], '203.0.113.7:40001'); each(nat, 200, (v, o) => { const rows = o.show.match(/dir="ltr">[^<]+/g).map((s) => s.slice(10)), out = rows.filter((_, i) => i % 2); assert.equal(new Set(out).size, out.length); assert.equal(out.length, new Set(v.c.split('\n')).size); });
  assert.deepEqual([...fr.solve({ n: '4000', m: '1500' }).list].map((l) => [...l]), [[1480, 0, 1], [1480, 1480, 1], [1020, 2960, 0]]); each(fr, 300, (v, o) => { let at = 0; o.list.forEach((l, i) => { assert.equal(l[1], at); at += l[0]; assert.ok(l[0] + 20 <= +v.m && l[1] % 8 === 0); assert.equal(l[2], i < o.list.length - 1 ? 1 : 0); }); assert.equal(at, v.n - 20); });
  const n = (i) => i.split('.').reduce((a, b) => a * 256 + +b, 0), inn = (r, i) => r === 'any' || (() => { const [a, p = 32] = r.split('/'); return n(a) >>> (32 - p) === n(i) >>> (32 - p); })(); each(ac, 300, (v, o) => { const [p, s, d, port] = v.k.split(' '), hit = v.r.split('\n').findIndex((l) => { const [, q, a, b, z] = l.split(' '); return (q === 'ip' || q === p) && inn(a, s) && inn(b, d) && (!z || z === port); }) + 1; assert.equal(o.ask[0][1], String(hit), v.r + v.k); });
  assert.deepEqual([...ac.solve(ac.eg).hidden], [5]); assert.equal(ac.solve(ac.eg).ask[0][1], '4'); assert.ok(ac.solve({ r: 'permit icmp any any 80', k: 'icmp 1.1.1.1 2.2.2.2' }).err);
  assert.deepEqual([...k.solve(k.eg).ask].map((q) => q[1]), ['3120', '2753', '2790']); assert.deepEqual([...k.solve({ w: 'dh', p: '23', q: '5', e: '6', m: '15' }).ask].map((q) => q[1]), ['8', '19', '2']);
  each(k, 200, (v, o) => { const mp = (b, e, m) => { let r = 1n; for (let i = 0; i < e; i++) r = r * BigInt(b) % BigInt(m); return r; }; if (v.w === 'dh') assert.equal(String(mp(v.q, v.e * v.m, v.p)), o.ask[2][1]); else { const N = v.p * v.q; assert.equal(String(mp(o.ask[2][1], o.d, N)), v.m); } }); assert.ok(k.solve({ w: 'rsa', p: '61', q: '53', e: '3', m: '5' }).err); x.w.close();
});
