/* TabShark pack 30 (web): how often each server was polled, error packets per host, retransmissions per host pair. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.polling = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.method) return;
      /* A retransmission repeats a request milliseconds after the first copy. Counted here it becomes the
         fastest gap on the server, which reads as a poll or a retry loop that never happened. */
      if (m.retrans) return;
      var k = String(m.host ? String(m.host).replace(/:\d+$/, '') : (m.ipDst || 'unknown')).toLowerCase(), h = H[k];
      if (!h) { h = H[k] = { k: k, ts: [], idx: i, no: p.no }; order.push(k); }
      h.ts.push(p.rel_t || 0);
    });
    var rows = [];
    order.forEach(function (k) {
      var h = H[k], i; if (h.ts.length < 3) return;
      h.ts.sort(function (a, b) { return a - b; });
      var g = []; for (i = 1; i < h.ts.length; i++) g.push(h.ts[i] - h.ts[i - 1]);
      var sum = g.reduce(function (a, b) { return a + b; }, 0), min = Math.min.apply(null, g);
      rows.push({ k: h.k, n: h.ts.length, avg: sum / g.length, min: min, idx: h.idx, no: h.no });
    });
    rows.sort(function (a, b) { return a.avg - b.avg; });
    return { rows: rows.slice(0, 15).map(function (r) { return { c: [r.k, r.n, r.avg.toFixed(1), r.min.toFixed(1)], idx: r.idx, no: r.no }; }), sum: [['Servers polled', rows.length]], emptyNote: 'No server was asked three times or more.' };
  };
  T.errorhosts = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc) return;
      var h = H[m.ipSrc]; if (!h) { h = H[m.ipSrc] = { ip: m.ipSrc, n: 0, e: 0, idx: i, no: p.no }; order.push(m.ipSrc); }
      h.n++; if (m.errKind) { h.e++; total++; if (h.e === 1) { h.idx = i; h.no = p.no; } }
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.e > 0; })
      .sort(function (a, b) { return b.e - a.e; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.ip, h.e, h.n, Math.round(h.e / h.n * 100) + '%'], idx: h.idx, no: h.no }; }), sum: [['Error packets', total]], emptyNote: 'No packet was flagged with an error.' };
  };
  T.retranspairs = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst) return;
      var a = m.ipSrc < m.ipDst ? m.ipSrc : m.ipDst, b = m.ipSrc < m.ipDst ? m.ipDst : m.ipSrc, k = a + ' <-> ' + b, h = H[k];
      if (!h) { h = H[k] = { k: k, n: 0, rt: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; if (m.retrans) { h.rt++; if (h.rt === 1) { h.idx = i; h.no = p.no; } }
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.rt > 0; })
      .sort(function (a, b) { return b.rt - a.rt || b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.k, h.rt, h.n, Math.round(h.rt / h.n * 100) + '%'], idx: h.idx, no: h.no }; }), sum: [['Pairs with retransmissions', rows.length]], emptyNote: 'Nothing was retransmitted in this capture.' };
  };
  window.TabSharkPack30 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['polling', 'How often each server was polled', 'كم مرة يُسأل كل خادم', ['Server', 'Requests', 'Average gap (s)', 'Fastest gap (s)'], 'HTTP requests to the same server, with the average gap between them. A steady short gap is a device polling on a timer.', 'طلبات HTTP إلى نفس الخادم، مع متوسط الفاصل بينها. الفاصل القصير الثابت يعني جهازاً يسأل في مواعيد منتظمة.', { 'Server': 'الخادم', 'Requests': 'الطلبات', 'Average gap (s)': 'متوسط الفاصل (ث)', 'Fastest gap (s)': 'أقصر فاصل (ث)', 'Servers polled': 'خوادم تُسأل', 'No server was asked three times or more.': 'لم يُسأل أي خادم ثلاث مرات أو أكثر.' }],
    ['errorhosts', 'Error packets per host', 'الحزم المعطوبة لكل جهاز', ['Host', 'Errors', 'Packets sent', 'Rate'], 'Which device sent the packets that were flagged as broken, and what share of its traffic that was. A bad cable or driver shows up here.', 'أي جهاز أرسل الحزم المعلَّمة كمعطوبة، ونسبة ذلك من حركته. الكابل أو التعريف السيئ يظهر هنا.', { 'Host': 'الجهاز', 'Errors': 'الأخطاء', 'Packets sent': 'حزم مرسلة', 'Rate': 'النسبة', 'Error packets': 'حزم معطوبة', 'No packet was flagged with an error.': 'لم تُعلَّم أي حزمة بخطأ.' }],
    ['retranspairs', 'Retransmissions per host pair', 'إعادة الإرسال لكل زوج أجهزة', ['Pair', 'Retransmitted', 'Packets', 'Rate'], 'Which pair of hosts had the most packets sent twice, and what share of their traffic that was. It points at the link between those two.', 'أي زوج أجهزة أُعيد إرسال حزمه أكثر، ونسبة ذلك من حركته. يشير إلى الوصلة بينهما.', { 'Pair': 'الزوج', 'Retransmitted': 'أُعيد إرسالها', 'Packets': 'الحزم', 'Rate': 'النسبة', 'Pairs with retransmissions': 'أزواج بها إعادة إرسال', 'Nothing was retransmitted in this capture.': 'لم يُعد إرسال أي حزمة في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p30' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
