/* TabShark pack 9 (web + desktop): device makers, senders vs receivers, packet size per conversation, service classes, unusual server ports. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var OUI = {
    '3c:22:fb': 'Apple', '00:1b:63': 'Apple', 'f0:18:98': 'Apple', 'a4:83:e7': 'Apple', 'dc:a9:04': 'Apple',
    'b8:27:eb': 'Raspberry Pi', 'dc:a6:32': 'Raspberry Pi', 'e4:5f:01': 'Raspberry Pi',
    'a4:2b:b0': 'TP-Link', '50:c7:bf': 'TP-Link', 'b0:be:76': 'TP-Link', '60:32:b1': 'TP-Link',
    '00:1a:2b': 'Cisco', '00:0c:29': 'VMware', '00:50:56': 'VMware', '08:00:27': 'VirtualBox',
    '00:15:5d': 'Hyper-V', 'ac:de:48': 'Private', '02:42:ac': 'Docker',
    'f4:f5:d8': 'Google', '3c:5a:b4': 'Google', 'f0:ef:86': 'Google', 'da:a1:19': 'Google',
    '44:65:0d': 'Amazon', 'f0:27:2d': 'Amazon', '74:c2:46': 'Amazon', '68:37:e9': 'Amazon',
    '18:65:90': 'Apple', '8c:85:90': 'Intel', '3c:97:0e': 'Intel', '00:1b:21': 'Intel', 'a4:bb:6d': 'Intel',
    '00:1c:42': 'Parallels', '00:16:3e': 'Xen', '52:54:00': 'QEMU',
    'e0:4f:43': 'Epson', '00:1e:c9': 'Dell', 'b8:2a:72': 'Dell', 'd0:67:e5': 'Dell',
    '3c:d9:2b': 'HP', '9c:b6:54': 'HP', '00:25:00': 'Apple', '00:26:bb': 'Apple',
    '34:97:f6': 'ASUSTek', '2c:56:dc': 'ASUSTek', 'f8:32:e4': 'ASUSTek',
    '64:16:66': 'Samsung', '8c:77:12': 'Samsung', 'e8:50:8b': 'Samsung', '5c:0a:5b': 'Samsung',
    '50:8f:4c': 'Xiaomi', '64:cc:2e': 'Xiaomi', '78:11:dc': 'Xiaomi',
    '00:e0:4c': 'Realtek', 'b4:2e:99': 'GIGA-BYTE'
  };
  function vendor(mac) {
    if (!mac) return '';
    var m = String(mac).toLowerCase();
    if (/^(ff:ff:ff|33:33|01:00:5e|01:80:c2)/.test(m)) return 'Broadcast or multicast';
    if (OUI[m.slice(0, 8)]) return OUI[m.slice(0, 8)];
    if (/^[02468ace]/.test(m.slice(0, 2))) return 'Locally administered (virtual or private)';
    return '';
  }
  var CLASS = { 20: 'File transfer', 21: 'File transfer', 22: 'Remote access', 23: 'Remote access', 25: 'Mail', 53: 'Name lookup', 67: 'Network setup', 68: 'Network setup', 80: 'Web', 110: 'Mail', 123: 'Time', 137: 'File sharing', 139: 'File sharing', 143: 'Mail', 161: 'Monitoring', 389: 'Directory', 443: 'Web', 445: 'File sharing', 465: 'Mail', 587: 'Mail', 993: 'Mail', 995: 'Mail', 1433: 'Database', 1521: 'Database', 3306: 'Database', 3389: 'Remote access', 5432: 'Database', 5900: 'Remote access', 6379: 'Database', 8080: 'Web', 8443: 'Web', 5353: 'Name lookup', 1900: 'Discovery' };
  var T = {};
  T.vendors = function (P) {
    var dev = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      [m.ethSrc, m.ethDst].forEach(function (mac) {
        if (!mac) return;
        var d = dev[mac];
        if (!d) { d = dev[mac] = { mac: mac, v: vendor(mac) || 'Not in the built-in list', n: 0, idx: i, no: p.no }; order.push(mac); }
        d.n++;
      });
    });
    var by = {}, vo = [];
    order.forEach(function (k) {
      var d = dev[k], r = by[d.v];
      if (!r) { r = by[d.v] = { v: d.v, n: 0, macs: 0, idx: d.idx, no: d.no }; vo.push(d.v); }
      r.n += d.n; r.macs++;
    });
    var rows = vo.map(function (v) { return by[v]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.v, r.macs, r.n], idx: r.idx, no: r.no, tr: [1, 2] }; }),
      sum: [['Makers seen', rows.length], ['Devices', order.length]],
      emptyNote: 'No Ethernet addresses in this capture.' };
  };
  T.senders = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, b = p.origLen || 0, s = m.ipSrc, d = m.ipDst; if (!s) return;
      var r = by[s]; if (!r) { r = by[s] = { ip: s, out: 0, in: 0, idx: i, no: p.no }; order.push(s); }
      r.out += b;
      if (d) { var q = by[d]; if (!q) { q = by[d] = { ip: d, out: 0, in: 0, idx: i, no: p.no }; order.push(d); } q.in += b; }
    });
    var rows = order.map(function (k) { return by[k]; }).filter(function (r) { return r.out > r.in; })
      .map(function (r) { r.ratio = r.in ? r.out / r.in : 0; return r; })
      .sort(function (a, b) { return b.out - a.out; });
    return { rows: rows.map(function (r) { return { c: [r.ip, r.out, r.in, r.in ? r.ratio.toFixed(1) : 'only sends'], idx: r.idx, no: r.no, tr: [1, 2, 3] }; }),
      sum: [['Hosts that send more than they receive', rows.length]],
      emptyNote: 'No host sent more than it received in this capture.' };
  };
  T.avgpacket = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, s = m.ipSrc, d = m.ipDst; if (!s || !d) return;
      var a = s + ':' + m.sp, b = d + ':' + m.dp, k = a < b ? a + ' \u2192 ' + b : b + ' \u2192 ' + a;
      var r = by[k]; if (!r) { r = by[k] = { k: k, n: 0, b: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; r.b += p.origLen || 0;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 40);
    return { rows: rows.map(function (r) { return { c: [r.k, r.n, r.b, (r.b / r.n).toFixed(0)], idx: r.idx, no: r.no, tr: [1, 2, 3] }; }),
      sum: [['Conversations', order.length], ['Smallest average', rows.length ? Math.min.apply(null, rows.map(function (r) { return Math.round(r.b / r.n); })) : 0]],
      emptyNote: 'No conversations in this capture.' };
  };
  T.portclasses = function (P) {
    var by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, sp = m.sp || 0, dp = m.dp || 0; if (!sp || !dp) return;
      var port = sp < dp ? sp : dp, cls = CLASS[port] || (port < 1024 ? 'Other well-known' : 'Other'), b = p.origLen || 0;
      var r = by[cls]; if (!r) { r = by[cls] = { cls: cls, b: 0, n: 0, ports: {}, idx: i, no: p.no }; order.push(cls); }
      r.b += b; r.n++; r.ports[port] = 1; total += b;
    });
    var rows = order.map(function (c) { return by[c]; }).sort(function (a, b) { return b.b - a.b; });
    return { rows: rows.map(function (r) { return { c: [r.cls, r.b, keys(r.ports).length, total ? (r.b * 100 / total).toFixed(1) : '0.0'], idx: r.idx, no: r.no, tr: [1, 3] }; }),
      sum: [['Classes', rows.length], ['Bytes counted', total]],
      emptyNote: 'No port traffic in this capture.' };
  };
  T.nonstd = function (P) {
    var by = {}, order = [], SVC = { 5001: 1, 8080: 1, 8443: 1, 5353: 1, 3306: 1, 5432: 1, 6379: 1, 3389: 1, 1433: 1, 1521: 1, 5900: 1, 1900: 1 };
    P.forEach(function (p, i) {
      var m = p.m || {}, sp = m.sp || 0, dp = m.dp || 0; if (!sp || !dp) return;
      var port = sp < dp ? sp : dp; if (port < 1024) return;
      var r = by[port]; if (!r) { r = by[port] = { port: port, n: 0, b: 0, idx: i, no: p.no, peers: {} }; order.push(port); }
      r.n++; r.b += p.origLen || 0; r.peers[(sp < dp ? m.ipDst : m.ipSrc)] = 1;
    });
    var rows = order.map(function (p) { return by[p]; }).filter(function (r) { return !SVC[r.port]; })
      .sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.port, keys(r.peers).length, r.n, r.b], idx: r.idx, no: r.no, tr: [1, 2, 3] }; }),
      sum: [['Unusual server ports', rows.length]],
      emptyNote: 'Every server port in this capture is a well-known or expected one.' };
  };
  window.TabSharkPack9 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['vendors', 'Device makers', 'مصنّعو الأجهزة', ['Maker', 'Devices', 'Packets'], 'Groups the Ethernet addresses by who made them, using a small built-in list of common makers.', 'يجمع عناوين Ethernet حسب من صنعها، باستخدام قائمة صغيرة للمصنّعين الشائعين.', { 'Maker': 'المصنّع', 'Devices': 'الأجهزة', 'Packets': 'الحزم', 'Makers seen': 'مصنّعون', 'Broadcast or multicast': 'بث أو مجموعة', 'Locally administered (virtual or private)': 'محلي (وهمي أو خاص)', 'Not in the built-in list': 'غير موجود في القائمة', 'No Ethernet addresses in this capture.': 'لا توجد عناوين Ethernet في هذا الالتقاط.' }],
    ['senders', 'Hosts that send more than they receive', 'أجهزة ترسل أكثر مما تستقبل', ['Host', 'Sent', 'Received', 'Sent / received'], 'Hosts whose outgoing bytes are larger than incoming, which can mean uploads, backups or data leaving the network.', 'الأجهزة التي تزيد بايتاتها الصادرة عن الواردة، وقد يعني ذلك رفع ملفات أو نسخاً احتياطياً أو خروج بيانات من الشبكة.', { 'Host': 'الجهاز', 'Sent': 'أرسل', 'Received': 'استقبل', 'Sent / received': 'أرسل / استقبل', 'only sends': 'يرسل فقط', 'Hosts that send more than they receive': 'أجهزة ترسل أكثر مما تستقبل', 'No host sent more than it received in this capture.': 'لا يوجد جهاز أرسل أكثر مما استقبل في هذا الالتقاط.' }],
    ['avgpacket', 'Average packet size per conversation', 'متوسط حجم الحزمة لكل محادثة', ['Conversation', 'Packets', 'Bytes', 'Average size'], 'Conversations made of many tiny packets are chatty; large averages mean bulk transfer.', 'المحادثات المكوّنة من حزم صغيرة كثيرة تكون كثيرة الكلام؛ المتوسط الكبير يعني نقلاً كبيراً.', { 'Conversation': 'المحادثة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Average size': 'متوسط الحجم', 'Conversations': 'المحادثات', 'Smallest average': 'أصغر متوسط', 'No conversations in this capture.': 'لا توجد محادثات في هذا الالتقاط.' }],
    ['portclasses', 'Traffic by service class', 'الحركة حسب فئة الخدمة', ['Class', 'Bytes', 'Ports', 'Share %'], 'Rolls the ports up into web, mail, file sharing, remote access, database and so on.', 'يجمع المنافذ في فئات: الويب، البريد، مشاركة الملفات، الوصول عن بعد، قواعد البيانات وغيرها.', { 'Class': 'الفئة', 'Bytes': 'البايتات', 'Ports': 'المنافذ', 'Share %': 'النسبة %', 'Web': 'الويب', 'Mail': 'البريد', 'File transfer': 'نقل الملفات', 'File sharing': 'مشاركة الملفات', 'Remote access': 'الوصول عن بعد', 'Database': 'قواعد البيانات', 'Name lookup': 'بحث الأسماء', 'Network setup': 'إعداد الشبكة', 'Time': 'الوقت', 'Monitoring': 'المراقبة', 'Directory': 'الدليل', 'Discovery': 'الاكتشاف', 'Other': 'أخرى', 'Other well-known': 'معروفة أخرى', 'Classes': 'الفئات', 'Bytes counted': 'بايتات محسوبة', 'No port traffic in this capture.': 'لا توجد حركة منافذ في هذا الالتقاط.' }],
    ['nonstd', 'Servers on unusual ports', 'خوادم على منافذ غير معتادة', ['Port', 'Peers', 'Packets', 'Bytes'], 'Connections served on a high port instead of the usual one, which can be a custom service or something hiding.', 'اتصالات تُخدم على منفذ عالٍ بدل المنفذ المعتاد، وقد تكون خدمة مخصصة أو شيئاً مخفياً.', { 'Port': 'المنفذ', 'Peers': 'الأقران', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Unusual server ports': 'منافذ خادم غير معتادة', 'Every server port in this capture is a well-known or expected one.': 'كل منافذ الخوادم في هذا الالتقاط معروفة أو متوقعة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p9' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
