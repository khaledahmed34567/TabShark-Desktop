/* TabShark pack 3 (web + desktop): security-minded tools and a checklist. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function sortBy(a, f) { return a.sort(function (x, y) { return f(y) - f(x); }); }
  function kind(ip) {
    if (!ip) return 'other'; var p = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip); if (!p) return /^f[cd]|^fe80/i.test(ip) ? 'internal' : /^ff/i.test(ip) ? 'multicast' : 'external'; var a = +p[1], b = +p[2];
    if (a >= 224 && a <= 239) return 'multicast'; if (ip === '255.255.255.255' || +p[4] === 255) return 'multicast'; if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127) return 'internal'; return 'external';
  }
  var RISK = { 21: 'FTP (plain text)', 23: 'Telnet (plain text)', 69: 'TFTP', 135: 'Windows RPC', 139: 'NetBIOS', 161: 'SNMP', 445: 'SMB file sharing', 512: 'rexec', 513: 'rlogin', 514: 'rsh or syslog', 1433: 'SQL Server', 3306: 'MySQL', 3389: 'Remote Desktop', 5900: 'VNC remote screen', 5985: 'WinRM', 6667: 'IRC', 9050: 'Tor proxy' };
  var CLEAR = { 21: 'FTP', 23: 'Telnet', 25: 'SMTP', 80: 'HTTP', 110: 'POP3', 143: 'IMAP', 389: 'LDAP', 161: 'SNMP', 69: 'TFTP' };
  var LAT = { 22: 'SSH', 135: 'Windows RPC', 445: 'SMB', 3389: 'Remote Desktop', 5985: 'WinRM', 5900: 'VNC' };
  function isIp(h) { return /^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(h || ''); }
  var T = {};
  function serverPort(m) { return RISK[m.dp] || CLEAR[m.dp] || LAT[m.dp] ? m.dp : (RISK[m.sp] || CLEAR[m.sp] || LAT[m.sp] ? m.sp : null); }
  T.riskports = function (P) {
    var S = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc || !m.sp) return; var port = RISK[m.dp] ? m.dp : RISK[m.sp] ? m.sp : null; if (!port) return; var s = S[port] || (S[port] = { port: port, n: 0, b: 0, h: {}, no: p.no, idx: i }); s.n++; s.b += p.origLen || 0; s.h[m.ipSrc] = 1; s.h[m.ipDst] = 1; });
    var r = sortBy(keys(S).map(function (k) { return S[k]; }), function (x) { return x.n; });
    return { rows: r.map(function (s) { return { c: [s.port, RISK[s.port], s.n, s.b, keys(s.h).length], idx: s.idx, no: s.no, tr: [1] }; }), sum: [['Risky services seen', r.length]], emptyNote: 'No traffic on commonly abused or legacy service ports.' };
  };
  T.cleartext = function (P) {
    var S = {}; P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc || !(tc.len > 0)) return; var port = CLEAR[m.dp] ? m.dp : CLEAR[m.sp] ? m.sp : null; if (!port) return; var s = S[port] || (S[port] = { port: port, n: 0, b: 0, no: p.no, idx: i }); s.n++; s.b += tc.len; });
    var r = sortBy(keys(S).map(function (k) { return S[k]; }), function (x) { return x.b; });
    return { rows: r.map(function (s) { return { c: [CLEAR[s.port], s.port, s.n, s.b], idx: s.idx, no: s.no }; }), sum: [['Unencrypted data (bytes)', r.reduce(function (n, s) { return n + s.b; }, 0)]], emptyNote: 'No data sent over unencrypted services.' };
  };
  T.resolvers = function (P) {
    var R = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.dns || m.dns.qr || !m.ipDst) return; var r = R[m.ipDst] || (R[m.ipDst] = { ip: m.ipDst, q: 0, cl: {}, no: p.no, idx: i }); r.q++; r.cl[m.ipSrc] = 1; });
    var r = sortBy(keys(R).map(function (k) { return R[k]; }), function (x) { return x.q; });
    return { rows: r.map(function (x) { return { c: [x.ip, kind(x.ip) === 'internal' ? 'Local resolver' : 'Outside resolver', x.q, keys(x.cl).length], idx: x.idx, no: x.no, tr: [1] }; }), sum: [['Resolvers used', r.length]], emptyNote: 'No DNS queries in this capture.' };
  };
  T.extdest = function (P) {
    var D = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc) return; var s = kind(m.ipSrc), d = kind(m.ipDst), ext = s === 'internal' && d === 'external' ? m.ipDst : d === 'internal' && s === 'external' ? m.ipSrc : null; if (!ext) return; var x = D[ext] || (D[ext] = { ip: ext, n: 0, b: 0, no: p.no, idx: i, name: '' }); x.n++; x.b += p.origLen || 0; if (m.sni && !x.name) x.name = m.sni; if (m.host && m.method && !x.name) x.name = m.host.replace(/:\d+$/, ''); });
    var r = sortBy(keys(D).map(function (k) { return D[k]; }), function (x) { return x.b; }).slice(0, 100);
    return { rows: r.map(function (x) { return { c: [x.ip, x.name, x.n, x.b], idx: x.idx, no: x.no }; }), sum: [['Outside hosts', r.length]], emptyNote: 'No traffic between this network and outside hosts.' };
  };
  T.directip = function (P) {
    var H = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.method || !isIp(m.host)) return; var k = m.ipSrc + ' -> ' + m.host.replace(/:\d+$/, ''), h = H[k] || (H[k] = { k: k, n: 0, no: p.no, idx: i }); h.n++; });
    var r = sortBy(keys(H).map(function (k) { return H[k]; }), function (x) { return x.n; });
    return { rows: r.map(function (h) { return { c: [h.k, h.n], idx: h.idx, no: h.no }; }), sum: [['Requests straight to an IP address', r.reduce(function (n, h) { return n + h.n; }, 0)]], emptyNote: 'Every HTTP request used a host name.' };
  };
  T.nosni = function (P) {
    var H = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!/^(TLS|SSL)/i.test(m.proto || '') || !/Client Hello/.test(m.info || '') || m.sni || m.sniBad) return; var k = m.ipSrc + ' -> ' + m.ipDst + ':' + m.dp, h = H[k] || (H[k] = { k: k, n: 0, no: p.no, idx: i }); h.n++; });
    var r = sortBy(keys(H).map(function (k) { return H[k]; }), function (x) { return x.n; });
    return { rows: r.map(function (h) { return { c: [h.k, h.n], idx: h.idx, no: h.no }; }), sum: [['TLS connections without a server name', r.reduce(function (n, h) { return n + h.n; }, 0)]], emptyNote: 'Every TLS connection announced a server name.' };
  };
  T.lateral = function (P) {
    var L = {}; P.forEach(function (p, i) { var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc || (tc.flags & 18) !== 2 || !LAT[m.dp]) return; if (kind(m.ipSrc) !== 'internal' || kind(m.ipDst) !== 'internal') return; var k = m.ipSrc + '|' + m.dp, l = L[k] || (L[k] = { src: m.ipSrc, port: m.dp, dst: {}, n: 0, no: p.no, idx: i }); l.dst[m.ipDst] = 1; l.n++; });
    var r = sortBy(keys(L).map(function (k) { return L[k]; }), function (x) { return keys(x.dst).length; });
    return { rows: r.map(function (l) { var n = keys(l.dst).length; return { c: [l.src, LAT[l.port], keys(l.dst).length, l.n, n >= 3 ? 'Many machines' : 'Normal'], idx: l.idx, no: l.no, tr: [1, 4] }; }), sum: [['Internal admin connections', r.reduce(function (n, l) { return n + l.n; }, 0)]], emptyNote: 'No internal connections to admin services such as SMB, RDP, SSH or WinRM.' };
  };
  window.TabSharkPack3 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox, App = window.TabSharkInternals; if (!KIT || !TB || !App) return;
  var D = [
    ['riskports', 'Risky service ports', 'منافذ خدمات خطرة', ['Port', 'Service', 'Packets', 'Bytes', 'Hosts'], 'Traffic on ports that are legacy, unencrypted or often abused (Telnet, SMB, RDP, VNC and others).', 'حركة على منافذ قديمة أو غير مشفرة أو كثيرة الاستغلال (Telnet وSMB وRDP وVNC وغيرها).', { 'Port': 'المنفذ', 'Service': 'الخدمة', 'Hosts': 'الأجهزة', 'Risky services seen': 'خدمات خطرة ظهرت', 'No traffic on commonly abused or legacy service ports.': 'لا توجد حركة على منافذ قديمة أو شائعة الاستغلال.', 'FTP (plain text)': 'FTP (نص عادي)', 'Telnet (plain text)': 'Telnet (نص عادي)', 'TFTP': 'TFTP', 'Windows RPC': 'Windows RPC', 'NetBIOS': 'NetBIOS', 'SNMP': 'SNMP', 'SMB file sharing': 'مشاركة ملفات SMB', 'SQL Server': 'SQL Server', 'MySQL': 'MySQL', 'Remote Desktop': 'سطح المكتب البعيد', 'VNC remote screen': 'شاشة بعيدة VNC', 'WinRM': 'WinRM', 'IRC': 'IRC', 'Tor proxy': 'وسيط Tor', 'rexec': 'rexec', 'rlogin': 'rlogin', 'rsh or syslog': 'rsh أو syslog' }],
    ['cleartext', 'Unencrypted services', 'خدمات غير مشفرة', ['Service', 'Port', 'Data packets', 'Data (bytes)'], 'Data sent over services that do not encrypt it: HTTP, FTP, Telnet, POP3, IMAP, SMTP, LDAP, SNMP.', 'بيانات أُرسلت عبر خدمات لا تشفرها: HTTP وFTP وTelnet وPOP3 وIMAP وSMTP وLDAP وSNMP.', { 'Data packets': 'حزم بيانات', 'Data (bytes)': 'البيانات (بايت)', 'Unencrypted data (bytes)': 'بيانات غير مشفرة (بايت)', 'No data sent over unencrypted services.': 'لا توجد بيانات أُرسلت عبر خدمات غير مشفرة.' }],
    ['resolvers', 'DNS resolvers used', 'خوادم DNS المستخدمة', ['Resolver', 'Kind', 'Queries', 'Clients'], 'Which DNS servers are being asked. Outside resolvers can bypass local filtering and logging.', 'أي خوادم DNS يتم سؤالها. الخوادم الخارجية قد تتجاوز الفلترة والتسجيل المحلي.', { 'Resolver': 'خادم DNS', 'Kind': 'النوع', 'Local resolver': 'خادم محلي', 'Outside resolver': 'خادم خارجي', 'Resolvers used': 'خوادم DNS مستخدمة' }],
    ['extdest', 'Top outside destinations', 'أهم الوجهات الخارجية', ['Outside host', 'Name', 'Packets', 'Bytes'], 'The outside hosts this network talks to most, with a name when TLS or HTTP revealed one.', 'أكثر الأجهزة الخارجية تواصلاً مع هذه الشبكة، مع اسمها إن كشفه TLS أو HTTP.', { 'Outside host': 'جهاز خارجي', 'Name': 'الاسم', 'Outside hosts': 'أجهزة خارجية', 'No traffic between this network and outside hosts.': 'لا توجد حركة بين هذه الشبكة وأجهزة خارجية.' }],
    ['directip', 'HTTP requests to raw IPs', 'طلبات HTTP إلى عناوين IP مباشرة', ['Client to host', 'Requests'], 'HTTP requests whose Host is an IP address instead of a name. Malware and scanners often do this.', 'طلبات HTTP يكون فيها المضيف عنوان IP بدل اسم. البرمجيات الخبيثة وأدوات الفحص تفعل هذا كثيراً.', { 'Client to host': 'من العميل إلى المضيف', 'Requests straight to an IP address': 'طلبات مباشرة إلى عنوان IP', 'Every HTTP request used a host name.': 'كل طلبات HTTP استخدمت اسم مضيف.' }],
    ['nosni', 'TLS without server name', 'TLS بدون اسم الخادم', ['Connection', 'Client Hellos'], 'TLS connections that did not say which site they want (no SNI). Unusual for browsers.', 'اتصالات TLS لم تذكر أي موقع تريد (بدون SNI). غير معتاد للمتصفحات.', { 'Connection': 'الاتصال', 'Client Hellos': 'رسائل Client Hello', 'TLS connections without a server name': 'اتصالات TLS بدون اسم خادم', 'Every TLS connection announced a server name.': 'كل اتصال TLS أعلن اسم خادم.' }],
    ['lateral', 'Internal admin connections', 'اتصالات إدارية داخلية', ['From host', 'Service', 'Different machines', 'Connections', 'Verdict'], 'Internal machines opening SSH, SMB, RDP, WinRM, VNC or RPC to other internal machines. Many targets can mean lateral movement.', 'أجهزة داخلية تفتح SSH أو SMB أو RDP أو WinRM أو VNC أو RPC إلى أجهزة داخلية أخرى. كثرة الأهداف قد تعني حركة جانبية.', { 'From host': 'من الجهاز', 'Different machines': 'أجهزة مختلفة', 'Many machines': 'أجهزة كثيرة', 'Internal admin connections': 'اتصالات إدارية داخلية', 'No internal connections to admin services such as SMB, RDP, SSH or WinRM.': 'لا توجد اتصالات داخلية بخدمات إدارية مثل SMB وRDP وSSH وWinRM.', 'SSH': 'SSH', 'SMB': 'SMB', 'Verdict': 'الحكم', 'Normal': 'طبيعي' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p3' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
  /* checklist: runs the checks above and the earlier packs, one pass/warn line each */
  var esc = TB.esc, t = TB.t, P1 = window.TabSharkPack1 || {}, P2 = window.TabSharkPack2 || {};
  function checklist(P) {
    var C = [], add = function (n, bad, detail) { C.push({ n: n, bad: bad, d: detail }); };
    var a = T.riskports(P).rows.length; add('Risky service ports', a > 0, a);
    a = T.cleartext(P).rows.reduce(function (n, r) { return n + r.c[3]; }, 0); add('Unencrypted services', a > 0, a);
    a = T.resolvers(P).rows.filter(function (r) { return r.c[1] === 'Outside resolver'; }).length; add('DNS resolvers used', a > 0, a);
    a = T.directip(P).rows.length; add('HTTP requests to raw IPs', a > 0, a);
    a = T.nosni(P).rows.length; add('TLS without server name', a > 0, a);
    a = T.lateral(P).rows.filter(function (r) { return r.c[4] === 'Many machines'; }).length; add('Internal admin connections', a > 0, a);
    if (P1.stealth) { a = P1.stealth(P).rows.length; add('Stealth scan flags', a > 0, a); }
    if (P1.balance) { a = P1.balance(P).rows.filter(function (r) { return r.c[4] === 'Mostly uploads'; }).length; add('Upload and download balance', a > 0, a); }
    if (P1.seqissues) { a = P1.seqissues(P).rows.length; add('TCP sequence problems', a > 0, a); }
    if (P2.peers) { a = P2.peers(P).rows.filter(function (r) { return r.c[4] === 'Wide reach'; }).length; add('Host reach', a > 0, a); }
    if (P2.srcports) { a = P2.srcports(P).rows.filter(function (r) { return r.c[3] === 'Many connections'; }).length; add('New connections per server', a > 0, a); }
    return { rows: C.map(function (c) { return { c: [c.n, c.bad ? 'Review' : 'Pass', c.d], tr: [1] }; }), sum: [['Checks to review', C.filter(function (c) { return c.bad; }).length], ['Checks run', C.length]] };
  }
  T.checklist = checklist;
  var ar = { 'Review': 'راجع', 'Pass': 'سليم', 'Checks to review': 'فحوصات للمراجعة', 'Checks run': 'فحوصات تم تشغيلها', 'Check': 'الفحص', 'Result': 'النتيجة', 'Count': 'العدد' };
  KIT.define({ id: 'p3checklist', n: 'Security checklist', ar: 'قائمة فحص الأمان', cols: ['Check', 'Result', 'Count'], desc: 'Runs the security checks in one go and marks each one Pass or Review. Open the matching tool to see the details.', descAr: 'يشغّل فحوصات الأمان دفعة واحدة ويعلّم كل فحص بسليم أو مراجعة. افتح الأداة المناسبة لرؤية التفاصيل.', tr: ar, fn: checklist });
})();
