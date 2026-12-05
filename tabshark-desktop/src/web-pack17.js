/* TabShark pack 17 (web): hosts reaching many destinations, many ports on one target, regular connection patterns, hosts that arrived late, longest conversations. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.dnsmulti = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || !m.dns.qr) return;
      var a = /([\d]{1,3}(?:\.[\d]{1,3}){3})\s*$/.exec(m.info || ''), names = m.dnsNames || [];
      if (!a || !names.length) return;
      names.forEach(function (n) {
        var k = String(n).toLowerCase().replace(/\.$/, ''), h = H[k];
        if (!h) { h = H[k] = { n: k, addrs: {}, idx: i, no: p.no }; order.push(k); }
        h.addrs[a[1]] = 1;
      });
    });
    var rows = order.map(function (k) { var h = H[k]; h.c = keys(h.addrs).length; h.list = keys(h.addrs); return h; })
      .filter(function (h) { return h.c > 1; }).sort(function (a, b) { return b.c - a.c; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.c, h.list.join(', ')], idx: h.idx, no: h.no }; }), sum: [['Names with many addresses', rows.length]], emptyNote: 'No name resolved to more than one address.' };
  };
  T.scan = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst || !m.dp) return;
      var k = m.ipSrc + '>' + m.ipDst, h = H[k];
      if (!h) { h = H[k] = { src: m.ipSrc, dst: m.ipDst, ports: {}, n: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.ports[m.dp] = 1;
    });
    var rows = order.map(function (k) { var h = H[k]; h.p = keys(h.ports).length; return h; })
      .filter(function (h) { return h.p >= 4; }).sort(function (a, b) { return b.p - a.p || b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.src, h.dst, h.p, h.n], idx: h.idx, no: h.no }; }), sum: [['Targets probed on 4+ ports', rows.length]], emptyNote: 'No host tried four or more ports on the same target.' };
  };
  T.beacon = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t || (t.flags & 18) !== 2) return;
      if (!m.ipDst || !m.dp) return;
      var k = m.ipSrc + '>' + m.ipDst + ':' + m.dp, h = H[k];
      if (!h) { h = H[k] = { dst: m.ipDst, port: m.dp, ts: [], idx: i, no: p.no }; order.push(k); }
      h.ts.push(p.rel_t || 0);
    });
    var rows = [];
    order.forEach(function (k) {
      var h = H[k], i; if (h.ts.length < 4) return;
      h.ts.sort(function (a, b) { return a - b; });
      var g = []; for (i = 1; i < h.ts.length; i++) g.push(h.ts[i] - h.ts[i - 1]);
      var mean = g.reduce(function (a, b) { return a + b; }, 0) / g.length; if (!(mean > 0)) return;
      var v = g.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / g.length, jit = Math.round(Math.sqrt(v) / mean * 100);
      if (jit > 25) return; total++;
      rows.push({ dst: h.dst, port: h.port, n: h.ts.length, mean: mean, jit: jit, idx: h.idx, no: h.no });
    });
    rows.sort(function (a, b) { return a.jit - b.jit || b.n - a.n; });
    return { rows: rows.slice(0, 15).map(function (r) { return { c: [r.dst, r.port, r.n, r.mean.toFixed(1), r.jit + '%'], idx: r.idx, no: r.no }; }), sum: [['Regular patterns', total]], emptyNote: 'No connection repeated at a steady interval.' };
  };
  T.latehosts = function (P) {
    var H = {}, order = [], first = P.length ? (P[0].rel_t || 0) : 0, last = first;
    P.forEach(function (p) { var rt = p.rel_t || 0; if (rt > last) last = rt; });
    var span = last - first;
    P.forEach(function (p, i) {
      var m = p.m || {}, l = p.origLen || 0, rt = p.rel_t || 0;
      [[m.ipSrc], [m.ipDst]].forEach(function (x) {
        if (!x[0]) return; var h = H[x[0]];
        if (!h) { h = H[x[0]] = { ip: x[0], f: rt, n: 0, b: 0, idx: i, no: p.no }; order.push(x[0]); }
        if (rt < h.f) { h.f = rt; h.idx = i; h.no = p.no; }
        h.n++; h.b += l;
      });
    });
    var cut = first + span * 0.8;
    var rows = order.map(function (k) { return H[k]; })
      .filter(function (h) { return span > 0 && h.f >= cut; })
      .sort(function (a, b) { return b.f - a.f; }).slice(0, 20);
    return { rows: rows.map(function (h) { return { c: [h.ip, Math.round(h.f - first), h.n, h.b], idx: h.idx, no: h.no }; }), sum: [['Late arrivals', rows.length], ['Capture span (s)', Math.round(span)]], emptyNote: 'Every host was already present in the first 80% of the capture.' };
  };
  T.flows = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst) return;
      var port = (m.sp || 0) && (m.dp || 0) ? Math.min(m.sp, m.dp) : ((m.sp || 0) || (m.dp || 0));
      var a = m.ipSrc < m.ipDst ? m.ipSrc : m.ipDst, b = m.ipSrc < m.ipDst ? m.ipDst : m.ipSrc;
      var k = (m.l4 || '') + ' ' + a + ' <-> ' + b + ' :' + port, h = H[k];
      if (!h) { h = H[k] = { k: k, n: 0, b: 0, f: p.rel_t || 0, l: p.rel_t || 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.b += p.origLen || 0;
      var rt = p.rel_t || 0; if (rt < h.f) { h.f = rt; h.idx = i; h.no = p.no; } if (rt > h.l) h.l = rt;
    });
    var rows = order.map(function (k) { var h = H[k]; h.d = h.l - h.f; return h; })
      .sort(function (a, b) { return b.d - a.d || b.b - a.b; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.k, h.n, h.b, h.d.toFixed(1)], idx: h.idx, no: h.no }; }), sum: [['Conversations', order.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  window.TabSharkPack17 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnsmulti', 'Names with many addresses', 'أسماء لها عناوين كثيرة', ['Name', 'Addresses', 'The addresses'], 'Names that resolved to more than one address, which is how load balancers, CDNs and some tracking services work.', 'أسماء تُرجمت إلى أكثر من عنوان، وهكذا تعمل موازنات الحمل وشبكات توصيل المحتوى وبعض خدمات التتبع.', { 'Name': 'الاسم', 'Addresses': 'عدد العناوين', 'The addresses': 'العناوين', 'Names with many addresses': 'أسماء لها عناوين كثيرة', 'No name resolved to more than one address.': 'لا يوجد اسم تُرجم إلى أكثر من عنوان.' }],
    ['scan', 'Many ports on one target', 'منافذ كثيرة على وجهة واحدة', ['From', 'To', 'Ports', 'Packets'], 'Hosts that tried four or more ports on the same address: a port scan, a discovery sweep or a service check.', 'أجهزة حاولت أربعة منافذ أو أكثر على نفس العنوان: فحص منافذ أو مسح للشبكة أو فحص خدمة.', { 'From': 'من', 'To': 'إلى', 'Ports': 'المنافذ', 'Packets': 'الحزم', 'Targets probed on 4+ ports': 'وجهات فُحصت على 4 منافذ أو أكثر', 'No host tried four or more ports on the same target.': 'لا يوجد جهاز حاول أربعة منافذ أو أكثر على نفس الوجهة.' }],
    ['beacon', 'Regular connection patterns', 'أنماط اتصال منتظمة', ['To', 'Port', 'Connections', 'Average gap (s)', 'Jitter'], 'Connections to the same address and port at a steady interval. Update checks and sync apps look like this, and so can harmful software.', 'اتصالات بنفس العنوان والمنفذ على فاصل زمني منتظم. تطبيقات التحديث والمزامنة تبدو هكذا، وكذلك قد يبدو البرنامج الضار.', { 'To': 'إلى', 'Port': 'المنفذ', 'Connections': 'الاتصالات', 'Average gap (s)': 'متوسط الفاصل (ث)', 'Jitter': 'التذبذب', 'Regular patterns': 'أنماط منتظمة', 'No connection repeated at a steady interval.': 'لا يوجد اتصال تكرر بفاصل منتظم.' }],
    ['latehosts', 'Hosts that arrived late', 'أجهزة ظهرت متأخرة', ['Host', 'First seen (s)', 'Packets', 'Bytes'], 'Hosts whose first packet came in the last fifth of the capture. Useful when a device joined the network or started talking mid-way.', 'أجهزة وصلت أول حزمة منها في الخُمس الأخير من الالتقاط. مفيد عندما ينضم جهاز إلى الشبكة أو يبدأ الكلام في منتصف المدة.', { 'Host': 'الجهاز', 'First seen (s)': 'أول ظهور (ث)', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Late arrivals': 'وصول متأخر', 'Capture span (s)': 'مدى الالتقاط (ث)', 'Every host was already present in the first 80% of the capture.': 'كل الأجهزة كانت موجودة في أول 80% من الالتقاط.' }],
    ['flows', 'Longest conversations', 'أطول المحادثات', ['Conversation', 'Packets', 'Bytes', 'Duration (s)'], 'Conversations between two hosts and one service port, from the first packet to the last.', 'محادثات بين جهازين ومنفذ خدمة واحد، من أول حزمة إلى آخرها.', { 'Conversation': 'المحادثة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Duration (s)': 'المدة (ث)', 'Conversations': 'المحادثات', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p17' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
