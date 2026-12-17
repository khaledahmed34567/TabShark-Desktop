/* TabShark pack 40 (web + desktop): the ICMP errors a capture contains, read as one list.
   An ICMP error is sent back to whoever sent the packet that failed, and it quotes that packet
   inside itself. Read one by one the complaint and the packet it complains about look like two
   unrelated frames; this table pairs them: who reported the error, what kind it was, and which
   flow it was about. */
(function () {
  'use strict';
  var T = {};

  var V6 = { 1: 'Destination Unreachable', 2: 'Packet Too Big', 3: 'Time Exceeded', 4: 'Parameter Problem' };
  var V4 = { 3: 'Destination Unreachable', 4: 'Source Quench', 5: 'Redirect', 11: 'Time Exceeded', 12: 'Parameter Problem' };
  /* the protocol of the packet that caused the error, named the way the dissector names it */
  var PROTO = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 41: 'IPv6', 47: 'GRE', 50: 'ESP', 51: 'AH', 58: 'ICMPv6', 89: 'OSPF', 132: 'SCTP' };

  T.icmperrors = function (P) {
    var rows = [], reporters = {}, abouts = {}, kinds = {};
    P.forEach(function (p) {
      var m = p.m || {};
      var e = null, orig = null, name = '';
      if (m.icmp6 && m.icmp6.type >= 1 && m.icmp6.type <= 4) {
        e = m.icmp6; orig = e.orig; name = V6[e.type] || ('Type ' + e.type);
      } else if (m.icmp && (m.icmp.type === 3 || m.icmp.type === 4 || m.icmp.type === 5 || m.icmp.type === 11 || m.icmp.type === 12)) {
        e = m.icmp; orig = e.orig; name = V4[e.type] || ('Type ' + e.type);
      }
      if (!e) return;
      reporters[m.ipSrc || '?'] = true;
      kinds[name] = (kinds[name] || 0) + 1;
      if (orig) abouts[(orig.src || '') + '>' + (orig.dst || '')] = true;
      rows.push({
        c: [m.ipSrc || '', name, e.code, orig ? orig.src : '', orig ? orig.dst : '', orig ? (PROTO[orig.proto] || String(orig.proto)) : ''],
        idx: P.indexOf(p), no: p.no, tr: [0, 3, 4]
      });
    });
    return {
      /* addresses, an error name, a code and a protocol: no prose built by concatenation */
      rows: rows,
      sum: [['Error reports', rows.length], ['Reporters', Object.keys(reporters).length], ['Flows complained about', Object.keys(abouts).length]],
      emptyNote: 'No ICMP errors in this capture. A clean capture of a working network often has none: they appear when a host or router cannot deliver a packet, so look for ICMP types 3, 11 and 12 and ICMPv6 types 1 to 4.'
    };
  };

  T.icmp6errors = T.icmperrors;
  window.TabSharkPack40 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['icmperrors', 'ICMP error reports', 'تقارير أخطاء ICMP',
      ['Reporter', 'Error', 'Code', 'Original source', 'Original destination', 'Protocol'],
      'An ICMP error is sent back to whoever sent a packet that could not be delivered, and it quotes that packet inside itself. Read one by one the complaint and the packet it complains about look like two unrelated frames. This table pairs them: the host or router that reported the error, what kind of error it was, its code, and the source and destination of the packet that caused it. A run of the same error for one flow is usually the first thing to look at in a capture that will not work.',
      'رسالة خطأ ICMP تُرسل إلى من أرسل حزمة تعذّر تسليمها، وهي تحمل نسخة من تلك الحزمة داخلها. عند قراءتها حزمةً حزمة تبدو الشكوى والحزمة التي تشكو منها حزمتين لا علاقة بينهما. هذا الجدول يقرنهما: المضيف أو الموجّه الذي أبلغ عن الخطأ، ونوع الخطأ، ورمزه، ومصدر الحزمة التي سبّبته ووجهتها. تكرار الخطأ نفسه لتدفق واحد هو أول ما يُنظر إليه عادة في التقاط لا يعمل.',
      { 'Reporter': 'المُبلِّغ', 'Error': 'الخطأ', 'Code': 'الرمز', 'Original source': 'المصدر الأصلي', 'Original destination': 'الوجهة الأصلية', 'Protocol': 'البروتوكول',
        'Error reports': 'تقارير الأخطاء', 'Reporters': 'المُبلِّغون', 'Flows complained about': 'التدفقات المشكو منها',
        'Destination Unreachable': 'الوجهة غير قابلة للوصول', 'Packet Too Big': 'الحزمة أكبر من المسموح', 'Time Exceeded': 'انتهى الزمن', 'Parameter Problem': 'مشكلة في أحد المعاملات',
        'Source Quench': 'كبح المصدر', 'Redirect': 'إعادة توجيه' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();
