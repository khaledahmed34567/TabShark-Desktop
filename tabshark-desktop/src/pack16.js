/* TabShark pack 16 (web): unanswered connection attempts, busiest host pairs, upload vs download per host, traffic per server port, largest packets. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.unanswered = function (P) {
    var O = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t || !m.ipSrc || !m.ipDst) return; var f = t.flags || 0;
      if ((f & 18) === 2) { var k = m.ipSrc + '>' + m.ipDst + ':' + m.dp + '#' + m.sp; if (!O[k]) { O[k] = { src: m.ipSrc, dst: m.ipDst, port: m.dp, n: 0, answered: false, idx: i, no: p.no }; order.push(k); } O[k].n++; }
      else if ((f & 18) === 18 || (f & 4)) { var b = m.ipDst + '>' + m.ipSrc + ':' + m.sp + '#' + m.dp; if (O[b]) O[b].answered = true; } /* a reset is an answer too: refused */
    });
    var G = {}, gk = [];
    order.forEach(function (k) { var o = O[k]; if (o.answered) return; var g = o.src + '>' + o.dst + ':' + o.port; if (!G[g]) { G[g] = { src: o.src, dst: o.dst, port: o.port, n: 0, idx: o.idx, no: o.no }; gk.push(g); } G[g].n += o.n; });
    var rows = gk.map(function (k) { return G[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (g) { return { c: [g.src, g.dst + ':' + g.port, g.n], idx: g.idx, no: g.no }; }), sum: [['Unanswered targets', rows.length]], emptyNote: 'Every connection attempt got an answer.' };
  };
  T.pairs = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst) return; var a = m.ipSrc < m.ipDst ? m.ipSrc : m.ipDst, b = m.ipSrc < m.ipDst ? m.ipDst : m.ipSrc, k = a + ' <-> ' + b;
      var h = H[k]; if (!h) { h = H[k] = { k: k, n: 0, b: 0, idx: i, no: p.no }; order.push(k); } h.n++; h.b += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (x, y) { return y.b - x.b; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.k, h.n, h.b], idx: h.idx, no: h.no }; }), sum: [['Host pairs', order.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  T.updown = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, l = p.origLen || 0;
      [[m.ipSrc, 's'], [m.ipDst, 'r']].forEach(function (x) { if (!x[0]) return; var h = H[x[0]]; if (!h) { h = H[x[0]] = { ip: x[0], s: 0, r: 0, idx: i, no: p.no }; order.push(x[0]); } if (x[1] === 's') h.s += l; else h.r += l; });
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return (b.s + b.r) - (a.s + a.r); }).slice(0, 20);
    return { rows: rows.map(function (h) { return { c: [h.ip, h.s, h.r, h.r > 0 ? (h.s / h.r).toFixed(2) : '-'], idx: h.idx, no: h.no }; }), sum: [['Hosts', order.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  T.portbytes = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, sp = m.sp || 0, dp = m.dp || 0; if (!sp || !dp) return; var port = Math.min(sp, dp), k = (m.l4 || '') + ' ' + port;
      var h = H[k]; if (!h) { h = H[k] = { k: k, n: 0, b: 0, idx: i, no: p.no }; order.push(k); } h.n++; h.b += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (x, y) { return y.b - x.b; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.k, h.n, h.b], idx: h.idx, no: h.no }; }), sum: [['Ports', order.length]], emptyNote: 'No port traffic in this capture.' };
  };
  T.biggest = function (P) {
    var a = P.map(function (p, i) { return { l: p.origLen || 0, i: i, p: p }; }).sort(function (x, y) { return y.l - x.l || x.i - y.i; }).slice(0, 10);
    return { rows: a.map(function (x) { var m = x.p.m || {}; return { c: [x.p.no, x.l, m.proto || 'Unknown', (m.ipSrc || '') + ' -> ' + (m.ipDst || '')], idx: x.i, no: x.p.no }; }), sum: [['Largest packet (bytes)', a.length ? a[0].l : 0]], emptyNote: 'No packets in this capture.' };
  };
  window.TabSharkPack16 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['unanswered', 'Unanswered connection attempts', 'محاولات اتصال بلا رد', ['From', 'To', 'Attempts'], 'Hosts that tried to open a connection and never got an answer: a device that is off, a firewall that drops, or a scan. A port that refuses did answer, so it is not listed here.', 'أجهزة حاولت فتح اتصال ولم تتلق رداً: جهاز مغلق أو جدار حماية يتجاهلها أو فحص. المنفذ الذي يرفض قد ردّ، فلا يظهر هنا.', { 'From': 'من', 'To': 'إلى', 'Attempts': 'المحاولات', 'Unanswered targets': 'وجهات بلا رد', 'Every connection attempt got an answer.': 'كل محاولة اتصال حصلت على رد.' }],
    ['pairs', 'Busiest host pairs', 'أكثر أزواج الأجهزة نشاطاً', ['Pair', 'Packets', 'Bytes'], 'The pairs of hosts that exchanged the most bytes, both directions together.', 'أزواج الأجهزة التي تبادلت أكبر عدد من البايتات، في الاتجاهين معاً.', { 'Pair': 'الزوج', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Host pairs': 'أزواج الأجهزة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }],
    ['updown', 'Upload vs download per host', 'الإرسال مقابل الاستقبال لكل جهاز', ['Host', 'Sent (bytes)', 'Received (bytes)', 'Sent / received'], 'How much each host sent compared with what it received. A big ratio can mean uploads or data leaving.', 'كم أرسل كل جهاز مقارنة بما استقبل. النسبة الكبيرة قد تعني رفع بيانات أو خروجها.', { 'Host': 'الجهاز', 'Sent (bytes)': 'المرسل (بايت)', 'Received (bytes)': 'المستلم (بايت)', 'Sent / received': 'المرسل / المستلم', 'Hosts': 'الأجهزة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }],
    ['portbytes', 'Traffic per server port', 'الحركة لكل منفذ خادم', ['Port', 'Packets', 'Bytes'], 'Bytes by the lower port of each conversation, usually the service port.', 'البايتات حسب المنفذ الأصغر في كل محادثة، وهو غالباً منفذ الخدمة.', { 'Port': 'المنفذ', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Ports': 'المنافذ', 'No port traffic in this capture.': 'لا توجد حركة منافذ في هذا الالتقاط.' }],
    ['biggest', 'Largest packets', 'أكبر الحزم', ['Packet', 'Size (bytes)', 'Protocol', 'Route'], 'The ten biggest packets, with a jump to each.', 'أكبر عشر حزم، مع انتقال إلى كل منها.', { 'Packet': 'الحزمة', 'Size (bytes)': 'الحجم (بايت)', 'Protocol': 'البروتوكول', 'Route': 'المسار', 'Largest packet (bytes)': 'أكبر حزمة (بايت)', 'No packets in this capture.': 'لا توجد حزم في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p16' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
