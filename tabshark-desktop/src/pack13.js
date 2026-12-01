/* TabShark pack 13 (web): where to look first, getting started, DHCP messages, TTL changes, short connections. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var RISKY = { 21: 'FTP', 23: 'Telnet', 135: 'RPC', 139: 'NetBIOS', 445: 'SMB', 1433: 'SQL Server', 3306: 'MySQL', 3389: 'RDP', 5900: 'VNC', 2375: 'Docker API' };
  var PLAIN = { 21: 'FTP', 23: 'Telnet', 25: 'SMTP', 80: 'HTTP', 110: 'POP3', 143: 'IMAP' };
  var T = {};
  T.triage = function (P) {
    var hi = [], me = [], lo = [];
    var dnsFail = 0, dnsIdx = -1, dnsNo = 0, rst = 0, rstIdx = -1, rstNo = 0, rt = 0, rtIdx = -1, rtNo = 0, err = 0, errIdx = -1, errNo = 0;
    var risky = 0, riskyIdx = -1, riskyNo = 0, riskyName = '', plain = 0, plainIdx = -1, plainNo = 0, plainName = '';
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp;
      if (m.dns && m.dns.qr && m.dns.rc) { dnsFail++; if (dnsIdx < 0) { dnsIdx = i; dnsNo = p.no; } }
      if (t && (t.flags & 4)) { rst++; if (rstIdx < 0) { rstIdx = i; rstNo = p.no; } }
      if (m.retrans) { rt++; if (rtIdx < 0) { rtIdx = i; rtNo = p.no; } }
      if (m.errKind) { err++; if (errIdx < 0) { errIdx = i; errNo = p.no; } }
      var port = (m.sp || 0) < (m.dp || 0) ? (m.sp || 0) : (m.dp || 0);
      if (RISKY[port] && t && (t.flags & 18) === 2) { risky++; if (riskyIdx < 0) { riskyIdx = i; riskyNo = p.no; riskyName = RISKY[port]; } }
      if (PLAIN[port] && t && t.len > 0) { plain++; if (plainIdx < 0) { plainIdx = i; plainNo = p.no; plainName = PLAIN[port]; } }
    });
    function push(list, sev, name, n, idx, no) { if (n > 0) list.push({ sev: sev, name: name, n: n, idx: idx < 0 ? 0 : idx, no: no }); }
    push(hi, 'High', 'Risky service contacted' + (riskyName ? ' (' + riskyName + ')' : ''), risky, riskyIdx, riskyNo);
    push(hi, 'High', 'Failed DNS lookups', dnsFail, dnsIdx, dnsNo);
    push(me, 'Medium', 'Connections reset', rst, rstIdx, rstNo);
    push(me, 'Medium', 'Unencrypted traffic' + (plainName ? ' (' + plainName + ')' : ''), plain, plainIdx, plainNo);
    push(me, 'Medium', 'Packets flagged as errors', err, errIdx, errNo);
    push(lo, 'Low', 'Retransmitted packets', rt, rtIdx, rtNo);
    var rows = hi.concat(me, lo);
    return { rows: rows.map(function (r) { return { c: [r.sev, r.name, r.n], idx: r.idx, no: r.no, tr: [0] }; }),
      sum: [['Things to look at', rows.length]],
      emptyNote: 'Nothing stood out: no risky services, DNS failures, resets, plain traffic, errors or retransmissions.' };
  };
  T.steps = function (P) {
    var rows = [
      ['1', 'Open a capture', 'Use Open and pick a .pcap or .pcapng file. It is read on your computer and never uploaded.'],
      ['2', 'Check the health score', 'The health score tells you at a glance whether the capture looks clean or has problems.'],
      ['3', 'Read the plain summary', 'A short explanation of what happened in the capture, in English or Arabic.'],
      ['4', 'See where to look first', 'A ranked list of the few things worth checking, with a jump to the packet.'],
      ['5', 'Export what you need', 'Every table has Download CSV, and the report tools copy a text or Markdown version.']
    ];
    return { rows: rows.map(function (r) { return { c: r }; }), sum: [['Packets in this capture', (P || []).length]], emptyNote: '' };
  };
  T.dhcp = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, inf = m.info || '', pr = m.proto || '';
      if (!/DHCP/.test(pr) && !/DHCP/.test(inf)) return;
      var type = /DHCP\s*(Discover|Offer|Request|Ack|NAK|Release|Inform)/i.exec(inf);
      var k = (type ? type[1] : 'Other') + '|' + (m.ipSrc || '');
      var r = by[k]; if (!r) { r = by[k] = { type: type ? type[1] : 'Other', client: m.ipSrc || '', n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.type, r.client, r.n], idx: r.idx, no: r.no, tr: [0, 1] }; }),
      sum: [['DHCP messages', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'No DHCP messages in this capture.' };
  };
  T.ttlchange = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = m.ipSrc, ttl = m.ttl; if (!ip || !ttl || m.ipv === 6) return;
      var r = by[ip]; if (!r) { r = by[ip] = { ip: ip, t: {}, first: ttl, idx: i, no: p.no, n: 0 }; order.push(ip); }
      r.t[ttl] = (r.t[ttl] || 0) + 1; r.n++;
    });
    var rows = order.map(function (k) { return by[k]; }).filter(function (r) { return keys(r.t).length > 1; })
      .sort(function (a, b) { return keys(b.t).length - keys(a.t).length; });
    return { rows: rows.map(function (r) { return { c: [r.ip, keys(r.t).sort(function (a, b) { return a - b; }).join(', '), r.first, r.n], idx: r.idx, no: r.no, tr: [1] }; }),
      sum: [['Hosts with a changing TTL', rows.length]],
      emptyNote: 'Every host kept one TTL value in this capture.' };
  };
  T.shortconn = function (P) {
    var open = {}, rows = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t) return;
      var f = t.flags || 0, ck = m.ipSrc + '>' + m.ipDst + ':' + m.dp;
      if ((f & 18) === 2) { open[ck] = { t: p.rel_t, ip: m.ipDst, port: m.dp, idx: i, no: p.no }; return; }
      if (!(f & 1) && !(f & 4)) return;
      var back = m.ipDst + '>' + m.ipSrc + ':' + m.sp, o = open[back]; if (!o) return;
      var ms = (p.rel_t - o.t) * 1000; if (ms > 1000) return;
      rows.push({ s: o.ip + ':' + o.port, ms: ms, why: (f & 4) ? 'reset' : 'closed', idx: o.idx, no: o.no });
    });
    rows.sort(function (a, b) { return a.ms - b.ms; });
    return { rows: rows.map(function (r) { return { c: [r.s, r.ms.toFixed(1), r.why], idx: r.idx, no: r.no, tr: [1, 2] }; }),
      sum: [['Connections under one second', rows.length]],
      emptyNote: 'No connection ended within a second of starting.' };
  };
  window.TabSharkPack13 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['triage', 'Where to look first', 'من أين تبدأ', ['Level', 'What was seen', 'Packets'], 'The few things worth checking first, ranked by how much they matter, each with a jump to the packet.', 'أهم الأشياء التي تستحق الفحص أولاً، مرتبة حسب أهميتها، مع انتقال إلى الحزمة.', { 'Level': 'المستوى', 'What was seen': 'ما ظهر', 'Packets': 'الحزم', 'High': 'مرتفع', 'Medium': 'متوسط', 'Low': 'منخفض', 'Things to look at': 'أشياء للفحص', 'Risky service contacted': 'خدمة خطرة تم التواصل معها', 'Failed DNS lookups': 'عمليات بحث DNS فاشلة', 'Connections reset': 'اتصالات أُعيد ضبطها', 'Unencrypted traffic': 'حركة غير مشفرة', 'Packets flagged as errors': 'حزم معلَّمة كأخطاء', 'Retransmitted packets': 'حزم أُعيد إرسالها', 'Nothing stood out: no risky services, DNS failures, resets, plain traffic, errors or retransmissions.': 'لا شيء لافت: لا خدمات خطرة ولا فشل DNS ولا إعادة ضبط ولا حركة غير مشفرة ولا أخطاء ولا إعادة إرسال.' }],
    ['steps', 'Getting started', 'البداية', ['Step', 'What to do'], 'A short path through the app for a first capture.', 'مسار قصير داخل التطبيق لأول التقاط.', { 'Step': 'الخطوة', 'What to do': 'ما تفعله', 'Packets in this capture': 'حزم في هذا الالتقاط', 'Open a capture': 'افتح التقاطاً', 'Use Open and pick a .pcap or .pcapng file. It is read on your computer and never uploaded.': 'استخدم Open واختر ملف .pcap أو .pcapng. يُقرأ على جهازك ولا يُرفع أبداً.', 'Check the health score': 'تحقق من درجة السلامة', 'The health score tells you at a glance whether the capture looks clean or has problems.': 'درجة السلامة تخبرك بنظرة واحدة إن كان الالتقاط نظيفاً أم به مشاكل.', 'Read the plain summary': 'اقرأ الملخص المبسط', 'A short explanation of what happened in the capture, in English or Arabic.': 'شرح قصير لما حدث في الالتقاط، بالعربية أو الإنجليزية.', 'See where to look first': 'اعرف من أين تبدأ', 'A ranked list of the few things worth checking, with a jump to the packet.': 'قائمة مرتبة بأهم الأشياء التي تستحق الفحص، مع انتقال إلى الحزمة.', 'Export what you need': 'صدّر ما تحتاجه', 'Every table has Download CSV, and the report tools copy a text or Markdown version.': 'كل جدول فيه تنزيل CSV، وأدوات التقرير تنسخ نسخة نصية أو Markdown.' }],
    ['dhcp', 'DHCP messages', 'رسائل DHCP', ['Message', 'From', 'Times'], 'Who asked for a network address and how the exchange went.', 'من طلب عنوان شبكة وكيف سار التبادل.', { 'Message': 'الرسالة', 'From': 'من', 'Times': 'المرات', 'DHCP messages': 'رسائل DHCP', 'No DHCP messages in this capture.': 'لا توجد رسائل DHCP في هذا الالتقاط.' }],
    ['ttlchange', 'Hosts with a changing TTL', 'أجهزة يتغير TTL لديها', ['Host', 'TTL values', 'First TTL', 'Packets'], 'A host that suddenly reports a different TTL may have changed route, or may not be the same device.', 'الجهاز الذي يظهر بقيمة TTL مختلفة قد غيّر مساره، أو قد لا يكون نفس الجهاز.', { 'Host': 'الجهاز', 'TTL values': 'قيم TTL', 'First TTL': 'أول TTL', 'Packets': 'الحزم', 'Hosts with a changing TTL': 'أجهزة يتغير TTL لديها', 'Every host kept one TTL value in this capture.': 'كل جهاز حافظ على قيمة TTL واحدة في هذا الالتقاط.' }],
    ['shortconn', 'Connections under one second', 'اتصالات أقل من ثانية', ['Server', 'Duration (ms)', 'Ended by'], 'Connections that opened and closed almost at once: refused, blocked or abandoned.', 'اتصالات فُتحت وأُغلقت فوراً: مرفوضة أو محجوبة أو متروكة.', { 'Server': 'الخادم', 'Duration (ms)': 'المدة (م.ث)', 'Ended by': 'أنهاها', 'reset': 'إعادة ضبط', 'closed': 'إغلاق', 'Connections under one second': 'اتصالات أقل من ثانية', 'No connection ended within a second of starting.': 'لم ينتهِ أي اتصال خلال ثانية من بدايته.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p13' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
