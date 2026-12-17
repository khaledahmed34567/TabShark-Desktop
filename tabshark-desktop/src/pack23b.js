/* TabShark pack 23b (desktop): restored after the bundle sync dropped it. IPv4 options - the rare header fields that record a route,
   ask routers for a timestamp, or tell routers where to send the packet. */
(function () {
  'use strict';
  var T = {};

  /* Almost no internet traffic carries IPv4 options, so the ones that do deserve a second look.
     A record route shows the path a packet actually took, a timestamp option shows the delay
     between hops, and a source route is a packet overriding routing, which networks drop and
     attackers still try. One row per option type keeps that readable. */
  T.ip4options = function (P) {
    var by = {}, order = [], withOpts = 0, srcRoutes = 0, flows = {}, bad = 0;
    P.forEach(function (p) {
      var m = p.m || {}, opts = m.ip4opts;
      if (!opts || !opts.length) return;
      withOpts++;
      var flow = (m.ipSrc || '?') + ' -> ' + (m.ipDst || '?');
      flows[flow] = 1;
      opts.forEach(function (o) {
        var r = by[o.type];
        if (!r) {
          r = by[o.type] = { type: o.type, name: o.name, n: 0, flows: {}, addrs: {}, vals: {}, first: p.no, idx: P.indexOf(p) };
          order.push(o.type);
        }
        r.n++;
        r.flows[flow] = 1;
        (o.addrs || []).forEach(function (a) { r.addrs[a] = 1; });
        (o.entries || []).forEach(function (e) { if (e.addr) r.addrs[e.addr] = 1; });
        if (o.value !== undefined) r.vals[o.value] = 1;
        if (o.bad) bad++;
        if (o.type === 131 || o.type === 137) srcRoutes++;
      });
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || a.type - b.type; });
    return {
      /* the last column is addresses only: no prose, so the Arabic table stays readable */
      rows: rows.map(function (r) {
        var addrs = Object.keys(r.addrs);
        var vals = Object.keys(r.vals).map(function (v) { return 'value ' + v; });
        var last = addrs.length ? addrs.slice(0, 4).join(', ') + (addrs.length > 4 ? ' +' + (addrs.length - 4) : '') : vals.join(', ');
        return { c: [r.name, r.n, Object.keys(r.flows).length, last], idx: r.idx, no: r.first, tr: [0, 3] };
      }),
      sum: [['Packets with IPv4 options', withOpts], ['Option types', rows.length], ['Flows using them', Object.keys(flows).length],
        ['Source routed packets', srcRoutes], ['Options with a bad length', bad]],
      emptyNote: 'No IPv4 options in this capture. Ordinary traffic leaves them out: they appear when a packet records its route, asks routers for timestamps, or overrides routing with a source route.'
    };
  };

  window.TabSharkPack23b = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ip4options', 'IPv4 options', 'خيارات IPv4',
      ['Option', 'Packets', 'Flows', 'Addresses'],
      'IPv4 has room for optional fields between the addresses and the payload, and almost nobody uses them. That is what makes them interesting: a record route lists the routers a packet went through, a timestamp option shows how long it waited at each hop, and a source route is a packet telling routers where to send it instead of letting them decide. This table counts each option type, the flows that carry it, and the addresses it names.',
      'IPv4 فيه مساحة لحقول اختيارية بين العناوين والبيانات، ولا أحد تقريباً يستخدمها. وهذا ما يجعلها مثيرة للانتباه: خيار تسجيل المسار يسرد الراوترات التي مرت بها الحزمة، وخيار الوقت يبين كم انتظرت عند كل قفزة، وخيار التوجيه من المصدر حزمة تخبر الراوترات أين ترسلها بدلاً من أن تقرر هي. هذا الجدول يحصي كل نوع خيار والتدفقات التي تحمله والعناوين التي يذكرها.',
      { 'Option': 'الخيار', 'Packets': 'الحزم', 'Flows': 'التدفقات', 'Addresses': 'العناوين',
        'Record Route': 'تسجيل المسار', 'Timestamp': 'الوقت', 'Loose Source Route': 'توجيه من المصدر مرن',
        'Strict Source Route': 'توجيه من المصدر صارم', 'Router Alert': 'تنبيه راوتر', 'Security': 'أمان',
        'No Operation': 'بلا عملية', 'End of Option List': 'نهاية قائمة الخيارات', 'Stream ID': 'معرف التدفق',
        'Packets with IPv4 options': 'حزم بخيارات IPv4', 'Option types': 'أنواع الخيارات', 'Flows using them': 'تدفقات تستخدمها',
        'Source routed packets': 'حزم موجهة من المصدر', 'Options with a bad length': 'خيارات بطول خاطئ',
        'value': 'قيمة',
        'No IPv4 options in this capture. Ordinary traffic leaves them out: they appear when a packet records its route, asks routers for timestamps, or overrides routing with a source route.': 'لا توجد خيارات IPv4 في هذا الالتقاط. الحركة العادية لا تحملها: تظهر عندما تسجل الحزمة مسارها، أو تطلب أوقاتاً من الراوترات، أو تتجاوز التوجيه بخيار التوجيه من المصدر.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p23' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
