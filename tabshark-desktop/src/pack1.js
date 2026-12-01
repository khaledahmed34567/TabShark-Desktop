/* TabShark pack 1 (web + desktop): 11 analysis tools that read the open capture and show a table. */
(function () {
  'use strict';
  function ck(m) { return m.ipSrc + ':' + m.sp < m.ipDst + ':' + m.dp ? m.ipSrc + ':' + m.sp + ' <-> ' + m.ipDst + ':' + m.dp : m.ipDst + ':' + m.dp + ' <-> ' + m.ipSrc + ':' + m.sp; }
  function scope(ip) {
    if (!ip) return 'other'; var p = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip); if (!p) return /^(ff|fe80|fc|fd)/i.test(ip) ? (/^ff/i.test(ip) ? 'multicast' : 'internal') : 'external'; var a = +p[1], b = +p[2];
    if (a >= 224 && a <= 239) return 'multicast'; if (ip === '255.255.255.255' || +p[4] === 255) return 'broadcast'; if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127) return 'internal'; return 'external';
  }
  var T = {};
  T.scope = function (P) {
    var K = { 'Internal to internal': [0, 0], 'Internal to external': [0, 0], 'Multicast or broadcast': [0, 0], 'Other': [0, 0] }, tot = 0;
    P.forEach(function (p) { var m = p.m || {}; if (!m.ipSrc) return; var a = scope(m.ipSrc), b = scope(m.ipDst), k = (b === 'multicast' || b === 'broadcast') ? 'Multicast or broadcast' : (a === 'internal' && b === 'internal') ? 'Internal to internal' : ((a === 'internal' && b === 'external') || (a === 'external' && b === 'internal')) ? 'Internal to external' : 'Other'; K[k][0]++; K[k][1] += p.origLen || 0; tot += p.origLen || 0; });
    return { rows: Object.keys(K).filter(function (k) { return K[k][0]; }).map(function (k) { return { c: [k, K[k][0], K[k][1], tot ? (K[k][1] * 100 / tot).toFixed(1) + '%' : ''] }; }), sum: [['Total bytes', tot]] };
  };
  T.services = function (P) {
    var S = {}, hs = {};
    P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var f = tc.flags || 0; if ((f & 18) === 18) { var k = m.ipSrc + ':' + m.sp; hs[k + '>' + m.ipDst + ':' + m.dp] = 1; var s = S[k] || (S[k] = { k: k, clients: {}, conns: 0, bytes: 0, no: p.no, idx: i }); s.clients[m.ipDst] = 1; s.conns++; } });
    P.forEach(function (p) { var m = p.m || {}; if (!m.tcp || !m.ipSrc) return; var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp; if (S[a]) S[a].bytes += p.origLen || 0; else if (S[b]) S[b].bytes += p.origLen || 0; });
    var r = Object.keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return b.bytes - a.bytes; });
    return { rows: r.map(function (s) { return { c: [s.k, Object.keys(s.clients).length, s.conns, s.bytes], idx: s.idx, no: s.no }; }), sum: [['Servers', r.length]] };
  };
  T.balance = function (P) {
    var H = {}; P.forEach(function (p) { var m = p.m || {}; if (!m.ipSrc) return; var l = p.origLen || 0; (H[m.ipSrc] || (H[m.ipSrc] = { s: 0, r: 0 })).s += l; (H[m.ipDst] || (H[m.ipDst] = { s: 0, r: 0 })).r += l; });
    var r = Object.keys(H).map(function (k) { var h = H[k]; return { ip: k, s: h.s, r: h.r, ratio: h.r ? h.s / h.r : (h.s ? Infinity : 0) }; }).sort(function (a, b) { return b.s - a.s; });
    return { rows: r.map(function (h) { var up = h.s >= 1000 && h.ratio >= 10; return { c: [h.ip, h.s, h.r, h.ratio === Infinity ? 'inf' : h.ratio.toFixed(2), up ? 'Mostly uploads' : 'Normal'], tr: [4] }; }), sum: [['Hosts that mostly upload', r.filter(function (h) { return h.s >= 1000 && h.ratio >= 10; }).length]] };
  };
  T.stealth = function (P) {
    var N = { 0: 'NULL (no flags)', 1: 'FIN only', 41: 'XMAS (FIN PSH URG)', 3: 'SYN and FIN' }, S = {};
    P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var f = (tc.flags || 0) & 63, k = N[f]; if (!k) return; var s = S[m.ipSrc] || (S[m.ipSrc] = { ip: m.ipSrc, n: {}, tot: 0, no: p.no, idx: i, dst: {} }); s.n[k] = (s.n[k] || 0) + 1; s.tot++; s.dst[m.ipDst + ':' + m.dp] = 1; });
    var r = Object.keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return b.tot - a.tot; });
    return { rows: r.map(function (s) { return { c: [s.ip, Object.keys(s.n).map(function (k) { return k + ' x' + s.n[k]; }).join(', '), s.tot, Object.keys(s.dst).length], idx: s.idx, no: s.no }; }), sum: [['Sources sending odd flag combinations', r.length]], emptyNote: 'None found. Normal traffic does not use these flag combinations.' };
  };
  T.seqissues = function (P) {
    var C = {}, order = [];
    P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var key = ck(m), c = C[key]; if (!c) { c = C[key] = { key: key, d: {}, retr: 0, ooo: 0, dup: 0, no: p.no, idx: i }; order.push(key); } var dir = m.ipSrc + ':' + m.sp, d = c.d[dir] || (c.d[dir] = { max: null, lastAck: null, run: 0 }), f = tc.flags || 0;
      if (tc.len > 0 && !(f & 2)) { var end = tc.seq + tc.len; if (m.retrans) c.retr++; else if (d.max !== null && tc.seq < d.max && tc.seq >= d.max - 1e9) c.ooo++; if (d.max === null || end > d.max) d.max = end; }
      else if (tc.len === 0 && (f & 23) === 16) { if (d.lastAck === tc.ack) { c.dup++; } d.lastAck = tc.ack; } });
    var r = order.map(function (k) { return C[k]; }).filter(function (c) { return c.retr + c.ooo + c.dup > 0; }).sort(function (a, b) { return (b.retr + b.ooo + b.dup) - (a.retr + a.ooo + a.dup); });
    return { rows: r.map(function (c) { return { c: [c.key, c.retr, c.ooo, c.dup], idx: c.idx, no: c.no }; }), sum: [['Connections with problems', r.length]], emptyNote: 'No retransmissions, out-of-order segments or duplicate ACKs found.' };
  };
  T.acklat = function (P) {
    var C = {}, order = [];
    P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var key = ck(m), c = C[key]; if (!c) { c = C[key] = { key: key, pend: {}, lat: [], no: p.no, idx: i }; order.push(key); } var dir = m.ipSrc + ':' + m.sp, rev = m.ipDst + ':' + m.dp, f = tc.flags || 0;
      if (tc.len > 0 && !m.retrans) (c.pend[dir] || (c.pend[dir] = [])).push({ end: tc.seq + tc.len, t: p.rel_t });
      if ((f & 16) && c.pend[rev]) { var q = c.pend[rev]; while (q.length && q[0].end <= tc.ack) { c.lat.push((p.rel_t - q[0].t) * 1000); q.shift(); } } });
    var r = order.map(function (k) { return C[k]; }).filter(function (c) { return c.lat.length; }).map(function (c) { var s = c.lat.reduce(function (a, b) { return a + b; }, 0); return { c: c, n: c.lat.length, avg: s / c.lat.length, max: Math.max.apply(null, c.lat) }; }).sort(function (a, b) { return b.avg - a.avg; });
    return { rows: r.map(function (x) { return { c: [x.c.key, x.n, x.avg.toFixed(2), x.max.toFixed(2)], idx: x.c.idx, no: x.c.no }; }), sum: [['Slowest average (ms)', r.length ? r[0].avg.toFixed(2) : '0']] };
  };
  T.httplat = function (P) {
    var open = {}, rows = [];
    P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc || m.l4 !== 'tcp') return; var key = ck(m); if (m.method) open[key] = { t: p.rel_t, method: m.method, host: m.host || '', idx: i, no: p.no }; else if (m.status && open[key]) { var o = open[key]; rows.push({ c: [key, o.method, o.host, m.status, ((p.rel_t - o.t) * 1000).toFixed(2)], idx: o.idx, no: o.no, ms: (p.rel_t - o.t) * 1000 }); delete open[key]; } });
    rows.sort(function (a, b) { return b.ms - a.ms; }); return { rows: rows, sum: [['Request and response pairs', rows.length]] };
  };
  T.emptyconn = function (P) {
    var C = {}, order = [];
    P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var key = ck(m), c = C[key]; if (!c) { c = C[key] = { key: key, syn: false, ack: false, data: 0, no: p.no, idx: i, pk: 0 }; order.push(key); } var f = tc.flags || 0; c.pk++; c.data += tc.len || 0; if ((f & 18) === 18) c.syn = true; if (c.syn && (f & 18) === 16) c.ack = true; });
    var r = order.map(function (k) { return C[k]; }).filter(function (c) { return c.syn && c.ack && c.data === 0; });
    return { rows: r.map(function (c) { return { c: [c.key, c.pk], idx: c.idx, no: c.no }; }), sum: [['Connections with no data', r.length]], emptyNote: 'Every completed connection carried data.' };
  };
  T.gaphist = function (P) {
    var B = [['Under 1 ms', 0.001], ['1 to 10 ms', 0.01], ['10 to 100 ms', 0.1], ['100 ms to 1 s', 1], ['1 to 10 s', 10], ['10 s or more', Infinity]], n = B.map(function () { return 0; }), tot = 0;
    for (var i = 1; i < P.length; i++) { var g = P[i].rel_t - P[i - 1].rel_t; if (g < 0) g = 0; for (var j = 0; j < B.length; j++) if (g < B[j][1]) { n[j]++; break; } tot++; }
    return { rows: B.map(function (b, j) { return { c: [b[0], n[j], tot ? (n[j] * 100 / tot).toFixed(1) + '%' : '', new Array(Math.round(tot ? n[j] * 20 / tot : 0) + 1).join('#')] }; }), sum: [['Gaps measured', tot]] };
  };
  T.rates = function (P) {
    var R = {}; P.forEach(function (p) { var pr = (p.m && p.m.proto) || 'Unknown', r = R[pr] || (R[pr] = { pr: pr, n: 0, b: 0, s: {} }); r.n++; r.b += p.origLen || 0; var s = Math.floor(p.rel_t); r.s[s] = (r.s[s] || 0) + 1; });
    var dur = P.length > 1 ? P[P.length - 1].rel_t - P[0].rel_t : 0, r = Object.keys(R).map(function (k) { return R[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: r.map(function (x) { var pk = 0; Object.keys(x.s).forEach(function (s) { if (x.s[s] > pk) pk = x.s[s]; }); return { c: [x.pr, x.n, x.b, (x.b / x.n).toFixed(0), dur > 0 ? (x.n / dur).toFixed(1) : x.n, pk] }; }), sum: [['Capture length (s)', dur.toFixed(3)]] };
  };
  T.sanity = function (P) {
    var back = 0, same = 0, unk = 0, mal = 0, noip = 0, zero = 0, bi = -1, ui = -1, mi = -1;
    P.forEach(function (p, i) { var m = p.m || {}; if (i && p.rel_t < P[i - 1].rel_t) { back++; if (bi < 0) bi = i; } if (i && p.rel_t === P[i - 1].rel_t) same++; if (m.proto === 'Unknown') { unk++; if (ui < 0) ui = i; } if (m.errKind === 'Malformed') { mal++; if (mi < 0) mi = i; } if (!m.ipSrc && !m.ipv) noip++; if (!(p.origLen > 0)) zero++; });
    var rows = [['Timestamps going backwards', back, bi], ['Packets with the same timestamp as the one before', same, -1], ['Unknown protocol packets', unk, ui], ['Malformed packets', mal, mi], ['Packets with no IP header', noip, -1], ['Zero length packets', zero, -1]];
    return { rows: rows.map(function (x) { return { c: [x[0], x[1], x[1] ? (x[0] === 'Packets with the same timestamp as the one before' || x[0] === 'Packets with no IP header' ? 'Review' : 'Problem') : 'OK'], tr: [2], idx: x[2] >= 0 ? x[2] : undefined, no: x[2] >= 0 ? P[x[2]].no : undefined }; }), sum: [['Packets checked', P.length]] };
  };
  window.TabSharkPack1 = T;
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox, KIT = window.TabSharkKit; if (!App || !TB || !KIT) return;
  var D = [
    ['scope', 'Address scope', 'نطاق العناوين', ['Traffic kind', 'Packets', 'Bytes', 'Share'], 'Splits traffic into local network, internet, and multicast or broadcast.', 'يقسم الحركة إلى شبكة محلية وإنترنت وبث جماعي.', { 'Internal to internal': 'داخلي إلى داخلي', 'Internal to external': 'داخلي إلى خارجي', 'Multicast or broadcast': 'بث جماعي أو عام', 'Other': 'أخرى', 'Traffic kind': 'نوع الحركة', 'Share': 'النسبة', 'Total bytes': 'إجمالي البايتات' }],
    ['services', 'Servers and services', 'الخوادم والخدمات', ['Server', 'Clients', 'Connections', 'Bytes'], 'Every TCP server that answered a connection, with how many clients used it.', 'كل خادم TCP رد على اتصال، وكم عميل استخدمه.', { 'Server': 'الخادم', 'Clients': 'العملاء', 'Connections': 'الاتصالات', 'Servers': 'الخوادم' }],
    ['balance', 'Upload and download balance', 'توازن الرفع والتنزيل', ['Host', 'Sent (bytes)', 'Received (bytes)', 'Sent / received', 'Verdict'], 'Hosts that send far more than they receive may be uploading data out.', 'الأجهزة التي ترسل أكثر بكثير مما تستقبل قد تكون ترفع بيانات للخارج.', { 'Host': 'الجهاز', 'Sent (bytes)': 'المرسل (بايت)', 'Received (bytes)': 'المستلم (بايت)', 'Sent / received': 'مرسل / مستلم', 'Verdict': 'الحكم', 'Mostly uploads': 'يرفع غالباً', 'Normal': 'طبيعي', 'Hosts that mostly upload': 'أجهزة ترفع غالباً' }],
    ['stealth', 'Stealth scan flags', 'أعلام فحص التخفي', ['Source', 'Flag types', 'Packets', 'Targets'], 'Finds NULL, FIN-only, XMAS and SYN+FIN packets, which scanners use to probe ports quietly.', 'يجد حزم NULL وFIN فقط وXMAS وSYN+FIN التي تستخدمها أدوات الفحص لاستكشاف المنافذ بهدوء.', { 'Source': 'المصدر', 'Flag types': 'أنواع الأعلام', 'Targets': 'الأهداف', 'Sources sending odd flag combinations': 'مصادر ترسل أعلاماً غير معتادة', 'None found. Normal traffic does not use these flag combinations.': 'لا شيء. الحركة العادية لا تستخدم هذه الأعلام.' }],
    ['seqissues', 'TCP sequence problems', 'مشاكل تسلسل TCP', ['Connection', 'Retransmissions', 'Out of order', 'Duplicate ACKs'], 'Per connection count of retransmitted, out-of-order and duplicate-ACK packets.', 'عدد الحزم المعاد إرسالها وغير المرتبة وACK المكرر لكل اتصال.', { 'Retransmissions': 'إعادة الإرسال', 'Out of order': 'غير مرتبة', 'Duplicate ACKs': 'ACK مكرر', 'Connections with problems': 'اتصالات بها مشاكل', 'No retransmissions, out-of-order segments or duplicate ACKs found.': 'لا توجد إعادة إرسال ولا حزم غير مرتبة ولا ACK مكرر.' }],
    ['acklat', 'Acknowledgement delay', 'تأخر الإقرار ACK', ['Connection', 'Acknowledged segments', 'Average (ms)', 'Worst (ms)'], 'How long the receiver takes to acknowledge data. High values point to a slow receiver or network.', 'كم يستغرق المستقبل ليقر باستلام البيانات. القيم العالية تعني مستقبلاً أو شبكة بطيئة.', { 'Acknowledged segments': 'أجزاء تم إقرارها', 'Average (ms)': 'المتوسط (م.ث)', 'Worst (ms)': 'الأسوأ (م.ث)', 'Slowest average (ms)': 'أبطأ متوسط (م.ث)' }],
    ['httplat', 'HTTP response time', 'زمن استجابة HTTP', ['Connection', 'Method', 'Host', 'Status', 'Response time (ms)'], 'Time from each HTTP request to its response, slowest first.', 'الزمن بين كل طلب HTTP وردّه، الأبطأ أولاً.', { 'Method': 'الطريقة', 'Status': 'الحالة', 'Response time (ms)': 'زمن الاستجابة (م.ث)', 'Request and response pairs': 'أزواج طلب ورد' }],
    ['emptyconn', 'Connections with no data', 'اتصالات بلا بيانات', ['Connection', 'Packets'], 'Connections that opened and closed without sending any payload.', 'اتصالات فُتحت وأُغلقت دون إرسال أي بيانات.', { 'Connections with no data': 'اتصالات بلا بيانات', 'Every completed connection carried data.': 'كل اتصال مكتمل حمل بيانات.' }],
    ['gaphist', 'Packet gap histogram', 'مدرج الفواصل بين الحزم', ['Gap', 'Packets', 'Share', 'Bar'], 'How the time between packets is spread out.', 'كيف يتوزع الزمن بين الحزم.', { 'Gap': 'الفاصل', 'Bar': 'الشريط', 'Under 1 ms': 'أقل من 1 م.ث', '1 to 10 ms': '1 إلى 10 م.ث', '10 to 100 ms': '10 إلى 100 م.ث', '100 ms to 1 s': '100 م.ث إلى ثانية', '1 to 10 s': '1 إلى 10 ثوان', '10 s or more': '10 ثوان أو أكثر', 'Gaps measured': 'فواصل تم قياسها' }],
    ['rates', 'Protocol packet rates', 'معدلات الحزم لكل بروتوكول', ['Protocol', 'Packets', 'Bytes', 'Average size', 'Packets per second', 'Peak per second'], 'Average and peak packet rate for each protocol.', 'متوسط وذروة معدل الحزم لكل بروتوكول.', { 'Protocol': 'البروتوكول', 'Average size': 'متوسط الحجم', 'Packets per second': 'حزم في الثانية', 'Peak per second': 'الذروة في الثانية', 'Capture length (s)': 'طول الالتقاط (ث)' }],
    ['sanity', 'Capture sanity check', 'فحص سلامة الالتقاط', ['Check', 'Count', 'Result'], 'Quick checks that show whether the capture file itself looks healthy.', 'فحوصات سريعة تبين إن كان ملف الالتقاط نفسه سليماً.', { 'Check': 'الفحص', 'Count': 'العدد', 'Result': 'النتيجة', 'OK': 'سليم', 'Problem': 'مشكلة', 'Review': 'راجع', 'Timestamps going backwards': 'أوقات تعود للخلف', 'Packets with the same timestamp as the one before': 'حزم بنفس وقت التي قبلها', 'Unknown protocol packets': 'حزم ببروتوكول غير معروف', 'Malformed packets': 'حزم تالفة', 'Packets with no IP header': 'حزم بلا ترويسة IP', 'Zero length packets': 'حزم بطول صفر', 'Packets checked': 'حزم تم فحصها' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p1' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
