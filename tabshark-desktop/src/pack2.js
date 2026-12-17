/* TabShark pack 2 (web + desktop): 11 more analysis tools built on the table kit. */
(function () {
  'use strict';
  function ck(m) { return m.ipSrc + ':' + m.sp < m.ipDst + ':' + m.dp ? m.ipSrc + ':' + m.sp + ' <-> ' + m.ipDst + ':' + m.dp : m.ipDst + ':' + m.dp + ' <-> ' + m.ipSrc + ':' + m.sp; }
  function keys(o) { return Object.keys(o); }
  function sortBy(a, f) { return a.sort(function (x, y) { return f(y) - f(x); }); }
  var T = {};
  function isQuery(m) { return m.dns && !m.dns.qr && m.dnsNames && m.dnsNames.length; }
  T.dnsdomains = function (P) {
    var D = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!isQuery(m)) return; m.dnsNames.forEach(function (n) { var l = n.toLowerCase().replace(/\.$/, '').split('.'), d = l.length > 2 ? l.slice(-2).join('.') : l.join('.'), x = D[d] || (D[d] = { d: d, q: 0, names: {}, cl: {}, no: p.no, idx: i }); x.q++; x.names[n.toLowerCase()] = 1; x.cl[m.ipSrc] = 1; }); });
    var r = sortBy(keys(D).map(function (k) { return D[k]; }), function (x) { return x.q; });
    return { rows: r.map(function (x) { return { c: [x.d, x.q, keys(x.names).length, keys(x.cl).length], idx: x.idx, no: x.no }; }), sum: [['Domains', r.length]], emptyNote: 'No DNS queries in this capture.' };
  };
  T.dnsclients = function (P) {
    var C = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.dns || !m.ipSrc) return; if (!m.dns.qr) { var c = C[m.ipSrc] || (C[m.ipSrc] = { ip: m.ipSrc, q: 0, names: {}, fail: 0, no: p.no, idx: i }); c.q++; (m.dnsNames || []).forEach(function (n) { c.names[n.toLowerCase()] = 1; }); } else if (m.dns.rc) { var d = C[m.ipDst] || (C[m.ipDst] = { ip: m.ipDst, q: 0, names: {}, fail: 0, no: p.no, idx: i }); d.fail++; } });
    var r = sortBy(keys(C).map(function (k) { return C[k]; }), function (x) { return x.q; });
    return { rows: r.map(function (x) { return { c: [x.ip, x.q, keys(x.names).length, x.fail], idx: x.idx, no: x.no }; }), sum: [['Clients asking DNS', r.length]], emptyNote: 'No DNS queries in this capture.' };
  };
  T.hostlife = function (P) {
    var H = {}; P.forEach(function (p, i) { var m = p.m || {}; [m.ipSrc, m.ipDst].forEach(function (ip) { if (!ip) return; var h = H[ip] || (H[ip] = { ip: ip, a: p.rel_t, b: p.rel_t, n: 0, no: p.no, idx: i }); h.n++; if (p.rel_t < h.a) h.a = p.rel_t; if (p.rel_t > h.b) h.b = p.rel_t; }); });
    var r = keys(H).map(function (k) { return H[k]; }).sort(function (x, y) { return x.a - y.a; });
    return { rows: r.map(function (h) { return { c: [h.ip, h.a.toFixed(3), h.b.toFixed(3), (h.b - h.a).toFixed(3), h.n], idx: h.idx, no: h.no }; }), sum: [['Hosts', r.length]] };
  };
  T.srcports = function (P) {
    var S = {}; P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc || (tc.flags & 18) !== 2) return; var k = m.ipSrc + ' -> ' + m.ipDst + ':' + m.dp, s = S[k] || (S[k] = { k: k, ports: {}, syn: 0, no: p.no, idx: i }); s.ports[m.sp] = 1; s.syn++; });
    var r = sortBy(keys(S).map(function (k) { return S[k]; }), function (x) { return keys(x.ports).length; });
    return { rows: r.map(function (s) { var n = keys(s.ports).length; return { c: [s.k, s.syn, n, n >= 20 ? 'Many connections' : 'Normal'], idx: s.idx, no: s.no, tr: [3] }; }), sum: [['Client and server pairs', r.length]], emptyNote: 'No new TCP connections in this capture.' };
  };
  T.peers = function (P) {
    var H = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc) return; var h = H[m.ipSrc] || (H[m.ipSrc] = { ip: m.ipSrc, peers: {}, ports: {}, n: 0, no: p.no, idx: i }); h.n++; h.peers[m.ipDst] = 1; if (m.dp) h.ports[m.dp] = 1; });
    var r = sortBy(keys(H).map(function (k) { return H[k]; }), function (x) { return keys(x.peers).length * 1000 + keys(x.ports).length; });
    return { rows: r.map(function (h) { var a = keys(h.peers).length, b = keys(h.ports).length; return { c: [h.ip, a, b, h.n, a >= 20 || b >= 50 ? 'Wide reach' : 'Normal'], idx: h.idx, no: h.no, tr: [4] }; }), sum: [['Sending hosts', r.length]] };
  };
  T.hostproto = function (P) {
    var H = {}; P.forEach(function (p) { var m = p.m || {}; if (!m.ipSrc) return; var pr = m.proto || 'Unknown'; [m.ipSrc, m.ipDst].forEach(function (ip) { var h = H[ip] || (H[ip] = { ip: ip, n: 0, pr: {} }); h.n++; h.pr[pr] = (h.pr[pr] || 0) + 1; }); });
    var r = sortBy(keys(H).map(function (k) { return H[k]; }), function (x) { return x.n; }).slice(0, 30);
    return { rows: r.map(function (h) { return { c: [h.ip, h.n, sortBy(keys(h.pr), function (k) { return h.pr[k]; }).slice(0, 4).map(function (k) { return k + ' ' + h.pr[k]; }).join(', ')] }; }), sum: [['Hosts shown', r.length]] };
  };
  T.conndir = function (P) {
    var C = {}, order = []; P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var k = ck(m), c = C[k]; if (!c) { c = C[k] = { k: k, cl: null, a: 0, b: 0, no: p.no, idx: i }; order.push(k); } var f = tc.flags || 0, s = m.ipSrc + ':' + m.sp; if ((f & 18) === 2 && !c.cl) c.cl = s; if (c.cl === null) c.cl = s; if (s === c.cl) c.a += tc.len || 0; else c.b += tc.len || 0; });
    var r = sortBy(order.map(function (k) { return C[k]; }).filter(function (c) { return c.a + c.b > 0; }), function (x) { return x.a + x.b; });
    return { rows: r.map(function (c) { return { c: [c.k, c.a, c.b, c.a > c.b * 5 ? 'Mostly upload' : c.b > c.a * 5 ? 'Mostly download' : 'Balanced'], idx: c.idx, no: c.no, tr: [3] }; }), sum: [['Connections with data', r.length]], emptyNote: 'No TCP payload in this capture.' };
  };
  T.conndur = function (P) {
    var C = {}; P.forEach(function (p) { var m = p.m || {}; if (!m.tcp || !m.ipSrc) return; var k = ck(m), c = C[k] || (C[k] = { a: p.rel_t, b: p.rel_t }); if (p.rel_t > c.b) c.b = p.rel_t; });
    var B = [['Under 1 s', 1], ['1 to 10 s', 10], ['10 to 60 s', 60], ['1 to 10 min', 600], ['10 min or more', Infinity]], n = B.map(function () { return 0; }), tot = 0;
    keys(C).forEach(function (k) { var d = C[k].b - C[k].a; for (var j = 0; j < B.length; j++) if (d < B[j][1]) { n[j]++; break; } tot++; });
    return { rows: tot ? B.map(function (b, j) { return { c: [b[0], n[j], (n[j] * 100 / tot).toFixed(1) + '%'] }; }) : [], sum: [['TCP connections', tot]], emptyNote: 'No TCP connections in this capture.' };
  };
  T.slices = function (P) {
    if (P.length < 2) return { rows: [], sum: [], emptyNote: 'Capture too short to split.' };
    var t0 = P[0].rel_t, t1 = P[P.length - 1].rel_t, d = (t1 - t0) / 10 || 1, S = []; for (var i = 0; i < 10; i++) S.push({ n: 0, b: 0, pr: {}, no: null, idx: -1 });
    P.forEach(function (p, i) { var j = Math.min(9, Math.floor((p.rel_t - t0) / d)), s = S[j]; if (j < 0) j = 0; s.n++; s.b += p.origLen || 0; var pr = (p.m && p.m.proto) || 'Unknown'; s.pr[pr] = (s.pr[pr] || 0) + 1; if (s.idx < 0) { s.idx = i; s.no = p.no; } });
    return { rows: S.map(function (s, j) { var top = sortBy(keys(s.pr), function (k) { return s.pr[k]; })[0] || ''; var r = { c: [(t0 + j * d).toFixed(3), (t0 + (j + 1) * d).toFixed(3), s.n, s.b, top] }; if (s.idx >= 0) { r.idx = s.idx; r.no = s.no; } return r; }), sum: [['Slice length (s)', d.toFixed(3)]] };
  };
  T.hostnames = function (P) {
    var N = {}; function add(n, src, p, i) { if (!n) return; n = n.toLowerCase().replace(/\.$/, ''); var x = N[n] || (N[n] = { n: n, src: {}, c: 0, no: p.no, idx: i }); x.src[src] = 1; x.c++; }
    P.forEach(function (p, i) { var m = p.m || {}; if (isQuery(m)) m.dnsNames.forEach(function (n) { add(n, 'DNS', p, i); }); if (m.sni) add(m.sni, 'TLS', p, i); if (m.host && m.method && !m.retrans) add(m.host.replace(/:\d+$/, ''), 'HTTP', p, i); });
    var r = sortBy(keys(N).map(function (k) { return N[k]; }), function (x) { return x.c; }).slice(0, 200);
    return { rows: r.map(function (x) { return { c: [x.n, keys(x.src).sort().join(' + '), x.c], idx: x.idx, no: x.no }; }), sum: [['Names', r.length]], emptyNote: 'No host names found in DNS, TLS or HTTP.' };
  };
  T.httperr = function (P) {
    var H = {}; var open = {}; P.forEach(function (p, i) { var m = p.m || {}; if (m.l4 !== 'tcp' || !m.ipSrc) return; var k = ck(m); if (m.method) { if (m.retrans) return; open[k] = (m.host || m.ipDst).replace(/:\d+$/, ''); var h = H[open[k]] || (H[open[k]] = { h: open[k], req: 0, e4: 0, e5: 0, no: p.no, idx: i }); h.req++; } else if (m.status && open[k]) { var x = H[open[k]]; if (x) { if (m.status >= 500) x.e5++; else if (m.status >= 400) x.e4++; } } });
    var r = sortBy(keys(H).map(function (k) { return H[k]; }), function (x) { return x.e4 + x.e5; });
    return { rows: r.map(function (x) { return { c: [x.h, x.req, x.e4, x.e5], idx: x.idx, no: x.no }; }), sum: [['Hosts', r.length]], emptyNote: 'No HTTP requests in this capture.' };
  };
  window.TabSharkPack2 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnsdomains', 'DNS domains', 'نطاقات DNS', ['Domain', 'Queries', 'Unique names', 'Clients'], 'Groups every DNS query by its main domain.', 'يجمع كل استعلامات DNS حسب النطاق الرئيسي.', { 'Domain': 'النطاق', 'Queries': 'الاستعلامات', 'Unique names': 'أسماء فريدة', 'Clients': 'العملاء', 'Domains': 'النطاقات', 'No DNS queries in this capture.': 'لا توجد استعلامات DNS في هذا الالتقاط.' }],
    ['dnsclients', 'DNS clients', 'عملاء DNS', ['Client', 'Queries', 'Unique names', 'Failed answers'], 'Which hosts ask DNS the most, and how many answers failed.', 'أي الأجهزة تسأل DNS أكثر، وكم إجابة فشلت.', { 'Client': 'العميل', 'Failed answers': 'إجابات فاشلة', 'Clients asking DNS': 'أجهزة تسأل DNS' }],
    ['hostlife', 'Host first and last seen', 'ظهور الأجهزة أول وآخر مرة', ['Host', 'First seen (s)', 'Last seen (s)', 'Active (s)', 'Packets'], 'When each host appears in the capture and for how long.', 'متى يظهر كل جهاز في الالتقاط ولمدة كم.', { 'First seen (s)': 'أول ظهور (ث)', 'Last seen (s)': 'آخر ظهور (ث)', 'Active (s)': 'مدة النشاط (ث)', 'Hosts': 'الأجهزة' }],
    ['srcports', 'New connections per server', 'اتصالات جديدة لكل خادم', ['Client to server', 'New connections', 'Different source ports', 'Verdict'], 'Counts how many new connections a client opens to the same server port. Many can mean a scan or a busy app.', 'يعد الاتصالات الجديدة من عميل لنفس منفذ الخادم. العدد الكبير قد يعني فحصاً أو تطبيقاً نشيطاً.', { 'Client to server': 'من العميل إلى الخادم', 'New connections': 'اتصالات جديدة', 'Different source ports': 'منافذ مصدر مختلفة', 'Verdict': 'الحكم', 'Many connections': 'اتصالات كثيرة', 'Normal': 'طبيعي', 'Client and server pairs': 'أزواج عميل وخادم', 'No new TCP connections in this capture.': 'لا توجد اتصالات TCP جديدة في هذا الالتقاط.' }],
    ['peers', 'Host reach', 'مدى وصول الأجهزة', ['Host', 'Different hosts contacted', 'Different ports contacted', 'Packets sent', 'Verdict'], 'How many different hosts and ports each host talks to. A very wide reach can mean scanning or worm-like behavior.', 'مع كم جهاز ومنفذ مختلف يتحدث كل جهاز. الوصول الواسع جداً قد يعني فحصاً أو سلوك دودة.', { 'Different hosts contacted': 'أجهزة مختلفة تم الاتصال بها', 'Different ports contacted': 'منافذ مختلفة', 'Packets sent': 'حزم مرسلة', 'Wide reach': 'وصول واسع', 'Sending hosts': 'أجهزة مرسلة' }],
    ['hostproto', 'Protocols per host', 'البروتوكولات لكل جهاز', ['Host', 'Packets', 'Top protocols'], 'The busiest hosts and which protocols they use.', 'أنشط الأجهزة وأي البروتوكولات تستخدم.', { 'Top protocols': 'أهم البروتوكولات', 'Hosts shown': 'أجهزة معروضة' }],
    ['conndir', 'Connection direction', 'اتجاه بيانات الاتصال', ['Connection', 'Client to server (bytes)', 'Server to client (bytes)', 'Pattern'], 'TCP payload bytes each way. Mostly upload from a client can mean a file or data leaving.', 'بايتات بيانات TCP في كل اتجاه. الرفع الكثير من العميل قد يعني خروج ملف أو بيانات.', { 'Client to server (bytes)': 'من العميل للخادم (بايت)', 'Server to client (bytes)': 'من الخادم للعميل (بايت)', 'Pattern': 'النمط', 'Mostly upload': 'رفع غالباً', 'Mostly download': 'تنزيل غالباً', 'Balanced': 'متوازن', 'Connections with data': 'اتصالات بها بيانات', 'No TCP payload in this capture.': 'لا توجد بيانات TCP في هذا الالتقاط.' }],
    ['conndur', 'Connection lengths', 'أطوال الاتصالات', ['Length', 'Connections', 'Share'], 'How long TCP connections stay open.', 'كم تبقى اتصالات TCP مفتوحة.', { 'Length': 'المدة', 'Connections': 'الاتصالات', 'Under 1 s': 'أقل من ثانية', '1 to 10 s': '1 إلى 10 ثوان', '10 to 60 s': '10 إلى 60 ثانية', '1 to 10 min': '1 إلى 10 دقائق', '10 min or more': '10 دقائق أو أكثر', 'TCP connections': 'اتصالات TCP', 'No TCP connections in this capture.': 'لا توجد اتصالات TCP في هذا الالتقاط.' }],
    ['slices', 'Capture in 10 slices', 'الالتقاط في 10 شرائح', ['From (s)', 'To (s)', 'Packets', 'Bytes', 'Main protocol'], 'Splits the capture into 10 equal time slices to show where the activity is.', 'يقسم الالتقاط إلى 10 شرائح زمنية متساوية لإظهار مكان النشاط.', { 'From (s)': 'من (ث)', 'To (s)': 'إلى (ث)', 'Main protocol': 'البروتوكول الرئيسي', 'Slice length (s)': 'طول الشريحة (ث)', 'Capture too short to split.': 'الالتقاط قصير جداً للتقسيم.' }],
    ['hostnames', 'Host names seen', 'أسماء المضيفين الظاهرة', ['Name', 'Seen in', 'Times'], 'Every name found in DNS queries, TLS server names and HTTP Host headers, in one list.', 'كل اسم موجود في استعلامات DNS وأسماء خوادم TLS وترويسات Host في HTTP، في قائمة واحدة.', { 'Name': 'الاسم', 'Seen in': 'ظهر في', 'Times': 'المرات', 'Names': 'الأسماء', 'No host names found in DNS, TLS or HTTP.': 'لا توجد أسماء في DNS أو TLS أو HTTP.' }],
    ['httperr', 'HTTP errors by host', 'أخطاء HTTP لكل مضيف', ['Host', 'Requests', 'Client errors (4xx)', 'Server errors (5xx)'], 'Counts HTTP error responses for each host.', 'يعد استجابات أخطاء HTTP لكل مضيف.', { 'Requests': 'الطلبات', 'Client errors (4xx)': 'أخطاء العميل (4xx)', 'Server errors (5xx)': 'أخطاء الخادم (5xx)', 'No HTTP requests in this capture.': 'لا توجد طلبات HTTP في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p2' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
