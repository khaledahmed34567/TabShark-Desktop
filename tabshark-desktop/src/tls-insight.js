/* TabShark TLS insight (web + desktop): one row per TLS connection: server name, version, handshake steps, outcome. */
(function () {
  'use strict';
  function analyze(P) {
    var conns = {}, order = [];
    P.forEach(function (p, idx) {
      var m = p.m || {}; if (!/^(TLS|SSL)/i.test(m.proto || '') || !m.ipSrc) return;
      var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, key = a < b ? a + '|' + b : b + '|' + a, c = conns[key];
      if (!c) { c = conns[key] = { key: key, client: null, server: null, sni: '', version: '', steps: [], alert: false, appData: 0, appBytes: 0, first: p.no, firstIdx: idx, packets: 0, retrans: 0 }; order.push(key); }
      c.packets++; if (m.retrans) { c.retrans++; return; }
      var info = String(m.info || ''), isCH = /Client Hello/.test(info);
      if (isCH && !c.client) { c.client = m.ipSrc + ':' + m.sp; c.server = m.ipDst + ':' + m.dp; }
      if (m.sni && !c.sni) c.sni = m.sni;
      if (m.proto && m.proto !== 'TLS') c.version = m.proto;
      ['Client Hello', 'Server Hello', 'Certificate', 'Server Key Exchange', 'Encrypted Extensions', 'New Session Ticket', 'Change Cipher Spec'].forEach(function (s) { if (info.indexOf(s) >= 0 && c.steps.indexOf(s) < 0) c.steps.push(s); });
      if (/Application Data/.test(info)) { c.appData++; c.appBytes += (p.origLen || 0); }
      if (m.errKind === 'TLS Alert') c.alert = true;
    });
    var rows = order.map(function (k) {
      var c = conns[k]; c.status = c.alert ? 'Alert' : (c.appData ? 'Encrypted data flowing' : (c.steps.indexOf('Server Hello') >= 0 ? 'Handshake started' : (c.steps.indexOf('Client Hello') >= 0 ? 'No server reply' : 'Mid-stream'))); return c; });
    var ver = {}; rows.forEach(function (r) { var v = r.version || 'unknown'; ver[v] = (ver[v] || 0) + 1; });
    return { rows: rows, versions: ver, alerts: rows.filter(function (r) { return r.alert; }).length, noReply: rows.filter(function (r) { return r.status === 'No server reply'; }).length, old: rows.filter(function (r) { return /^(TLSv1\.0|TLSv1\.1|SSL)/i.test(r.version); }).length };
  }
  window.TabSharkTlsInsight = { analyze: analyze };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'TLS insight': 'تحليل TLS', 'Connections': 'الاتصالات', 'Alerts': 'تنبيهات', 'No server reply': 'بلا رد من الخادم', 'Outdated versions': 'إصدارات قديمة', 'Server name': 'اسم الخادم', 'Version': 'الإصدار', 'Steps seen': 'الخطوات', 'Status': 'الحالة', 'Alert': 'تنبيه', 'Encrypted data flowing': 'البيانات المشفرة تعمل', 'Handshake started': 'بدأ التصافح', 'Mid-stream': 'منتصف الجلسة', 'No TLS traffic in this capture.': 'لا توجد حركة TLS في هذا الالتقاط.', 'Go to first packet': 'اذهب لأول حزمة', 'Client Hello': 'Client Hello', 'Packets': 'الحزم' });
  TB.register({ id: 'tlsinsight', g: 'h', n: 'TLS insight', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = analyze(P); if (!a.rows.length) return '<p>' + esc(t('No TLS traffic in this capture.')) + '</p>';
    return '<p>' + esc(t('Connections')) + ': <b data-xti="c">' + a.rows.length + '</b> &middot; ' + esc(t('Alerts')) + ': <b data-xti="a">' + a.alerts + '</b> &middot; ' + esc(t('No server reply')) + ': <b>' + a.noReply + '</b> &middot; ' + esc(t('Outdated versions')) + ': <b>' + a.old + '</b></p><table class="xtable"><thead><tr><th>' + esc(t('Server name')) + '</th><th>' + esc(t('Version')) + '</th><th>' + esc(t('Steps seen')) + '</th><th>' + esc(t('Status')) + '</th><th></th></tr></thead><tbody>' + a.rows.map(function (r) {
      return '<tr><td dir="ltr">' + esc(r.sni || (r.server || r.key)) + '</td><td dir="ltr">' + esc(r.version || '') + '</td><td dir="ltr">' + esc(r.steps.join(', ')) + '</td><td>' + esc(t(r.status)) + (r.retrans ? ' (' + r.retrans + ' retr.)' : '') + '</td><td><button class="btn ghost sm" type="button" data-xti-go="' + r.firstIdx + '">' + esc(t('Go to first packet')) + ' #' + r.first + '</button></td></tr>'; }).join('') + '</tbody></table>';
  } });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-xti-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xti-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
})();
