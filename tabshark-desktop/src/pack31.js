/* TabShark pack 31 (web + desktop): TCP keepalives and zero window probes. */
(function () {
  'use strict';
  var T = {};

  /* An idle TCP connection is kept alive by repeating the last acknowledged byte, and a sender
     that has been told the receiver has no buffer space probes with the same shape. Both look
     like retransmissions unless they are told apart, and telling them apart matters: a stream
     full of keepalives is healthy and idle, while a stream full of zero window probes means the
     receiver stopped reading and the sender is stuck. */
  T.keep = function (P) {
    var rows = {}, order = [], ka = 0, probe = 0;
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.keepalive && !m.zeroWinProbe) return;
      if (m.keepalive) ka++; else probe++;
      var d = (m.ipSrc || '?') + ':' + (m.sp === undefined ? '?' : m.sp) + ' > ' + (m.ipDst || '?') + ':' + (m.dp === undefined ? '?' : m.dp);
      var r = rows[d];
      if (!r) { r = rows[d] = { c: [d, 0, 0, p.no], idx: P.indexOf(p), no: p.no }; order.push(d); }
      if (m.keepalive) r.c[1]++; else r.c[2]++;
      r.c[3] = p.no;
    });
    return {
      /* names and numbers only: the same table reads correctly in Arabic */
      rows: order.map(function (k) { var r = rows[k]; return { c: [r.c[0], r.c[1], r.c[2], r.c[3]], idx: r.idx, no: r.no, tr: [0] }; }),
      sum: [['Keepalives', ka], ['Zero window probes', probe], ['Directions', order.length]],
      emptyNote: 'No keepalives or zero window probes in this capture. A keepalive repeats the last acknowledged byte on an idle connection, and a probe checks whether a receiver that advertised no space has room again.'
    };
  };

  window.TabSharkPack31 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['keep', 'Keepalives and probes', 'الإبقاء والفحص',
      ['Direction', 'Keepalives', 'Zero window probes', 'Last packet'],
      'An idle TCP connection is kept alive by repeating the last byte the peer already acknowledged, and a sender that was told the receiver has no buffer space probes with the same shape. Both look like retransmissions unless they are told apart, and the difference matters: a stream of keepalives is a healthy idle connection, while a stream of zero window probes means the receiver stopped reading and the sender is stuck waiting for room. This table counts both by direction.',
      'اتصال TCP الخامل يُبقى حيًا بإعادة آخر بايت أقرّ به الطرف الآخر، والمرسل الذي أُخبر أن المستقبل لا يملك مساحة يفحص بنفس الشكل. كلاهما يشبه إعادة الإرسال إن لم يُفرَّق بينهما، والفرق مهم: سلسلة إبقاء تعني اتصالًا خاملًا سليمًا، وسلسلة فحص نافذة صفر تعني أن المستقبل توقف عن القراءة وأن المرسل عالق في انتظار مساحة. هذا الجدول يحصي الاثنين حسب الاتجاه.',
      { 'Direction': 'الاتجاه', 'Keepalives': 'رسائل الإبقاء', 'Zero window probes': 'فحص نافذة صفر', 'Last packet': 'آخر حزمة',
        'Directions': 'الاتجاهات',
        'No keepalives or zero window probes in this capture. A keepalive repeats the last acknowledged byte on an idle connection, and a probe checks whether a receiver that advertised no space has room again.': 'لا توجد رسائل إبقاء أو فحص نافذة صفر في هذا الالتقاط. الإبقاء يعيد آخر بايت مُقرّ به على اتصال خامل، والفحص يتأكد أن المستقبل الذي أعلن عدم وجود مساحة صار لديه مكان.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p31' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
