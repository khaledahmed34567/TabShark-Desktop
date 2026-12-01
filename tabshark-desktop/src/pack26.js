/* TabShark pack 26 (web + desktop): HTTPS and SVCB DNS records - where a service really lives. */
(function () {
  'use strict';
  var T = {};

  /* A modern site answers an HTTPS query with a service record: a priority, a target name, and
     parameters that say which protocols it speaks, which port, and which addresses to prefer.
     A CDN changes them constantly, and a client that gets them wrong talks to the wrong place,
     so seeing the actual answer is the fastest way to explain a connection that goes somewhere
     unexpected. */
  T.svcb = function (P) {
    var rowsIn = [], packets = 0, byName = {}, alpnAll = {}, ech = 0, hints = 0, edns = {};
    P.forEach(function (p) {
      var m = p.m || {};
      if (m.edns) edns[m.edns.udpSize] = (edns[m.edns.udpSize] || 0) + 1;
      var list = m.svcb;
      if (!list || !list.length) return;
      packets++;
      list.forEach(function (r) {
        var key = r.name + '|' + r.type + '|' + r.priority + '|' + r.target;
        if (byName[key]) return;
        r.pktNo = p.no; r.idx = P.indexOf(p);
        byName[key] = r;
        rowsIn.push(key);
        (r.alpn || []).forEach(function (a) { alpnAll[a] = 1; });
        if (r.ech) ech++;
        if ((r.ipv4 && r.ipv4.length) || (r.ipv6 && r.ipv6.length)) hints++;
      });
    });
    var rows = rowsIn.map(function (k) { return byName[k]; }).sort(function (a, b) { return a.priority - b.priority || (a.name < b.name ? -1 : 1); });
    return {
      /* names, protocols and numbers only, so the same table reads in both languages */
      rows: rows.map(function (r) {
        var addr = (r.ipv4 || []).concat(r.ipv6 || []);
        return { c: [r.name, r.type, r.priority, r.target, (r.alpn || []).join('/'), r.port === null ? '' : r.port, addr.join(', ')],
          idx: r.idx, no: r.pktNo, tr: [0, 1, 2, 3, 4, 5, 6] };
      }),
      sum: [['Service records', rows.length], ['Names answered', Object.keys(rows.reduce(function (a, r) { a[r.name] = 1; return a; }, {})).length],
        ['Packets carrying them', packets], ['Protocols advertised', Object.keys(alpnAll).length], ['Records with address hints', hints]],
      emptyNote: 'No HTTPS or SVCB records in this capture. They appear when a client asks how to reach a site rather than just for its address, which modern browsers do on almost every connection.'
    };
  };

  window.TabSharkPack26 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['svcb', 'HTTPS and SVCB records', 'سجلات HTTPS وSVCB',
      ['Name', 'Type', 'Priority', 'Target', 'ALPN', 'Port', 'Address hints'],
      'A browser does not only ask for a site address any more: it asks how to reach the service, and the answer is an HTTPS or SVCB record. The record carries a priority, the target name that really serves the site, and parameters for the protocols it speaks, the port, and the addresses to prefer. Because a content network changes these answers constantly, the record in a capture is the clearest evidence of where a connection was told to go.',
      'المتصفح لم يعد يسأل عن عنوان الموقع فقط: بل يسأل كيف يصل إلى الخدمة، والجواب سجل HTTPS أو SVCB. السجل يحمل أولوية واسم الهدف الذي يخدم الموقع فعلاً ومعاملات للبروتوكولات التي يتحدثها والمنفذ والعناوين المفضلة. ولأن شبكات المحتوى تغيّر هذه الأجوبة باستمرار، فالسجل في الالتقاط هو أوضح دليل على الوجهة التي أُمر الاتصال بالذهاب إليها.',
      { 'Name': 'الاسم', 'Type': 'النوع', 'Priority': 'الأولوية', 'Target': 'الهدف', 'ALPN': 'البروتوكولات', 'Port': 'المنفذ', 'Address hints': 'عناوين مقترحة',
        'Service records': 'سجلات الخدمة', 'Names answered': 'أسماء تمت الإجابة عنها', 'Packets carrying them': 'حزم تحملها',
        'Protocols advertised': 'بروتوكولات معلنة', 'Records with address hints': 'سجلات بعناوين مقترحة',
        'No HTTPS or SVCB records in this capture. They appear when a client asks how to reach a site rather than just for its address, which modern browsers do on almost every connection.': 'لا توجد سجلات HTTPS أو SVCB في هذا الالتقاط. تظهر عندما يسأل العميل كيف يصل إلى الموقع بدلاً من عنوانه فقط، وهذا ما تفعله المتصفحات الحديثة في كل اتصال تقريباً.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p26' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
