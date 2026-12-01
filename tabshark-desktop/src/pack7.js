/* TabShark pack 7 (web + desktop): ping times, DNS answers, hop estimates, port states. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function sortBy(a, f) { return a.sort(function (x, y) { return f(y) - f(x); }); }
  var T = {};
  T.ping = function (P) {
    var open = {}, rows = []; P.forEach(function (p, i) { var m = p.m || {}, inf = m.info || ''; if (m.proto !== 'ICMP' || !/Echo \(ping\)/.test(inf)) return; var id = /id=(0x[0-9a-f]+)/i.exec(inf), sq = /seq=(\d+)/.exec(inf); if (!id || !sq) return; var req = /request/.test(inf), key = (req ? m.ipSrc + '>' + m.ipDst : m.ipDst + '>' + m.ipSrc) + ' ' + id[1] + ' ' + sq[1];
      if (req) open[key] = { t: p.rel_t, a: m.ipSrc, b: m.ipDst, id: id[1], seq: sq[1], idx: i, no: p.no }; else if (open[key]) { var o = open[key]; rows.push({ c: [o.a, o.b, o.seq, ((p.rel_t - o.t) * 1000).toFixed(3)], idx: o.idx, no: o.no, ms: (p.rel_t - o.t) * 1000 }); delete open[key]; } });
    var lost = keys(open).length; rows.sort(function (a, b) { return b.ms - a.ms; });
    return { rows: rows, sum: [['Replies matched', rows.length], ['Requests with no reply', lost]], emptyNote: 'No ping (ICMP echo) traffic in this capture.' };
  };
  T.dnsanswers = function (P) {
    var R = {}, order = []; P.forEach(function (p, i) { var m = p.m || {}; if (!m.dns || !m.dns.qr) return; var inf = m.info || '', x = /response 0x[0-9a-f]+\s+(No such name|Server failure|Refused|Format error|Not implemented)?\s*(\w+)\s+(\S+)\s*(.*)$/i.exec(inf); if (!x) return; var status = x[1] || 'OK', name = x[3], ans = (x[4] || '').trim(), k = name.toLowerCase() + ' ' + x[2] + ' ' + status + ' ' + ans, r = R[k]; if (!r) { r = R[k] = { name: name, type: x[2], status: status, ans: ans, n: 0, idx: i, no: p.no }; order.push(k); } r.n++; });
    var rows = order.map(function (k) { return R[k]; });
    return { rows: rows.map(function (r) { return { c: [r.name, r.type, r.status, r.ans, r.n], idx: r.idx, no: r.no, tr: [2] }; }), sum: [['DNS answers', rows.length], ['Failed lookups', rows.filter(function (r) { return r.status !== 'OK'; }).length]], emptyNote: 'No DNS answers in this capture.' };
  };
  T.hops = function (P) {
    var H = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc || !m.ttl || m.ipv === 6) return; var h = H[m.ipSrc] || (H[m.ipSrc] = { ip: m.ipSrc, t: {}, n: 0, idx: i, no: p.no }); h.n++; h.t[m.ttl] = 1; });
    function start(t) { return t <= 64 ? 64 : t <= 128 ? 128 : 255; }
    var rows = keys(H).map(function (k) { return H[k]; }).map(function (h) { var ts = keys(h.t).map(Number).sort(function (a, b) { return a - b; }), t = ts[ts.length - 1], s = start(t); return { h: h, ts: ts, t: t, s: s, hops: s - t }; }).sort(function (a, b) { return b.hops - a.hops; });
    return { rows: rows.map(function (x) { return { c: [x.h.ip, x.ts.join(', '), x.s, x.hops, x.s === 64 ? 'Linux, macOS or phone' : x.s === 128 ? 'Windows' : 'Network device or Solaris'], idx: x.h.idx, no: x.h.no, tr: [4] }; }), sum: [['Hosts', rows.length]], emptyNote: 'No IPv4 TTL values in this capture.' };
  };
  T.portstates = function (P) {
    var S = {}, order = []; P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var f = tc.flags || 0, k, st; if ((f & 18) === 2) { k = m.ipDst + ':' + m.dp; var s = S[k] || (S[k] = { k: k, probes: 0, ack: 0, rst: 0, no: p.no, idx: i }); if (!s.probes && s.ack + s.rst === 0) order.push(k); s.probes++; } else if ((f & 18) === 18) { k = m.ipSrc + ':' + m.sp; if (S[k]) S[k].ack++; } else if ((f & 4) && (f & 16)) { k = m.ipSrc + ':' + m.sp; if (S[k]) S[k].rst++; } });
    var rows = keys(S).map(function (k) { return S[k]; }).map(function (s) { s.state = s.ack ? 'Open' : s.rst ? 'Closed' : 'No reply'; return s; });
    var rank = { 'Closed': 2, 'No reply': 1, 'Open': 0 }; rows.sort(function (a, b) { return rank[b.state] - rank[a.state] || b.probes - a.probes; });
    return { rows: rows.map(function (s) { return { c: [s.k, s.state, s.probes], idx: s.idx, no: s.no, tr: [1] }; }), sum: [['Open', rows.filter(function (s) { return s.state === 'Open'; }).length], ['Closed', rows.filter(function (s) { return s.state === 'Closed'; }).length], ['No reply', rows.filter(function (s) { return s.state === 'No reply'; }).length]], emptyNote: 'No new TCP connections in this capture.' };
  };
  window.TabSharkPack7 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ping', 'Ping round trip times', 'زمن رحلة ping', ['From', 'To', 'Sequence', 'Round trip (ms)'], 'Matches each ping request with its reply and measures the delay.', 'يطابق كل طلب ping مع رده ويقيس التأخير.', { 'From': 'من', 'To': 'إلى', 'Sequence': 'الرقم التسلسلي', 'Round trip (ms)': 'الرحلة (م.ث)', 'Replies matched': 'ردود مطابقة', 'Requests with no reply': 'طلبات بلا رد', 'No ping (ICMP echo) traffic in this capture.': 'لا توجد حركة ping في هذا الالتقاط.' }],
    ['dnsanswers', 'DNS answers', 'إجابات DNS', ['Name', 'Type', 'Status', 'Answer', 'Times'], 'What DNS servers answered for each name, and which lookups failed.', 'بماذا أجابت خوادم DNS لكل اسم، وأي عمليات بحث فشلت.', { 'Name': 'الاسم', 'Type': 'النوع', 'Status': 'الحالة', 'Answer': 'الإجابة', 'Times': 'المرات', 'OK': 'ناجح', 'No such name': 'الاسم غير موجود', 'Server failure': 'فشل الخادم', 'Refused': 'مرفوض', 'Format error': 'خطأ تنسيق', 'Not implemented': 'غير مدعوم', 'DNS answers': 'إجابات DNS', 'Failed lookups': 'عمليات بحث فاشلة', 'No DNS answers in this capture.': 'لا توجد إجابات DNS في هذا الالتقاط.' }],
    ['hops', 'Estimated hops per host', 'عدد القفزات التقديري لكل جهاز', ['Host', 'TTL values seen', 'Likely starting TTL', 'Estimated hops', 'Likely system'], 'Guesses how many routers each host is away from the capture point, from its TTL. A guess, not a measurement.', 'تخمين عدد الموجّهات بين كل جهاز ونقطة الالتقاط من قيمة TTL. تخمين وليس قياساً.', { 'TTL values seen': 'قيم TTL الظاهرة', 'Likely starting TTL': 'TTL الابتدائي المرجح', 'Estimated hops': 'القفزات التقديرية', 'Likely system': 'النظام المرجح', 'Linux, macOS or phone': 'لينكس أو ماك أو هاتف', 'Windows': 'ويندوز', 'Network device or Solaris': 'جهاز شبكة أو سولاريس', 'No IPv4 TTL values in this capture.': 'لا توجد قيم TTL في هذا الالتقاط.' }],
    ['portstates', 'Port states seen', 'حالات المنافذ الظاهرة', ['Target', 'State', 'Connection attempts'], 'For each target port: open (it answered), closed (it refused) or no reply.', 'لكل منفذ مستهدف: مفتوح (رد)، مغلق (رفض) أو بلا رد.', { 'Target': 'الهدف', 'State': 'الحالة', 'Connection attempts': 'محاولات الاتصال', 'Open': 'مفتوح', 'Closed': 'مغلق', 'No reply': 'بلا رد' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p7' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
