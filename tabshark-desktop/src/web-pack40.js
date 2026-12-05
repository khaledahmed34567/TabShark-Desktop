/* TabShark pack 40 (web): DNS answer times, slowest service replies, DNS queries that never got an answer. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function qname(m) { return m.dnsNames && m.dnsNames.length ? String(m.dnsNames[0]).toLowerCase().replace(/\.$/, '') : ''; }
  var T = {};
  T.dnslatency = function (P) {
    var H = {}, open = {}, order = [], asked = 0, answered = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || !m.ipSrc || !m.ipDst) return;
      var n = qname(m); if (!n) return;
      var k = (m.dns.qr ? m.ipDst + '|' + m.ipSrc : m.ipSrc + '|' + m.ipDst) + '|' + n;
      if (!m.dns.qr) { (open[k] || (open[k] = [])).push(p.rel_t || 0); asked++; return; }
      var q = open[k]; if (!q || !q.length) return;
      var t0 = q.shift(), ms = ((p.rel_t || 0) - t0) * 1000; answered++;
      var h = H[n];
      if (!h) { h = H[n] = { n: n, c: 0, sum: 0, max: 0, idx: i, no: p.no }; order.push(n); }
      h.c++; h.sum += ms; if (ms > h.max) { h.max = ms; h.idx = i; h.no = p.no; }
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.max - a.max; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.c, Math.round(h.sum / h.c), Math.round(h.max)], idx: h.idx, no: h.no }; }), sum: [['Names measured', order.length], ['Queries with no answer', asked - answered]], emptyNote: 'No DNS question and answer pairs in this capture.' };
  };
  T.dnsunanswered = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || !m.ipSrc || !m.ipDst) return;
      var n = qname(m); if (!n) return;
      var k = (m.dns.qr ? m.ipDst + '|' + m.ipSrc : m.ipSrc + '|' + m.ipDst) + '|' + n;
      var h = H[k];
      if (!m.dns.qr) {
        if (!h) { h = H[k] = { n: n, s: m.ipDst, c: m.ipSrc, tries: 0, got: 0, idx: i, no: p.no }; order.push(k); }
        h.tries++;
        return;
      }
      if (h && h.got < h.tries) h.got++;
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.tries > h.got; }).sort(function (a, b) { return (b.tries - b.got) - (a.tries - a.got); }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.s, h.c, h.tries - h.got], idx: h.idx, no: h.no }; }), sum: [['Names with no answer', rows.length]], emptyNote: 'Every DNS question in this capture got an answer.' };
  };
  T.slowservices = function (P) {
    var open = {}, H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp, f = tc ? (tc.flags || 0) : 0;
      if (tc && m.ipSrc && m.ipDst && (f & 2) && !(f & 16) && m.dp) {
        var k = m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp;
        if (!open[k]) open[k] = { t: p.rel_t || 0, port: m.dp, dst: m.ipDst, dp: m.dp, src: m.ipSrc, sp: m.sp, idx: i, no: p.no };
        return;
      }
      if (!m.ipSrc || !m.ipDst || !m.sp || !m.dp) return;
      var rk = m.ipDst + ':' + m.dp + '>' + m.ipSrc + ':' + m.sp, back = open[rk];
      if (!back) return;
      var ms = ((p.rel_t || 0) - back.t) * 1000; delete open[rk];
      var h = H[back.port];
      if (!h) { h = H[back.port] = { p: back.port, c: 0, sum: 0, max: 0, idx: back.idx, no: back.no }; order.push(back.port); }
      h.c++; h.sum += ms; if (ms > h.max) { h.max = ms; h.idx = back.idx; h.no = back.no; }
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return (b.sum / b.c) - (a.sum / a.c); }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.p, h.c, Math.round(h.sum / h.c), Math.round(h.max)], idx: h.idx, no: h.no }; }), sum: [['Service ports measured', order.length], ['Connections with no reply', keys(open).length]], emptyNote: 'No answered TCP connections in this capture.' };
  };
  window.TabSharkPack40 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['dnslatency', 'How long DNS answers take', 'كم تستغرق إجابات DNS', ['Name', 'Answers', 'Average (ms)', 'Slowest (ms)'], 'The time between each DNS question and its answer, per name. Slow DNS makes every site feel slow even when the connection is fine.', 'الوقت بين كل سؤال DNS وإجابته، لكل اسم. بطء DNS يجعل كل موقع يبدو بطيئاً حتى لو كان الاتصال جيداً.', { 'Name': 'الاسم', 'Answers': 'الإجابات', 'Average (ms)': 'المتوسط (م.ث)', 'Slowest (ms)': 'الأبطأ (م.ث)', 'Names measured': 'أسماء مقيسة', 'Queries with no answer': 'أسئلة بلا إجابة', 'No DNS question and answer pairs in this capture.': 'لا توجد أزواج سؤال وإجابة DNS في هذا الالتقاط.' }],
    ['slowservices', 'Slowest services to answer', 'أبطأ الخدمات في الرد', ['Service port', 'Connections', 'Average reply (ms)', 'Slowest (ms)'], 'For each service port, how long the first reply took after the connection request. This is the "which service feels slow" table.', 'لكل منفذ خدمة، كم استغرق أول رد بعد طلب الاتصال. هذا جدول "أي خدمة تبدو بطيئة".', { 'Service port': 'منفذ الخدمة', 'Connections': 'الاتصالات', 'Average reply (ms)': 'متوسط الرد (م.ث)', 'Slowest (ms)': 'الأبطأ (م.ث)', 'Service ports measured': 'منافذ خدمات مقيسة', 'Connections with no reply': 'اتصالات بلا رد', 'No answered TCP connections in this capture.': 'لا توجد اتصالات TCP تم الرد عليها في هذا الالتقاط.' }],
    ['dnsunanswered', 'DNS questions with no answer', 'أسئلة DNS بلا إجابة', ['Name', 'Server asked', 'Device', 'Tries'], 'Queries that went out and never got an answer at all. Not the same as a lookup that failed with "no such name": here nothing came back.', 'أسئلة خرجت ولم تصلها أي إجابة. ليست مثل بحث فشل بـ"الاسم غير موجود": هنا لم يرجع شيء أبداً.', { 'Name': 'الاسم', 'Server asked': 'الخادم المسؤول', 'Device': 'الجهاز', 'Tries': 'المحاولات', 'Names with no answer': 'أسماء بلا إجابة', 'Every DNS question in this capture got an answer.': 'كل سؤال DNS في هذا الالتقاط وصلته إجابة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p40' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
