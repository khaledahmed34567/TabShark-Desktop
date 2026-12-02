/* TabShark pack 55 (web + desktop): where the time went before the first byte arrived.
   A slow page is three waits in a row - the TCP handshake, the TLS handshake and the server thinking
   before it answers - and each one has its own tool, so nobody sees them together. This table
   measures all three on the same connection and puts them in one row, so the wait that actually
   costs the time is visible instead of being argued about. */
(function () {
  'use strict';
  var T = {};

  function ms(a, b) { return Math.round((b - a) * 1000 * 10) / 10; }

  T.phases = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp;
      if (!t || !m.sp || !m.dp) return;
      var a = (m.ipSrc || '?') + ':' + m.sp, b = (m.ipDst || '?') + ':' + m.dp;
      var key = a < b ? a + '|' + b : b + '|' + a;
      var r = by[key];
      if (!r) { r = by[key] = { key: key, srv: '', client: '', syn: null, conn: null, hello: null, tls: null, req: null, resp: null, idx: i, no: p.no }; order.push(key); }
      var f = t.flags || 0, from = m.ipSrc + ':' + m.sp;
      /* the side that sent the first SYN is the client, whichever way the two endpoints sort */
      if ((f & 2) && !(f & 16)) {
        if (r.syn === null) { r.syn = p.rel_t; r.client = from; r.srv = m.ipDst + ':' + m.dp; r.idx = i; r.no = p.no; }
        return;
      }
      if ((f & 18) === 18 && r.syn !== null && r.conn === null && from === r.srv) {
        r.conn = ms(r.syn, p.rel_t);
        return;
      }
      var info = m.info || '';
      if (/Client Hello/i.test(info) && r.hello === null) { r.hello = p.rel_t; return; }
      if (/Server Hello/i.test(info) && r.hello !== null && r.tls === null) { r.tls = ms(r.hello, p.rel_t); return; }
      if (!(t.len || 0)) return;
      if (from === r.client) { r.req = p.rel_t; return; }
      if (from === r.srv && r.req !== null && r.resp === null) { r.resp = ms(r.req, p.rel_t); r.idx = i; r.no = p.no; }
    });
    var rows = order.map(function (k) { return by[k]; }).filter(function (r) { return r.srv && (r.conn !== null || r.tls !== null || r.resp !== null); });
    rows.sort(function (x, y) { return ((y.conn || 0) + (y.tls || 0) + (y.resp || 0)) - ((x.conn || 0) + (x.tls || 0) + (x.resp || 0)); });
    function avg(f) { var s = 0, n = 0; rows.forEach(function (r) { if (r[f] !== null) { s += r[f]; n++; } }); return n ? Math.round(s / n * 10) / 10 : '-'; }
    return {
      sum: [['Connections measured', rows.length], ['Average handshake (ms)', avg('conn')],
        ['Average TLS (ms)', avg('tls')], ['Average wait for the answer (ms)', avg('resp')]],
      rows: rows.map(function (r) {
        return { c: [r.srv, r.conn === null ? '-' : r.conn, r.tls === null ? '-' : r.tls, r.resp === null ? '-' : r.resp], idx: r.idx, no: r.no };
      }),
      emptyNote: 'No TCP connection in this capture completed a handshake, a TLS handshake or an answer, so there is no wait to measure.'
    };
  };

  window.TabSharkPack55 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'phases',
    n: 'Where the time went before the first byte',
    ar: 'أين ذهب الوقت قبل وصول أول بايت',
    cols: ['Server', 'Handshake (ms)', 'TLS (ms)', 'Wait for answer (ms)'],
    desc: 'A slow page is three waits in a row - the TCP handshake, the TLS handshake and the server thinking before it answers - and each has its own tool, so nobody sees them side by side. This table measures all three on the same connection and puts them in one row, slowest total first, so the wait that actually costs the time is visible instead of being argued about.',
    descAr: 'الصفحة البطيئة ثلاثة انتظارات متتالية: مصافحة TCP، ومصافحة TLS، وتفكير الخادم قبل أن يجيب، ولكل واحد أداة مستقلة فلا يراها أحد جنبًا إلى جنب. يقيس هذا الجدول الثلاثة على الاتصال نفسه ويضعها في سطر واحد، الأبطأ مجموعًا أولاً، فيظهر الانتظار الذي يستهلك الوقت فعلاً بدل الجدال حوله.',
    tr: {
      'Server': 'الخادم', 'Handshake (ms)': 'المصافحة (م.ث)', 'TLS (ms)': 'TLS (م.ث)', 'Wait for answer (ms)': 'انتظار الإجابة (م.ث)',
      'Connections measured': 'اتصالات مقاسة', 'Average handshake (ms)': 'متوسط المصافحة (م.ث)',
      'Average TLS (ms)': 'متوسط TLS (م.ث)', 'Average wait for the answer (ms)': 'متوسط انتظار الإجابة (م.ث)'
    },
    fn: T.phases
  });
})();
