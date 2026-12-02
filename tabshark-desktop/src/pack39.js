/* TabShark pack 39 (web + desktop): IPv6 addresses that answer from more than one MAC.
   An IPv6 address belongs to one interface, so one address seen behind two link-layer addresses
   is either a misconfigured duplicate or somebody claiming an address that is not theirs. A
   capture shows it as an address in two packets whose Ethernet source differs; this table finds
   those without reading every frame. */
(function () {
  'use strict';
  var T = {};

  T.conflicts = function (P) {
    var byAddr = {}, order = [], seen = 0;
    function note(addr, mac, p) {
      if (!addr || !mac) return;
      var r = byAddr[addr];
      if (!r) { r = byAddr[addr] = { addr: addr, macs: {}, frames: 0, idx: P.indexOf(p), no: p.no, first: p.no, last: p.no }; order.push(addr); }
      r.macs[mac] = true;
      r.frames++;
      r.last = p.no;
      seen++;
    }
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.ipv || m.ipv !== 6) return;
      /* the address the packet came from, and the card it came from */
      note(m.ipSrc, m.ethSrc, p);
      /* a neighbour advertisement also names the address it speaks for, which can differ from
         the source address when a host answers on behalf of another */
      if (m.icmp6 && m.icmp6.type === 136 && m.icmp6.target && m.icmp6.mac) note(m.icmp6.target, m.icmp6.mac, p);
    });
    var rows = [];
    order.forEach(function (a) {
      var r = byAddr[a], macs = Object.keys(r.macs);
      if (macs.length < 2) return;
      rows.push({ c: [r.addr, macs.join(' '), macs.length, r.first, r.last], idx: r.idx, no: r.no, tr: [0, 1] });
    });
    return {
      /* addresses, MACs and numbers only: the same table reads correctly in Arabic */
      rows: rows,
      sum: [['IPv6 addresses seen', order.length], ['Answers from one MAC', order.length - rows.length],
        ['Answers from more than one MAC', rows.length]],
      emptyNote: 'Every IPv6 address in this capture answers from a single link-layer address. That is the normal case: an address belongs to one interface. A row appears here only when the same address was seen behind two different MACs.'
    };
  };

  T.dupes = T.conflicts;
  window.TabSharkPack39 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['conflicts', 'IPv6 address conflicts', 'تعارض عناوين IPv6',
      ['Address', 'Link-layer addresses', 'MACs', 'First frame', 'Last frame'],
      'An IPv6 address belongs to one interface, so one address seen behind two link-layer addresses means either a misconfigured duplicate or a host claiming an address that is not its own. The capture shows it as the same address in packets whose Ethernet source differs, or as a neighbour advertisement answering for an address from a MAC that did not previously own it. This table lists only the addresses with more than one MAC, with the frames where each was first and last seen.',
      'عنوان IPv6 يخص واجهة واحدة، فظهور العنوان نفسه خلف عنوانَي طبقة وصل يعني إما تكرارًا خاطئًا في الإعداد أو مضيفًا يدّعي عنوانًا ليس له. يظهر ذلك في الالتقاط كعنوان واحد في حزم تختلف فيها عناوين المصدر في Ethernet، أو كإعلان جار يجيب عن عنوان من MAC لم يكن يملكه. هذا الجدول يسرد فقط العناوين التي لها أكثر من MAC، مع رقمي أول حزمة وآخر حزمة ظهر فيها كل عنوان.',
      { 'Address': 'العنوان', 'Link-layer addresses': 'عناوين طبقة الوصل', 'MACs': 'عدد عناوين MAC', 'First frame': 'أول حزمة', 'Last frame': 'آخر حزمة',
        'IPv6 addresses seen': 'عناوين IPv6 الظاهرة', 'Answers from one MAC': 'من MAC واحد', 'Answers from more than one MAC': 'من أكثر من MAC' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();
