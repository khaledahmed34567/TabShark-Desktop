/* TabShark pack 29 (web + desktop): ARP address pairs, and who else claimed the same address. */
(function () {
  'use strict';
  var T = {};

  /* ARP is the protocol that maps an IP address to a hardware address, and it has no
     authentication: any machine on the segment can answer for any address. A capture where one
     address is announced by two different hardware addresses is the classic sign of a duplicate
     address or of someone answering for a neighbour. This table pairs each address with the
     hardware addresses that claimed it. */
  T.arp = function (P) {
    var rows = [], seen = {}, total = 0, macs = {}, conflicts = 0, gratuitous = 0, byAddr = {};
    P.forEach(function (p) {
      var m = p.m || {}, a = m.arp;
      if (!a || !a.spa) return;
      total++;
      macs[a.sha] = 1;
      if (a.grat) gratuitous++;
      byAddr[a.spa] = byAddr[a.spa] || {};
      byAddr[a.spa][a.sha] = 1;
      var key = a.spa + '|' + a.sha;
      if (seen[key]) { seen[key].count++; return; }
      var row = { c: [a.spa, a.sha, 1, a.conflict || ''], idx: P.indexOf(p), no: p.no, count: 1 };
      seen[key] = row; rows.push(row);
    });
    rows.forEach(function (r) { r.c[2] = r.count; });
    Object.keys(byAddr).forEach(function (k) { if (Object.keys(byAddr[k]).length > 1) conflicts++; });
    return {
      /* addresses and hardware addresses only: the same table reads correctly in Arabic */
      rows: rows.map(function (r) { return { c: r.c, idx: r.idx, no: r.no, tr: [0, 1, 3] }; }),
      sum: [['Addresses', Object.keys(byAddr).length], ['Hardware addresses', Object.keys(macs).length],
        ['Addresses claimed by more than one hardware address', conflicts], ['Gratuitous announcements', gratuitous]],
      emptyNote: 'No ARP in this capture. ARP only appears on a local network, where a host asks which hardware address owns an IP address before it can send anything.'
    };
  };

  window.TabSharkPack29 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['arp', 'ARP address pairs', 'أزواج عناوين ARP',
      ['Address', 'Hardware address', 'Claims', 'Also claimed by'],
      'ARP maps an IP address to a hardware address on the local network, and it has no authentication: any machine on the segment can answer for any address. This table pairs every address seen in the capture with the hardware address that claimed it and how many times, and names the other hardware address when one address was claimed by more than one. A single claim is normal. Two claims for one address is either a duplicate address or a machine answering for its neighbour, and that is worth a look before the traffic is trusted.',
      'ARP يربط عنوان IP بعنوان عتاد على الشبكة المحلية، ولا يوجد فيه أي توثيق: أي جهاز على الشبكة يمكنه الإجابة عن أي عنوان. هذا الجدول يربط كل عنوان ظهر في الالتقاط بعنوان العتاد الذي ادّعاه وعدد المرات، ويذكر عنوان العتاد الآخر عندما ادّعى أكثر من جهاز العنوان نفسه. ادعاء واحد طبيعي. ادعاءان لعنوان واحد يعني إما عنوانًا مكررًا أو جهازًا يجيب عن جاره، وهذا يستحق نظرة قبل الوثوق بالحركة.',
      { 'Address': 'العنوان', 'Hardware address': 'عنوان العتاد', 'Claims': 'الادعاءات', 'Also claimed by': 'ادّعاه أيضًا',
        'Addresses': 'العناوين', 'Hardware addresses': 'عناوين العتاد', 'Addresses claimed by more than one hardware address': 'عناوين ادّعاها أكثر من عنوان عتاد', 'Gratuitous announcements': 'إعلانات غير مطلوبة',
        'No ARP in this capture. ARP only appears on a local network, where a host asks which hardware address owns an IP address before it can send anything.': 'لا يوجد ARP في هذا الالتقاط. ARP يظهر فقط على الشبكة المحلية، حيث يسأل الجهاز عن عنوان العتاد الذي يملك عنوان IP قبل أن يرسل أي شيء.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p29' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
