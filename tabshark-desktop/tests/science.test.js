'use strict';
/* The sums behind the science tools, against numbers worked out elsewhere, and against made-up traffic whose answer is known. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const w = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/science.js'), 'utf8'), { window: w }); const S = w.TabSharkScience;
const rng = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} is not ${b}`), arr = (n, f) => Array.from({ length: n }, (_, i) => f(i));

test('the normal curve, percentiles and their range', () => {
  near(S.tail(1.959964), .025, 1e-6); near(S.tail(-1), .8413447, 1e-6); near(S.tail(3), .0013499, 1e-6);
  near(S.quant([1, 2, 3, 4], .5), 2.5, 0); near(S.quant([1, 2, 3, 4, 5], .9), 4.6, 1e-12);
  /* 100 values: the textbook range of the median runs from the 40th to the 61st */
  const c = S.quantCI(arr(100, (i) => i + 1), .5); near(c.lo, 40, 0); near(c.hi, 61, 0);
  /* too few values to bound the 99th percentile from above */
  assert.equal(S.quantCI(arr(50, (i) => i), .99).hi, null);
  /* the range holds the true value about 95 times in 100, for a law that leans hard to one side */
  const r = rng(77); let hit = 0; for (let k = 0; k < 600; k++) { const q = S.quantCI(S.sorted(arr(80, () => -Math.log(1 - r()))), .9); if ((q.lo ?? 0) <= Math.log(10) && (q.hi ?? 1e9) >= Math.log(10)) hit++; } assert.ok(hit / 600 > .93, hit / 600);
});
test('rank test: scipy gives the same answer', () => {
  /* scipy.stats.mannwhitneyu([19,22,16,29,24],[20,11,17,12]) : U=17, p=0.11134688653314041 (asymptotic, continuity) */
  const t = S.rankTest([19, 22, 16, 29, 24], [20, 11, 17, 12]); near(t.U, 17, 0); near(t.p, .1113469, 1e-5); near(t.a, .85, 1e-12);
  near(S.rankTest([1, 1, 1], [1, 1, 1]).p, 1, 0); near(S.shift([5, 6, 7], [1, 2, 3]), 4, 0);
  const r = rng(5); let bad = 0; for (let k = 0; k < 1000; k++) if (S.rankTest(arr(30, r), arr(25, r)).p < .05) bad++; assert.ok(bad < 75, bad);
});
test('a change of level is found where it is, and not where there is none', () => {
  const r = rng(9), v = [...arr(60, () => 20 + 5 * r()), ...arr(40, () => 60 + 9 * r())], c = S.changes(v); assert.equal(c.list.length, 1); near(c.list[0].at, 60, 1); near(c.list[0].before, 22.5, 1.5); near(c.list[0].after, 64.5, 2);
  let bad = 0; for (let k = 0; k < 400; k++) if (S.changes(arr(120, () => Math.exp(3 * r()))).list.length) bad++; assert.ok(bad <= 12, bad);
  const three = S.changes([...arr(40, () => 10 + r()), ...arr(40, () => 40 + r()), ...arr(40, () => 10 + r())]); assert.equal([...three.list].map((x) => Math.round(x.at / 10)).join(), '4,8');
});
test('a beat is found with its period, and chance is not called a beat', () => {
  const r = rng(21); for (const P of [5, 30, 60, 300]) for (const jit of [0, .05, .1]) { const q = S.rhythm(arr(40, (i) => 100 + i * P + (r() - .5) * 2 * jit * P)); near(q.period, P, P * .01, `${P} ${jit}`); assert.ok(q.p < 1e-6, q.p); }
  let bad = 0; for (let k = 0; k < 300; k++) { let t = 0; const l = arr(40, () => (t += .5 - 20 * Math.log(1 - r()))); const q = S.rhythm(l); if (q && q.p < .001) bad++; } assert.ok(bad <= 3, bad);
  assert.equal(S.rhythm([1, 2, 3]), null);
});
test('RFC 6298, Mathis, Pollaczek and Khinchine, Jain, Gini, Wilson', () => {
  const q = S.rto([100, 200]); near(q[0].rto, 300, 1e-9); near(q[1].srtt, 112.5, 1e-9); near(q[1].rttvar, 62.5, 1e-9); near(q[1].rto, 362.5, 1e-9);
  near(S.mathis(1460, .1, .01) / 1e6, 1.4305, .0005);
  /* packets of one size, half busy: M/D/1 waits half a service time. Sizes that follow the exponential law wait a whole one. */
  near(S.queueWait(500, 1000, 1e6, 1e6) * 1e3, .5, 1e-9); near(S.queueWait(500, 1000, 2e6, 1e6) * 1e3, 1, 1e-9); assert.equal(S.queueWait(1000, 1000, 1e6, 1e6), Infinity);
  near(S.jain([5, 5, 5, 5]), 1, 1e-12); near(S.jain([1, 0, 0, 0]), .25, 1e-12); near(S.gini([1, 1, 1, 1]), 0, 1e-12); near(S.gini([0, 0, 0, 1]), .75, 1e-12);
  const [a, b] = S.wilson(9, 10); near(a, .5958, .0005); near(b, .9821, .0005); assert.ok(S.wilson(1000, 1000)[0] > .996);
});
test('Hurst: about a half for chance, near one for heavy-tailed on and off sources', () => {
  const r = rng(33), h = S.hurst(arr(8192, () => { let k = 0, p = Math.exp(-5), s = p, u = r(); while (u > s && k < 60) { k++; p *= 5 / k; s += p; } return k; })); near(h.h, .5, .08); assert.ok(h.r2 > .95);
  const x = arr(8192, () => 0); for (let s = 0; s < 40; s++) { let i = 0, on = r() < .5; while (i < 8192) { const d = Math.ceil(Math.pow(1 - r(), -1 / 1.3)); if (on) for (let j = i; j < Math.min(8192, i + d); j++) x[j]++; i += d; on = !on; } } const g = S.hurst(x); assert.ok(g.h > .72, g.h);
});
test('control chart: limits by hand, a point outside and a run on one side', () => {
  const v = [10, 12, 10, 12, 10, 12, 10, 12], c = S.control(v), s = 2.66 * Math.log(1.2); near(Math.log(c.limits.hi / c.limits.mid), s, 1e-9); assert.equal(c.out.length, 0);
  assert.deepEqual([...S.control([...v, 90], c.limits).out].map((x) => x.join()), ['8,hi']); assert.equal(S.control([...v, ...arr(8, () => 12)], c.limits).out.at(-1)[1], 'run');
});

/* a small network: one client, one server, a link of 10 Mbit/s and a round trip of 50 ms, seen beside the receiver or the sender */
const tcp = (l, t, a, flags, seq, ack, len, o = {}) => l.push({ no: l.length + 1, rel_t: t, origLen: len + 54, m: { l4: 'tcp', ipSrc: a ? '10.0.0.5' : '93.1.1.1', ipDst: a ? '93.1.1.1' : '10.0.0.5', sp: a ? 50000 : 443, dp: a ? 443 : 50000, retrans: o.re, opts: o.opts || '', flags, tcp: { seq, ack, len, flags, win: o.win || 500 } } });
function down({ lost = 0 } = {}) {
  const l = [], RTT = .05, C = 10e6, gap = 1514 * 8 / C; tcp(l, 0, 1, 2, 4294967290, 0, 0, { opts: 'MSS=1460 WS=128' }); tcp(l, RTT, 0, 18, 1000, 4294967291, 0, { opts: 'MSS=1460 WS=256' }); tcp(l, RTT + .0001, 1, 16, 4294967291, 1001, 0); tcp(l, RTT + .0002, 1, 24, 4294967291, 1001, 100);
  let t = RTT * 2 + .02; for (let i = 0; i < 200; i++) { const s = 1001 + i * 1460; tcp(l, t, 0, 16, s, 4294967291 + 100, 1460, i === lost ? { re: true } : {}); if (i % 2) tcp(l, t + .00005, 1, 16, 4294967391, s + 1460, 0); t += gap; } return l;
}
test('one connection: the round trip, the window, the wait and the narrow link', () => {
  const P = down({ lost: 50 }), F = S.flows(P), c = F[0]; assert.equal(F.length, 1); near(c.rtt * 1000, 50.1, .01); assert.equal(c.port, 443);
  const d = c.way['93.1.1.1:443']; assert.equal(d.seg.length, 200); assert.equal(d.re, 1); assert.equal(d.bytes, 199 * 1460); near(d.seg[0].s, 0, 0); near(d.ack.at(-1).a, 200 * 1460, 0); near(d.ack.at(-1).win, 500 * 128, 0);
  assert.ok(!d.rtt.some((x) => x.no === d.seg[50].no)); near(d.rtt.length, 199, 1); assert.ok(d.rtt.every((x) => x.v >= 0 && x.v < 2));
  /* the client's numbers go past 2^32 in the handshake and still count from zero */
  const u = c.way['10.0.0.5:50000']; assert.equal(u.seg[0].s, 0); near(u.rtt[0].v, 69.8, .01);
  const o = S.waits(P, 'open'), s = S.waits(P, 'serv'); assert.equal(o.length, 1); assert.equal(s.length, 1); near(s[0].v, 69.8, .01);
  const n = S.narrow(S.pairs(F).find((x) => x.w === d).rates); near(n.rate / 1e6, 10, .05); assert.ok(n.share > .95);
});
test('DNS answers are matched to their own question', () => {
  const q = (no, t, qr, id, a) => ({ no, rel_t: t, origLen: 80, m: { l4: 'udp', ipSrc: qr ? '9.9.9.9' : a, ipDst: qr ? a : '9.9.9.9', sp: qr ? 53 : 5000, dp: qr ? 5000 : 53, dns: { id, qr } } });
  const l = S.waits([q(1, 0, 0, 7, '10.0.0.1'), q(2, .001, 0, 7, '10.0.0.2'), q(3, .02, 1, 7, '10.0.0.2'), q(4, .03, 1, 7, '10.0.0.1'), q(5, 1, 0, 8, '10.0.0.1'), q(6, 1.5, 0, 8, '10.0.0.1'), q(7, 1.6, 1, 8, '10.0.0.1')], 'dns'); assert.deepEqual([...l].map((x) => Math.round(x.v)), [19, 30]);
});
