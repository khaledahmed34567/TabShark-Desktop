/* TabShark pack 41 (web): how many connections each device kept open at once, very short connections, IPv6 use per device. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function isV6(ip) { return /:/.test(ip || ''); }
  function conns(P) {
    var open = {}, list = [], last = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; last = Math.max(last, p.rel_t || 0);
      if (!tc || !m.ipSrc || !m.ipDst) return;
      var f = tc.flags || 0, k = m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp;
      if ((f & 2) && !(f & 16)) {
        if (!open[k]) open[k] = { a: m.ipSrc, b: m.ipDst, dp: m.dp, t: p.rel_t || 0, idx: i, no: p.no };
        return;
      }
      var rk = m.ipDst + ':' + m.dp + '>' + m.ipSrc + ':' + m.sp;
      var kk = open[k] ? k : (open[rk] ? rk : ''), c = kk ? open[kk] : null; if (!c) return;
      if ((f & 4) || (f & 1)) { c.end = p.rel_t || 0; c.rst = !!(f & 4); list.push(c); delete open[kk]; }
    });
    keys(open).forEach(function (k) { var c = open[k]; c.end = last; c.stillOpen = true; list.push(c); });
    return list;
  }
  var T = {};
  T.concurrency = function (P) {
    var list = conns(P), H = {}, order = [];
    list.forEach(function (c) {
      [[c.a, c.t, c.end], [c.b, c.t, c.end]].forEach(function (x) {
        var h = H[x[0]];
        if (!h) { h = H[x[0]] = { host: x[0], iv: [], n: 0, longest: 0, idx: c.idx, no: c.no }; order.push(x[0]); }
        h.n++; h.iv.push([x[1], x[2]]);
        if (x[2] - x[1] > h.longest) { h.longest = x[2] - x[1]; h.idx = c.idx; h.no = c.no; }
      });
    });
    order.forEach(function (k) {
      var h = H[k], ev = [];
      h.iv.forEach(function (v) { ev.push([v[0], 1]); ev.push([v[1], -1]); });
      ev.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      var cur = 0; h.peak = 0;
      ev.forEach(function (e) { cur += e[1]; if (cur > h.peak) h.peak = cur; });
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.peak - a.peak || b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.host, h.peak, h.n, h.longest.toFixed(1)], idx: h.idx, no: h.no }; }), sum: [['Hosts seen', order.length], ['Connections tracked', list.length]], emptyNote: 'No TCP connections in this capture.' };
  };
  T.shortconn = function (P) {
    var list = conns(P), H = {}, order = [];
    list.forEach(function (c) {
      var h = H[c.dp];
      if (!h) { h = H[c.dp] = { p: c.dp, n: 0, s: 0, idx: c.idx, no: c.no }; order.push(c.dp); }
      h.n++; if ((c.end - c.t) < 1) h.s++;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.s - a.s; }).slice(0, 15);
    var tot = list.length, sh = 0; order.forEach(function (k) { sh += H[k].s; });
    return { rows: rows.map(function (h) { return { c: [h.p, h.s, h.n, (h.n ? Math.round(h.s / h.n * 100) : 0) + '%'], idx: h.idx, no: h.no }; }), sum: [['Short connections', sh], ['Connections tracked', tot]], emptyNote: 'No TCP connections in this capture.' };
  };
  T.ipv6 = function (P) {
    var H = {}, order = [], v6 = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = m.ipSrc || m.ipDst; if (!ip) return;
      var six = m.ipv === 6 || isV6(ip);
      [m.ipSrc, m.ipDst].forEach(function (a) { if (!a) return; var h = H[a]; if (!h) { h = H[a] = { a: a, v6: 0, v4: 0, idx: i, no: p.no }; order.push(a); } if (six) h.v6++; else h.v4++; });
      if (six) v6++;
    });
    var users = order.filter(function (k) { return H[k].v6 > 0; });
    var rows = users.map(function (k) { return H[k]; }).sort(function (a, b) { return (b.v6 + b.v4) - (a.v6 + a.v4); }).slice(0, 15);
    return { rows: rows.map(function (h) { var t = h.v6 + h.v4; return { c: [h.a, h.v6, h.v4, (t ? Math.round(h.v6 / t * 100) : 0) + '%'], idx: h.idx, no: h.no }; }), sum: [['Hosts using IPv6', users.length], ['Hosts seen', order.length]], emptyNote: 'No IPv6 traffic in this capture.' };
  };
  window.TabSharkPack41 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['concurrency', 'Most connections at once', 'أكبر عدد اتصالات في وقت واحد', ['Host', 'Peak at once', 'Connections', 'Longest (s)'], 'How many connections each device had open at the same moment, its peak, how many it made in total and how long the longest lasted. One device with a huge peak is usually a busy server or a program out of control.', 'كم اتصالاً كان مفتوحاً لكل جهاز في اللحظة نفسها، وأعلى رقم، وعدد اتصالاته كلها، وطول أطولها. جهاز برقم مرتفع جداً هو عادة خادم مشغول أو برنامج خرج عن السيطرة.', { 'Host': 'الجهاز', 'Peak at once': 'أعلى عدد معاً', 'Connections': 'الاتصالات', 'Longest (s)': 'الأطول (ث)', 'Hosts seen': 'أجهزة ظهرت', 'Connections tracked': 'اتصالات متتبعة', 'No TCP connections in this capture.': 'لا توجد اتصالات TCP في هذا الالتقاط.' }],
    ['shortconn', 'Very short connections', 'اتصالات قصيرة جداً', ['Service port', 'Short', 'Total', 'Share'], 'Connections that opened and closed in under a second, per service port. A few are health checks; almost all of them is a device hammering a service or a scan.', 'اتصالات فُتحت وأُغلقت في أقل من ثانية، لكل منفذ خدمة. القليل منها فحوص صحة؛ وأغلبها جهاز يضغط على خدمة أو مسح.', { 'Service port': 'منفذ الخدمة', 'Short': 'قصيرة', 'Total': 'الإجمالي', 'Share': 'النسبة', 'Short connections': 'اتصالات قصيرة', 'No TCP connections in this capture.': 'لا توجد اتصالات TCP في هذا الالتقاط.' }],
    ['ipv6', 'Devices using IPv6', 'أجهزة تستخدم IPv6', ['Host', 'IPv6 packets', 'IPv4 packets', 'IPv6 share'], 'Which devices spoke IPv6 and how much of their traffic was IPv6. Useful when one device behaves differently from the rest because it took the newer address.', 'أي الأجهزة تحدثت بـIPv6 وكم كانت نسبة IPv6 من حركتها. مفيد عندما يتصرف جهاز بشكل مختلف عن الباقي لأنه أخذ العنوان الأحدث.', { 'Host': 'الجهاز', 'IPv6 packets': 'حزم IPv6', 'IPv4 packets': 'حزم IPv4', 'IPv6 share': 'نسبة IPv6', 'Hosts using IPv6': 'أجهزة تستخدم IPv6', 'Hosts seen': 'أجهزة ظهرت', 'No IPv6 traffic in this capture.': 'لا توجد حركة IPv6 في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p41' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
