/* TabShark pack 66 (web + desktop): servers that made you wait.
   "Why is this slow?" is usually a question about one far end, not about the capture. This measures,
   for every server the capture talks to, how long each of its connections took to get its first
   packet back, adds those waits up and ranks the servers by the wall-clock time they cost. The
   worst single connection is shown next to the total so one bad connection is not hidden by many
   fast ones. Read-only. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function fill(tpl, vals) { var x = tr(tpl); Object.keys(vals || {}).forEach(function (k) { x = x.split('{' + k + '}').join(FSI + vals[k] + PDI); }); return x; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function isAR() { return String(document.documentElement.lang || '').slice(0, 2) === 'ar'; }
  function cntLine(n, en1, enN, ar1, arFew, arMany) {
    if (isAR()) return fill(n === 1 ? ar1 : (n <= 10 ? arFew : arMany), { n: n });
    return fill(n === 1 ? en1 : enN, { n: n });
  }
  function ts(p) { var t = p.rel_t != null ? p.rel_t : (p.ts != null ? p.ts : (p.time != null ? p.time : 0)); return Number(t) || 0; }
  function r3(x) { return Math.round(x * 1000) / 1000; }

  /* per server: how many connections answered, how long the first reply took, summed and worst */
  T.waits = function (packets, dissect) {
    var convs = {}, order = [], i, p, m;
    for (i = 0; i < packets.length; i++) {
      p = packets[i]; m = dissect(p, false).m;
      if (!m || !m.ipSrc || !m.ipDst) continue;
      /* accept the connection by the transport underneath: the app labels a TCP connection that
         carries an HTTP request as "HTTP" and a TLS one as "TLS", and those are the conversations
         people actually open a web capture to look at */
      var l4 = String(m.l4 || '').toLowerCase();
      var isTcp = l4 ? (l4 === 'tcp') : (!!m.tcp || String(m.proto || '').toUpperCase() === 'TCP');
      if (!isTcp) continue;
      var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp;
      var fwd = a <= b, key = fwd ? a + '|' + b : b + '|' + a;
      if (!convs[key]) {
        /* the server is the side on the lower port; when both are high ports, the side the client
           sent to first is the server */
        var srvFirst = Number(m.sp) <= Number(m.dp);
        convs[key] = { key: key, server: srvFirst ? m.ipSrc : m.ipDst, srvPort: srvFirst ? m.sp : m.dp,
                       client: srvFirst ? m.ipDst : m.ipSrc, t0: null, t1: 0, got: false };
        order.push(key);
      }
      var c = convs[key], t = ts(p);
      if (c.t0 === null || (t && t < c.t0)) c.t0 = t;
      if (!c.got && m.ipSrc === c.server && String(m.sp) === String(c.srvPort)) { c.got = true; c.t1 = t; }
    }
    var hosts = {}, list = [];
    order.forEach(function (k) {
      var c = convs[k];
      if (!c.got || !(c.t1 >= c.t0)) return;
      var w = c.t1 - c.t0;
      var h = hosts[c.server] || (hosts[c.server] = { server: c.server, conns: 0, total: 0, worst: 0, worstPort: '' });
      h.conns++; h.total += w;
      if (w > h.worst) { h.worst = w; h.worstPort = c.srvPort; }
    });
    Object.keys(hosts).forEach(function (k) { list.push(hosts[k]); });
    list.sort(function (x, y) { return (y.total - x.total) || (y.worst - x.worst); });
    return list;
  };

  T.render = function () {
    var st = App.state || {}, packs = st.packets || [];
    if (!packs.length) return '<p class="note">' + esc(tr('Open a capture first.')) + '</p>';
    var rows = T.waits(packs, App.dissect);
    if (!rows.length) return '<p class="note">' + esc(tr('No answered TCP connection in this capture, so there is no wait to measure.')) + '</p>';
    var h = '<p class="note">' + esc(tr('Time from the first packet of a connection to the first packet that came back, added up per server. This is wall-clock time the user spent waiting on that far end.')) + '</p>';
    h += '<table class="xtable"><tr><th>' + esc(tr('Server')) + '</th><th>' + esc(tr('Connections')) + '</th><th>' + esc(tr('Total wait')) + '</th><th>' + esc(tr('Worst one')) + '</th><th></th></tr>';
    rows.slice(0, 25).forEach(function (r) {
      h += '<tr><td class="mono">' + FSI + esc(r.server) + PDI + '</td><td>' + FSI + r.conns + PDI + '</td><td>' + FSI + r3(r.total) + ' s' + PDI + '</td><td>' + FSI + r3(r.worst) + ' s' + PDI + '</td>' +
           '<td><button class="btn ghost sm" type="button" data-hw="' + esc(r.server) + '">' + esc(tr('Show only this')) + '</button></td></tr>';
    });
    h += '</table>';
    var top = rows[0];
    h += '<p><b>' + esc(top.conns === 1
      ? fill(isAR() ? 'أبطأ طرف هو {host}، واتصال واحد بتكلفة {sec} ثانية إجمالاً.' : 'The slowest far end is {host}, one connection costing {sec} s in total.', { host: top.server, sec: r3(top.total) })
      : fill('The slowest far end is {host}, {n} connections costing {sec} s in total.', { host: top.server, n: top.conns, sec: r3(top.total) })) + '</b></p>';
    if (rows.length > 25) h += '<p class="note">' + esc(fill('Showing the {n} slowest of {total} servers.', { n: 25, total: rows.length })) + '</p>';
    h += '<p class="note">' + esc(tr('A server at the top with many connections is usually a busy page loading from one place. A server at the top with one connection and a long wait is the one worth a second look.')) + '</p>';
    return h;
  };

  window.TabSharkPack66 = T;

  var TB = window.TabSharkToolbox; if (!TB) return;
  TB.addAR({
    'Servers that made you wait': 'خوادم جعلتك تنتظر',
    'Time from the first packet of a connection to the first packet that came back, added up per server. This is wall-clock time the user spent waiting on that far end.': 'الوقت من أول حزمة في الاتصال إلى أول حزمة رجعت، مجموعاً لكل خادم. هذا هو الوقت الحقيقي الذي انتظره المستخدم بسبب ذلك الطرف.',
    'Open a capture first.': 'افتح ملف التقاط أولاً.',
    'No answered TCP connection in this capture, so there is no wait to measure.': 'لا يوجد اتصال TCP تمت الإجابة عليه في هذا الملف، فلا يوجد انتظار لقياسه.',
    'Server': 'الخادم', 'Connections': 'الاتصالات', 'Total wait': 'إجمالي الانتظار', 'Worst one': 'أطول انتظار',
    'Show only this': 'اعرض هذا فقط',
    'The slowest far end is {host}, {n} connections costing {sec} s in total.': 'أبطأ طرف هو {host}، وعدد الاتصالات {n} بتكلفة {sec} ثانية إجمالاً.',
    'Showing the {n} slowest of {total} servers.': 'تُعرض أبطأ {n} من {total} خادماً.',
    'A server at the top with many connections is usually a busy page loading from one place. A server at the top with one connection and a long wait is the one worth a second look.': 'الخادم في الأعلى باتصالات كثيرة هو عادةً صفحة مزدحمة تُحمّل من مكان واحد. الخادم في الأعلى باتصال واحد وانتظار طويل هو الذي يستحق نظرة ثانية.'
  });
  TB.register({ id: 'hostwait', g: 'h', n: 'Servers that made you wait', form: [], out: function () { return T.render(); } });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-hw]');
    if (!b) return;
    try { App.setFilter('ip.addr == ' + b.getAttribute('data-hw')); } catch (err) {}
  });
})();
