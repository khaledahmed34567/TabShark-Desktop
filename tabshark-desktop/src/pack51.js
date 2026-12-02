/* TabShark pack 51 (web + desktop): the connections that were still open when the capture stopped.
   A TCP connection ends with a FIN from each side or a reset, so a conversation with neither was
   still open at the last packet: the capture stopped first, the connection is long-lived and idle,
   or one end vanished without saying goodbye. The packet list cannot show that, because the
   absence of a packet is exactly what there is to see. */
(function () {
  'use strict';
  var T = {};

  T.openconns = function (P) {
    var by = {}, order = [], total = 0, closed = 0, reset = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp;
      if (!t || !m.sp || !m.dp) return;
      var a = (m.ipSrc || '?') + ':' + m.sp, b = (m.ipDst || '?') + ':' + m.dp;
      var key = a < b ? a + '|' + b : b + '|' + a;
      var r = by[key];
      if (!r) { r = by[key] = { a: a, b: b, n: 0, fin: false, rst: false, syn: false, bytes: 0, idx: i, no: p.no }; order.push(key); total++; }
      r.n++;
      r.bytes += p.origLen || 0;
      var f = t.flags || 0;
      if (f & 0x01) r.fin = true;
      if (f & 0x04) r.rst = true;
      if (f & 0x02) r.syn = true;
      r.idx = i; r.no = p.no;
    });
    var all = order.map(function (k) { return by[k]; });
    all.forEach(function (r) { if (r.rst) reset++; else if (r.fin) closed++; });
    var rows = all.filter(function (r) { return !r.fin && !r.rst; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      sum: [['TCP connections', total], ['Closed with FIN', closed], ['Reset', reset],
        ['Still open at the end', rows.length],
        ['Share still open', total ? Math.round(rows.length / total * 100) + '%' : '0%']],
      rows: rows.map(function (r) {
        return { c: [r.a, r.b, r.n, r.bytes, r.syn ? 'Yes' : 'No'], idx: r.idx, no: r.no };
      }),
      emptyNote: 'Every TCP connection in this capture ended with a FIN or a reset. Nothing here was still open when the capture stopped.'
    };
  };

  window.TabSharkPack51 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'openconns',
    n: 'Connections still open at the end',
    ar: 'اتصالات ما زالت مفتوحة عند النهاية',
    cols: ['End', 'Other end', 'Packets', 'Bytes', 'Handshake seen'],
    desc: 'A TCP connection ends with a FIN from each side or a reset, so a conversation with neither was still open at the last packet: the capture stopped first, the connection is long-lived and idle, or one end vanished without saying goodbye. The packet list cannot show that, because the absence of a packet is exactly what there is to see.',
    descAr: 'ينتهي اتصال TCP بعلامة FIN من كل طرف أو بإعادة ضبط، فالمناقشة التي لا تحمل أياً منهما كانت ما زالت مفتوحة عند آخر حزمة: الالتقاط توقف أولاً، أو الاتصال طويل الأمد وخامل، أو اختفى أحد الطرفين دون وداع. قائمة الحزم لا تُظهر ذلك، لأن غياب الحزمة هو بالضبط ما يجب رؤيته.',
    tr: {
      'End': 'الطرف', 'Other end': 'الطرف الآخر', 'Packets': 'الحزم', 'Bytes': 'البايتات',
      'Handshake seen': 'ظهر التصافح', 'TCP connections': 'اتصالات TCP',
      'Closed with FIN': 'أُغلق بـ FIN', 'Reset': 'أُعيد ضبطه',
      'Still open at the end': 'ما زال مفتوحًا', 'Share still open': 'نسبة المفتوح', 'Yes': 'نعم', 'No': 'لا'
    },
    fn: T.openconns
  });
})();
