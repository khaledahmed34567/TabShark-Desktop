/* TabShark pack 47 (web + desktop): DNS answer time per resolver, broadcast and multicast
   chatter, abrupt resets per host, connection setup time per server, and devices whose own
   receive window caps their speed. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function isV4(a) { return /^(\d{1,3}\.){3}\d{1,3}$/.test(a || ''); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }
  function isChatter(m) {
    var d = m.ethDst || '';
    if (d === 'ff:ff:ff:ff:ff:ff' || d.indexOf('01:00:5e') === 0 || d.indexOf('33:33') === 0) return true;
    var ip = m.ipDst || '';
    if (ip === '255.255.255.255') return true;
    if (/^22[4-9]\.|^23[0-9]\./.test(ip)) return true;
    if (/^ff/i.test(ip)) return true;
    return false;
  }

  /* A slow resolver makes every visit feel slow, because the name has to be answered before the
     first connection can start. Queries are paired with their answers by transaction id. */
  T.dnslat = function (P) {
    var pending = {}, rows = [], order = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, d = m.dns; if (!d) return;
      var t = rel(p);
      if (!d.qr) {
        pending[d.id + '|' + m.ipSrc + '|' + m.ipDst] = { t: t, no: p.no, srv: m.ipDst };
        return;
      }
      var k = d.id + '|' + m.ipDst + '|' + m.ipSrc, q = pending[k];
      if (!q) return;
      delete pending[k];
      var w = t - q.t; if (w < 0 || w > 60) return;
      var r = order[q.srv];
      if (!r) { r = order[q.srv] = { srv: q.srv, n: 0, tot: 0, max: 0, first: q.no, idx: i }; rows.push(r); }
      r.n++; r.tot += w; if (w > r.max) r.max = w;
    });
    rows.sort(function (a, b) { return (b.tot / b.n) - (a.tot / a.n); });
    var nAll = rows.reduce(function (a, r) { return a + r.n; }, 0);
    var worst = rows.length ? rows[0] : null;
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.srv, r.n, (r.tot / r.n).toFixed(3), r.max.toFixed(3), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Resolvers seen', rows.length], ['Answers measured', nAll], ['Slowest average (s)', worst ? (worst.tot / worst.n).toFixed(3) : '-']],
      emptyNote: 'No answered DNS queries in this capture, so there is no resolver speed to measure.'
    };
  };

  /* Broadcast and multicast traffic is delivered to every device on the network. A chatty device
     taxes everyone, so it is worth seeing who shouts and how much. */
  T.chatter = function (P) {
    var st = {}, order = [], nAll = 0, bAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!isChatter(m)) return;
      var s = m.ipSrc || m.ethSrc || '?';
      var r = st[s];
      if (!r) { r = st[s] = { s: s, n: 0, b: 0, protos: {}, first: p.no, idx: i }; order.push(s); }
      r.n++; r.b += plen(p); nAll++; bAll += plen(p);
      (m.protos || [m.proto || '?']).forEach(function (x) { if (x) r.protos[String(x).toUpperCase()] = 1; });
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.s, r.n, r.b, Object.keys(r.protos).join(' '), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Chatty devices', rows.length], ['Broadcast and multicast packets', nAll], ['Bytes shouted', bAll]],
      emptyNote: 'No broadcast or multicast traffic in this capture. A quiet network.'
    };
  };

  /* A reset in the middle of a connection means one side gave up without a clean goodbye: a
     crashed program, a killed connection, or a firewall cutting in. Refused new connections
     (SYN answered with a reset) are counted by the refused services tool, not here. */
  T.resets = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (!(tc.flags & RST) || (tc.flags & SYN)) return;
      var s = m.ipSrc || '?';
      var r = st[s];
      if (!r) { r = st[s] = { s: s, n: 0, peers: {}, first: p.no, idx: i }; order.push(s); }
      r.n++; r.peers[ep(m, 'ipDst', 'dp')] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.s, r.n, Object.keys(r.peers).length, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Devices sending resets', rows.length], ['Resets mid-connection', nAll], ['Connections refused at open', 'Counted separately in Refused services']],
      emptyNote: 'No connection was reset mid-stream in this capture. Every conversation that started ended cleanly or is still open.'
    };
  };

  /* The time from a connection request to the server's answer is the server's own latency, before
     any data moves. Slow here means the server or the path to it is busy. */
  T.setup = function (P) {
    var pending = {}, rows = [], order = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var f = tc.flags, t = rel(p);
      if ((f & SYN) && !(f & ACK)) {
        pending[ep(m, 'ipSrc', 'sp') + '|' + ep(m, 'ipDst', 'dp')] = { t: t, no: p.no, srv: ep(m, 'ipDst', 'dp') };
        return;
      }
      if ((f & SYN) && (f & ACK)) {
        var k = ep(m, 'ipDst', 'dp') + '|' + ep(m, 'ipSrc', 'sp'), q = pending[k];
        if (!q) return;
        delete pending[k];
        var w = t - q.t; if (w < 0 || w > 60) return;
        var r = order[q.srv];
        if (!r) { r = order[q.srv] = { srv: q.srv, n: 0, tot: 0, max: 0, first: q.no, idx: i }; rows.push(r); }
        r.n++; r.tot += w; if (w > r.max) r.max = w;
      }
    });
    rows.sort(function (a, b) { return (b.tot / b.n) - (a.tot / a.n); });
    var nAll = rows.reduce(function (a, r) { return a + r.n; }, 0);
    var worst = rows.length ? rows[0] : null;
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.srv, r.n, (r.tot / r.n).toFixed(3), r.max.toFixed(3), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Servers measured', rows.length], ['Connections measured', nAll], ['Slowest average (s)', worst ? (worst.tot / worst.n).toFixed(3) : '-']],
      emptyNote: 'No answered connection openings in this capture, so there is no setup time to measure.'
    };
  };

  /* A device tells the other side how much buffer it has. Without window scaling the biggest
     window is about 64 KB, which caps how fast a long link can run, no matter how good the
     connection is. */
  T.smallwin = function (P) {
    var st = {}, order = [], scale = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var s = m.ipSrc || '?';
      if ((tc.flags & SYN) && typeof m.opts === 'string') {
        var g = /WS=(\d+)/.exec(m.opts);
        if (g) scale[s] = 'x' + g[1]; else scale[s] = scale[s] || '-';
      }
      if (tc.flags & (SYN | RST)) return;
      if (!tc.win) return;
      var r = st[s];
      if (!r) { r = st[s] = { s: s, n: 0, min: tc.win, tot: 0, first: p.no, idx: i }; order.push(s); }
      r.n++; r.tot += tc.win; if (tc.win < r.min) r.min = tc.win;
    });
    var rows = order.map(function (k) {
      var r = st[k]; r.typ = Math.round(r.tot / r.n); r.sc = scale[k] || '-';
      return r;
    }).filter(function (r) { return r.typ < 65535 && r.sc === '-'; });
    rows.sort(function (a, b) { return a.typ - b.typ; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.s, r.typ, r.min, 'No', '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Devices capped by their own window', rows.length], ['Smallest typical window (bytes)', rows.length ? rows[0].typ : '-'], ['Limit without window scaling', '~64 KB']],
      emptyNote: 'Every device here either advertises a large window or uses window scaling. Nothing is capped by its own buffer.'
    };
  };

  window.TabSharkPack47 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnslat', 'How fast each resolver answers', 'سرعة إجابة كل محلل',
      ['Resolver', 'Answers measured', 'Average wait (s)', 'Longest (s)', 'First'],
      'A slow resolver makes every visit feel slow, because the name has to be answered before the first connection can start. This pairs each query with its answer and times the wait.',
      'المحلل البطيء يجعل كل زيارة تبدو بطيئة، لأن الاسم يجب أن يُجاب قبل بدء أي اتصال. هذا يقرن كل استعلام بإجابته ويقيس الانتظار.',
      { 'Resolver': 'المحلل', 'Answers measured': 'إجابات مقاسة', 'Average wait (s)': 'متوسط الانتظار (ث)', 'Longest (s)': 'الأطول (ث)', 'First': 'الأول',
        'Resolvers seen': 'محللات ظاهرة', 'Slowest average (s)': 'أبطأ متوسط (ث)',
        'No answered DNS queries in this capture, so there is no resolver speed to measure.': 'لا توجد استعلامات DNS مُجابة في هذا الالتقاط، فلا سرعة محلل لقياسها.' }],
    ['chatter', 'Broadcast and multicast chatter', 'ضجيج البث العام والجماعي',
      ['Device', 'Packets', 'Bytes', 'Protocols', 'First'],
      'Broadcast and multicast traffic is delivered to every device on the network. A chatty device taxes everyone, so it is worth seeing who shouts and how much.',
      'حركة البث العام والجماعي تصل إلى كل جهاز على الشبكة. الجهاز الثرثار يكلّف الجميع، فيستحق أن ترى من يصرخ وكم.',
      { 'Device': 'الجهاز', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Protocols': 'البروتوكولات', 'First': 'الأول',
        'Chatty devices': 'أجهزة ثرثارة', 'Broadcast and multicast packets': 'حزم بث عام وجماعي', 'Bytes shouted': 'بايتات صرخ بها',
        'No broadcast or multicast traffic in this capture. A quiet network.': 'لا توجد حركة بث عام أو جماعي في هذا الالتقاط. شبكة هادئة.' }],
    ['resets', 'Abrupt resets per host', 'إعادات تعيين مفاجئة لكل جهاز',
      ['Device', 'Resets sent', 'Connections reset', 'First'],
      'A reset in the middle of a connection means one side gave up without a clean goodbye: a crashed program, a killed connection, or a firewall cutting in. Refused new connections are counted by the refused services tool, not here.',
      'إعادة التعيين وسط الاتصال تعني أن طرفاً استسلم دون وداع نظيف: برنامج انهار، أو اتصال قُتل، أو جدار ناري تدخل. الاتصالات المرفوضة عند الفتح يحسبها فحص الخدمات المرفوضة، لا هذا.',
      { 'Device': 'الجهاز', 'Resets sent': 'إعادات تعيين أرسلها', 'Connections reset': 'اتصالات قُطعت', 'First': 'الأول',
        'Devices sending resets': 'أجهزة ترسل إعادات تعيين', 'Resets mid-connection': 'إعادات تعيين وسط الاتصال', 'Connections refused at open': 'اتصالات رُفضت عند الفتح', 'Counted separately in Refused services': 'محسوبة وحدها في الخدمات المرفوضة',
        'No connection was reset mid-stream in this capture. Every conversation that started ended cleanly or is still open.': 'لا اتصال قُطع وسط التيار في هذا الالتقاط. كل محادثة بدأت انتهت نظيفة أو ما زالت مفتوحة.' }],
    ['setup', 'How fast each server answers new connections', 'سرعة رد كل خادم على الاتصالات الجديدة',
      ['Server', 'Connections measured', 'Average wait (s)', 'Longest (s)', 'First'],
      'The time from a connection request to the server answer is the latency of the server itself, before any data moves. Slow here means the server or the path to it is busy.',
      'الوقت من طلب الاتصال إلى رد الخادم هو تأخير الخادم نفسه، قبل انتقال أي بيانات. البطء هنا يعني أن الخادم أو الطريق إليه مشغول.',
      { 'Server': 'الخادم', 'Connections measured': 'اتصالات مقاسة', 'Average wait (s)': 'متوسط الانتظار (ث)', 'Longest (s)': 'الأطول (ث)', 'First': 'الأول',
        'Servers measured': 'خوادم مقاسة', 'Slowest average (s)': 'أبطأ متوسط (ث)',
        'No answered connection openings in this capture, so there is no setup time to measure.': 'لا توجد فتحات اتصال مُجابة في هذا الالتقاط، فلا وقت إعداد لقياسه.' }],
    ['smallwin', 'Devices that cap their own speed', 'أجهزة تحد سرعتها بنفسها',
      ['Device', 'Typical window (bytes)', 'Smallest window', 'Window scaling', 'First'],
      'A device tells the other side how much buffer it has. Without window scaling the biggest window is about 64 KB, which caps how fast a long link can run, no matter how good the connection is.',
      'الجهاز يخبر الطرف الآخر بحجم مخزنه. بدون توسيع النافذة أكبر نافذة نحو 64 كيلوبايت، وهذا يحدّ من سرعة أي وصلة طويلة مهما كانت جودة الاتصال.',
      { 'Device': 'الجهاز', 'Typical window (bytes)': 'النافذة المعتادة (بايت)', 'Smallest window': 'أصغر نافذة', 'Window scaling': 'توسيع النافذة', 'First': 'الأول', 'No': 'لا',
        'Devices capped by their own window': 'أجهزة حدّتها نافذتها', 'Smallest typical window (bytes)': 'أصغر نافذة معتادة (بايت)', 'Limit without window scaling': 'الحد بدون توسيع النافذة',
        'Every device here either advertises a large window or uses window scaling. Nothing is capped by its own buffer.': 'كل جهاز هنا إما يعلن نافذة كبيرة أو يستخدم توسيع النافذة. لا شيء محدود بمخزنه.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p47' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
