/* TabShark pack 43 (web + desktop): the IPv6 extension headers a capture contains.
   An IPv6 packet can carry a chain of extension headers between its header and its payload: a
   routing header that names addresses the packet must visit, a fragment header that says where
   the piece belongs, and options headers that carry a router alert. In the tree each one is a
   row inside the packet; this table lists them across the capture, so a routing header or a
   router alert is not something a reader has to click through every packet to find. */
(function () {
  'use strict';
  var T = {};

  T.ipv6ext = function (P) {
    var rows = [], packets = {}, routing = 0, alerts = 0, types = {};
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.ext || !m.ext.length) return;
      packets[p.no] = true;
      m.ext.forEach(function (x) {
        types[x.name] = (types[x.name] || 0) + 1;
        if (x.type === 43) routing++;
        if (x.alert !== null && x.alert !== undefined) alerts++;
        rows.push({
          c: [p.no, x.name, x.len, x.type === 43 ? x.segments : '', x.alert === null || x.alert === undefined ? '' : x.alert],
          idx: P.indexOf(p), no: p.no, tr: [1]
        });
      });
    });
    return {
      /* a frame number, a header name and numbers: no prose built by concatenation */
      rows: rows,
      sum: [['Packets with extension headers', Object.keys(packets).length], ['Routing headers', routing], ['Router alerts', alerts]],
      emptyNote: 'No IPv6 extension headers in this capture. Most IPv6 traffic has none: they appear when a packet is fragmented, when it must visit named addresses, or when a router alert has to reach every hop, so an ordinary web capture usually shows nothing here.'
    };
  };

  T.ext6 = T.ipv6ext;
  window.TabSharkPack43 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ipv6ext', 'IPv6 extension headers', 'ترويسات امتداد IPv6',
      ['Frame', 'Extension header', 'Length', 'Segments left', 'Router alert'],
      'An IPv6 packet can carry a chain of extension headers between its header and its payload: a routing header naming addresses the packet must visit, a fragment header saying where the piece belongs, and options headers carrying a router alert. In the tree each one is a row inside its packet, so finding a routing header or a router alert across a capture means opening packets one by one. This table lists every extension header the capture contains, with the frame it is in, its length in bytes, how many routing segments are left, and the router alert value when there is one.',
      'يمكن لحزمة IPv6 أن تحمل سلسلة من ترويسات الامتداد بين ترويستها وحمولتها: ترويسة توجيه تسمّي عناوين يجب أن تمر بها الحزمة، وترويسة تجزئة تحدد موضع القطعة، وترويسات خيارات تحمل تنبيه الموجّه. في الشجرة كل واحدة منها سطر داخل حزمتها، فالعثور على ترويسة توجيه أو تنبيه موجّه في التقاط كامل يعني فتح الحزم حزمةً حزمة. هذا الجدول يسرد كل ترويسة امتداد في الالتقاط: رقم الحزمة، وطولها بالبايت، وعدد مقاطع التوجيه المتبقية، وقيمة تنبيه الموجّه إن وُجد.',
      { 'Frame': 'الحزمة', 'Extension header': 'ترويسة الامتداد', 'Length': 'الطول', 'Segments left': 'المقاطع المتبقية', 'Router alert': 'تنبيه الموجّه',
        'Packets with extension headers': 'حزم بها ترويسات امتداد', 'Routing headers': 'ترويسات التوجيه', 'Router alerts': 'تنبيهات الموجّه',
        'Hop-by-Hop': 'خيارات القفزة تلو القفزة', 'Routing': 'التوجيه', 'Destination': 'خيارات الوجهة', 'Fragment': 'التجزئة', 'Authentication': 'المصادقة' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();

/* Arabic for the empty-state line: it was added after the Arabic table and had no key, so an Arabic panel showed English. */
(function () { try { var TB = window.TabSharkToolbox; if (TB && TB.addAR) TB.addAR({"No IPv6 extension headers in this capture. Most IPv6 traffic has none: they appear when a packet is fragmented, when it must visit named addresses, or when a router alert has to reach every hop, so an ordinary web capture usually shows nothing here.": "لا توجد ترويسات IPv6 إضافية في هذا الالتقاط. حركة IPv6 العادية لا تحتوي عليها: تظهر عندما تُجزأ الحزمة، أو عندما يجب أن تمر بعناوين محددة، أو عندما يجب أن يصل تنبيه راوتر إلى كل قفزة، فالتقاط ويب عادي لا يُظهر شيئًا هنا."}); } catch (e) { /* no toolbox */ } })();
