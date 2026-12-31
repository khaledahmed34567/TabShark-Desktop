/* The sums behind the science tools (pack-science.js), and the measurements they work on. Every method here is a
   published one, named beside its function. The same file runs in the analyzer on the site, in TabShark Desktop and
   in TabShark Students. It reads packets that are already decoded, and sends nothing. */
(function () {
  'use strict';
  function sum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s; }
  function mean(a) { return a.length ? sum(a) / a.length : 0; }
  function vari(a) { if (a.length < 2) return 0; var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return s / (a.length - 1); }
  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  /* the value that a share q of the sorted list lies under, between neighbours (Hyndman and Fan, type 7) */
  function quant(s, q) { if (!s.length) return NaN; var h = (s.length - 1) * q, i = Math.floor(h); return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i]; }
  function median(a) { return quant(sorted(a), .5); }

  var LG = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 1.208650973866179e-3, -5.395239384953e-6];
  function lgamma(x) { var y = x, t = x + 5.5, s = 1.000000000190015; t -= (x + .5) * Math.log(t); LG.forEach(function (c) { s += c / ++y; }); return -t + Math.log(2.5066282746310005 * s / x); }
  function choose(n, k) { return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1); }
  /* the area under the normal curve to the right of z (Numerical Recipes erfc, error under 1.2e-7) */
  function tail(z) {
    var x = Math.abs(z) / Math.SQRT2, t = 1 / (1 + .5 * x), r = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (.37409196 + t * (.09678418 + t * (-.18628806 + t * (.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-.82215223 + t * .17087277))))))))) / 2;
    return z >= 0 ? r : 1 - r;
  }

  /* A percentile with its 95% range. The count of values under a percentile follows the binomial law, whatever the
     values themselves look like, so the range runs between two of the measured values. */
  function quantCI(s, q) {
    var n = s.length, lo = -1, hi = -1, c = 0, k, p; if (!n) return null;
    for (k = 0; k <= n; k++) { p = Math.exp(choose(n, k) + k * Math.log(q) + (n - k) * Math.log(1 - q)); if (c + p > .025 && lo < 0) lo = k; c += p; if (c >= .975 && hi < 0) { hi = k; break; } }
    return { v: quant(s, q), lo: lo > 0 ? s[lo - 1] : null, hi: hi >= 0 && hi < n ? s[hi] : null };
  }

  /* Mann and Whitney 1947: are the values of a mostly larger than those of b? Ties share a rank. */
  function rankTest(a, b) {
    var n = a.length, m = b.length, all = a.map(function (v) { return [v, 0]; }).concat(b.map(function (v) { return [v, 1]; })).sort(function (x, y) { return x[0] - y[0]; }), R = 0, T = 0, i = 0, j, k;
    while (i < all.length) { j = i; while (j < all.length && all[j][0] === all[i][0]) j++; var r = (i + 1 + j) / 2, t = j - i; T += t * t * t - t; for (k = i; k < j; k++) if (!all[k][1]) R += r; i = j; }
    var U = R - n * (n + 1) / 2, N = n + m, sd = Math.sqrt(n * m / 12 * (N + 1 - T / (N * (N - 1)))), d = U - n * m / 2, z = sd ? (Math.abs(d) - .5) / sd : 0;
    return { U: U, z: d < 0 ? -z : z, p: sd ? Math.min(1, 2 * tail(Math.max(0, z))) : 1, a: U / (n * m) };
  }
  /* Hodges and Lehmann 1963: the shift between two sets is the middle of all the pairwise differences */
  function shift(a, b) { var thin = function (x) { var k = Math.max(1, Math.ceil(x.length / 400)); return sorted(x).filter(function (v, i) { return i % k === 0; }); }, d = []; a = thin(a); b = thin(b); a.forEach(function (x) { b.forEach(function (y) { d.push(x - y); }); }); return median(d); }

  /* Pettitt 1979: one change of level in a series, found on ranks so a few wild values cannot fake it */
  function pettitt(v) {
    var n = v.length, idx = v.map(function (x, i) { return i; }).sort(function (x, y) { return v[x] - v[y]; }), rank = [], i = 0, j, k; while (i < n) { j = i; while (j < n && v[idx[j]] === v[idx[i]]) j++; for (k = i; k < j; k++) rank[idx[k]] = (i + 1 + j) / 2; i = j; }
    var U = 0, best = 0, at = 0; for (i = 0; i < n - 1; i++) { U += 2 * rank[i] - (n + 1); if (Math.abs(U) > best) { best = Math.abs(U); at = i + 1; } }
    return { at: at, K: best, p: Math.min(1, 2 * Math.exp(-6 * best * best / (n * n * n + n * n))) };
  }
  /* the same test again inside each part, until nothing is left that chance would do less than once in a hundred */
  function changes(v, opt) {
    opt = opt || {}; var min = opt.min || 10, out = [];
    (function go(a, b, depth) {
      if (b - a < 2 * min || depth > 4) return; var s = v.slice(a, b), r = pettitt(s); if (r.p >= .01 || r.at < min || s.length - r.at < min) return;
      var l = median(s.slice(0, r.at)), h = median(s.slice(r.at)); if (Math.abs(h - l) < .2 * Math.max(Math.abs(l), Math.abs(h))) return;
      go(a, a + r.at, depth + 1); out.push({ at: a + r.at, p: r.p }); go(a + r.at, b, depth + 1);
    })(0, v.length, 0);
    var cut = [0].concat(out.map(function (x) { return x.at; }), [v.length]); out.forEach(function (x, i) { x.before = median(v.slice(cut[i], cut[i + 1])); x.after = median(v.slice(cut[i + 1], cut[i + 2])); });
    return { list: out, cut: cut };
  }

  /* Rayleigh's test over many periods: turn each moment into a point on a clock face that goes round once per period.
     If the period is real the points pile up on one side. t: moments in seconds, in order. */
  function rhythm(t) {
    var n = t.length; if (n < 8) return null; var T0 = t[0], T = t[n - 1] - T0; if (!(T > 0)) return null;
    if (n > 500) { t = t.slice(0, 500); n = 500; T = t[n - 1] - T0; }
    var gap = median(t.slice(1).map(function (x, i) { return x - t[i]; })), fmin = 4 / T, fmax = Math.min(1 / 3, 2.5 / Math.max(gap, .001)); if (fmax <= fmin) return null;
    var df = Math.max(1 / (4 * T), (fmax - fmin) / 6000), P = [], best = 0, f, i;
    function power(f) { var c = 0, s = 0, w = 2 * Math.PI * f; for (var i = 0; i < n; i++) { c += Math.cos(w * (t[i] - T0)); s += Math.sin(w * (t[i] - T0)); } return (c * c + s * s) / n; }
    for (f = fmin; f <= fmax; f += df) { var r = power(f); P.push([f, r]); if (r > best) best = r; }
    /* a steady beat is as strong at twice and three times its own rate: the slowest of the strong ones is the beat */
    for (i = 0; i < P.length && P[i][1] < .8 * best; i++); while (i + 1 < P.length && P[i + 1][1] > P[i][1]) i++;
    var a = P[i][0] - df, b = P[i][0] + df; for (i = 0; i < 30; i++) { var x = a + (b - a) / 3, y = b - (b - a) / 3; if (power(x) < power(y)) a = x; else b = y; }
    f = (a + b) / 2; var R = power(f), trials = Math.max(1, (fmax - fmin) * T);
    var ph = t.map(function (x) { var q = ((x - T0) * f) % 1; return q; });
    return { period: 1 / f, power: R, p: Math.min(1, trials * Math.exp(-R)), hold: Math.sqrt(R / n), n: n, spectrum: P, phase: ph };
  }

  /* RFC 6298: the smoothed round trip, its deviation, and the wait before data is sent again (without the floor) */
  function rto(r) { var s = null, v = 0; return r.map(function (x) { if (s === null) { s = x; v = x / 2; } else { v = .75 * v + .25 * Math.abs(s - x); s = .875 * s + .125 * x; } return { srtt: s, rttvar: v, rto: s + 4 * v }; }); }
  /* Mathis, Semke, Mahdavi and Ott 1997. mss in bytes, rtt in seconds, p the share lost; bits per second */
  function mathis(mss, rtt, p) { return mss * 8 / rtt * Math.sqrt(1.5 / p); }

  /* Self-similar traffic, by how fast the variance falls when the counts are averaged over longer blocks
     (the variance-time plot of Leland, Taqqu, Willinger and Wilson 1994). H = 1 + slope / 2. */
  function hurst(x) {
    var pts = [], m, i; for (m = 1; x.length / m >= 30; m *= 2) { var b = []; for (i = 0; i + m <= x.length; i += m) b.push(mean(x.slice(i, i + m))); var v = vari(b); if (v > 0) pts.push([m, v]); }
    if (pts.length < 5) return null; var u = pts.slice(1).map(function (p) { return [Math.log10(p[0]), Math.log10(p[1])]; }), l = line(u);
    return { h: Math.max(0, Math.min(1, 1 + l.k / 2)), slope: l.k, c: l.c, r2: l.r2, pts: pts };
  }
  function line(p) { var X = mean(p.map(function (a) { return a[0]; })), Y = mean(p.map(function (a) { return a[1]; })), xy = 0, xx = 0, yy = 0; p.forEach(function (a) { xy += (a[0] - X) * (a[1] - Y); xx += (a[0] - X) * (a[0] - X); yy += (a[1] - Y) * (a[1] - Y); }); var k = xx ? xy / xx : 0; return { k: k, c: Y - k * X, r2: xx && yy ? xy * xy / (xx * yy) : 0 }; }

  /* Jain, Chiu and Hawe 1984: 1 when everyone gets the same, 1/n when one takes it all. Gini goes the other way. */
  function jain(x) { var s = sum(x), q = sum(x.map(function (v) { return v * v; })); return q ? s * s / (x.length * q) : 1; }
  function gini(x) { var s = sorted(x), n = s.length, t = sum(s), w = 0; s.forEach(function (v, i) { w += (i + 1) * v; }); return t ? 2 * w / (n * t) - (n + 1) / n : 0; }
  /* Pollaczek and Khinchine 1930: the average wait in the queue of a link. rate in packets a second, sizes in bits. */
  function queueWait(rate, size1, size2, link) { var rho = rate * size1 / link; return rho >= 1 ? Infinity : rate * size2 / (link * link) / (2 * (1 - rho)); }
  /* Wilson 1927: where the true share lies, 95 times in 100, after seeing k out of n */
  function wilson(k, n) { if (!n) return [0, 1]; var z = 1.959964, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [Math.max(0, c - w), Math.min(1, c + w)]; }

  /* Shewhart's chart for single values: the limits stand 2.66 average steps from the centre. Worked on logarithms,
     because waiting times are never below zero and lean to one side. limits: from an earlier capture, or none. */
  function control(v, limits) {
    var g = v.map(function (x) { return Math.log(Math.max(x, 1e-6)); }), mr = mean(g.slice(1).map(function (x, i) { return Math.abs(x - g[i]); })), c = mean(g), L = limits || { mid: Math.exp(c), lo: Math.exp(c - 2.66 * mr), hi: Math.exp(c + 2.66 * mr) }, out = [], run = 0, side = 0;
    v.forEach(function (x, i) { var s = x > L.mid ? 1 : x < L.mid ? -1 : 0; run = s && s === side ? run + 1 : s ? 1 : 0; side = s; if (x > L.hi) out.push([i, 'hi']); else if (x < L.lo) out.push([i, 'lo']); else if (run >= 8) out.push([i, 'run']); });
    return { limits: L, out: out };
  }

  /* The speed of the narrowest link, from pairs of full packets sent back to back: it sets them apart by the time it
     needs for one of them (Jacobson 1988; Dovrolis, Ramanathan and Moore 2001). Rates in bits a second. */
  function narrow(r) {
    if (r.length < 20) return null; var W = .06, h = {}; r.forEach(function (x) { var k = Math.round(Math.log10(x) / W); h[k] = (h[k] || 0) + 1; });
    var ks = Object.keys(h).map(Number).sort(function (a, b) { return a - b; }), at = ks[0], top = 0; ks.forEach(function (k) { var c = (h[k - 1] || 0) / 2 + h[k] + (h[k + 1] || 0) / 2; if (c > top) { top = c; at = k; } });
    var near = r.filter(function (x) { return Math.abs(Math.log10(x) / W - at) <= 1.5; });
    return { rate: median(near), share: near.length / r.length, n: r.length, bins: ks.map(function (k) { return [Math.pow(10, k * W), h[k], Math.abs(k - at) <= 1]; }), step: Math.pow(10, W) };
  }

  /* ---- what is measured ---- */
  function u32(a, b) { return (a - b) | 0; }
  function svc(m, server) { return (m.l4 === 'udp' ? 'UDP' : 'TCP') + ' ' + (server ? m.dp : m.sp); }
  /* every TCP connection, each way: data, answers, what was sent again, and the window it was allowed */
  function flows(P) {
    var C = {}, out = [];
    P.forEach(function (p) {
      var m = p.m, t = m && m.tcp; if (!t || !m.ipSrc) return; var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, k = a < b ? a + '|' + b : b + '|' + a, c = C[k], fresh = (t.flags & 2) && !(t.flags & 16);
      if (!c || (fresh && c.done)) { c = C[k] = { a: a, b: b, syn: 0, no: p.no, way: {}, port: 0, client: '', server: '' }; out.push(c); [a, b].forEach(function (x) { c.way[x] = { from: x, seg: [], ack: [], ws: 0, mss: 0, base: null }; }); }
      var w = c.way[a], o = c.way[b], s;
      if (fresh) { if (!c.syn) { c.syn = p.rel_t; c.synSeen = 1; } else c.again = 1; c.client = a; c.server = b; c.sip = m.ipDst; c.cip = m.ipSrc; c.port = m.dp; } else if ((t.flags & 18) === 18) { if (c.synack === undefined) c.synack = p.rel_t; } else if ((t.flags & 16) && c.synack !== undefined && c.open === undefined && a === c.client) c.open = p.rel_t;
      if (t.flags & 5) { c.done = 1; if (t.flags & 4) { c.rst = 1; if (c.synSeen && c.synack === undefined) c.refused = 1; } }
      if (t.flags & 2) { w.syn = 1; if ((s = /WS=(\d+)/.exec(m.opts || ''))) w.ws = +s[1]; if ((s = /MSS=(\d+)/.exec(m.opts || ''))) w.mss = +s[1]; w.base = t.seq + 1; }
      if (w.base === null) w.base = t.seq; if (o.base === null && (t.flags & 16)) o.base = t.ack;
      if (t.len > 0 && !m.keepalive && !m.zeroWinProbe) w.seg.push({ t: p.rel_t, no: p.no, s: u32(t.seq, w.base), n: t.len, re: !!m.retrans, wire: p.origLen });
      if (t.flags & 16) o.ack.push({ t: p.rel_t, no: p.no, a: u32(t.ack, o.base), win: t.flags & 2 ? t.win : t.win * ((w.syn && o.syn && w.ws && o.ws) ? w.ws : 1) });
    });
    out.forEach(function (c) {
      if (c.synSeen && !c.again && c.synack !== undefined && c.open !== undefined) c.rtt = c.open - c.syn;
      [c.a, c.b].forEach(function (x) { var w = c.way[x]; w.rtt = echo(w); w.re = w.seg.filter(function (s) { return s.re; }).length; w.bytes = w.seg.reduce(function (n, s) { return s.re ? n : n + s.n; }, 0); w.to = x === c.a ? c.b : c.a; w.con = c; });
    });
    return out;
  }
  /* the time from a segment to the first answer that covers it. A segment sent twice is left out: nobody can say
     which copy was answered (Karn and Partridge 1987). Out-of-order leftovers and stale answers fall out the same way. */
  function echo(w) {
    var out = [], i = 0, twice = [];
    w.seg.filter(function (s) { return s.re; }).map(function (s) { return [s.s, s.s + s.n]; }).sort(function (x, y) { return x[0] - y[0]; }).forEach(function (r) { var l = twice[twice.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else twice.push(r); });
    function again(a, b) { var lo = 0, hi = twice.length; while (lo < hi) { var m = (lo + hi) >> 1; if (twice[m][1] > a) hi = m; else lo = m + 1; } return lo < twice.length && twice[lo][0] < b; }
    w.seg.forEach(function (s) {
      if (s.re) return; var end = s.s + s.n; if (again(s.s, end)) return;
      while (i < w.ack.length && (w.ack[i].t < s.t || w.ack[i].a < end)) i++;
      if (i < w.ack.length) out.push({ t: s.t, v: (w.ack[i].t - s.t) * 1000, no: s.no });
    });
    return out;
  }
  function ipOf(x) { return x.slice(0, x.lastIndexOf(':')); }
  /* the waiting times in a capture, in ms, each with its moment, its packet and the service that answered */
  function waits(P, kind, F) {
    var out = [];
    if (kind === 'dns') {
      var ask = {}; P.forEach(function (p) { var m = p.m, d = m && m.dns; if (!d || m.l4 !== 'udp' || m.sp === 5353 || m.dp === 5353) return; if (!d.qr) { var k = [m.ipSrc, m.sp, m.ipDst, m.dp, d.id].join('|'); ask[k] = k in ask ? { twice: 1 } : { t: p.rel_t, no: p.no }; } else { k = [m.ipDst, m.dp, m.ipSrc, m.sp, d.id].join('|'); var q = ask[k]; if (q) { if (!q.twice) out.push({ t: q.t, v: (p.rel_t - q.t) * 1000, no: q.no, who: m.ipSrc + ' DNS', ip: m.ipDst }); delete ask[k]; } } });
      return out;
    }
    (F || flows(P)).forEach(function (c) {
      if (!c.client) return; var who = c.server;
      if (kind === 'open') { if (c.rtt !== undefined) out.push({ t: c.syn, v: c.rtt * 1000, no: c.no, who: who, ip: c.cip }); return; }
      /* from the end of a request to the first bytes of the answer, for every turn of the talk */
      var ev = c.way[c.client].seg.map(function (s) { return [s.t, 0, s]; }).concat(c.way[c.server].seg.map(function (s) { return [s.t, 1, s]; })).filter(function (e) { return !e[2].re; }).sort(function (x, y) { return x[0] - y[0]; }), last = null;
      ev.forEach(function (e) { if (!e[1]) last = e; else if (last) { out.push({ t: last[0], v: (e[0] - last[0]) * 1000, no: last[2].no, who: who, ip: c.cip }); last = null; } });
    });
    return out.sort(function (x, y) { return x.t - y.t; });
  }
  /* bytes or packets in equal steps of time */
  function bins(P, n, what) { var t0 = P[0].rel_t, T = P[P.length - 1].rel_t - t0, x = [], i; for (i = 0; i < n; i++) x.push(0); if (T > 0) P.forEach(function (p) { x[Math.max(0, Math.min(n - 1, Math.floor((p.rel_t - t0) / T * n)))] += what === 'bytes' ? p.origLen : 1; }); return { x: x, w: T / n, t0: t0 }; }
  /* the moments one device starts to talk to one service: packets less than half a second apart are one start */
  function starts(P) {
    var C = {}; P.forEach(function (p) {
      var m = p.m; if (!m || !m.ipSrc || (m.l4 !== 'tcp' && m.l4 !== 'udp')) return; var toSrv = m.dp < m.sp || (m.dp === m.sp), k = toSrv ? m.ipSrc + '>' + m.ipDst + '>' + (m.l4 === 'udp' ? 'UDP ' : 'TCP ') + m.dp : m.ipDst + '>' + m.ipSrc + '>' + (m.l4 === 'udp' ? 'UDP ' : 'TCP ') + m.sp, c = C[k] || (C[k] = { key: k, src: k.split('>')[0], dst: k.split('>')[1], svc: k.split('>')[2], last: -1e9, t: [], no: p.no, n: 0 });
      c.n++; if (p.rel_t - c.last > .5 && (toSrv || !c.t.length)) c.t.push(p.rel_t); c.last = p.rel_t;
    });
    return Object.keys(C).map(function (k) { return C[k]; });
  }
  /* pairs of full packets that went one after the other in one flow: the rate each pair arrived at */
  function pairs(F) {
    var out = []; F.forEach(function (c) { [c.a, c.b].forEach(function (x) { var s = c.way[x].seg, big = s.reduce(function (n, q) { return Math.max(n, q.wire); }, 0); if (big < 1000) return; var r = []; for (var i = 1; i < s.length; i++) { var d = s[i].t - s[i - 1].t; if (!s[i].re && !s[i - 1].re && s[i].wire === big && s[i - 1].wire === big && s[i].s === s[i - 1].s + s[i - 1].n && d > 2e-6 && d < .05) r.push(big * 8 / d); } if (r.length) out.push({ w: c.way[x], c: c, rates: r }); }); });
    return out;
  }

  window.TabSharkScience = { sum: sum, mean: mean, vari: vari, sorted: sorted, quant: quant, median: median, tail: tail, quantCI: quantCI, rankTest: rankTest, shift: shift, pettitt: pettitt, changes: changes, rhythm: rhythm, rto: rto, mathis: mathis, hurst: hurst, line: line, jain: jain, gini: gini, queueWait: queueWait, wilson: wilson, control: control, narrow: narrow, flows: flows, echo: echo, waits: waits, bins: bins, starts: starts, pairs: pairs, ipOf: ipOf, svc: svc };
})();
