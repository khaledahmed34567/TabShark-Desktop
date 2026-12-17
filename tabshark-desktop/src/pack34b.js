/* TabShark pack 34 (web + desktop): TLS alerts, why a session gave up. */
(function () {
  'use strict';
  var T = {};

  /* A TLS alert is the only place a session says why it ended. The two bytes carry a level and a
     description, and a fatal alert means the connection is gone: certificate_expired and
     unknown_ca are configuration problems, handshake_failure is usually a protocol or cipher
     mismatch, and protocol_version is a client that is too old to talk to the server. */
  T.alerts = function (P) {
    var rows = {}, order = [], total = 0, fatal = 0, warn = 0, names = {};
    P.forEach(function (p) {
      var m = p.m || {}, a = m.tlsAlert;
      if (!a) return;
      total++;
      if (a.level === 2) fatal++; else if (a.level === 1) warn++;
      names[a.name] = 1;
      var d = (m.ipSrc || '?') + ' > ' + (m.ipDst || '?');
      var key = d + '|' + a.levelName + '|' + a.name;
      var r = rows[key];
      if (!r) { r = rows[key] = { c: [d, a.levelName, a.name, 1], idx: P.indexOf(p), no: p.no, count: 1 }; order.push(key); }
      else r.count++;
    });
    order.forEach(function (k) { rows[k].c[3] = rows[k].count; });
    return {
      /* names and numbers only: the same table reads correctly in Arabic */
      rows: order.map(function (k) { var r = rows[k]; return { c: r.c, idx: r.idx, no: r.no, tr: [0, 1, 2] }; }),
      sum: [['Alerts', total], ['Fatal', fatal], ['Warnings', warn], ['Distinct descriptions', Object.keys(names).length]],
      emptyNote: 'No TLS alerts in this capture. An alert is sent when a session closes cleanly or when it gives up, so a capture of healthy traffic often has none.'
    };
  };

  window.TabSharkPack34 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['alerts', 'TLS alerts', 'تنبيهات TLS',
      ['Direction', 'Level', 'Description', 'Packets'],
      'A TLS alert is the only place a session says why it ended. The message carries a level and a description, and a fatal alert means the connection is gone. The description is what tells you what to do about it: certificate_expired and unknown_ca are configuration problems, handshake_failure is usually a protocol or cipher mismatch, protocol_version is a client too old for the server, and close_notify is just a clean goodbye. This table counts each alert by direction, level and description.',
      'تنبيه TLS هو المكان الوحيد الذي تقول فيه الجلسة لماذا انتهت. الرسالة تحمل مستوى ووصفًا، والتنبيه القاتل يعني أن الاتصال انتهى. الوصف هو ما يخبرك بما تفعله: certificate_expired وunknown_ca مشكلتان في الإعداد، وhandshake_failure غالبًا تعارض بروتوكول أو تشفير، وprotocol_version عميل أقدم من أن يتحدث مع الخادم، وclose_notify مجرد وداع نظيف. هذا الجدول يحصي كل تنبيه حسب الاتجاه والمستوى والوصف.',
      { 'Direction': 'الاتجاه', 'Level': 'المستوى', 'Description': 'الوصف', 'Packets': 'الحزم',
        'Alerts': 'التنبيهات', 'Fatal': 'قاتلة', 'Warnings': 'تحذيرات', 'Distinct descriptions': 'أوصاف مختلفة',
        'No TLS alerts in this capture. An alert is sent when a session closes cleanly or when it gives up, so a capture of healthy traffic often has none.': 'لا توجد تنبيهات TLS في هذا الالتقاط. التنبيه يُرسل عند إغلاق الجلسة بنظافة أو عند استسلامها، لذلك الالتقاط للحركة السليمة غالبًا لا يحتوي عليه.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p34' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
