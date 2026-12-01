/* TabShark pack 33 (web + desktop): SNMP agents, their community strings and what they answered. */
(function () {
  'use strict';
  var T = {};

  /* SNMP versions 1 and 2c carry a community string in the clear, and it is the only thing that
     authenticates the request. A device still on public or private answers anybody who can reach
     it and read the capture, so the string and the version are the whole story of how exposed it
     is. One row per device keeps that visible. */
  T.snmp = function (P) {
    var rows = {}, order = [], defaults = 0, v3 = 0, oids = {};
    P.forEach(function (p) {
      var m = p.m || {}, s = m.snmp;
      if (!s || !m.ipSrc) return;
      if (s.ver === 3) v3++;
      if (s.community === 'public' || s.community === 'private') defaults++;
      (s.oids || []).forEach(function (o) { oids[o] = 1; });
      var r = rows[m.ipSrc];
      if (!r) { r = rows[m.ipSrc] = { c: [m.ipSrc, '', '', 0, 0], idx: P.indexOf(p), no: p.no }; order.push(m.ipSrc); }
      r.c[1] = s.verName || '';
      if (s.community) r.c[2] = s.community;
      if (s.pdu === 'GetRequest' || s.pdu === 'GetNextRequest' || s.pdu === 'GetBulkRequest') r.c[3]++;
      else r.c[4]++;
    });
    return {
      /* addresses, community names and numbers only: the same table reads correctly in Arabic */
      rows: order.map(function (k) { var r = rows[k]; return { c: r.c, idx: r.idx, no: r.no, tr: [0, 1, 2] }; }),
      sum: [['Devices', order.length], ['Default communities', defaults], ['Version 3 messages', v3], ['Distinct object identifiers', Object.keys(oids).length]],
      emptyNote: 'No SNMP in this capture. SNMP is how a management station reads counters and settings from a device, and versions 1 and 2c send the community string that guards it in clear text.'
    };
  };

  window.TabSharkPack33 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['snmp', 'SNMP agents', 'وكلاء SNMP',
      ['Device', 'Version', 'Community', 'Requests', 'Responses'],
      'SNMP is how a management station reads counters and settings from a device. Versions 1 and 2c put a community string in every message, in clear text, and that string is the only thing standing between a stranger and the device\'s configuration. This table lists each device that spoke SNMP, the version, the community string it answered to, and how many requests and responses it took part in. A device answering to public or private is open to anyone who can reach it.',
      'SNMP هو كيف تقرأ محطة الإدارة العدادات والإعدادات من جهاز. الإصداران 1 و2c يضعان سلسلة مجتمع في كل رسالة غير مشفرة، وهي الشيء الوحيد بين الغريب وإعدادات الجهاز. هذا الجدول يسرد كل جهاز تحدث SNMP والإصدار وسلسلة المجتمع التي أجاب بها وعدد الطلبات والردود. الجهاز الذي يجيب على public أو private مفتوح لأي شخص يستطيع الوصول إليه.',
      { 'Device': 'الجهاز', 'Version': 'الإصدار', 'Community': 'المجتمع', 'Requests': 'الطلبات', 'Responses': 'الردود',
        'Devices': 'الأجهزة', 'Default communities': 'مجتمعات افتراضية', 'Version 3 messages': 'رسائل الإصدار 3', 'Distinct object identifiers': 'معرّفات كائنات مختلفة',
        'No SNMP in this capture. SNMP is how a management station reads counters and settings from a device, and versions 1 and 2c send the community string that guards it in clear text.': 'لا يوجد SNMP في هذا الالتقاط. SNMP هو كيف تقرأ محطة الإدارة العدادات والإعدادات من جهاز، والإصداران 1 و2c يرسلان سلسلة المجتمع التي تحميه غير مشفرة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p33' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
