/* TabShark pack 54 (web + desktop): how large a DNS answer each client says it can take.
   Without EDNS a DNS client can only accept 512 bytes over UDP, so a large answer comes back
   truncated and the lookup is retried over TCP - one of the quiet reasons a first visit to a site
   feels slow. This table shows what each client asked for: the buffer size it advertised, whether
   it asked for DNSSEC records, and how many queries it sent. */
(function () {
  'use strict';
  var T = {};

  T.dnsedns = function (P) {
    var by = {}, order = [], withEdns = 0, plain = 0, smallest = null;
    P.forEach(function (p, i) {
      var m = p.m || {}, d = m.dns;
      if (!d || d.qr) return;
      var cl = m.ipSrc || '?';
      var r = by[cl];
      if (!r) { r = by[cl] = { cl: cl, n: 0, size: 0, do_: false, idx: i, no: p.no }; order.push(cl); }
      r.n++;
      if (m.edns && m.edns.udpSize) {
        withEdns++;
        if (m.edns.udpSize > r.size) r.size = m.edns.udpSize;
        if (m.edns.do) r.do_ = true;
        if (smallest === null || m.edns.udpSize < smallest) smallest = m.edns.udpSize;
      } else {
        plain++;
      }
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n || (a.cl < b.cl ? -1 : 1); });
    var old = rows.filter(function (r) { return !r.size || r.size < 1232; }).length;
    return {
      sum: [['Clients', rows.length], ['Queries with EDNS', withEdns], ['Queries without EDNS', plain],
        ['Clients below 1232 bytes', old], ['Smallest buffer', smallest === null ? '-' : smallest]],
      rows: rows.map(function (r) {
        return { c: [r.cl, r.size ? r.size : '512 (default)', r.do_ ? 'Yes' : 'No', r.n], idx: r.idx, no: r.no };
      }),
      emptyNote: 'No DNS queries in this capture, so there is nothing to say about how large an answer any client can take.'
    };
  };

  window.TabSharkPack54 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'dnsedns',
    n: 'DNS clients and the answer size they can take',
    ar: 'عملاء DNS وحجم الإجابة التي يقبلونها',
    cols: ['Client', 'Buffer size', 'DNSSEC', 'Queries'],
    desc: 'Without EDNS a DNS client can only accept 512 bytes over UDP, so a large answer comes back truncated and the lookup is retried over TCP, which is one of the quiet reasons a first visit to a site feels slow. This table shows what each client asked for: the buffer size it advertised, whether it asked for DNSSEC records, and how many queries it sent.',
    descAr: 'بدون EDNS لا يقبل عميل DNS أكثر من 512 بايت عبر UDP، فتعود الإجابة الكبيرة مبتورة ويُعاد الاستعلام عبر TCP، وهذا أحد الأسباب الخفية وراء إحساس البطء عند أول زيارة لموقع. يبيّن هذا الجدول ما طلبه كل عميل: حجم المخزن الذي أعلنه، وهل طلب سجلات DNSSEC، وكم استعلامًا أرسل.',
    tr: {
      'Client': 'العميل', 'Buffer size': 'حجم المخزن', 'DNSSEC': 'DNSSEC', 'Queries': 'الاستعلامات',
      'Clients': 'العملاء', 'Queries with EDNS': 'استعلامات بـ EDNS', 'Queries without EDNS': 'استعلامات بدون EDNS',
      'Clients below 1232 bytes': 'عملاء تحت 1232 بايت', 'Smallest buffer': 'أصغر مخزن',
      '512 (default)': '512 (الافتراضي)', 'Yes': 'نعم', 'No': 'لا'
    },
    fn: T.dnsedns
  });
})();
