/* TabShark capture dashboard (web + desktop): one screen that sums up the open capture using the other analysis tools. */
(function () {
  'use strict';
  function summary(P) {
    var X = window.TabSharkExtras, A = {}, s = X && X.stats ? X.stats(P) : { packets: P.length, bytes: 0, duration: 0, protos: [], top: [], problems: { retrans: 0, reset: 0, other: 0 } };
    A.packets = s.packets; A.bytes = s.bytes; A.duration = s.duration; A.protos = s.protos.slice(0, 6); A.top = s.top.slice(0, 5); A.problems = s.problems;
    var PRO = window.TabSharkDesktopTools3, D = window.TabSharkDnsInsight, T = window.TabSharkTlsInsight;
    A.expert = PRO ? PRO.expert(P).count : null; A.dns = D ? (function (r) { return { queries: r.queries, failed: r.failed, unanswered: r.unanswered, avg: r.avg }; })(D.analyze(P)) : null;
    A.tls = T ? (function (r) { return { connections: r.rows.length, alerts: r.alerts, old: r.old, noReply: r.noReply }; })(T.analyze(P)) : null; A.files = PRO ? PRO.httpObjects(P).length : null;
    var risk = 0; if (A.expert) risk += A.expert.Error * 3 + A.expert.Warning; if (A.dns) risk += A.dns.failed + A.dns.unanswered; if (A.tls) risk += A.tls.alerts * 3 + A.tls.old * 2 + A.tls.noReply;
    A.health = Math.max(0, Math.round(100 - Math.min(100, risk * (100 / Math.max(10, A.packets / 2)))));
    return A;
  }
  window.TabSharkDashboard = { summary: summary };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'Capture dashboard': 'لوحة الالتقاط', 'Health': 'السلامة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Duration': 'المدة', 'Top protocols': 'أكثر البروتوكولات', 'Top conversations': 'أكثر المحادثات', 'Expert': 'الخبير', 'DNS': 'DNS', 'TLS': 'TLS', 'Files in HTTP': 'ملفات HTTP', 'queries': 'استعلام', 'failed': 'فاشل', 'no reply': 'بلا رد', 'connections': 'اتصال', 'alerts': 'تنبيه', 'outdated': 'قديم', 'Errors': 'أخطاء', 'Warnings': 'تحذيرات', 'Retransmissions': 'إعادات الإرسال', 'Resets': 'إعادة ضبط' });
  function card(title, body) { return '<div class="xcard"><h4>' + esc(t(title)) + '</h4>' + body + '</div>'; }
  TB.register({ id: 'dashboard', g: 'v', n: 'Capture dashboard', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = summary(P), F = TB.fmtBytes || String, max = a.protos.length ? a.protos[0].packets : 1;
    var h = '<div class="xsummary"><div><span>' + esc(t('Health')) + '</span><b data-xdb="health">' + a.health + '</b></div><div><span>' + esc(t('Packets')) + '</span><b data-xdb="packets">' + a.packets.toLocaleString() + '</b></div><div><span>' + esc(t('Bytes')) + '</span><b dir="ltr">' + esc(F(a.bytes)) + '</b></div><div><span>' + esc(t('Duration')) + '</span><b dir="ltr">' + a.duration.toFixed(2) + ' s</b></div></div>';
    h += '<h4>' + esc(t('Top protocols')) + '</h4><table class="xtable"><tbody>' + a.protos.map(function (r) { return '<tr><td>' + esc(r.proto) + '</td><td class="num">' + r.packets + '</td><td class="barcell"><span class="bar" style="width:' + (r.packets / max * 100).toFixed(0) + '%"></span></td></tr>'; }).join('') + '</tbody></table>';
    var rows = []; if (a.expert) rows.push(['Expert', a.expert.Error + ' ' + t('Errors') + ' · ' + a.expert.Warning + ' ' + t('Warnings')]);
    rows.push(['Retransmissions', a.problems.retrans + ' · ' + t('Resets') + ' ' + a.problems.reset]);
    if (a.dns) rows.push(['DNS', a.dns.queries + ' ' + t('queries') + ' · ' + a.dns.failed + ' ' + t('failed') + ' · ' + a.dns.unanswered + ' ' + t('no reply')]);
    if (a.tls) rows.push(['TLS', a.tls.connections + ' ' + t('connections') + ' · ' + a.tls.alerts + ' ' + t('alerts') + ' · ' + a.tls.old + ' ' + t('outdated')]);
    if (a.files !== null) rows.push(['Files in HTTP', String(a.files)]);
    h += '<table class="xtable"><tbody>' + rows.map(function (r) { return '<tr><td>' + esc(t(r[0])) + '</td><td dir="auto">' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (a.top.length) h += '<h4>' + esc(t('Top conversations')) + '</h4><table class="xtable"><tbody>' + a.top.map(function (r) { return '<tr><td dir="ltr" class="mono">' + esc(r.name) + '</td><td class="num">' + r.packets + '</td><td class="num" dir="ltr">' + esc(F(r.bytes)) + '</td></tr>'; }).join('') + '</tbody></table>';
    return h;
  } });
})();
