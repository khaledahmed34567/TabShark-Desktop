/* TabShark pack 36 (web): risky service ports in use, DHCP requests and leases, an index of every table and its question. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var RISK = {
    21: 'FTP', 23: 'Telnet', 25: 'SMTP', 69: 'TFTP', 110: 'POP3', 139: 'NetBIOS', 143: 'IMAP',
    161: 'SNMP', 445: 'SMB', 512: 'rexec', 513: 'rlogin', 514: 'rsh', 873: 'rsync',
    1433: 'SQL Server', 2049: 'NFS', 3306: 'MySQL', 3389: 'RDP', 5432: 'PostgreSQL',
    5900: 'VNC', 6379: 'Redis', 27017: 'MongoDB'
  };
  var T = {};
  T.riskyports = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, port = RISK[m.dp] ? m.dp : (RISK[m.sp] ? m.sp : 0);
      if (!port) return;
      var h = H[port];
      if (!h) { h = H[port] = { p: port, s: RISK[port], n: 0, hosts: {}, idx: i, no: p.no }; order.push(port); }
      h.n++; if (m.ipSrc) h.hosts[m.ipSrc] = 1; if (m.ipDst) h.hosts[m.ipDst] = 1;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (h) { return { c: [h.p, h.s, keys(h.hosts).length, h.n], idx: h.idx, no: h.no }; }), sum: [['Risky services seen', rows.length]], emptyNote: 'None of the ports on the watch list appeared in this capture.' };
  };
  T.dhcp = function (P) {
    var H = {}, order = [], dev = {}, srv = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, a = m.sp, b = m.dp;
      if (a !== 67 && a !== 68 && b !== 67 && b !== 68) return;
      var req = a === 68 || b === 67;
      var client = req ? m.ipSrc : m.ipDst, server = req ? m.ipDst : m.ipSrc;
      if (!client || !server) return;
      var k = client + '|' + server, h = H[k];
      if (!h) { h = H[k] = { c: client, s: server, q: 0, r: 0, idx: i, no: p.no }; order.push(k); }
      if (req) h.q++; else h.r++;
      dev[client] = 1; srv[server] = 1;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return (b.q + b.r) - (a.q + a.r); }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.c, h.s, h.q, h.r], idx: h.idx, no: h.no }; }), sum: [['Devices asking', keys(dev).length], ['DHCP servers', keys(srv).length]], emptyNote: 'No DHCP traffic in this capture.' };
  };
  T.toolindex = function (P) {
    var KIT = window.TabSharkKit; if (!KIT || !KIT.list) return { rows: [], emptyNote: 'The tool index is not available.' };
    var all = KIT.list(P).sort(function (a, b) { return a.n < b.n ? -1 : a.n > b.n ? 1 : 0; });
    var found = all.filter(function (x) { return x.rows > 0; }).length;
    return { rows: all.map(function (x) { return { c: [x.n, x.desc, x.rows] }; }), sum: [['Tables', all.length], ['With results now', found]], emptyNote: 'No tables are registered.' };
  };
  window.TabSharkPack36 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['riskyports', 'Risky services in use', 'خدمات خطرة قيد الاستخدام', ['Port', 'Service', 'Hosts', 'Packets'], 'Ports on a watch list of services that are risky to keep open (Telnet, SMB, RDP, databases and similar), how many hosts used each and how much traffic it carried.', 'منافذ في قائمة مراقبة لخدمات خطر إبقاؤها مفتوحة (Telnet وSMB وRDP وقواعد البيانات وما شابه)، وعدد الأجهزة التي استخدمت كل منفذ وحجم حركته.', { 'Port': 'المنفذ', 'Service': 'الخدمة', 'Hosts': 'الأجهزة', 'Packets': 'الحزم', 'Risky services seen': 'خدمات خطرة ظهرت', 'None of the ports on the watch list appeared in this capture.': 'لم يظهر أي منفذ من قائمة المراقبة في هذا الالتقاط.' }],
    ['dhcp', 'Devices asking for an address', 'أجهزة تطلب عنواناً', ['Device', 'Server', 'Requests', 'Replies'], 'Who asked a DHCP server for an address and who answered. A device with requests and no replies never got an address, which explains a lot of silence.', 'من طلب عنواناً من خادم DHCP ومن أجاب. جهاز له طلبات بلا ردود لم يحصل على عنوان، وهذا يفسر صمتاً كثيراً.', { 'Device': 'الجهاز', 'Server': 'الخادم', 'Requests': 'الطلبات', 'Replies': 'الردود', 'Devices asking': 'أجهزة طلبت', 'DHCP servers': 'خوادم DHCP', 'No DHCP traffic in this capture.': 'لا توجد حركة DHCP في هذا الالتقاط.' }],
    ['toolindex', 'Every table and its question', 'كل جدول والسؤال الذي يجيب عنه', ['Table', 'What it shows', 'Rows now'], 'All the analysis tables in one place with the question each one answers, so you can find the right tool by reading instead of clicking through them.', 'كل جداول التحليل في مكان واحد مع السؤال الذي يجيب عنه كل جدول، لتجد الأداة المناسبة بالقراءة بدل التنقل بينها.', { 'Table': 'الجدول', 'What it shows': 'ما يعرضه', 'Rows now': 'الصفوف الآن', 'Tables': 'الجداول', 'With results now': 'لها نتائج الآن', 'No tables are registered.': 'لا توجد جداول مسجلة.', 'The tool index is not available.': 'فهرس الأدوات غير متاح.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p36' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
