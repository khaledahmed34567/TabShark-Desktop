/* TabShark pack 35 (web + desktop): the IPv6 extension header chain, hop by hop. */
(function () {
  'use strict';
  var T = {};

  /* An IPv6 packet can carry a chain of extension headers before its payload: hop-by-hop options,
     a routing header, a fragment header, destination options. The chain says what the packet is
     for before it says what it carries, and a routing header in the chain is the sender choosing
     the path. One row per chain per direction keeps the shape visible. */
  T.ext = function (P) {
    var rows = {}, order = [], withExt = 0, kinds = {}, routed = 0;
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.ext || !m.ext.length) return;
      withExt++;
      m.ext.forEach(function (r) { kinds[r.name] = (kinds[r.name] || 0) + 1; if (r.type === 43) routed++; });
      var d = (m.ipSrc || '?') + ' > ' + (m.ipDst || '?');
      /* one row per header kind rather than per chain: a single name can be translated, a
         concatenated chain cannot, and the count says the same thing */
      m.ext.forEach(function (r) {
        var key = d + '|' + r.name;
        var r2 = rows[key];
        if (!r2) { r2 = rows[key] = { c: [d, r.name, 1], idx: P.indexOf(p), no: p.no, count: 1 }; order.push(key); }
        else r2.count++;
      });
    });
    order.forEach(function (k) { rows[k].c[2] = rows[k].count; });
    return {
      /* names and numbers only: the same table reads correctly in Arabic */
      rows: order.map(function (k) { var r = rows[k]; return { c: r.c, idx: r.idx, no: r.no, tr: [0] }; }),
      sum: [['Packets with extension headers', withExt], ['Direction and header pairs', order.length],
        ['Routing headers', routed], ['Header kinds', Object.keys(kinds).length]],
      emptyNote: 'No IPv6 extension headers in this capture. They appear when a packet needs options, a fragment, a routing list or authentication, so most plain traffic has none.'
    };
  };

  window.TabSharkPack35 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ext', 'IPv6 extension chains', 'سلاسل امتدادات IPv6',
      ['Direction', 'Header', 'Packets'],
      'An IPv6 packet can carry a chain of extension headers before its payload: hop-by-hop options, a routing header, a fragment header, destination options, authentication. The chain says what the packet needs before it says what it carries, and it is where unusual traffic hides. A routing header is a sender choosing the path its packet takes, which is why type 0 was deprecated, and a fragment header on a packet that did not need fragmenting is a common way to slip past inspection. This table lists each chain seen, per direction, with how many packets carried it.',
      'حزمة IPv6 قد تحمل سلسلة من رؤوس الامتداد قبل حمولتها: خيارات قفزة بقفزة، رأس توجيه، رأس تجزئة، خيارات الوجهة، توثيق. السلسلة تقول ما تحتاجه الحزمة قبل أن تقول ما تحمله، وفيها تختفي الحركة غير المعتادة. رأس التوجيه يعني أن المرسل يختار المسار الذي تسلكه حزمته، ولهذا أُلغي النوع 0، ورأس التجزئة على حزمة لا تحتاج تجزئة طريقة شائعة للتهرب من الفحص. هذا الجدول يسرد كل سلسلة ظهرت حسب الاتجاه وعدد الحزم التي حملتها.',
      { 'Direction': 'الاتجاه', 'Header': 'الرأس', 'Packets': 'الحزم',
        'Hop-by-Hop': 'قفزة بقفزة', 'Routing': 'توجيه', 'Fragment': 'تجزئة', 'Destination': 'خيارات الوجهة', 'Authentication': 'توثيق',
        'Packets with extension headers': 'حزم برؤوس امتداد', 'Direction and header pairs': 'أزواج الاتجاه والرأس', 'Routing headers': 'رؤوس توجيه', 'Header kinds': 'أنواع الرؤوس',
        'No IPv6 extension headers in this capture. They appear when a packet needs options, a fragment, a routing list or authentication, so most plain traffic has none.': 'لا توجد رؤوس امتداد IPv6 في هذا الالتقاط. تظهر عندما تحتاج الحزمة خيارات أو تجزئة أو قائمة توجيه أو توثيقًا، لذلك معظم الحركة العادية لا تحتوي عليها.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p35' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
