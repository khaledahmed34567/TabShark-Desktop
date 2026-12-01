/* TabShark pack 8 (web + desktop): DNS lookup time, connection setup time, silent ARP, bytes by service, protocol errors. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var SVC = { 20: 'FTP data', 21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS', 67: 'DHCP', 68: 'DHCP', 80: 'HTTP', 110: 'POP3', 123: 'NTP', 137: 'NetBIOS', 139: 'NetBIOS', 143: 'IMAP', 161: 'SNMP', 389: 'LDAP', 443: 'HTTPS', 445: 'SMB', 465: 'SMTPS', 500: 'IKE', 587: 'SMTP', 993: 'IMAPS', 995: 'POP3S', 1433: 'SQL Server', 1521: 'Oracle', 3306: 'MySQL', 3389: 'RDP', 5001: 'iperf', 5060: 'SIP', 5432: 'PostgreSQL', 5900: 'VNC', 6379: 'Redis', 8080: 'HTTP alt', 8443: 'HTTPS alt', 5353: 'mDNS', 1900: 'SSDP' };
  var T = {};
  T.dnslatency = function (P) {
    var open = {}, rows = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, d = m.dns;
      if (!d || d.id == null) return;
      var peer = d.qr ? m.ipSrc : m.ipDst, k = d.id + '|' + peer;
      if (!d.qr) { open[k] = { t: p.rel_t, name: (m.dnsNames && m.dnsNames[0]) || '', idx: i, no: p.no }; return; }
      var o = open[k]; if (!o) return; delete open[k];
      rows.push({ name: o.name || (m.dnsNames && m.dnsNames[0]) || '', rc: d.rcn || 'No error', ms: (p.rel_t - o.t) * 1000, idx: o.idx, no: o.no });
    });
    var lost = keys(open).length;
    rows.sort(function (a, b) { return b.ms - a.ms; });
    return { rows: rows.map(function (r) { return { c: [r.name, r.rc, r.ms.toFixed(3)], idx: r.idx, no: r.no, tr: [1] }; }),
      sum: [['Lookups answered', rows.length], ['Queries with no reply', lost]],
      emptyNote: 'No DNS queries in this capture.' };
  };
  T.setuptime = function (P) {
    var open = {}, by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t) return;
      var f = t.flags || m.flags || 0;
      if ((f & 18) === 2) { open[m.ipSrc + '>' + m.ipDst + ':' + m.dp + '/' + m.sp] = { t: p.rel_t, ip: m.ipDst, port: m.dp, idx: i, no: p.no }; return; }
      if ((f & 18) !== 18) return;
      var k = m.ipDst + '>' + m.ipSrc + ':' + m.sp + '/' + m.dp, o = open[k]; if (!o) return; delete open[k];
      var ms = (p.rel_t - o.t) * 1000, key = o.ip + ':' + o.port, r = by[key];
      if (!r) { r = by[key] = { key: key, n: 0, sum: 0, max: 0, idx: o.idx, no: o.no }; order.push(key); }
      r.n++; r.sum += ms; if (ms > r.max) r.max = ms;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.sum / b.n - a.sum / a.n; });
    return { rows: rows.map(function (r) { return { c: [r.key, r.n, (r.sum / r.n).toFixed(3), r.max.toFixed(3)], idx: r.idx, no: r.no, tr: [1] }; }),
      sum: [['Servers', rows.length], ['Setups measured', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'No completed TCP handshakes in this capture.' };
  };
  T.arpsilent = function (P) {
    var asks = {}, order = [], replies = {};
    P.forEach(function (p, i) {
      var m = p.m || {}; if (m.proto !== 'ARP') return;
      var inf = m.info || '';
      var w = /Who has (\S+) ?\? Tell (\S+)/i.exec(inf);
      if (w) { var k = w[1] + '|' + w[2]; if (!asks[k]) { asks[k] = { target: w[1], asker: w[2], n: 0, idx: i, no: p.no }; order.push(k); } asks[k].n++; return; }
      var r = /(\S+) is at ([0-9a-f:]{11,})/i.exec(inf);
      if (r) replies[r[1]] = 1;
    });
    var all = order.map(function (k) { return asks[k]; });
    var rows = all.filter(function (a) { return !replies[a.target]; }).sort(function (x, y) { return y.n - x.n; });
    return { rows: rows.map(function (a) { return { c: [a.target, a.asker, a.n], idx: a.idx, no: a.no }; }),
      sum: [['ARP requests', all.length], ['Answered', all.length - rows.length], ['No reply', rows.length]],
      emptyNote: 'No ARP requests in this capture.' };
  };
  T.bytesbyservice = function (P) {
    var by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, sp = m.sp || 0, dp = m.dp || 0; if (!sp || !dp) return;
      var port = sp < dp ? sp : dp, b = p.origLen || 0;
      var r = by[port]; if (!r) { r = by[port] = { port: port, b: 0, n: 0, idx: i, no: p.no }; order.push(port); }
      r.b += b; r.n++; total += b;
    });
    var rows = order.map(function (p) { return by[p]; }).sort(function (a, b) { return b.b - a.b; });
    return { rows: rows.map(function (r) { return { c: [r.port + (SVC[r.port] ? ' (' + SVC[r.port] + ')' : ''), r.b, r.n, total ? (r.b * 100 / total).toFixed(1) : '0.0'], idx: r.idx, no: r.no, tr: [3] }; }),
      sum: [['Service ports', rows.length], ['Bytes counted', total]],
      emptyNote: 'No port traffic in this capture.' };
  };
  T.errors = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, kind = m.errKind || (m.error ? 'Error' : ''); if (!kind) return;
      var r = by[kind]; if (!r) { r = by[kind] = { kind: kind, n: 0, idx: i, no: p.no, who: m.ipSrc || m.src || '', info: m.info || '' }; order.push(kind); }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.kind, r.who, r.n, r.info.slice(0, 70)], idx: r.idx, no: r.no, tr: [2] }; }),
      sum: [['Error kinds', rows.length], ['Packets flagged', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'No packets were flagged as errors in this capture.' };
  };
  window.TabSharkPack8 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnslatency', 'DNS lookup time', 'زمن استعلام DNS', ['Name', 'Result', 'Time (ms)'], 'How long each name lookup took from query to answer, slowest first.', 'كم استغرق كل استعلام اسم من السؤال حتى الإجابة، الأبطأ أولاً.', { 'Name': 'الاسم', 'Result': 'النتيجة', 'Time (ms)': 'الزمن (م.ث)', 'Lookups answered': 'استعلامات تمت الإجابة عليها', 'Queries with no reply': 'استعلامات بلا رد', 'No DNS queries in this capture.': 'لا توجد استعلامات DNS في هذا الالتقاط.', 'No error': 'بلا خطأ' }],
    ['setuptime', 'Connection setup time', 'زمن إنشاء الاتصال', ['Server', 'Connections', 'Average (ms)', 'Slowest (ms)'], 'Time from the first handshake packet to the server accepting, per server. Slow setup means a slow or far server.', 'الزمن من أول حزمة مصافحة حتى قبول الخادم، لكل خادم. الإنشاء البطيء يعني خادماً بطيئاً أو بعيداً.', { 'Server': 'الخادم', 'Connections': 'الاتصالات', 'Average (ms)': 'المتوسط (م.ث)', 'Slowest (ms)': 'الأبطأ (م.ث)', 'Servers': 'الخوادم', 'Setups measured': 'اتصالات مقاسة', 'No completed TCP handshakes in this capture.': 'لا توجد مصافحات TCP مكتملة في هذا الالتقاط.' }],
    ['arpsilent', 'ARP requests with no reply', 'طلبات ARP بلا رد', ['Device wanted', 'Asked by', 'Times asked'], 'Someone on the local network kept asking who owns an address and never got an answer. A device may be off, or the address unused.', 'أحد الأجهزة على الشبكة المحلية يسأل من يملك عنواناً ولا يحصل على رد. قد يكون الجهاز مغلقاً أو العنوان غير مستخدم.', { 'Device wanted': 'الجهاز المطلوب', 'Asked by': 'السائل', 'Times asked': 'مرات السؤال', 'ARP requests': 'طلبات ARP', 'Answered': 'تم الرد', 'No reply': 'بلا رد', 'No ARP requests in this capture.': 'لا توجد طلبات ARP في هذا الالتقاط.' }],
    ['bytesbyservice', 'Bytes by service', 'البايتات حسب الخدمة', ['Service port', 'Bytes', 'Packets', 'Share %'], 'Where the capture\'s bytes went by service port, so you can see what actually used the network.', 'إلى أين ذهبت بايتات الالتقاط حسب منفذ الخدمة، لترى ما استخدم الشبكة فعلاً.', { 'Service port': 'منفذ الخدمة', 'Bytes': 'البايتات', 'Packets': 'الحزم', 'Share %': 'النسبة %', 'Service ports': 'منافذ الخدمة', 'Bytes counted': 'بايتات محسوبة', 'No port traffic in this capture.': 'لا توجد حركة منافذ في هذا الالتقاط.' }],
    ['errors', 'Packets flagged as errors', 'حزم معلَّمة كأخطاء', ['Kind', 'From', 'Packets', 'Example'], 'Packets the dissector marked as broken or suspicious, grouped by kind.', 'الحزم التي عدّها المحلل تالفة أو مشبوهة، مجمّعة حسب النوع.', { 'Kind': 'النوع', 'From': 'من', 'Packets': 'الحزم', 'Example': 'مثال', 'Error kinds': 'أنواع الأخطاء', 'Packets flagged': 'حزم معلَّمة', 'No packets were flagged as errors in this capture.': 'لم تُعلَّم أي حزمة كخطأ في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p8' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
