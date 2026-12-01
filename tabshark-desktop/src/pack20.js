/* TabShark pack 20 (web + desktop): the IPv6 extension chain - which headers a capture
   carries, which flows use them, and which packets are fragments. */
(function () {
  'use strict';
  var T = {};

  /* Extension headers sit between the IPv6 header and the transport header. A routing
     header moves the packet through listed addresses, a fragment header splits one datagram
     into pieces, and the options headers carry router alerts. None of them are visible in a
     plain flow view, which is why a capture can look healthy while packets are fragmented. */
  T.ipv6ext = function (P) {
    var by = {}, order = [], withExt = 0, flows = {}, fragPackets = 0, laterFrags = 0, alerts = {};
    function row(e, p) {
      var r = by[e.name];
      if (!r) {
        r = by[e.name] = { name: e.name, n: 0, flows: {}, segs: 0, addrs: 0, more: 0, later: 0, alert: null, first: p.no, idx: P.indexOf(p) };
        order.push(e.name);
      }
      r.n++;
      return r;
    }
    P.forEach(function (p) {
      var m = p.m || {}, ext = m.ext;
      if (!ext || !ext.length) return;
      withExt++;
      var flow = (m.ipSrc || '?') + ' -> ' + (m.ipDst || '?');
      flows[flow] = 1;
      /* every fragment header counts, not only the later pieces: m.frag is set on the
         pieces that carry no transport header, which is the smaller number */
      var isFrag = ext.some(function (e) { return !!e.frag; });
      if (isFrag) fragPackets++;
      if (ext.some(function (e) { return e.frag && e.frag.offset > 0; })) laterFrags++;
      ext.forEach(function (e) {
        var r = row(e, p);
        r.flows[flow] = 1;
        if (e.type === 43) {
          if ((e.segments || 0) > r.segs) r.segs = e.segments;
          if ((e.routes || 0) > r.addrs) r.addrs = e.routes;
        }
        if (e.frag) { if (e.frag.more) r.more++; if (e.frag.offset > 0) r.later++; }
        if (e.alert !== null && e.alert !== undefined) { r.alert = e.alert; alerts[e.alert] = 1; }
      });
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    function detail(r) {
      if (r.name === 'Routing') return 'segments left ' + r.segs + ', ' + r.addrs + (r.addrs === 1 ? ' address' : ' addresses');
      if (r.name === 'Fragment') return r.more + ' of ' + r.n + ' more fragments' + (r.later ? ', ' + r.later + ' later' : '');
      if (r.name === 'Hop-by-Hop' || r.name === 'Destination') {
        if (r.alert !== null) {
          var a = r.alert;
          return 'router alert ' + a + (a === 0 ? ' (multicast listener)' : a === 1 ? ' (RSVP)' : a === 2 ? ' (active networks)' : '');
        }
        return 'options only';
      }
      if (r.name === 'Authentication') return 'authentication header';
      return '-';
    }
    return {
      rows: rows.map(function (r) {
        return { c: [r.name, r.n, Object.keys(r.flows).length, detail(r)], idx: r.idx, no: r.first, tr: [0, 3] };
      }),
      sum: [['Packets with extension headers', withExt], ['Header types', rows.length], ['Flows using them', Object.keys(flows).length],
        ['Packets that are fragments', fragPackets], ['Later fragments', laterFrags], ['Router alert values', Object.keys(alerts).length]],
      emptyNote: 'No IPv6 extension headers in this capture. Ordinary IPv6 traffic has none: they appear when a packet is fragmented, routed through a list of addresses, or carries a router alert.'
    };
  };

  window.TabSharkPack20 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ipv6ext', 'IPv6 extension headers', 'ترويسات IPv6 الإضافية',
      ['Header', 'Packets', 'Flows', 'Detail'],
      'An IPv6 packet can carry extra headers between the IPv6 header and the transport header: a routing header that sends the packet through a list of addresses, a fragment header that splits one datagram into pieces, and the hop-by-hop or destination options headers that carry a router alert. A plain flow view does not show any of them, so a capture can look healthy while packets are being fragmented or routed the long way. This table counts each header type, how many flows use it, and what the header says.',
      'حزمة IPv6 قد تحمل ترويسات إضافية بين ترويسة IPv6 وترويسة النقل: ترويسة توجيه ترسل الحزمة عبر قائمة عناوين، وترويسة تجزئة تقسم الحزمة إلى أجزاء، وترويسات خيارات hop-by-hop وdestination التي تحمل تنبيه راوتر. عرض التدفقات العادي لا يظهر أياً منها، لذلك قد يبدو الالتقاط سليماً بينما الحزم تُجزأ أو تُوجّه في طريق أطول. هذا الجدول يحصي كل نوع ترويسة وعدد التدفقات التي تستخدمها وما تقوله الترويسة.',
      { 'Header': 'الترويسة', 'Packets': 'الحزم', 'Flows': 'التدفقات', 'Detail': 'التفصيل',
        'Routing': 'توجيه', 'Fragment': 'تجزئة', 'Hop-by-Hop': 'خيارات hop-by-hop', 'Destination': 'خيارات الوجهة', 'Authentication': 'توثيق',
        'Packets with extension headers': 'حزم بترويسات إضافية', 'Header types': 'أنواع الترويسات', 'Flows using them': 'تدفقات تستخدمها',
        'Packets that are fragments': 'حزم مجزأة', 'Later fragments': 'أجزاء لاحقة', 'Router alert values': 'قيم تنبيه الراوتر',
        'segments left': 'الأجزاء المتبقية', 'more fragments': 'أجزاء أخرى', 'later': 'لاحقة', 'address': 'عنوان', 'addresses': 'عناوين',
        'options only': 'خيارات فقط', 'router alert': 'تنبيه راوتر', '(multicast listener)': '(مستمع multicast)', '(RSVP)': '(RSVP)', '(active networks)': '(شبكات نشطة)',
        'authentication header': 'ترويسة توثيق',
        'No IPv6 extension headers in this capture. Ordinary IPv6 traffic has none: they appear when a packet is fragmented, routed through a list of addresses, or carries a router alert.': 'لا توجد ترويسات IPv6 إضافية في هذا الالتقاط. حركة IPv6 العادية لا تحتوي عليها: تظهر عندما تُجزأ الحزمة أو تُوجّه عبر قائمة عناوين أو تحمل تنبيه راوتر.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p20' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
