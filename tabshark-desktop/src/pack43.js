/* TabShark pack 43 (web): which devices act as clients or servers, busiest second per device. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.hostroles = function (P) {
    /* a repeated SYN is the same try, and only an answer (SYN with ACK) is an accepted connection */
    var H = {}, order = [], seen = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc || !m.ipDst) return;
      var f = tc.flags || 0;
      if (!(f & 2)) return;
      var k0 = (f & 16 ? 's' : 'c') + m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp + '|' + tc.seq; if (seen[k0]) return; seen[k0] = 1;
      [[m.ipSrc, f & 16 ? 's' : 'c']].forEach(function (x) {
        var h = H[x[0]];
        if (!h) { h = H[x[0]] = { a: x[0], c: 0, s: 0, idx: i, no: p.no }; order.push(x[0]); }
        if (x[1] === 'c') h.c++; else h.s++;
      });
    });
    var rows = order.map(function (k) { return H[k]; }).map(function (h) { h.role = h.c && h.s ? 'Both' : (h.c ? 'Client' : 'Server'); return h; })
      .sort(function (a, b) { return (b.c + b.s) - (a.c + a.s); }).slice(0, 15);
    var srv = order.filter(function (k) { return H[k].s > 0; }).length;
    return { rows: rows.map(function (h) { return { c: [h.a, h.c, h.s, h.role], idx: h.idx, no: h.no }; }), sum: [['Hosts that accepted a connection', srv], ['Hosts seen', order.length]], emptyNote: 'No connection attempts in this capture.' };
  };
  T.busiestsecond = function (P) {
    var H = {}, order = [], last = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = p.rel_t || 0, sec = Math.floor(t); last = Math.max(last, t);
      [m.ipSrc, m.ipDst].forEach(function (a) {
        if (!a) return;
        var h = H[a];
        if (!h) { h = H[a] = { a: a, per: {}, n: 0, best: -1, bestN: 0, idx: i, no: p.no }; order.push(a); }
        h.n++; var c = (h.per[sec] || 0) + 1; h.per[sec] = c;
        if (c > h.bestN) { h.bestN = c; h.best = sec; h.idx = i; h.no = p.no; }
      });
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.bestN - a.bestN || b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.a, h.best, h.bestN, h.n], idx: h.idx, no: h.no }; }), sum: [['Capture length (s)', Math.round(last)], ['Hosts seen', order.length]], emptyNote: 'No packets in this capture.' };
  };
  window.TabSharkPack43 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['hostroles', 'Client or server', 'عميل أم خادم', ['Device', 'Started', 'Accepted', 'Role'], 'Which devices only started connections, which only accepted them, and which did both. A device that suddenly accepts connections is offering something it was not offering before.', 'أي الأجهزة بدأت اتصالات فقط، وأيها قبلتها فقط، وأيها فعل الاثنين. جهاز يبدأ في قبول الاتصالات يعرض شيئاً لم يكن يعرضه من قبل.', { 'Host': 'الجهاز', 'Started': 'بدأ', 'Accepted': 'قبل', 'Role': 'الدور', 'Client': 'عميل', 'Server': 'خادم', 'Both': 'الاثنان', 'Hosts that accepted a connection': 'أجهزة قبلت اتصالاً', 'Hosts seen': 'أجهزة ظهرت', 'No connection attempts in this capture.': 'لا توجد محاولات اتصال في هذا الالتقاط.' }],
    ['busiestsecond', 'Busiest second per device', 'أزدحم ثانية لكل جهاز', ['Host', 'Busiest second (s)', 'Packets then', 'Packets total'], 'The one second each device sent or received the most, with how many packets landed in it. A single crowded second is usually a transfer starting or a burst of retries.', 'الثانية الواحدة التي أرسل فيها كل جهاز أو استقبل أكثر عدد من الحزم. الثانية المزدحمة وحدها تعني عادة بدء نقل أو دفعة إعادة إرسال.', { 'Host': 'الجهاز', 'Busiest second (s)': 'أزدحم ثانية (ث)', 'Packets then': 'حزم فيها', 'Packets total': 'إجمالي الحزم', 'Capture length (s)': 'طول الالتقاط (ث)', 'Hosts seen': 'أجهزة ظهرت', 'No packets in this capture.': 'لا توجد حزم في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p43' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
