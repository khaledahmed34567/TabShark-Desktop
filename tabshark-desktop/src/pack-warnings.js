/* TabShark pack 53 (web + desktop): the packets the dissector flagged as risky.
   Six different things set a warning while decoding - a source route in an IPv4 or IPv6 header, an
   ICMP redirect, a default SNMP community, weak SSH algorithms, two machines answering for one
   address - and each of them is a single packet that is easy to lose in a list. This table gathers
   them by kind, says who sent them and how many, and jumps to the first one of each. */
(function () {
  'use strict';
  var T = {};

  T.warned = function (P) {
    var by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.warn) return;
      total++;
      var kind = m.warnKind || 'Unspecified warning';
      var r = by[kind];
      if (!r) { r = by[kind] = { kind: kind, n: 0, who: {}, first: p.no, idx: i }; order.push(kind); }
      r.n++;
      var who = m.ipSrc || (m.arp && m.arp.spa) || m.src || '';
      if (who) r.who[who] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || (a.kind < b.kind ? -1 : 1); });
    return {
      sum: [['Kinds of warning', rows.length], ['Packets flagged', total],
        ['Hosts involved', (function () { var h = {}; rows.forEach(function (r) { Object.keys(r.who).forEach(function (k) { h[k] = 1; }); }); return Object.keys(h).length; })()]],
      rows: rows.map(function (r) {
        var who = Object.keys(r.who);
        return { c: [r.kind, who.length ? who.slice(0, 3).join(', ') + (who.length > 3 ? ' +' + (who.length - 3) : '') : '-', r.n], idx: r.idx, no: r.first };
      }),
      emptyNote: 'The dissector raised no warnings in this capture: no source routes, no ICMP redirects, no default SNMP community, no weak SSH algorithms and no address conflicts.'
    };
  };

  window.TabSharkPack53 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'warned',
    n: 'Packets the dissector flagged as risky',
    ar: 'حزم عدّها المحلل خطرة',
    cols: ['Warning', 'From', 'Packets'],
    desc: 'Six different things raise a warning while a packet is decoded: a source route in an IPv4 or IPv6 header, an ICMP redirect, a default SNMP community, weak SSH algorithms, and two machines answering for one address. Each is a single packet that is easy to lose in a list, so this table gathers them by kind, says who sent them and how many, and jumps to the first of each.',
    descAr: 'ستة أشياء مختلفة تُطلق تحذيرًا أثناء تحليل الحزمة: مسار مصدري في ترويسة IPv4 أو IPv6، أو إعادة توجيه ICMP، أو مجتمع SNMP افتراضي، أو خوارزميات SSH ضعيفة، أو جهازان يجيبان عن عنوان واحد. كل واحدة حزمة واحدة يسهل ضياعها في القائمة، فيجمعها هذا الجدول حسب النوع، ويقول من أرسلها وكم عددها، وينتقل إلى أولها.',
    tr: {
      'Warning': 'التحذير', 'From': 'من', 'Packets': 'الحزم',
      'Kinds of warning': 'أنواع التحذيرات', 'Packets flagged': 'حزم معلَّمة', 'Hosts involved': 'أجهزة معنية',
      'source route': 'مسار مصدري', 'IPv6 source route': 'مسار مصدري IPv6',
      'ICMP redirect': 'إعادة توجيه ICMP', 'default SNMP community': 'مجتمع SNMP افتراضي',
      'weak SSH algorithms': 'خوارزميات SSH ضعيفة', 'ARP address conflict': 'تعارض عنوان ARP'
    },
    fn: T.warned
  });
})();
