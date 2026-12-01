/* TabShark pack 24 (web + desktop): QUIC connections, followed by their connection IDs. */
(function () {
  'use strict';
  var T = {};

  /* QUIC hides its payload but not its connection IDs, so a capture can still be split into
     connections. Grouped that way, a page load stops looking like scattered UDP and reads as
     handshakes followed by data, which is what a slow site actually shows. */
  T.quicconns = function (P) {
    var by = {}, order = [], packets = 0, versions = {}, retries = 0, zeroRtt = 0, flows = {};
    /* each side uses the other side's connection ID as its destination, so one connection shows
       up under two IDs. The handshake pairs them; after that a single ID is enough to find the
       connection it belongs to. */
    var pairOf = {}, keyOf = function (a, b) { return a < b ? a + ' / ' + b : b + ' / ' + a; };
    P.forEach(function (p) {
      var q = p.m && p.m.quic;
      if (!q || !q.long || !q.dcid) return;
      var k = q.scid ? keyOf(q.dcid, q.scid) : q.dcid;
      if (q.dcid) pairOf[q.dcid] = k;
      if (q.scid) pairOf[q.scid] = k;
    });
    P.forEach(function (p) {
      var m = p.m || {}, q = m.quic;
      if (!q) return;
      packets++;
      var key = pairOf[q.dcid] || pairOf[q.scid] || q.dcid || q.scid || ((m.ipSrc || '?') + '>' + (m.ipDst || '?'));
      var r = by[key];
      if (!r) {
        r = by[key] = { id: key, n: 0, hs: 0, data: 0, vers: {}, types: {}, first: p.no, idx: P.indexOf(p), flows: {}, spin: {} };
        order.push(key);
      }
      r.n++;
      if (q.long) r.hs++; else r.data++;
      if (q.versionName) { r.vers[q.versionName] = 1; versions[q.versionName] = 1; }
      if (q.type) r.types[q.type] = 1;
      if (q.type === 'Retry') retries++;
      if (q.type === '0-RTT') zeroRtt++;
      if (q.spin !== null && q.spin !== undefined) r.spin[q.spin] = 1;
      r.flows[(m.ipSrc || '?') + ' -> ' + (m.ipDst || '?')] = 1;
      flows[(m.ipSrc || '?') + ' -> ' + (m.ipDst || '?')] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      /* connection IDs and counts only, so the table reads the same in both languages */
      rows: rows.map(function (r) {
        return { c: [r.id, r.n, r.hs, r.data], idx: r.idx, no: r.first, tr: [0, 1, 2, 3] };
      }),
      sum: [['QUIC packets', packets], ['Connections', rows.length], ['Versions', Object.keys(versions).length],
        ['Retries', retries], ['0-RTT packets', zeroRtt]],
      emptyNote: 'No QUIC in this capture. QUIC is what HTTP/3 runs on: it looks like UDP on port 443, and this table appears once such traffic is present.'
    };
  };

  window.TabSharkPack24 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['quicconns', 'QUIC connections', 'اتصالات QUIC',
      ['Connection', 'Packets', 'Handshake', 'Data'],
      'QUIC is what HTTP/3 runs on, and it encrypts almost everything, but the header stays in the clear: the version, the packet type and the connection IDs. Those IDs are enough to split a capture into connections, so scattered UDP on port 443 becomes a list: how many packets each connection carried, how much of it was handshake and how much was data, and which QUIC version it spoke. A connection with many handshakes and little data is the shape of a failing or retried connection.',
      'QUIC هو أساس HTTP/3، ويشفّر كل شيء تقريباً، لكن الترويسة تبقى ظاهرة: الإصدار ونوع الحزمة ومعرّفات الاتصال. هذه المعرّفات تكفي لتقسيم الالتقاط إلى اتصالات، فيتحول UDP المتناثر على المنفذ 443 إلى قائمة: كم حزمة حملها كل اتصال، وكم منها مصافحة وكم بيانات، وأي إصدار QUIC استخدم. الاتصال الذي فيه مصافحات كثيرة وبيانات قليلة هو شكل اتصال فاشل أو معاد.',
      { 'Connection': 'الاتصال', 'Packets': 'الحزم', 'Handshake': 'المصافحة', 'Data': 'البيانات',
        'QUIC packets': 'حزم QUIC', 'Connections': 'الاتصالات', 'Versions': 'الإصدارات', 'Retries': 'إعادات المحاولة', '0-RTT packets': 'حزم 0-RTT',
        'No QUIC in this capture. QUIC is what HTTP/3 runs on: it looks like UDP on port 443, and this table appears once such traffic is present.': 'لا يوجد QUIC في هذا الالتقاط. QUIC هو أساس HTTP/3: يبدو كـ UDP على المنفذ 443، ويظهر هذا الجدول عندما تكون هذه الحركة موجودة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p24' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
