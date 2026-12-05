/* shipped as pack45.js: the live app already has a pack14.js (capture facts sheet and friends),
   and pack15.js reads window.TabSharkPack14.facts, so this one gets its own file and global. */
/* TabShark pack 14 (web + desktop): two detection tools that read the TCP header itself -
   keepalive probes, and duplicate acknowledgements (the fast-retransmit signal). */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;

  function conv(m) {
    var a = (m.ipSrc || '?') + ':' + (m.sp || 0), b = (m.ipDst || '?') + ':' + (m.dp || 0);
    return a < b ? a + '  <->  ' + b : b + '  <->  ' + a;
  }
  function when(p) { return (p.sec || 0) + (p.nsec || 0) / 1e9; }

  /* A keepalive is a segment with no data (or one byte), no SYN/FIN/RST, whose sequence number is
     one below the acknowledgement number: the probe the peer must answer with an ACK. */
  T.keepalive = function (P) {
    var by = {}, order = [];
    P.forEach(function (p) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (tc.flags & (SYN | FIN | RST)) return;
      if (tc.len > 1) return;
      if (!tc.ack || (tc.ack - tc.seq) !== 1) return;
      var k = conv(m), r = by[k];
      if (!r) { r = by[k] = { k: k, n: 0, first: p.no, last: p.no, t0: when(p), t1: when(p), bytes: 0, idx: P.indexOf(p) }; order.push(k); }
      r.n++; r.last = p.no; r.t1 = when(p); r.bytes += p.origLen || 0;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.map(function (r) {
        var every = r.n > 1 ? ((r.t1 - r.t0) / (r.n - 1)) : 0;
        return { c: [r.k, r.n, every ? every.toFixed(1) : '-', '#' + r.first, '#' + r.last], idx: r.idx, no: r.first, tr: [1, 2] };
      }),
      sum: [['Conversations with keepalives', rows.length], ['Keepalive probes', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'No keepalive probes in this capture. A long-lived idle connection usually sends one every 30 seconds to an hour.'
    };
  };

  /* A duplicate acknowledgement repeats the previous ACK from the same side of a conversation without
     carrying data. Three in a row is the classic fast-retransmit trigger, so runs are counted too. */
  T.dupack = function (P) {
    var last = {}, by = {}, order = [];
    P.forEach(function (p) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (!(tc.flags & ACK) || (tc.flags & (SYN | FIN | RST)) || tc.len !== 0) return;
      var side = (m.ipSrc || '?') + ':' + (m.sp || 0), k = conv(m);
      var prev = last[side];
      last[side] = tc.ack;
      if (prev === undefined || tc.ack !== prev) { var old = by[k]; if (old) old.run = 0; return; }
      var r = by[k];
      if (!r) { r = by[k] = { k: k, n: 0, run: 0, best: 0, ack: tc.ack, first: p.no, idx: P.indexOf(p), fast: 0 }; order.push(k); }
      r.n++; r.run++; r.first = Math.min(r.first, p.no);
      if (r.run > r.best) { r.best = r.run; r.ack = tc.ack; }
      if (r.run === 3) r.fast++;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.map(function (r) { return { c: [r.k, r.n, r.best, r.ack, '#' + r.first], idx: r.idx, no: r.first, tr: [1, 2, 3] }; }),
      sum: [['Conversations with duplicate ACKs', rows.length],
        ['Duplicate ACKs', rows.reduce(function (a, r) { return a + r.n; }, 0)],
        ['Runs of three or more', rows.reduce(function (a, r) { return a + r.fast; }, 0)]],
      emptyNote: 'No duplicate acknowledgements in this capture. A run of three means the receiver is asking for a missing segment.'
    };
  };

  window.TabSharkPack45 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['keepalive', 'TCP keepalive probes', 'نبضات إبقاء الاتصال في TCP',
      ['Conversation', 'Probes', 'Every (s)', 'First', 'Last'],
      'Idle connections send an empty probe one sequence number below the acknowledgement, and the peer answers. This finds which connections are kept alive, how often, and how long they have been quiet.',
      'الاتصالات الخاملة ترسل نبضة فارغة برقم تسلسل أقل بواحد من رقم التأكيد، ويرد الطرف الآخر. هذا يوضح أي الاتصالات تُبقى حية وكل كم وقت ومنذ متى وهي هادئة.',
      { 'Conversation': 'المحادثة', 'Probes': 'النبضات', 'Every (s)': 'كل (ثانية)', 'First': 'الأول', 'Last': 'الأخير',
        'Conversations with keepalives': 'محادثات بها نبضات', 'Keepalive probes': 'نبضات الإبقاء',
        'No keepalive probes in this capture. A long-lived idle connection usually sends one every 30 seconds to an hour.': 'لا توجد نبضات إبقاء في هذا الالتقاط. الاتصال الخامل طويل العمر يرسل نبضة كل 30 ثانية إلى ساعة عادة.' }],
    ['dupack', 'Duplicate ACKs and retransmit runs', 'تأكيدات مكررة وسلاسل إعادة الإرسال',
      ['Conversation', 'Duplicate ACKs', 'Longest run', 'Ack number', 'First'],
      'A repeated ACK with no data asks the sender again for a segment that has not arrived. Three in a row is the fast-retransmit trigger, so the longest run shows where the receiver was waiting on a gap.',
      'التأكيد المكرر بلا بيانات يطلب من المرسل مرة أخرى قطعة لم تصل. ثلاثة متتالية هي إشارة إعادة الإرسال السريع، وأطول سلسلة توضح أين كان المستقبل ينتظر فجوة.',
      { 'Conversation': 'المحادثة', 'Duplicate ACKs': 'تأكيدات مكررة', 'Longest run': 'أطول سلسلة', 'Ack number': 'رقم التأكيد', 'First': 'الأول',
        'Conversations with duplicate ACKs': 'محادثات بها تأكيدات مكررة', 'Duplicate ACKs': 'تأكيدات مكررة', 'Runs of three or more': 'سلاسل من ثلاثة أو أكثر',
        'No duplicate acknowledgements in this capture. A run of three means the receiver is asking for a missing segment.': 'لا توجد تأكيدات مكررة في هذا الالتقاط. سلسلة من ثلاثة تعني أن المستقبل يطلب قطعة مفقودة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p14' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
