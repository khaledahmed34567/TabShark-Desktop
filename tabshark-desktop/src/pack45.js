/* TabShark pack 45 (web + desktop): the datagrams a capture carries in pieces.
   A fragmented datagram is invisible in the packet list: every piece is its own row, and only the
   identification field ties them together. A later piece carries no transport header, so it shows
   up as bare data. This table puts the pieces back into one line per datagram and says whether the
   last piece ever arrived, because a datagram missing its last piece never reassembles. */
(function () {
  'use strict';
  var T = {};

  T.fragments = function (P) {
    var by = {}, order = [], v4 = 0, v6 = 0, whole = 0, partial = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, f = m.frag;
      if (!f) return;
      if (m.ipv === 6) v6++; else v4++;
      var key = (m.ipSrc || '?') + '>' + (m.ipDst || '?') + '#' + f.id + '/' + (m.ipv || '?');
      var r = by[key];
      if (!r) {
        r = by[key] = { src: m.ipSrc || '?', dst: m.ipDst || '?', id: f.id, v: m.ipv || 0,
          pieces: 0, bytes: 0, last: false, end: 0, idx: i, no: p.no };
        order.push(key);
      }
      r.pieces++;
      r.bytes += (p.origLen || p.len || 0);
      if (!f.more) r.last = true;
      if (f.offset + (p.len || 0) > r.end) r.end = f.offset + (p.len || 0);
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) {
      return b.pieces - a.pieces || a.id - b.id;
    });
    rows.forEach(function (r) { if (r.last) whole++; else partial++; });
    return {
      sum: [['Fragmented datagrams', rows.length], ['IPv4', v4], ['IPv6', v6],
        ['Last piece seen', whole], ['Missing the last piece', partial]],
      rows: rows.map(function (r) {
        return { c: [r.src, r.dst, String(r.id), r.pieces, r.bytes, r.last ? 'Yes' : 'No'],
          idx: r.idx, no: r.no };
      }),
      emptyNote: 'No fragmented datagrams in this capture. Most paths avoid fragmentation: TCP learns the path MTU, so a packet that would not fit is sent smaller instead.'
    };
  };

  window.TabSharkPack45 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'fragments',
    n: 'Fragmented datagrams',
    ar: 'الحزم المجزأة',
    cols: ['Source', 'Destination', 'ID', 'Pieces', 'Bytes on wire', 'Last piece seen'],
    desc: 'A fragmented datagram arrives as several packets that share one identification field, and the packet list shows each piece as its own row. This table gathers the pieces into one line per datagram and says whether a piece with the more-fragments flag cleared ever arrived: without it the datagram never reassembles, which is what a silent download stall looks like.',
    descAr: 'تصل الحزمة المجزأة كعدة حزم تشترك في حقل تعريف واحد، وتعرض قائمة الحزم كل قطعة في صف مستقل. يجمع هذا الجدول القطع في سطر واحد لكل حزمة، ويقول هل وصلت قطعة بعلامة «مزيد من القطع» مطفأة: بدونها لا تُعاد الحزمة إلى كاملها، وهذا ما يبدو عليه توقف التنزيل الصامت.',
    tr: {
      'Source': 'المصدر', 'Destination': 'الوجهة', 'ID': 'التعريف', 'Pieces': 'القطع',
      'Bytes on wire': 'بايتات على السلك', 'Last piece seen': 'آخر قطعة ظهرت',
      'Fragmented datagrams': 'الحزم المجزأة',
      'Missing the last piece': 'بلا آخر قطعة', 'Yes': 'نعم', 'No': 'لا'
    },
    fn: T.fragments
  });
})();
