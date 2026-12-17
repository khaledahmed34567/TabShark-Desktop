/* TabShark pack 56 (web + desktop): DNS over TCP, ANY queries, oversized pings, names asked at
   several resolvers, and answers to questions nobody here asked. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* DNS almost always rides UDP. DNS over TCP means a big answer, a zone transfer, or someone
     testing the door to one. */
  T.dnstcp = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.tcp || (m.sp !== 53 && m.dp !== 53)) return;
      var k = (m.dp === 53 ? ep(m, 'ipSrc', 'sp') + '>' + m.ipDst : m.ipSrc + '>' + ep(m, 'ipDst', 'dp'));
      var srv = m.dp === 53 ? (m.ipDst || '?') : (m.ipSrc || '?');
      var r = st[srv];
      if (!r) { r = st[srv] = { srv: srv, n: 0, idx: i, no: p.no }; order.push(srv); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.srv, r.n, '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['DNS-over-TCP packets', nAll], ['Servers', rows.length]],
      emptyNote: 'No DNS over TCP in this capture. Every name question rode UDP.'
    };
  };

  /* An ANY question asks for every record a name has. Resolvers rarely ask it; amplifiers love
     it. A handful is curiosity, a flood is abuse. */
  T.dnsany = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr || (m.dns.qtype !== 255 && m.dns.qtype !== 'ANY')) return;
      var names = (m.dnsNames || []).join(' ') || '-';
      var r = st[names];
      if (!r) { r = st[names] = { n: names, q: 0, by: {}, idx: i, no: p.no }; order.push(names); }
      r.q++; if (m.ipSrc) r.by[m.ipSrc] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.q - a.q; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.q, Object.keys(r.by).length], idx: r.idx, no: r.no };
      }),
      sum: [['ANY questions', nAll], ['Names asked for', rows.length]],
      emptyNote: 'No ANY questions in this capture.'
    };
  };

  /* Ping payloads are normally tiny. Large ICMP echoes can carry more than a hello: tunnelled
     data, or a clumsy flood. */
  T.icmpbig = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if ((m.proto || '').indexOf('ICMP') !== 0) return;
      var sz = plen(p);
      if (sz <= 100) return;
      var k = (m.ipSrc || '?') + '>' + (m.ipDst || '?');
      var r = st[k];
      if (!r) { r = st[k] = { k: k, n: 0, max: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; if (sz > r.max) r.max = sz;
      nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.max - a.max; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k.split('>')[0], r.k.split('>')[1], r.n, r.max + ' B'], idx: r.idx, no: r.no };
      }),
      sum: [['Large ICMP packets', nAll], ['Pairs', rows.length]],
      emptyNote: 'Every ICMP packet here is a normal small ping. Nothing oversized.'
    };
  };

  /* Asking the same name at several resolvers means the first answer was not trusted or not
     liked. Fine by hand, odd for a machine. */
  T.multires = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr) return;
      var names = (m.dnsNames || []).join(' ') || '-';
      var r = st[names];
      if (!r) { r = st[names] = { n: names, srvs: {}, askers: {}, idx: i, no: p.no }; order.push(names); }
      if (m.ipDst) r.srvs[m.ipDst] = 1;
      if (m.ipSrc) r.askers[m.ipSrc] = 1;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return Object.keys(r.srvs).length >= 2; });
    rows.sort(function (a, b) { return Object.keys(b.srvs).length - Object.keys(a.srvs).length; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, Object.keys(r.srvs).length, Object.keys(r.askers).length], idx: r.idx, no: r.no };
      }),
      sum: [['Names asked at several resolvers', rows.length]],
      emptyNote: 'Every name here was asked at one resolver. Nobody shopped around.'
    };
  };

  /* A SYN-ACK with no SYN before it is an answer to a question this capture never heard: a
     scan somewhere else bouncing back, or a capture that started late. */
  T.backscat = function (P) {
    var seenSyn = {}, rows = [], order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var f = tc.flags || 0;
      if ((f & SYN) && !(f & ACK)) { seenSyn[ep(m, 'ipDst', 'dp') + '>' + ep(m, 'ipSrc', 'sp')] = 1; return; }
      if ((f & SYN) && (f & ACK)) {
        var k = ep(m, 'ipSrc', 'sp') + '>' + ep(m, 'ipDst', 'dp');
        if (seenSyn[k]) return;
        seenSyn[k] = 1;
        rows.push({ c: [ep(m, 'ipSrc', 'sp'), ep(m, 'ipDst', 'dp'), '#' + p.no], idx: i, no: p.no });
      }
    });
    return {
      rows: rows.slice(0, 20),
      sum: [['Unsolicited answers', rows.length]],
      emptyNote: 'Every SYN-ACK here answers a SYN the capture saw. Nothing bounced in from outside.'
    };
  };

  window.TabSharkPack56 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnstcp', 'DNS over TCP', 'DNS عبر TCP',
      ['Server', 'Packets', 'First'],
      'DNS almost always rides UDP. DNS over TCP means a big answer, a zone transfer, or someone testing the door to one.',
      'DNS يركب UDP دائماً تقريباً. DNS عبر TCP يعني إجابة كبيرة أو نقل منطقة أو أحدهم يختبر الباب.',
      { 'Server': 'المحلل', 'Packets': 'الحزم', 'First': 'الأول',
        'DNS-over-TCP packets': 'حزم DNS عبر TCP', 'Servers': 'المحللات',
        'No DNS over TCP in this capture. Every name question rode UDP.': 'لا DNS عبر TCP في هذا الالتقاط. كل سؤال اسم ركب UDP.' }],
    ['dnsany', 'ANY questions', 'أسئلة ANY',
      ['Name', 'Questions', 'Asking devices'],
      'An ANY question asks for every record a name has. Resolvers rarely ask it; amplifiers love it. A handful is curiosity, a flood is abuse.',
      'سؤال ANY يطلب كل سجلات الاسم. المحللات نادراً ما تسأله؛ والمضخّمات تحبه. قليله فضول، وفيضه إساءة.',
      { 'Name': 'الاسم', 'Questions': 'الأسئلة', 'Asking devices': 'أجهزة تسأل',
        'ANY questions': 'أسئلة ANY', 'Names asked for': 'أسماء يُسأل عنها',
        'No ANY questions in this capture.': 'لا أسئلة ANY في هذا الالتقاط.' }],
    ['icmpbig', 'Oversized pings', 'طرقات ping كبيرة',
      ['Sender', 'Target', 'Packets', 'Largest'],
      'Ping payloads are normally tiny. Large ICMP echoes can carry more than a hello: tunnelled data, or a clumsy flood.',
      'حمولات ping صغيرة عادة. أصداء ICMP الكبيرة قد تحمل أكثر من تحية: بيانات منقولة عبر نفق، أو فيضاً أخرق.',
      { 'Sender': 'المرسل', 'Target': 'الهدف', 'Packets': 'الحزم', 'Largest': 'الأكبر',
        'Large ICMP packets': 'حزم ICMP كبيرة', 'Pairs': 'الأزواج',
        'Every ICMP packet here is a normal small ping. Nothing oversized.': 'كل حزم ICMP هنا ping صغير طبيعي. لا شيء كبير.' }],
    ['multires', 'Names asked at several resolvers', 'أسماء سُئلت عند عدة محللات',
      ['Name', 'Resolvers', 'Asking devices'],
      'Asking the same name at several resolvers means the first answer was not trusted or not liked. Fine by hand, odd for a machine.',
      'سؤال الاسم نفسه عند عدة محللات يعني أن الإجابة الأولى لم تُصدَّق أو لم تُعجب. طبيعي من إنسان، غريب من آلة.',
      { 'Name': 'الاسم', 'Resolvers': 'المحللات', 'Asking devices': 'أجهزة تسأل',
        'Names asked at several resolvers': 'أسماء سُئلت عند عدة محللات',
        'Every name here was asked at one resolver. Nobody shopped around.': 'كل اسم هنا سُئل عند محلل واحد. لا أحد تسوّق.' }],
    ['backscat', 'Answers to unheard questions', 'إجابات عن أسئلة لم تُسمع',
      ['Answered by', 'To', 'First'],
      'A SYN-ACK with no SYN before it is an answer to a question this capture never heard: a scan somewhere else bouncing back, or a capture that started late.',
      'SYN-ACK بلا SYN قبله إجابة عن سؤال لم يسمعه هذا الالتقاط: فحص في مكان آخر يرتد، أو التقاط بدأ متأخراً.',
      { 'Answered by': 'أجاب', 'To': 'إلى', 'First': 'الأول',
        'Unsolicited answers': 'إجابات غير مطلوبة',
        'Every SYN-ACK here answers a SYN the capture saw. Nothing bounced in from outside.': 'كل SYN-ACK هنا يجيب SYN رآها الالتقاط. لا شيء ارتد من الخارج.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p56' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
