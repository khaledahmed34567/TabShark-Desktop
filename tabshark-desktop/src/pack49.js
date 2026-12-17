/* TabShark pack 49 (web + desktop): how far away each device is (TTL), who pings whom (ICMP),
   unusually long DNS names, DNS query types in use, and servers answering for many names. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* Every router on the path lowers the hop count by one. Comparing what arrived with the usual
     starting values tells you roughly how many routers away each device is. */
  T.ttlhop = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.ipSrc || typeof m.ttl !== 'number' || !m.ttl) return;
      var s = m.ipSrc;
      var r = st[s];
      if (!r) { r = st[s] = { s: s, min: m.ttl, max: m.ttl, n: 0, first: p.no, idx: i }; order.push(s); }
      r.n++;
      if (m.ttl < r.min) r.min = m.ttl;
      if (m.ttl > r.max) r.max = m.ttl;
    });
    function start(t) { var v = [32, 64, 128, 255]; for (var i = 0; i < v.length; i++) if (v[i] >= t) return v[i]; return 255; }
    var rows = order.map(function (k) {
      var r = st[k], s0 = start(r.max);
      var hops = s0 - r.max;
      return { s: r.s, min: r.min, max: r.max, hops: hops, known: hops > 0, n: r.n, first: r.first, idx: r.idx };
    });
    rows.sort(function (a, b) { return (b.known ? b.hops : -1) - (a.known ? a.hops : -1); });
    var known = rows.filter(function (r) { return r.known; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.s, r.min === r.max ? String(r.max) : r.min + '..' + r.max, r.known ? r.hops : '-', r.n, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Devices measured', rows.length], ['With a clear distance', known.length], ['Farthest (hops)', known.length ? known[0].hops : '-']],
      emptyNote: 'No IP traffic in this capture, so there are no hop counts to read.'
    };
  };

  /* Ping and friends. ICMP is how devices check each other and how the network complains, so a
     busy pair here is either someone measuring or something going wrong. */
  T.icmpping = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.proto !== 'ICMP' && m.proto !== 'ICMPv6') return;
      var a = m.ipSrc || '?', b = m.ipDst || '?';
      var k = a < b ? a + ' <-> ' + b : b + ' <-> ' + a;
      var r = st[k];
      if (!r) { r = st[k] = { k: k, n: 0, b: 0, first: p.no, idx: i }; order.push(k); }
      r.n++; r.b += plen(p); nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.n, r.b, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Pairs using ICMP', rows.length], ['ICMP packets', nAll], ['Busiest pair', rows.length ? rows[0].k : '-']],
      emptyNote: 'No ICMP in this capture. Nobody pinged and the network did not complain.'
    };
  };

  /* Normal names are short. Very long names, or names with many parts, can hide data being
     smuggled out inside the lookups themselves. */
  T.longdns = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr) return;
      (m.dnsNames || []).forEach(function (n) {
        var parts = n.split('.').length;
        if (n.length < 40 && parts <= 4) return;
        var r = st[n];
        if (!r) { r = st[n] = { n: n, len: n.length, parts: parts, by: {}, first: p.no, idx: i, q: 0 }; order.push(n); }
        r.q++; r.by[m.ipSrc || '?'] = 1; nAll++;
      });
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.len - a.len; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.len, r.parts, Object.keys(r.by).join(' '), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Unusually long names', rows.length], ['Longest (characters)', rows.length ? rows[0].len : '-'], ['Questions about them', nAll]],
      emptyNote: 'Every name in this capture is short and simple. Nothing looks smuggled inside the names.'
    };
  };

  /* What kind of answers the network was asked for. Mostly addresses is normal; a lot of text
     records or anything unusual deserves a look. */
  T.dnstypes = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr) return;
      var t = m.dns.qtype || '?';
      var r = st[t];
      if (!r) { r = st[t] = { t: t, n: 0, names: {}, by: {}, first: p.no, idx: i }; order.push(t); }
      r.n++; nAll++;
      (m.dnsNames || []).forEach(function (n) { r.names[n] = 1; });
      r.by[m.ipSrc || '?'] = 1;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.t, r.n, Object.keys(r.names).length, Object.keys(r.by).length, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Query types used', rows.length], ['Questions asked', nAll], ['Commonest type', rows.length ? rows[0].t : '-']],
      emptyNote: 'No DNS questions in this capture.'
    };
  };

  /* One address answering for many names is a shared host or a CDN. One address answering for
     exactly one name is dedicated. Handy when you wonder what else lives on a server. */
  T.manynames = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.sni) return;
      var ip = m.ipDst || '?';
      var r = st[ip];
      if (!r) { r = st[ip] = { ip: ip, names: {}, n: 0, first: p.no, idx: i }; order.push(ip); }
      r.names[m.sni] = 1; r.n++;
    });
    var rows = order.map(function (k) { var r = st[k]; r.c = Object.keys(r.names).length; return r; });
    rows.sort(function (a, b) { return b.c - a.c; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.ip, r.c, Object.keys(r.names).slice(0, 3).join(' '), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Servers with TLS names', rows.length], ['Most names on one server', rows.length ? rows[0].c : '-'], ['Names seen', rows.reduce(function (a, r) { return a + r.c; }, 0)]],
      emptyNote: 'No TLS names in this capture, so there is nothing to group by server.'
    };
  };

  window.TabSharkPack49 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ttlhop', 'How far away each device is', 'كم يبعد كل جهاز',
      ['Device', 'Hop count seen', 'Routers away', 'Packets', 'First'],
      'Every router on the path lowers the hop count by one. Comparing what arrived with the usual starting values tells you roughly how many routers away each device is.',
      'كل موجّه على الطريق ينقص عدد القفزات بمقدار واحد. مقارنة ما وصل بالقيم الابتدائية المعتادة يخبرك تقريباً كم موجّهاً يبعد كل جهاز.',
      { 'Device': 'الجهاز', 'Hop count seen': 'عدد القفزات الظاهر', 'Routers away': 'موجّهات تفصله', '-': '-', 'Packets': 'الحزم', 'First': 'الأول',
        'Devices measured': 'أجهزة مقاسة', 'With a clear distance': 'بمسافة واضحة', 'Farthest (hops)': 'الأبعد (قفزات)',
        'No IP traffic in this capture, so there are no hop counts to read.': 'لا توجد حركة IP في هذا الالتقاط، فلا قفزات لقراءتها.' }],
    ['icmpping', 'Who pings whom', 'من يفحص من',
      ['Pair', 'Packets', 'Bytes', 'First'],
      'Ping and friends. ICMP is how devices check each other and how the network complains, so a busy pair here is either someone measuring or something going wrong.',
      'ping وأصدقاؤه. ICMP هو كيف تتفقد الأجهزة بعضها وكيف تشكو الشبكة، فأي زوج نشيط هنا إما شخص يقيس أو شيء يفسد.',
      { 'Pair': 'الزوج', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'First': 'الأول',
        'Pairs using ICMP': 'أزواج تستخدم ICMP', 'ICMP packets': 'حزم ICMP', 'Busiest pair': 'أنشط زوج',
        'No ICMP in this capture. Nobody pinged and the network did not complain.': 'لا يوجد ICMP في هذا الالتقاط. لا أحد فحص والشبكة لم تشكُ.' }],
    ['longdns', 'Unusually long DNS names', 'أسماء DNS طويلة بشكل غير معتاد',
      ['Name', 'Length', 'Parts', 'Asked by', 'First'],
      'Normal names are short. Very long names, or names with many parts, can hide data being smuggled out inside the lookups themselves.',
      'الأسماء الطبيعية قصيرة. الأسماء الطويلة جداً أو كثيرة الأجزاء قد تخفي بيانات تُهرب داخل الاستعلامات نفسها.',
      { 'Name': 'الاسم', 'Length': 'الطول', 'Parts': 'الأجزاء', 'Asked by': 'سأل عنه', 'First': 'الأول',
        'Unusually long names': 'أسماء طويلة غير معتادة', 'Longest (characters)': 'الأطول (حرفاً)', 'Questions about them': 'أسئلة عنها',
        'Every name in this capture is short and simple. Nothing looks smuggled inside the names.': 'كل اسم في هذا الالتقاط قصير وبسيط. لا شيء يبدو مهرباً داخل الأسماء.' }],
    ['dnstypes', 'DNS query types used', 'أنواع استعلامات DNS المستخدمة',
      ['Type', 'Questions', 'Names', 'Askers', 'First'],
      'What kind of answers the network was asked for. Mostly addresses is normal; a lot of text records or anything unusual deserves a look.',
      'أي نوع من الإجابات طُلب من الشبكة. غالبها عناوين أمر طبيعي؛ أما كثرة سجلات النص أو أي شيء غير معتاد فيستحق نظرة.',
      { 'Type': 'النوع', 'Questions': 'الأسئلة', 'Names': 'الأسماء', 'Askers': 'السائلون', 'First': 'الأول',
        'Query types used': 'أنواع مستخدمة', 'Questions asked': 'أسئلة طُرحت', 'Commonest type': 'الأكثر شيوعاً',
        'No DNS questions in this capture.': 'لا أسئلة DNS في هذا الالتقاط.' }],
    ['manynames', 'One server, many names', 'خادم واحد، أسماء كثيرة',
      ['Server', 'Names', 'Some of them', 'First'],
      'One address answering for many names is a shared host or a CDN. One address answering for exactly one name is dedicated. Handy when you wonder what else lives on a server.',
      'عنوان واحد يجيب عن أسماء كثيرة هو استضافة مشتركة أو شبكة توصيل. عنوان يجيب عن اسم واحد فقط هو مخصص. مفيد عندما تتساءل ما الذي يسكن أيضاً على خادم.',
      { 'Server': 'الخادم', 'Names': 'الأسماء', 'Some of them': 'بعضها', 'First': 'الأول',
        'Servers with TLS names': 'خوادم بأسماء TLS', 'Most names on one server': 'أكثر أسماء على خادم', 'Names seen': 'أسماء ظهرت',
        'No TLS names in this capture, so there is nothing to group by server.': 'لا أسماء TLS في هذا الالتقاط، فلا شيء ليجمع حسب الخادم.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p49' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
