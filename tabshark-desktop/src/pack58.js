/* TabShark pack 58 (web + desktop): redirects, connection churn, low source ports, devices that only
   listen or only talk, and devices that show up late. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, ACK = 0x10;
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : 0; }
  function isLocal(ip) { return /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip || ''); }

  /* A 3xx answer sends the browser somewhere else. Grouped by server. */
  T.httpredir = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!(m.status >= 300 && m.status < 400)) return;
      var k = m.ipSrc || '?';
      var r = st[k]; if (!r) { r = st[k] = { k: k, n: 0, codes: {}, idx: i, no: p.no }; order.push(k); }
      r.n++; r.codes[m.status] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.n, Object.keys(r.codes).sort().join(', ')], idx: r.idx, no: r.no }; }),
      sum: [['Redirect answers', nAll], ['Servers', rows.length]],
      emptyNote: 'No HTTP redirects in this capture.'
    };
  };

  /* Many separate connections from one client to the same service: a script, a scan, or a client
     that cannot keep a connection open. Listed from 8 connection attempts. */
  T.churn = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp;
      if (!t || !(t.flags & SYN) || (t.flags & ACK)) return;
      var k = (m.ipSrc || '?') + ' > ' + ep(m, 'ipDst', 'dp');
      var r = st[k]; if (!r) { r = st[k] = { k: k, ports: {}, n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; r.ports[m.sp] = 1;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return Object.keys(r.ports).length >= 8; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.n, Object.keys(r.ports).length], idx: r.idx, no: r.no }; }),
      sum: [['Busy client-service pairs', rows.length]],
      emptyNote: 'No client opens an unusual number of separate connections to one service.'
    };
  };

  /* Clients normally pick a high random source port. A new connection from a port below 1024 is
     unusual: a tool that sets it by hand, or a firewall trick. */
  T.lowsrc = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp;
      if (!t || !(t.flags & SYN) || (t.flags & ACK) || !(m.sp > 0 && m.sp < 1024)) return;
      var k = (m.ipSrc || '?') + ' > ' + ep(m, 'ipDst', 'dp');
      var r = st[k]; if (!r) { r = st[k] = { k: k, sp: m.sp, n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.sp, r.n], idx: r.idx, no: r.no }; }),
      sum: [['Connections from low ports', rows.reduce(function (s, r) { return s + r.n; }, 0)]],
      emptyNote: 'Every new connection here starts from a high source port.'
    };
  };

  /* Local devices seen only as a sender, or only as a receiver. Both are worth a look: a device that
     never answers, or one nobody ever heard speak. Needs 3 or more packets. */
  T.oneside = function (P) {
    var snd = {}, rcv = {}, first = {};
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.ipSrc && isLocal(m.ipSrc)) { snd[m.ipSrc] = (snd[m.ipSrc] || 0) + 1; if (!first[m.ipSrc]) first[m.ipSrc] = i; }
      if (m.ipDst && isLocal(m.ipDst)) { rcv[m.ipDst] = (rcv[m.ipDst] || 0) + 1; if (!first[m.ipDst]) first[m.ipDst] = i; }
    });
    var rows = [];
    Object.keys(rcv).forEach(function (ip) { if (!snd[ip] && rcv[ip] >= 3) rows.push({ c: [ip, 'Only receives', rcv[ip]], idx: first[ip], no: P[first[ip]].no, n: rcv[ip] }); });
    Object.keys(snd).forEach(function (ip) { if (!rcv[ip] && snd[ip] >= 3) rows.push({ c: [ip, 'Only sends', snd[ip]], idx: first[ip], no: P[first[ip]].no, n: snd[ip] }); });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20),
      sum: [['One-sided local devices', rows.length]],
      emptyNote: 'Every local device here both sent and received.'
    };
  };

  /* Devices whose first packet comes in the last half of the capture: they joined late or woke up.
     Needs a capture of 10 seconds or more. */
  T.latejoin = function (P) {
    var first = {}, order = [], end = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = rel(p); if (t > end) end = t;
      if (m.ipSrc && isLocal(m.ipSrc) && first[m.ipSrc] === undefined) { first[m.ipSrc] = { t: t, i: i, no: p.no }; order.push(m.ipSrc); }
    });
    var rows = [];
    if (end >= 10) order.forEach(function (ip) { var f = first[ip]; if (f.t > end / 2) rows.push({ c: [ip, f.t.toFixed(1) + (document.documentElement.lang && String(document.documentElement.lang).slice(0, 2) === 'ar' ? ' \u062b\u0627\u0646\u064a\u0629' : ' s'), '#' + f.no], idx: f.i, no: f.no, t: f.t }); });
    rows.sort(function (a, b) { return a.t - b.t; });
    return {
      rows: rows.slice(0, 20),
      sum: [['Late arrivals', rows.length], ['Capture length (s)', end.toFixed(1)]],
      emptyNote: 'Every local device was already talking in the first half of the capture, or the capture is under 10 seconds.'
    };
  };

  window.TabSharkPack58 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['httpredir', 'Web redirects', 'تحويلات الويب',
      ['Server', 'Answers', 'Codes'],
      'A 3xx answer sends the browser somewhere else. Grouped by server, with the codes it used.',
      'إجابة 3xx ترسل المتصفح إلى مكان آخر. مجمعة حسب الخادم مع الرموز المستخدمة.',
      { 'Server': 'الخادم', 'Answers': 'الإجابات', 'Codes': 'الرموز', 'Redirect answers': 'إجابات تحويل', 'Servers': 'الخوادم',
        'No HTTP redirects in this capture.': 'لا تحويلات HTTP في هذا الالتقاط.' }],
    ['churn', 'Many connections to one service', 'اتصالات كثيرة بخدمة واحدة',
      ['Client and service', 'Attempts', 'Source ports'],
      'Many separate connections from one client to the same service: a script, a scan, or a client that cannot keep a connection open. Listed from 8 different source ports.',
      'اتصالات منفصلة كثيرة من عميل واحد إلى الخدمة نفسها: سكربت أو فحص أو عميل لا يستطيع إبقاء اتصاله مفتوحاً. تُعرض من 8 منافذ مصدر مختلفة.',
      { 'Client and service': 'العميل والخدمة', 'Attempts': 'المحاولات', 'Source ports': 'منافذ المصدر', 'Busy client-service pairs': 'أزواج عميل وخدمة نشيطة',
        'No client opens an unusual number of separate connections to one service.': 'لا عميل يفتح عدداً غير معتاد من الاتصالات المنفصلة بخدمة واحدة.' }],
    ['lowsrc', 'New connections from low ports', 'اتصالات جديدة من منافذ منخفضة',
      ['Connection', 'Source port', 'Attempts'],
      'Clients normally pick a high random source port. A new connection from a port below 1024 is unusual: a tool that sets it by hand, or a firewall trick.',
      'العملاء يختارون عادةً منفذ مصدر عشوائياً مرتفعاً. اتصال جديد من منفذ أقل من 1024 غير معتاد: أداة تحدده يدوياً أو حيلة جدار ناري.',
      { 'Connection': 'الاتصال', 'Source port': 'منفذ المصدر', 'Attempts': 'المحاولات', 'Connections from low ports': 'اتصالات من منافذ منخفضة',
        'Every new connection here starts from a high source port.': 'كل اتصال جديد هنا يبدأ من منفذ مصدر مرتفع.' }],
    ['oneside', 'Devices that only listen or only talk', 'أجهزة تسمع فقط أو تتكلم فقط',
      ['Device', 'Role', 'Packets'],
      'Local devices seen only sending, or only receiving. A device that never answers, or one nobody ever heard speak, is worth a look. Needs 3 or more packets.',
      'أجهزة محلية ظهرت تُرسل فقط أو تستقبل فقط. جهاز لا يرد أبداً أو جهاز لم يسمع أحد صوته يستحق نظرة. يلزم 3 حزم أو أكثر.',
      { 'Device': 'الجهاز', 'Role': 'الدور', 'Packets': 'الحزم', 'Only receives': 'يستقبل فقط', 'Only sends': 'يرسل فقط',
        'One-sided local devices': 'أجهزة محلية أحادية الجانب',
        'Every local device here both sent and received.': 'كل جهاز محلي هنا أرسل واستقبل.' }],
    ['latejoin', 'Devices that showed up late', 'أجهزة ظهرت متأخرة',
      ['Device', 'First heard at', 'First'],
      'Local devices whose first packet falls in the second half of the capture: they joined late or woke up. Needs a capture of 10 seconds or more.',
      'أجهزة محلية تقع أول حزمة لها في النصف الثاني من الالتقاط: انضمت متأخرة أو استيقظت. يلزم التقاط من 10 ثوانٍ أو أكثر.',
      { 'Device': 'الجهاز', 'First heard at': 'أول ظهور عند', 'First': 'الأول', 'Late arrivals': 'القادمون متأخرين', 'Capture length (s)': 'طول الالتقاط (ث)',
        'Every local device was already talking in the first half of the capture, or the capture is under 10 seconds.': 'كل جهاز محلي كان يتحدث في النصف الأول من الالتقاط، أو أن الالتقاط أقصر من 10 ثوانٍ.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p58' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
