/* TabShark pack 29 (web): holes in the capture, encrypted versus plain traffic, services that appear in only one half. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var PLAIN = { 21: 1, 23: 1, 25: 1, 80: 1, 110: 1, 143: 1, 8080: 1 };
  function encClass(m) {
    if (/^(TLS|SSL|HTTPS)/i.test(m.proto || '')) return 'Encrypted';
    if (/^HTTP/i.test(m.proto || '') || m.method || m.status) return 'Plain';
    if (m.sni) return 'Encrypted';
    var a = m.sp || 0, b = m.dp || 0, lo = a && b ? Math.min(a, b) : (a || b);
    if (lo === 443) return 'Encrypted';
    if (PLAIN[lo]) return 'Plain';
    return 'Other';
  }
  var T = {};
  T.pcapgaps = function (P) {
    var ts = P.map(function (p) { return p.rel_t || 0; }).sort(function (a, b) { return a - b; });
    var rows = [], i;
    for (i = 1; i < ts.length; i++) { var g = ts[i] - ts[i - 1]; if (g >= 5) rows.push({ from: ts[i - 1], to: ts[i], len: g }); }
    rows.sort(function (a, b) { return b.len - a.len; });
    return { rows: rows.slice(0, 15).map(function (r) { return { c: [r.from.toFixed(1), r.to.toFixed(1), r.len.toFixed(1)] }; }), sum: [['Holes in the capture', rows.length]], emptyNote: 'No gap of five seconds or more between packets.' };
  };
  T.encryption = function (P) {
    var H = {}, order = [], totB = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc) return;
      var k = encClass(m), h = H[k];
      if (!h) { h = H[k] = { k: k, n: 0, b: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.b += p.origLen || 0; totB += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.b - a.b; });
    return { rows: rows.map(function (h) { return { c: [h.k, h.n, h.b, (totB ? Math.round(h.b / totB * 100) : 0) + '%'], idx: h.idx, no: h.no }; }), sum: [['Bytes counted', totB]], emptyNote: 'No IP traffic in this capture.' };
  };
  T.portshalf = function (P) {
    var first = null, last = null;
    P.forEach(function (p) { var rt = p.rel_t || 0; if (first === null || rt < first) first = rt; if (last === null || rt > last) last = rt; });
    if (first === null) first = 0; if (last === null) last = 0;
    var mid = first + (last - first) / 2, H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, a = m.sp || 0, b = m.dp || 0; if (!a || !b) return;
      var k = (m.l4 || '') + ' ' + Math.min(a, b), h = H[k];
      if (!h) { h = H[k] = { k: k, a: 0, b: 0, idx: i, no: p.no }; order.push(k); }
      if ((p.rel_t || 0) < mid) h.a++; else h.b++;
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.a === 0 || h.b === 0; });
    rows.sort(function (x, y) { return (y.a + y.b) - (x.a + x.b); });
    return { rows: rows.slice(0, 15).map(function (h) { return { c: [h.k, h.a, h.b], idx: h.idx, no: h.no }; }), sum: [['Ports in only one half', rows.length], ['Half at (s)', Math.round(mid)]], emptyNote: 'Every service port was used in both halves of the capture.' };
  };
  window.TabSharkPack29 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['pcapgaps', 'Holes in the capture', 'فراغات في الالتقاط', ['Gap starts (s)', 'Gap ends (s)', 'Length (s)'], 'Stretches with no packet at all. A hole can mean the recording paused, the link was down or the capture point saw nothing.', 'فترات بلا أي حزمة. الفراغ قد يعني توقف التسجيل أو انقطاع الوصلة أو أن نقطة الالتقاط لم ترَ شيئاً.', { 'Gap starts (s)': 'بداية الفراغ (ث)', 'Gap ends (s)': 'نهاية الفراغ (ث)', 'Length (s)': 'الطول (ث)', 'Holes in the capture': 'فراغات في الالتقاط', 'No gap of five seconds or more between packets.': 'لا يوجد فراغ خمس ثوانٍ أو أكثر بين الحزم.' }],
    ['encryption', 'Encrypted and plain traffic', 'حركة مشفرة وغير مشفرة', ['Class', 'Packets', 'Bytes', 'Share'], 'How much of the traffic was encrypted and how much went in the clear. Plain text on a network can be read by anyone on it.', 'كم من الحركة كان مشفراً وكم سار مكشوفاً. النص المكشوف على الشبكة يمكن لأي أحد فيها قراءته.', { 'Class': 'الفئة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Share': 'النسبة', 'Encrypted': 'مشفرة', 'Plain': 'مكشوفة', 'Other': 'أخرى', 'Bytes counted': 'بايتات محسوبة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }],
    ['portshalf', 'Ports used in only one half', 'منافذ ظهرت في نصف واحد فقط', ['Port', 'First half', 'Second half'], 'Service ports that appear in only the first or only the second half of the capture, so you can see what started or stopped.', 'منافذ خدمة تظهر في النصف الأول فقط أو الثاني فقط، لتعرف ما بدأ وما توقف.', { 'Port': 'المنفذ', 'First half': 'النصف الأول', 'Second half': 'النصف الثاني', 'Ports in only one half': 'منافذ في نصف واحد', 'Half at (s)': 'منتصف الالتقاط (ث)', 'Every service port was used in both halves of the capture.': 'كل منافذ الخدمات استُخدمت في نصفي الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p29' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
