/* TabShark pack 25 (web + desktop): TLS certificates seen in handshakes, with their expiry. */
(function () {
  'use strict';
  var T = {};

  /* A certificate is the one part of TLS that says who the server claims to be and how long the
     claim lasts. A capture can show every certificate a server sent, so an expired or nearly
     expired one, or a chain with an unexpected CA in the middle, is visible without decrypting
     anything. Days left are counted from the capture, not from today. */
  T.certs = function (P) {
    var by = {}, order = [], caCount = 0, expired = 0, soon = 0, chains = 0, t1 = null;
    P.forEach(function (p) {
      var m = p.m || {}, cs = m.certs;
      var t = (p.sec || 0) + (p.nsec || 0) / 1e9;
      if (t1 === null || t > t1) t1 = t;
      if (!cs || !cs.length) return;
      chains++;
      cs.forEach(function (c) {
        var key = c.subjectAll + '|' + c.serial;
        if (by[key]) return;
        c.pktNo = p.no;
        c.idx = P.indexOf(p);
        by[key] = c;
        order.push(key);
      });
    });
    var DAY = 86400000;
    var rows = order.map(function (k) { return by[k]; });
    rows.forEach(function (c) {
      c.days = c.notAfterMs && t1 !== null ? Math.floor((c.notAfterMs - t1 * 1000) / DAY) : null;
      if (c.isCA) caCount++;
      if (c.days !== null && c.days < 0) expired++;
      else if (c.days !== null && c.days <= 30) soon++;
    });
    rows.sort(function (a, b) { return (a.days === null ? 1e9 : a.days) - (b.days === null ? 1e9 : b.days); });
    return {
      /* every cell is a name, a date or a number: the same table reads correctly in Arabic */
      rows: rows.map(function (c) {
        return { c: [c.subject, c.issuer, (c.notAfter || '').replace(' UTC', ''), c.days === null ? '' : c.days, c.isCA ? 'yes' : 'no', c.keyType + (c.curve ? ' ' + c.curve : ''), c.keyBits || ''],
          idx: c.idx, no: c.pktNo, tr: [0, 1, 2, 5, 6] };
      }),
      sum: [['Certificates', rows.length], ['Chains', chains], ['CA certificates', caCount],
        ['Expired at capture time', expired], ['Expiring within 30 days', soon]],
      emptyNote: 'No certificates in this capture. A TLS handshake carries them in the clear, so they appear whenever a full handshake was captured.'
    };
  };

  window.TabSharkPack25 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['certs', 'TLS certificates', 'شهادات TLS',
      ['Subject', 'Issuer', 'Valid until', 'Days left', 'CA', 'Key', 'Bits'],
      'Every TLS handshake sends the certificates that prove who the server is, and they are not encrypted. This table lists each certificate once with its subject, the authority that issued it, the date it stops being valid, and how many days were left when the capture was taken. A negative number of days is an expired certificate. A certificate with the CA flag set is one that is allowed to sign others, which is expected in the middle of a chain and worth a second look as the server certificate itself.',
      'كل مصافحة TLS ترسل الشهادات التي تثبت هوية الخادم، وهي غير مشفرة. هذا الجدول يسرد كل شهادة مرة واحدة مع اسمها والجهة التي أصدرتها وتاريخ انتهاء صلاحيتها وعدد الأيام المتبقية عند وقت الالتقاط. الرقم السالب يعني شهادة منتهية. الشهادة التي عليها علامة CA هي التي يُسمح لها بتوقيع غيرها، وهذا متوقع في وسط السلسلة ويستحق النظر إذا كانت هي شهادة الخادم نفسها.',
      { 'Subject': 'الاسم', 'Issuer': 'المُصدر', 'Valid until': 'صالحة حتى', 'Days left': 'الأيام المتبقية',
        'CA': 'جهة إصدار', 'Key': 'المفتاح', 'Bits': 'البتات', 'yes': 'نعم', 'no': 'لا',
        'Certificates': 'الشهادات', 'Chains': 'السلاسل', 'CA certificates': 'شهادات جهة الإصدار',
        'Expired at capture time': 'منتهية عند وقت الالتقاط', 'Expiring within 30 days': 'تنتهي خلال 30 يوماً',
        'No certificates in this capture. A TLS handshake carries them in the clear, so they appear whenever a full handshake was captured.': 'لا توجد شهادات في هذا الالتقاط. مصافحة TLS تحملها غير مشفرة، لذلك تظهر متى تم التقاط مصافحة كاملة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p25' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
