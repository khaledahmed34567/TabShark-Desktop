/* TabShark pack 60 (web + desktop): web on unusual ports, repeated TLS handshakes, large UDP
   datagrams, who closes connections first, and devices that use several resolvers. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, ACK = 0x10, FIN = 0x01;
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  var WEB = { 80: 1, 8080: 1, 8000: 1, 8008: 1, 8888: 1, 3000: 1 };

  /* Plain HTTP requests to ports that are not the usual web ports: admin panels, dev servers, or
     something hiding in plain sight. */
  T.httpodd = function (P) {
    var st = {}, order = [], repeats = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.method || !m.dp || WEB[m.dp]) return;
      if (m.retrans) { repeats++; return; } /* the same request again, not another request */
      var k = ep(m, 'ipDst', 'dp');
      var r = st[k]; if (!r) { r = st[k] = { k: k, n: 0, host: m.host || '-', idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.n, r.host], idx: r.idx, no: r.no }; }),
      sum: [['Requests on unusual ports', rows.reduce(function (s, r) { return s + r.n; }, 0)], ['Servers', rows.length]].concat(repeats ? [['Repeated (not counted)', repeats]] : []),
      emptyNote: 'Every plain HTTP request here went to a usual web port.'
    };
  };

  /* The same device opening TLS to the same name again and again. Listed from 5 handshakes. */
  T.tlsrepeat = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.sni) return;
      var k = (m.ipSrc || '?') + '|' + m.sni;
      var r = st[k]; if (!r) { r = st[k] = { dev: m.ipSrc || '?', name: m.sni, n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return r.n >= 5; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.dev, r.name, r.n], idx: r.idx, no: r.no }; }),
      sum: [['Repeated handshakes', rows.length]],
      emptyNote: 'No device opens TLS to the same name five or more times.'
    };
  };

  /* UDP datagrams over 1200 bytes: QUIC, video, tunnels, or a transfer. */
  T.bigudp = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (m.tcp || !m.sp || !m.dp) return;
      var pr = (m.proto || '') + ' ' + (m.protos || []).join(' ');
      if (!/udp|dns|quic/i.test(pr)) return;
      var sz = p.origLen || 0; if (sz <= 1200) return;
      var k = ep(m, 'ipSrc', 'sp') + ' > ' + ep(m, 'ipDst', 'dp');
      var r = st[k]; if (!r) { r = st[k] = { k: k, n: 0, max: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; if (sz > r.max) r.max = sz;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return b.max - a.max; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.n, r.max + ' B'], idx: r.idx, no: r.no }; }),
      sum: [['Large UDP datagrams', rows.reduce(function (s, r) { return s + r.n; }, 0)]],
      emptyNote: 'No UDP datagram here is over 1200 bytes.'
    };
  };

  /* The side that sends the first FIN closes the connection politely. Counted per server, so you can
     see whether servers hang up or clients do. Needs the SYN in the capture. */
  T.closers = function (P) {
    var flows = {}, st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp; if (!t) return;
      var a = ep(m, 'ipSrc', 'sp'), b = ep(m, 'ipDst', 'dp'), key = a < b ? a + '|' + b : b + '|' + a;
      var f = flows[key];
      if (!f) { if ((t.flags & SYN) && !(t.flags & ACK)) flows[key] = { server: b, done: false }; return; }
      if (f.done || !(t.flags & FIN)) return;
      f.done = true;
      var r = st[f.server]; if (!r) { r = st[f.server] = { k: f.server, s: 0, c: 0, idx: i, no: p.no }; order.push(f.server); }
      if (a === f.server) r.s++; else r.c++;
    });
    var rows = order.map(function (k) { return st[k]; }).sort(function (a, b) { return (b.s + b.c) - (a.s + a.c); });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.s, r.c], idx: r.idx, no: r.no }; }),
      sum: [['Servers with clean closes', rows.length]],
      emptyNote: 'No connection here was closed with a FIN after its SYN was seen.'
    };
  };

  /* A device that asks different resolvers is configured with several, or switching. */
  T.devres = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || m.dns.qr || !m.ipSrc || !m.ipDst) return;
      var r = st[m.ipSrc]; if (!r) { r = st[m.ipSrc] = { k: m.ipSrc, d: {}, idx: i, no: p.no }; order.push(m.ipSrc); }
      r.d[m.ipDst] = (r.d[m.ipDst] || 0) + 1;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return Object.keys(r.d).length >= 2; })
      .sort(function (a, b) { return Object.keys(b.d).length - Object.keys(a.d).length; });
    return {
      rows: rows.slice(0, 20).map(function (r) { var ks = Object.keys(r.d); return { c: [r.k, ks.length, ks.slice(0, 3).join(', ')], idx: r.idx, no: r.no }; }),
      sum: [['Devices using several resolvers', rows.length]],
      emptyNote: 'Every device here asks a single resolver.'
    };
  };

  window.TabSharkPack60 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['httpodd', 'Web on unusual ports', 'ويب على منافذ غير معتادة',
      ['Server and port', 'Requests', 'Site'],
      'Plain HTTP requests to ports that are not the usual web ports: admin panels, dev servers, or something hiding in plain sight.',
      'طلبات HTTP مكشوفة إلى منافذ ليست منافذ الويب المعتادة: لوحات إدارة أو خوادم تطوير أو شيء يختبئ على مرأى.',
      { 'Server and port': 'الخادم والمنفذ', 'Requests': 'الطلبات', 'Site': 'الموقع', 'Requests on unusual ports': 'طلبات على منافذ غير معتادة', 'Repeated (not counted)': 'مكررة (لم تُحسب)', 'Servers': 'الخوادم',
        'Every plain HTTP request here went to a usual web port.': 'كل طلب HTTP مكشوف هنا ذهب إلى منفذ ويب معتاد.' }],
    ['tlsrepeat', 'TLS to the same name again and again', 'TLS إلى الاسم نفسه مراراً',
      ['Device', 'Name', 'Handshakes'],
      'The same device opening TLS to the same name again and again. Listed from 5 handshakes.',
      'الجهاز نفسه يفتح TLS إلى الاسم نفسه مراراً. يُعرض من 5 مصافحات.',
      { 'Device': 'الجهاز', 'Name': 'الاسم', 'Handshakes': 'المصافحات', 'Repeated handshakes': 'مصافحات متكررة',
        'No device opens TLS to the same name five or more times.': 'لا جهاز يفتح TLS إلى الاسم نفسه خمس مرات أو أكثر.' }],
    ['bigudp', 'Large UDP datagrams', 'حزم UDP كبيرة',
      ['Flow', 'Datagrams', 'Largest'],
      'UDP datagrams over 1200 bytes: QUIC, video, tunnels, or a bulk transfer.',
      'حزم UDP أكبر من 1200 بايت: QUIC أو فيديو أو أنفاق أو نقل كبير.',
      { 'Flow': 'التدفق', 'Datagrams': 'الحزم', 'Largest': 'الأكبر', 'Large UDP datagrams': 'حزم UDP كبيرة',
        'No UDP datagram here is over 1200 bytes.': 'لا حزمة UDP هنا أكبر من 1200 بايت.' }],
    ['closers', 'Who hangs up first', 'من يُنهي الاتصال أولاً',
      ['Server', 'Closed by the server', 'Closed by the client'],
      'The side that sends the first FIN closes the connection politely. Counted per server, to show whether servers hang up or clients do. Needs the SYN in the capture.',
      'الطرف الذي يرسل أول FIN ينهي الاتصال بأدب. محسوبة لكل خادم لترى هل الخوادم هي التي تُنهي أم العملاء. يلزم وجود SYN في الالتقاط.',
      { 'Server': 'الخادم', 'Closed by the server': 'أنهاها الخادم', 'Closed by the client': 'أنهاها العميل', 'Servers with clean closes': 'خوادم باتصالات منتهية بأدب',
        'No connection here was closed with a FIN after its SYN was seen.': 'لا اتصال هنا أُغلق بـFIN بعد رؤية SYN الخاص به.' }],
    ['devres', 'Devices using several resolvers', 'أجهزة تستخدم عدة محللات',
      ['Device', 'Resolvers', 'Which'],
      'A device that asks different resolvers is configured with several, or is switching between them.',
      'الجهاز الذي يسأل محللات مختلفة مهيأ بعدة محللات أو يبدّل بينها.',
      { 'Device': 'الجهاز', 'Resolvers': 'المحللات', 'Which': 'أيها', 'Devices using several resolvers': 'أجهزة تستخدم عدة محللات',
        'Every device here asks a single resolver.': 'كل جهاز هنا يسأل محللاً واحداً.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p60' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
