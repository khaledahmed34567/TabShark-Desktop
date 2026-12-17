/* TabShark pack 59 (web + desktop): repeated name questions, servers that speak first, DNS answers
   nobody asked for, several subnets on one wire, and very regular heartbeats. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, ACK = 0x10;
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : 0; }
  function isLocal(ip) { return /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip || ''); }
  function qt(d) { return d && d.qtype !== undefined ? String(d.qtype) : '?'; }

  /* The same device asking the same name over and over. A cache would have answered after the first. */
  T.dnsrepeat = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr) return;
      var name = (m.dnsNames || []).join(' '); if (!name) return;
      var k = (m.ipSrc || '?') + '|' + name + '|' + qt(m.dns);
      var r = st[k]; if (!r) { r = st[k] = { dev: m.ipSrc || '?', name: name, t: qt(m.dns), n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return r.n >= 5; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.dev, r.name, r.t, r.n], idx: r.idx, no: r.no }; }),
      sum: [['Repeated questions', rows.length]],
      emptyNote: 'No device asks the same name five or more times.'
    };
  };

  /* In most protocols the client speaks first. SSH, SMTP, FTP and others have the server say hello
     first. Needs the SYN to be in the capture, so the roles are known. */
  T.serverfirst = function (P) {
    var flows = {}, st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t) return;
      var a = ep(m, 'ipSrc', 'sp'), b = ep(m, 'ipDst', 'dp'), key = a < b ? a + '|' + b : b + '|' + a;
      var f = flows[key];
      if (!f) { if (!(t.flags & SYN) || (t.flags & ACK)) return; f = flows[key] = { client: a, server: b, done: false }; return; }
      if (f.done || !(t.len > 0)) return;
      f.done = true;
      if (a === f.server) {
        var r = st[f.server]; if (!r) { r = st[f.server] = { k: f.server, n: 0, idx: i, no: p.no }; order.push(f.server); }
        r.n++;
      }
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.n], idx: r.idx, no: r.no }; }),
      sum: [['Servers that speak first', rows.length]],
      emptyNote: 'In every connection here the client sent the first data.'
    };
  };

  /* A DNS answer whose question this capture never heard: late start, or something replying to a
     query it did not get. */
  T.dnsunsol = function (P) {
    var asked = {}, st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns) return;
      if (!m.dns.qr) { asked[(m.ipSrc || '?') + '|' + (m.ipDst || '?') + '|' + m.dns.id] = 1; return; }
      if (asked[(m.ipDst || '?') + '|' + (m.ipSrc || '?') + '|' + m.dns.id]) return;
      var k = (m.ipSrc || '?') + '>' + (m.ipDst || '?');
      var r = st[k]; if (!r) { r = st[k] = { a: m.ipSrc || '?', b: m.ipDst || '?', n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.a, r.b, r.n], idx: r.idx, no: r.no }; }),
      sum: [['Answers without a question', rows.reduce(function (s, r) { return s + r.n; }, 0)]],
      emptyNote: 'Every DNS answer here matches a question the capture heard.'
    };
  };

  /* Local IPv4 addresses grouped by /24. Two or more groups on one capture means devices from
     different subnets share the wire, or the capture was taken past a router. */
  T.subnets = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var ip = (p.m || {}).ipSrc;
      if (!ip || !isLocal(ip) || ip.indexOf(':') >= 0) return;
      var o = ip.split('.'), k = o[0] + '.' + o[1] + '.' + o[2] + '.0/24';
      var r = st[k]; if (!r) { r = st[k] = { k: k, d: {}, idx: i, no: p.no }; order.push(k); }
      r.d[ip] = 1;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return Object.keys(b.d).length - Object.keys(a.d).length; });
    if (rows.length < 2) rows = [];
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, Object.keys(r.d).length], idx: r.idx, no: r.no }; }),
      sum: [['Subnets', rows.length]],
      emptyNote: 'Every local sender here is in one /24 subnet, or there are fewer than two.'
    };
  };

  /* Packets that arrive at almost exactly the same interval. People do not click that evenly;
     timers and heartbeats do. Needs 6 or more packets, an average gap of 1 s or more, and gaps
     within 10% of each other. */
  T.beacon = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst || !m.dp || !m.sp) return;
      var k = m.ipSrc + ' > ' + ep(m, 'ipDst', 'dp');
      var r = st[k]; if (!r) { r = st[k] = { k: k, t: [], idx: i, no: p.no }; order.push(k); }
      r.t.push(rel(p));
    });
    var rows = [];
    order.forEach(function (k) {
      var r = st[k], t = r.t.slice().sort(function (a, b) { return a - b; });
      if (t.length < 6) return;
      var g = [], j; for (j = 1; j < t.length; j++) g.push(t[j] - t[j - 1]);
      var mean = g.reduce(function (s, x) { return s + x; }, 0) / g.length;
      if (mean < 1) return;
      var sd = Math.sqrt(g.reduce(function (s, x) { return s + (x - mean) * (x - mean); }, 0) / g.length);
      if (sd / mean > 0.1) return;
      rows.push({ c: [r.k, t.length, mean.toFixed(2) + (document.documentElement.lang && String(document.documentElement.lang).slice(0, 2) === 'ar' ? ' \u062b\u0627\u0646\u064a\u0629' : ' s')], idx: r.idx, no: r.no, n: t.length });
    });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20),
      sum: [['Regular heartbeats', rows.length]],
      emptyNote: 'No sender here keeps a clock-regular rhythm.'
    };
  };

  window.TabSharkPack59 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnsrepeat', 'Names asked again and again', 'أسماء تُسأل مراراً',
      ['Device', 'Name', 'Type', 'Times'],
      'The same device asking the same name over and over. A cache would have answered after the first time. Listed from 5 questions.',
      'الجهاز نفسه يسأل عن الاسم نفسه مراراً. الذاكرة المؤقتة كانت ستجيب بعد المرة الأولى. تُعرض من 5 أسئلة.',
      { 'Device': 'الجهاز', 'Name': 'الاسم', 'Type': 'النوع', 'Times': 'المرات', 'Repeated questions': 'أسئلة متكررة',
        'No device asks the same name five or more times.': 'لا جهاز يسأل عن الاسم نفسه خمس مرات أو أكثر.' }],
    ['serverfirst', 'Servers that speak first', 'خوادم تتكلم أولاً',
      ['Server', 'Connections'],
      'In most protocols the client speaks first. SSH, SMTP and FTP have the server say hello first. Needs the SYN in the capture, so the roles are known.',
      'في معظم البروتوكولات يتكلم العميل أولاً. أما SSH وSMTP وFTP فيبدأ الخادم بالتحية. يلزم وجود SYN في الالتقاط ليُعرف الدوران.',
      { 'Server': 'الخادم', 'Connections': 'الاتصالات', 'Servers that speak first': 'خوادم تتكلم أولاً',
        'In every connection here the client sent the first data.': 'في كل اتصال هنا أرسل العميل أول بيانات.' }],
    ['dnsunsol', 'DNS answers nobody asked for', 'إجابات DNS بلا سؤال',
      ['Answered by', 'To', 'Answers'],
      'A DNS answer whose question this capture never heard: a late start, or something replying to a query it did not get.',
      'إجابة DNS لم يسمع هذا الالتقاط سؤالها: بداية متأخرة، أو شيء يرد على استعلام لم يصله.',
      { 'Answered by': 'أجاب', 'To': 'إلى', 'Answers': 'الإجابات', 'Answers without a question': 'إجابات بلا سؤال',
        'Every DNS answer here matches a question the capture heard.': 'كل إجابة DNS هنا تطابق سؤالاً سمعه الالتقاط.' }],
    ['subnets', 'Subnets on this wire', 'الشبكات الفرعية على هذا السلك',
      ['Subnet', 'Devices'],
      'Local IPv4 senders grouped by /24. Two or more groups means devices from different subnets share the wire, or the capture was taken past a router.',
      'مرسلو IPv4 المحليون مجمعين حسب /24. مجموعتان أو أكثر تعني أن أجهزة من شبكات فرعية مختلفة تتشارك السلك، أو أن الالتقاط أُخذ خلف موجّه.',
      { 'Subnet': 'الشبكة الفرعية', 'Devices': 'الأجهزة', 'Subnets': 'الشبكات الفرعية',
        'Every local sender here is in one /24 subnet, or there are fewer than two.': 'كل مرسل محلي هنا في شبكة فرعية /24 واحدة، أو هناك أقل من اثنتين.' }],
    ['beacon', 'Clock-regular heartbeats', 'نبضات منتظمة كالساعة',
      ['Sender and target', 'Packets', 'Average gap'],
      'Packets arriving at almost exactly the same interval. People do not click that evenly; timers and heartbeats do. Needs 6 or more packets, a gap of 1 second or more, and gaps within 10% of each other.',
      'حزم تصل بفاصل شبه متطابق. الناس لا ينقرون بهذا الانتظام؛ المؤقتات والنبضات تفعل. يلزم 6 حزم أو أكثر وفاصل ثانية فأكثر وفوارق ضمن 10٪.',
      { 'Sender and target': 'المرسل والهدف', 'Packets': 'الحزم', 'Average gap': 'متوسط الفاصل', 'Regular heartbeats': 'نبضات منتظمة',
        'No sender here keeps a clock-regular rhythm.': 'لا مرسل هنا يحافظ على إيقاع منتظم كالساعة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p59' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
