/* TabShark pack 21 (web + desktop): ICMPv6 errors grouped by the destination that could not
   be reached, read back to the packet that caused each one. */
(function () {
  'use strict';
  var T = {};

  /* An ICMPv6 error is sent by a router or a host that gave up on a packet, and it quotes the
     packet inside itself. Grouping the errors by the destination of that quoted packet turns a
     wall of one-line errors into the small list of places traffic is failing to reach, and each
     row keeps the port that failed. */
  T.ipv6err = function (P) {
    var by = {}, order = [], errs = 0, dests = {}, noQuote = 0, tooBig = 0;
    P.forEach(function (p) {
      var m = p.m || {}, e = m.icmp6;
      if (!e || !(e.type >= 1 && e.type <= 4)) return;
      errs++;
      var o = e.orig;
      if (!o) { noQuote++; return; }
      if (e.type === 2) tooBig++;
      var key = o.dst + '|' + (e.reason || ('code ' + e.code));
      var r = by[key];
      if (!r) {
        r = by[key] = { dst: o.dst, reason: e.reason || ('code ' + e.code), type: e.type, n: 0, mtu: null, flows: {}, ports: {}, first: p.no, idx: P.indexOf(p) };
        order.push(key);
      }
      r.n++;
      dests[o.dst] = 1;
      if (e.mtu) r.mtu = e.mtu;
      r.flows[o.src + ' -> ' + o.dst] = 1;
      if (o.dp !== undefined) r.ports[o.dp] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || (a.dst < b.dst ? -1 : 1); });
    function flow(r) {
      var ports = Object.keys(r.ports).map(Number).sort(function (a, b) { return a - b; });
      var f = Object.keys(r.flows)[0] || '';
      if (!ports.length) return f;
      return f + ' port ' + ports.slice(0, 4).join(', ') + (ports.length > 4 ? ' +' + (ports.length - 4) : '');
    }
    return {
      rows: rows.map(function (r) {
        return { c: [r.dst, r.reason, r.n, flow(r) + (r.mtu ? ' (MTU ' + r.mtu + ')' : '')], idx: r.idx, no: r.first, tr: [0, 3] };
      }),
      sum: [['ICMPv6 errors', errs], ['Destinations unreachable', Object.keys(dests).length],
        ['Distinct reasons', rows.length], ['Packet too big', tooBig], ['Errors with no quoted packet', noQuote]],
      emptyNote: 'No ICMPv6 errors in this capture. Errors appear when a packet cannot reach its destination: no route, an administratively blocked port, an MTU smaller than the packet, or a hop limit that ran out.'
    };
  };

  window.TabSharkPack21 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ipv6err', 'IPv6 errors by destination', 'أخطاء IPv6 حسب الوجهة',
      ['Destination', 'Reason', 'Errors', 'Quoted flow'],
      'When a router or a host gives up on an IPv6 packet it sends an ICMPv6 error back to the sender, and the error carries the packet that caused it. Grouping those errors by the destination of the quoted packet gives the short list of places traffic is failing to reach, with the reason for each one: no route, a blocked port, an MTU smaller than the packet, or a hop limit that ran out. A capture full of one-line errors becomes a few rows that say where and why.',
      'عندما يتخلى راوتر أو مضيف عن حزمة IPv6 يرسل رسالة خطأ ICMPv6 إلى المرسل، والرسالة تحمل الحزمة التي سببت الخطأ. تجميع هذه الأخطاء حسب وجهة الحزمة المحمولة يعطي قائمة قصيرة بالأماكن التي يفشل الوصول إليها، مع سبب كل واحد: لا يوجد مسار، أو منفذ محجوب، أو MTU أصغر من الحزمة، أو انتهاء حد القفزات. الالتقاط المليء بأخطاء من سطر واحد يصبح بضعة صفوف تقول أين ولماذا.',
      { 'Destination': 'الوجهة', 'Reason': 'السبب', 'Errors': 'الأخطاء', 'Quoted flow': 'التدفق المحمول',
        'ICMPv6 errors': 'أخطاء ICMPv6', 'Destinations unreachable': 'وجهات غير قابلة للوصول', 'Distinct reasons': 'أسباب مختلفة',
        'Packet too big': 'حزمة أكبر من المسموح', 'packet too big': 'حزمة أكبر من المسموح', 'Errors with no quoted packet': 'أخطاء بدون حزمة محمولة',
        'no route to destination': 'لا يوجد مسار إلى الوجهة', 'administratively prohibited': 'محجوب إدارياً',
        'beyond scope of source address': 'خارج نطاق عنوان المصدر', 'address unreachable': 'العنوان غير قابل للوصول',
        'port unreachable': 'المنفذ غير قابل للوصول', 'hop limit exceeded in transit': 'تجاوز حد القفزات أثناء العبور',
        'fragment reassembly time exceeded': 'انتهاء وقت تجميع الأجزاء', 'erroneous header field': 'حقل ترويسة خاطئ',
        'unrecognised next header': 'ترويسة تالية غير معروفة', 'unrecognised IPv6 option': 'خيار IPv6 غير معروف',
        'port': 'منفذ',
        'No ICMPv6 errors in this capture. Errors appear when a packet cannot reach its destination: no route, an administratively blocked port, an MTU smaller than the packet, or a hop limit that ran out.': 'لا توجد أخطاء ICMPv6 في هذا الالتقاط. تظهر الأخطاء عندما لا تستطيع الحزمة الوصول إلى وجهتها: لا يوجد مسار، أو منفذ محجوب إدارياً، أو MTU أصغر من الحزمة، أو انتهاء حد القفزات.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p21' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
