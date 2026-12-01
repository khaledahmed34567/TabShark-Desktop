/* TabShark pack 30 (web + desktop): how long senders waited before repeating TCP data. */
(function () {
  'use strict';
  var T = {};

  /* TCP retransmits when it thinks data was lost. The wait before the repeat says what happened:
     a long wait is a lost segment or a path that dropped it, and a very short one is usually a
     spurious retransmission caused by an acknowledgement that arrived late. This table groups
     those waits by direction so a stalled stream stands out from a noisy one. */
  T.retx = function (P) {
    var rows = {}, order = [], total = 0, noDelay = 0, slowest = 0;
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.retrans) return;
      total++;
      var d = (m.ipSrc || '?') + ':' + (m.sp === undefined ? '?' : m.sp) + ' > ' + (m.ipDst || '?') + ':' + (m.dp === undefined ? '?' : m.dp);
      var r = rows[d];
      if (!r) { r = rows[d] = { c: [d, 0, 0, 0, 0], idx: P.indexOf(p), no: p.no, sum: 0, n: 0 }; order.push(d); }
      r.c[1]++;
      if (m.retransDelay === undefined || m.retransDelay === null) { noDelay++; return; }
      var v = m.retransDelay;
      if (!r.n) { r.c[2] = v; r.c[3] = v; } else { if (v < r.c[2]) r.c[2] = v; if (v > r.c[3]) r.c[3] = v; }
      r.n++; r.sum += v;
      if (v > slowest) slowest = v;
    });
    order.forEach(function (k) {
      var r = rows[k];
      r.c[4] = r.n ? r.sum / r.n : 0;
      r.c[2] = r.n ? r.c[2] : '';
      r.c[3] = r.n ? r.c[3] : '';
    });
    var ms = function (v) { return typeof v === 'number' ? Math.round(v * 1000) : v; };
    return {
      /* names and numbers only: the same table reads correctly in Arabic */
      rows: order.map(function (k) {
        var r = rows[k];
        return { c: [r.c[0], r.c[1], ms(r.c[2]), ms(r.c[3]), ms(r.c[4])], idx: r.idx, no: r.no, tr: [0] };
      }),
      sum: [['Retransmissions', total], ['Directions affected', order.length],
        ['Slowest wait', Math.round(slowest * 1000) + ' ms'], ['No earlier copy to compare', noDelay]],
      emptyNote: 'No TCP retransmissions in this capture. A retransmission appears when a sender repeats data it thinks was lost, so a clean capture has none.'
    };
  };

  window.TabSharkPack30 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['retx', 'Retransmission timing', 'توقيت إعادة الإرسال',
      ['Direction', 'Retransmissions', 'Fastest ms', 'Slowest ms', 'Average ms'],
      'TCP repeats data when it believes the data was lost. How long the sender waited before repeating it says what went wrong: a long wait is a segment that really was dropped, while a very short one is usually a spurious retransmission caused by an acknowledgement that arrived late. This table groups the waits by direction, in milliseconds, so a stalled stream stands out from a merely busy one.',
      'TCP يعيد إرسال البيانات عندما يعتقد أنها فُقدت. المدة التي انتظرها المرسل قبل الإعادة تقول ما الذي حدث: الانتظار الطويل يعني مقطعًا فُقد فعلًا، والانتظار القصير جدًا يعني عادة إعادة إرسال غير ضرورية بسبب إقرار وصل متأخرًا. هذا الجدول يجمع المدد حسب الاتجاه بالمللي ثانية، فيظهر الاتجاه المتعطل بوضوح مقابل اتجاه مزدحم فقط.',
      { 'Direction': 'الاتجاه', 'Retransmissions': 'عمليات إعادة الإرسال', 'Fastest ms': 'الأسرع (مللي ثانية)', 'Slowest ms': 'الأبطأ (مللي ثانية)', 'Average ms': 'المتوسط (مللي ثانية)',
        'Directions affected': 'اتجاهات متأثرة', 'Slowest wait': 'أطول انتظار', 'No earlier copy to compare': 'بلا نسخة سابقة للمقارنة',
        'No TCP retransmissions in this capture. A retransmission appears when a sender repeats data it thinks was lost, so a clean capture has none.': 'لا توجد عمليات إعادة إرسال TCP في هذا الالتقاط. إعادة الإرسال تظهر عندما يعيد المرسل بيانات يعتقد أنها فُقدت، لذلك الالتقاط النظيف لا يحتوي عليها.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p30' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
