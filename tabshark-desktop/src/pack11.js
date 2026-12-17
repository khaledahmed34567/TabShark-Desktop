/* TabShark pack 11 (web): traffic per subnet, HTTP status classes, HTTP methods, time to first data, hosts that reconnect. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  function prefix(ip, v) {
    if (!ip) return '';
    if (v === 6 || ip.indexOf(':') >= 0) { var p = ip.split(':'); return p.slice(0, 4).join(':') + '::/64'; }
    var o = ip.split('.'); return o.length === 4 ? o.slice(0, 3).join('.') + '.0/24' : ip;
  }
  T.subnets = function (P) {
    var by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, b = p.origLen || 0;
      [m.ipSrc, m.ipDst].forEach(function (ip) {
        if (!ip) return;
        var k = prefix(ip, m.ipv), r = by[k];
        if (!r) { r = by[k] = { k: k, b: 0, n: 0, hosts: {}, idx: i, no: p.no }; order.push(k); }
        r.b += b; r.n++; total += b; r.hosts[ip] = 1;
      });
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.b - a.b; });
    return { rows: rows.map(function (r) { return { c: [r.k, keys(r.hosts).length, r.b, total ? (r.b * 100 / total).toFixed(1) : '0.0'], idx: r.idx, no: r.no, tr: [2, 3] }; }),
      sum: [['Subnets', rows.length], ['Bytes counted', total]],
      emptyNote: 'No IP traffic in this capture.' };
  };
  T.statusmix = function (P) {
    var by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, st = m.status || 0; if (!st) return;
      var cls = Math.floor(st / 100) + 'xx', r = by[cls];
      if (!r) { r = by[cls] = { cls: cls, n: 0, codes: {}, idx: i, no: p.no }; order.push(cls); }
      r.n++; total++; r.codes[st] = (r.codes[st] || 0) + 1;
    });
    var rows = order.map(function (c) { return by[c]; }).sort(function (a, b) { return a.cls < b.cls ? -1 : 1; });
    return { rows: rows.map(function (r) { var cs = keys(r.codes).sort(); return { c: [r.cls, r.n, total ? (r.n * 100 / total).toFixed(1) : '0.0', cs.map(function (c) { return c + ' x' + r.codes[c]; }).join(', ')], idx: r.idx, no: r.no, tr: [1, 2] }; }),
      sum: [['Responses', total]],
      emptyNote: 'No HTTP responses in this capture.' };
  };
  T.methods = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, me = (m.method || '').toUpperCase(); if (!me) return;
      if (m.retrans) return; /* the same request again is not another request of that method */
      var r = by[me]; if (!r) { r = by[me] = { me: me, n: 0, hosts: {}, idx: i, no: p.no }; order.push(me); }
      r.n++; if (m.ipDst) r.hosts[m.ipDst] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.me, r.n, keys(r.hosts).length], idx: r.idx, no: r.no, tr: [1, 2] }; }),
      sum: [['Methods used', rows.length]],
      emptyNote: 'No HTTP requests in this capture.' };
  };
  T.firstdata = function (P) {
    var start = {}, by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t) return;
      var f = t.flags || 0, ck = m.ipSrc + '>' + m.ipDst + ':' + m.dp + '/' + m.sp;
      if ((f & 18) === 2) { start[ck] = { t: p.rel_t, ip: m.ipDst, port: m.dp, idx: i, no: p.no }; return; }
      if (!(t.len > 0)) return;
      var back = m.ipDst + '>' + m.ipSrc + ':' + m.sp + '/' + m.dp, o = start[back] || start[ck];
      if (!o) return;
      var ms = (p.rel_t - o.t) * 1000, k = o.ip + ':' + o.port, r = by[k];
      if (!r) { r = by[k] = { k: k, n: 0, sum: 0, max: 0, idx: o.idx, no: o.no }; order.push(k); }
      r.n++; r.sum += ms; if (ms > r.max) r.max = ms;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.sum / b.n - a.sum / a.n; });
    return { rows: rows.map(function (r) { return { c: [r.k, r.n, (r.sum / r.n).toFixed(3), r.max.toFixed(3)], idx: r.idx, no: r.no, tr: [1] }; }),
      sum: [['Servers', rows.length]],
      emptyNote: 'No server sent data after a handshake in this capture.' };
  };
  T.reconnects = function (P) {
    var by = {}, order = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t || (t.flags & 18) !== 2) return;
      var k = m.ipSrc + ' > ' + m.ipDst + ':' + m.dp, r = by[k];
      if (!r) { r = by[k] = { k: k, n: 0, idx: i, no: p.no }; order[k] = 1; }
      r.n++;
    });
    var rows = keys(by).map(function (k) { return by[k]; }).filter(function (r) { return r.n > 1; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.k, r.n], idx: r.idx, no: r.no, tr: [1] }; }),
      sum: [['Host pairs that reconnected', rows.length]],
      emptyNote: 'No host opened more than one connection to the same place.' };
  };
  window.TabSharkPack11 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['subnets', 'Traffic per subnet', 'الحركة لكل شبكة فرعية', ['Subnet', 'Hosts', 'Bytes', 'Share %'], 'Groups traffic by network prefix so you can see which network the bytes came from.', 'يجمع الحركة حسب بادئة الشبكة لترى من أي شبكة جاءت البايتات.', { 'Subnet': 'الشبكة الفرعية', 'Hosts': 'الأجهزة', 'Bytes': 'البايتات', 'Share %': 'النسبة %', 'Subnets': 'الشبكات الفرعية', 'Bytes counted': 'بايتات محسوبة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }],
    ['statusmix', 'HTTP status classes', 'فئات حالات HTTP', ['Class', 'Responses', 'Share %', 'Codes'], 'How web responses came back: success, redirect, client error, server error.', 'كيف عادت ردود الويب: نجاح، تحويل، خطأ من العميل، خطأ من الخادم.', { 'Class': 'الفئة', 'Responses': 'الردود', 'Share %': 'النسبة %', 'Codes': 'الأكواد', 'No HTTP responses in this capture.': 'لا توجد ردود HTTP في هذا الالتقاط.' }],
    ['methods', 'HTTP methods used', 'طرق HTTP المستخدمة', ['Method', 'Requests', 'Hosts'], 'Which request methods the capture used, such as GET and POST.', 'طرق الطلب المستخدمة في الالتقاط مثل GET و POST.', { 'Method': 'الطريقة', 'Requests': 'الطلبات', 'Hosts': 'الأجهزة', 'Methods used': 'طرق مستخدمة', 'No HTTP requests in this capture.': 'لا توجد طلبات HTTP في هذا الالتقاط.' }],
    ['firstdata', 'Time to first data', 'زمن أول بيانات', ['Server', 'Connections', 'Average (ms)', 'Slowest (ms)'], 'From the first handshake packet to the first byte the server sent back, per server.', 'من أول حزمة مصافحة حتى أول بايت يرسله الخادم، لكل خادم.', { 'Server': 'الخادم', 'Connections': 'الاتصالات', 'Average (ms)': 'المتوسط (م.ث)', 'Slowest (ms)': 'الأبطأ (م.ث)', 'Servers': 'الخوادم', 'No server sent data after a handshake in this capture.': 'لم يرسل أي خادم بيانات بعد المصافحة في هذا الالتقاط.' }],
    ['reconnects', 'Hosts that reconnect', 'أجهزة تعيد الاتصال', ['Pair', 'Connections opened'], 'The same client kept opening new connections to the same server, which can mean retries or a broken link.', 'نفس العميل يفتح اتصالات جديدة لنفس الخادم، وقد يعني إعادة محاولات أو رابطاً معطلاً.', { 'Pair': 'الزوج', 'Connections opened': 'اتصالات مفتوحة', 'Host pairs that reconnected': 'أزواج أعادت الاتصال', 'No host opened more than one connection to the same place.': 'لم يفتح أي جهاز أكثر من اتصال لنفس المكان.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p11' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
