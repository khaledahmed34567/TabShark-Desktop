/* TabShark pack 33 (web): old TLS versions still in use, multicast groups, packet size spread. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function verOf(m) {
    var s = String(m.proto || '').trim(); if (!s) return '';
    if (!/^(TLS|SSL)/i.test(s)) return '';
    var fam = /^TLS/i.test(s) ? 'TLSv' : 'SSLv';
    var n = /(\d+(?:\.\d+)?)/.exec(s);
    return fam + (n ? n[1] : '?');
  }
  function isOld(v) { return /^(SSLv[23]|TLSv1(\.[01])?|TLSv\?)$/i.test(v); }
  function isMcast(ip) {
    var m = /^(\d+)\./.exec(ip || ''); if (m) { var a = +m[1]; return a >= 224 && a <= 239; }
    return /^ff/i.test(ip || '');
  }
  function bucket(len) {
    var L = len || 0;
    if (L <= 64) return 0; if (L <= 127) return 1; if (L <= 511) return 2;
    if (L <= 1023) return 3; if (L <= 1500) return 4; return 5;
  }
  var BLABEL = ['Up to 64', '65-127', '128-511', '512-1023', '1024-1500', 'Over 1500'];
  var T = {};
  T.tlsold = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, v = verOf(m); if (!v) return;
      var h = H[v];
      if (!h) { h = H[v] = { v: v, n: 0, hosts: {}, idx: i, no: p.no, old: isOld(v) }; order.push(v); }
      h.n++; h.hosts[m.ipSrc || '?'] = 1;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.n - a.n; });
    var old = rows.filter(function (h) { return h.old; }), oldN = 0;
    old.forEach(function (h) { oldN += h.n; });
    return { rows: rows.map(function (h) { return { c: [h.v, h.n, keys(h.hosts).length, h.old ? 'Outdated' : 'Current'], idx: h.idx, no: h.no }; }), sum: [['Old versions still in use', old.length ? old.map(function (h) { return h.v; }).join(', ') : '-'], ['Packets on old versions', oldN]], emptyNote: 'No TLS or SSL traffic in this capture.' };
  };
  T.multicast = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!isMcast(m.ipDst)) return;
      var k = m.ipDst, h = H[k];
      if (!h) { h = H[k] = { g: k, n: 0, by: 0, s: {}, idx: i, no: p.no }; order.push(k); }
      h.n++; h.by += p.origLen || 0; h.s[m.ipSrc || '?'] = 1; total++;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.g, h.n, keys(h.s).length, h.by], idx: h.idx, no: h.no }; }), sum: [['Multicast groups', order.length]], emptyNote: 'No multicast traffic in this capture.' };
  };
  T.sizespread = function (P) {
    var B = [], total = 0, i;
    for (i = 0; i < BLABEL.length; i++) B.push({ n: 0, by: 0, idx: -1, no: null });
    P.forEach(function (p, j) {
      var b = B[bucket(p.origLen)]; b.n++; b.by += p.origLen || 0; total++;
      if (b.idx < 0) { b.idx = j; b.no = p.no; }
    });
    var rows = [];
    for (i = 0; i < BLABEL.length; i++) {
      if (!B[i].n) continue;
      rows.push({ c: [BLABEL[i], B[i].n, B[i].by, (total ? Math.round(B[i].n / total * 100) : 0) + '%'], idx: B[i].idx, no: B[i].no });
    }
    var big = B[4].n + B[5].n, small = B[0].n + B[1].n;
    return { rows: rows, sum: [['Small packets (127 bytes or less)', small], ['Large packets (1024 bytes or more)', big]], emptyNote: 'No packets in this capture.' };
  };
  window.TabSharkPack33 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['tlsold', 'Old encryption versions', 'إصدارات التشفير القديمة', ['Version', 'Packets', 'Hosts', 'Status'], 'Which TLS and SSL versions this capture actually used, and whether any of them are outdated. Old versions are the ones attackers can downgrade to.', 'إصدارات TLS و SSL المستخدمة فعلا في هذا الالتقاط، وهل بينها إصدار قديم. الإصدارات القديمة هي التي يمكن للمهاجم أن يهبط إليها.', { 'Version': 'الإصدار', 'Packets': 'الحزم', 'Hosts': 'الأجهزة', 'Status': 'الحالة', 'Outdated': 'قديم', 'Current': 'حديث', 'Old versions still in use': 'إصدارات قديمة ما زالت مستخدمة', 'Packets on old versions': 'حزم على إصدارات قديمة', 'No TLS or SSL traffic in this capture.': 'لا توجد حركة TLS أو SSL في هذا الالتقاط.' }],
    ['multicast', 'Multicast groups', 'مجموعات البث الجماعي', ['Group', 'Packets', 'Senders', 'Bytes'], 'Multicast addresses (224.0.0.0 and above) that received traffic, how much, and from how many senders. A group nobody expects is worth a look.', 'عناوين البث الجماعي (224.0.0.0 وما فوق) التي وصلتها حركة، وكميتها، وعدد المرسلين. أي مجموعة لا تتوقعها تستحق النظر.', { 'Group': 'المجموعة', 'Packets': 'الحزم', 'Senders': 'المرسلون', 'Bytes': 'البايتات', 'Multicast groups': 'مجموعات البث الجماعي', 'No multicast traffic in this capture.': 'لا توجد حركة بث جماعي في هذا الالتقاط.' }],
    ['sizespread', 'Packet size spread', 'توزيع أحجام الحزم', ['Size (bytes)', 'Packets', 'Bytes', 'Share'], 'How packet sizes are spread out. Mostly small packets means acknowledgements and chit-chat; a big block of large packets means bulk transfer.', 'كيف تتوزع أحجام الحزم. أغلبها صغيرة يعني إقرارات وأحاديث قصيرة؛ وكتلة كبيرة من الحزم الضخمة تعني نقل بيانات كثيف.', { 'Size (bytes)': 'الحجم (بايت)', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Share': 'النسبة', 'Up to 64': 'حتى 64', '65-127': '65-127', '128-511': '128-511', '512-1023': '512-1023', '1024-1500': '1024-1500', 'Over 1500': 'أكثر من 1500', 'Small packets (127 bytes or less)': 'حزم صغيرة (127 بايت أو أقل)', 'Large packets (1024 bytes or more)': 'حزم كبيرة (1024 بايت أو أكثر)', 'No packets in this capture.': 'لا توجد حزم في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p33' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
