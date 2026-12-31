/* TabShark TCP health (web + desktop): handshake round-trip time and outcome for every TCP connection. */
(function () {
  'use strict';
  function analyze(P) {
    var C = {}, order = [];
    P.forEach(function (p, idx) {
      var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var f = tc.flags || 0, a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, key = a < b ? a + '|' + b : b + '|' + a, c = C[key];
      if (!c) { c = C[key] = { key: key, client: null, server: null, synT: null, synAckT: null, ackT: null, rtt: null, first: p.no, firstIdx: idx, packets: 0, bytes: 0, retrans: 0, rst: false, fin: false, refused: false }; order.push(key); }
      c.packets++; c.bytes += p.origLen || 0; if (m.retrans) c.retrans++; if (f & 4) c.rst = true; if (f & 1) c.fin = true;
      if ((f & 2) && !(f & 16) && c.synT === null) { c.synT = p.rel_t; c.client = a; c.server = b; }
      else if ((f & 2) && (f & 16) && c.synAckT === null && c.synT !== null) c.synAckT = p.rel_t;
      else if ((f & 4) && c.synT !== null && c.synAckT === null && a === c.server) c.refused = true;
      else if ((f & 16) && !(f & 2) && c.synAckT !== null && c.ackT === null && a === c.client) c.ackT = p.rel_t;
    });
    var rows = order.map(function (k) {
      var c = C[k]; c.rtt = c.synT !== null && c.synAckT !== null ? (c.synAckT - c.synT) * 1000 : null;
      c.status = c.synT === null ? 'Started before capture' : c.refused ? 'Refused' : c.synAckT === null ? 'No reply to SYN' : c.ackT === null ? 'Handshake not completed' : (c.rst ? 'Reset' : (c.fin ? 'Closed normally' : 'Open at end')); return c; });
    var r = rows.filter(function (x) { return x.rtt !== null; }).map(function (x) { return x.rtt; }).sort(function (x, y) { return x - y; });
    return { rows: rows, avg: r.length ? r.reduce(function (x, y) { return x + y; }, 0) / r.length : 0, min: r.length ? r[0] : 0, max: r.length ? r[r.length - 1] : 0, measured: r.length, failed: rows.filter(function (x) { return x.status === 'Refused' || x.status === 'No reply to SYN' || x.status === 'Handshake not completed' || x.status === 'Reset'; }).length };
  }
  window.TabSharkTcpHealth = { analyze: analyze };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'TCP health': 'صحة اتصالات TCP', 'Connections': 'الاتصالات', 'Handshake RTT': 'زمن التصافح', 'Average': 'المتوسط', 'Fastest': 'الأسرع', 'Slowest': 'الأبطأ', 'Failed or reset': 'فاشل أو أُعيد ضبطه', 'Client': 'العميل', 'Server': 'الخادم', 'Status': 'الحالة', 'Started before capture': 'بدأ قبل الالتقاط', 'No reply to SYN': 'لا رد على SYN', 'Refused': 'مرفوض', 'Handshake not completed': 'التصافح لم يكتمل', 'Reset': 'أُعيد ضبطه', 'Closed normally': 'أُغلق بشكل طبيعي', 'Open at end': 'مفتوح عند النهاية', 'No TCP connections in this capture.': 'لا توجد اتصالات TCP في هذا الالتقاط.', 'Go to first packet': 'اذهب لأول حزمة' });
  TB.register({ id: 'tcphealth', g: 'h', n: 'TCP health', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = analyze(P); if (!a.rows.length) return '<p>' + esc(t('No TCP connections in this capture.')) + '</p>';
    return '<p>' + esc(t('Connections')) + ': <b data-xth="n">' + a.rows.length + '</b> &middot; ' + esc(t('Failed or reset')) + ': <b data-xth="f">' + a.failed + '</b></p><p dir="ltr">' + esc(t('Handshake RTT')) + ' &middot; ' + esc(t('Average')) + ': <b>' + a.avg.toFixed(1) + ' ms</b> &middot; ' + esc(t('Fastest')) + ': <b>' + a.min.toFixed(1) + ' ms</b> &middot; ' + esc(t('Slowest')) + ': <b>' + a.max.toFixed(1) + ' ms</b></p>' +
      '<table class="xtable"><thead><tr><th>' + esc(t('Client')) + '</th><th>' + esc(t('Server')) + '</th><th class="num">RTT (ms)</th><th>' + esc(t('Status')) + '</th><th></th></tr></thead><tbody>' + a.rows.map(function (r) {
        return '<tr><td dir="ltr">' + esc(r.client || '') + '</td><td dir="ltr">' + esc(r.server || r.key) + '</td><td class="num">' + (r.rtt === null ? '' : r.rtt.toFixed(1)) + '</td><td>' + esc(t(r.status)) + (r.retrans ? ' (' + r.retrans + ' retr.)' : '') + '</td><td><button class="btn ghost sm" type="button" data-xth-go="' + r.firstIdx + '">' + esc(t('Go to first packet')) + ' #' + r.first + '</button></td></tr>'; }).join('') + '</tbody></table>';
  } });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-xth-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xth-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
})();
