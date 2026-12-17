/* TabShark pack 38 (web + desktop): the IPv6 neighbours a capture shows, and whether each one
   answered. Neighbour Solicitation and Neighbour Advertisement are how IPv6 binds an address to a
   link-layer address: a host asks "who has X", the owner answers with its MAC. Read one by one the
   question and the answer sit in different packets; this table puts each neighbour on one line and
   shows whether the question was ever answered. */
(function () {
  'use strict';
  var T = {};

  T.neighbors = function (P) {
    var order = [], byAddr = {}, asked = 0, answered = 0, routers = {};
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.icmp6 || (m.icmp6.type !== 135 && m.icmp6.type !== 136) || !m.icmp6.target) return;
      var a = m.icmp6.target, row = byAddr[a];
      if (!row) { row = byAddr[a] = { addr: a, mac: '', asked: 0, answered: 0, router: 0, idx: P.indexOf(p), no: p.no }; order.push(a); }
      if (m.icmp6.type === 135) { row.asked++; asked++; }
      else {
        row.answered++; answered++;
        if (m.icmp6.mac) row.mac = m.icmp6.mac;
        /* the flags field keeps Router in its top bit, Solicited and Override below it */
        if (m.icmp6.flags & 4) { row.router = 1; routers[a] = true; }
      }
      /* only an advertisement carries the neighbour's own MAC; the option in a solicitation is
         the asker's, so it must never be taken as the answer */
    });
    var rows = order.map(function (a) {
      var r = byAddr[a];
      return { c: [r.addr, r.mac, r.asked, r.answered, r.router], idx: r.idx, no: r.no, tr: [0, 1] };
    });
    var resolved = rows.filter(function (r) { return r.c[1]; }).length;
    return {
      /* addresses, a MAC and numbers only: the same table reads correctly in Arabic */
      rows: rows,
      sum: [['Neighbors seen', rows.length], ['Answered', resolved],
        ['Never answered', rows.length - resolved], ['Announced as a router', Object.keys(routers).length]],
      emptyNote: 'No Neighbor Solicitation or Neighbor Advertisement in this capture. They are sent inside the local link only, so a capture taken through a router or on a switched port that does not carry them will show none: look for ICMPv6 types 135 and 136.'
    };
  };

  T.nd = T.neighbors;
  window.TabSharkPack38 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['neighbors', 'IPv6 neighbour questions and answers', 'أسئلة وأجوبة جيران IPv6',
      ['Neighbor', 'Link-layer address', 'Asked', 'Answered', 'Router'],
      'Neighbor Solicitation and Neighbor Advertisement are how IPv6 ties an address to a link-layer address: a host asks who has an address, and its owner answers with its MAC. The question and the answer are separate packets, so a capture shows them apart. This table puts each neighbour on one line: the address, the MAC it answered with, how many times it was asked, how many times it answered, and whether it announced itself as a router. A neighbour that was asked and never answered is the interesting row: the host cannot send to it until the entry resolves.',
      'رسالتا طلب الجار وإعلان الجار هما كيف يربط IPv6 العنوان بعنوان طبقة الوصل: يسأل المضيف من يملك عنوانًا، فيجيبه صاحبه بعنوان MAC. السؤال والجواب حزمتان منفصلتان، فيظهران في الالتقاط منفصلين. هذا الجدول يضع كل جار في سطر: العنوان، وعنوان MAC الذي أجاب به، وعدد مرات سؤاله، وعدد مرات إجابته، وهل أعلن نفسه موجّهًا. الجار الذي سُئل ولم يجب هو السطر المهم: لا يستطيع المضيف الإرسال إليه حتى يُحلّ ذلك السطر.',
      { 'Neighbor': 'الجار', 'Link-layer address': 'عنوان طبقة الوصل', 'Asked': 'مرات السؤال', 'Answered': 'مرات الإجابة', 'Router': 'موجّه',
        'Neighbors seen': 'الجيران الظاهرون', 'Never answered': 'بلا إجابة', 'Announced as a router': 'أعلن نفسه موجّهًا' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();
