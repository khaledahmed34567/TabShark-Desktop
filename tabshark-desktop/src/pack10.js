/* TabShark pack 10 (web + desktop): bare-IP destinations, names per address, peer-to-peer ports, connections per minute, busiest hosts. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  function namesByIp(P) {
    var map = {};
    P.forEach(function (p) {
      var m = p.m || {}, ip = m.ipDst;
      if (!ip) return;
      if (m.sni) { map[ip] = map[ip] || {}; map[ip][m.sni] = 1; }
      if (m.host) { map[ip] = map[ip] || {}; map[ip][m.host] = 1; }
      if (m.dns && m.dns.qr) {
        var y = (m.dnsNames || [])[0], a = /([\d]{1,3}(?:\.[\d]{1,3}){3})\s*$/.exec(m.info || '');
        if (y && a) { map[a[1]] = map[a[1]] || {}; map[a[1]][y] = 1; }
      }
    });
    return map;
  }
  T.rawip = function (P) {
    var named = namesByIp(P), by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = m.ipDst; if (!ip) return;
      if (named[ip]) return;
      var r = by[ip]; if (!r) { r = by[ip] = { ip: ip, n: 0, b: 0, ports: {}, idx: i, no: p.no }; order.push(ip); }
      r.n++; r.b += p.origLen || 0; if (m.dp) r.ports[m.dp] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.b - a.b; });
    return { rows: rows.map(function (r) { return { c: [r.ip, keys(r.ports).join(', ') || '-', r.n, r.b], idx: r.idx, no: r.no, tr: [2, 3] }; }),
      sum: [['Addresses with no name', rows.length]],
      emptyNote: 'Every address in this capture had a name.' };
  };
  T.sharedip = function (P) {
    var map = namesByIp(P), rows = keys(map).map(function (ip) { return { ip: ip, names: keys(map[ip]).sort() }; })
      .filter(function (r) { return r.names.length; }).sort(function (a, b) { return b.names.length - a.names.length || (a.ip < b.ip ? -1 : 1); });
    return { rows: rows.map(function (r) { return { c: [r.ip, r.names.length, r.names.slice(0, 6).join(', ')] }; }),
      sum: [['Addresses with names', rows.length], ['Names in total', rows.reduce(function (a, r) { return a + r.names.length; }, 0)]],
      emptyNote: 'No names were seen for any address in this capture.' };
  };
  T.p2p = function (P) {
    var asSrc = {}, asDst = {}, b = {};
    P.forEach(function (p) {
      var m = p.m || {}, sp = m.sp || 0, dp = m.dp || 0, len = p.origLen || 0; if (!sp || !dp) return;
      asSrc[sp] = (asSrc[sp] || 0) + 1; asDst[dp] = (asDst[dp] || 0) + 1;
      b[sp] = (b[sp] || 0) + len; b[dp] = (b[dp] || 0) + len;
    });
    var rows = keys(asSrc).filter(function (p) { return asDst[p]; })
      .map(function (p) { return { port: +p, s: asSrc[p], d: asDst[p], b: b[p] }; })
      .sort(function (x, y) { return (y.s + y.d) - (x.s + x.d); });
    return { rows: rows.map(function (r) { return { c: [r.port, r.s, r.d, r.b], tr: [1, 2, 3] }; }),
      sum: [['Ports used both ways', rows.length]],
      emptyNote: 'No port was used as both source and destination in this capture.' };
  };
  T.perminute = function (P) {
    var by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = p.rel_t || 0, min = Math.floor(t / 60);
      var r = by[min]; if (!r) { r = by[min] = { min: min, n: 0, conns: 0, idx: i, no: p.no }; order.push(min); }
      r.n++; total++;
      var tc = m.tcp; if (tc && (tc.flags & 18) === 2) r.conns++;
    });
    var rows = order.sort(function (a, b) { return a - b; }).map(function (k) { return by[k]; });
    return { rows: rows.map(function (r) { return { c: [r.min + ' - ' + (r.min + 1), r.n, r.conns], idx: r.idx, no: r.no, tr: [1, 2] }; }),
      sum: [['Minutes', rows.length], ['Packets', total]],
      emptyNote: 'No packets in this capture.' };
  };
  T.chattiest = function (P) {
    var by = {}, order = [], last = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = p.rel_t || 0; if (t > last) last = t;
      [m.ipSrc, m.ipDst].forEach(function (ip) {
        if (!ip) return;
        var r = by[ip]; if (!r) { r = by[ip] = { ip: ip, n: 0, b: 0, idx: i, no: p.no }; order.push(ip); }
        r.n++; r.b += p.origLen || 0;
      });
    });
    var dur = last > 0 ? last : 1;
    var rows = order.map(function (k) { return by[k]; }).map(function (r) { r.rate = r.n / dur; return r; })
      .sort(function (a, b) { return b.rate - a.rate; });
    return { rows: rows.map(function (r) { return { c: [r.ip, r.n, r.rate.toFixed(2), r.b], idx: r.idx, no: r.no, tr: [1, 2, 3] }; }),
      sum: [['Hosts', rows.length], ['Capture seconds', dur.toFixed(2)]],
      emptyNote: 'No hosts in this capture.' };
  };
  window.TabSharkPack10 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['rawip', 'Destinations with no name', 'وجهات بلا اسم', ['Address', 'Ports', 'Packets', 'Bytes'], 'Addresses that were contacted but never appeared in a name lookup, server name or web host header.', 'عناوين تم التواصل معها ولم تظهر في أي بحث اسم أو اسم خادم أو ترويسة موقع.', { 'Address': 'العنوان', 'Ports': 'المنافذ', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Addresses with no name': 'عناوين بلا اسم', 'Every address in this capture had a name.': 'كل عنوان في هذا الالتقاط له اسم.' }],
    ['sharedip', 'Names per address', 'الأسماء لكل عنوان', ['Address', 'Names', 'Examples'], 'How many different names share one address, which is normal for shared hosting and content networks.', 'كم اسماً يشترك في عنوان واحد، وهذا طبيعي في الاستضافة المشتركة وشبكات المحتوى.', { 'Address': 'العنوان', 'Names': 'الأسماء', 'Examples': 'أمثلة', 'Addresses with names': 'عناوين لها أسماء', 'Names in total': 'إجمالي الأسماء', 'No names were seen for any address in this capture.': 'لم تُرَ أسماء لأي عنوان في هذا الالتقاط.' }],
    ['p2p', 'Ports used both ways', 'منافذ مستخدمة في الاتجاهين', ['Port', 'As source', 'As destination', 'Bytes'], 'Ports that appear as the sender side and the receiver side, a sign of peer-to-peer or server-to-server traffic.', 'منافذ تظهر كطرف مُرسل وطرف مُستقبل، علامة على حركة نظير لنظير أو خادم لخادم.', { 'Port': 'المنفذ', 'As source': 'كمصدر', 'As destination': 'كوِجهة', 'Bytes': 'البايتات', 'Ports used both ways': 'منافذ في الاتجاهين', 'No port was used as both source and destination in this capture.': 'لا يوجد منفذ استُخدم كمصدر ووجهة في هذا الالتقاط.' }],
    ['perminute', 'Packets and new connections per minute', 'الحزم والاتصالات الجديدة لكل دقيقة', ['Minute', 'Packets', 'New connections'], 'A minute by minute view of load and how often new connections were opened.', 'نظرة دقيقة بدقيقة على الحمل وعدد الاتصالات الجديدة.', { 'Minute': 'الدقيقة', 'Packets': 'الحزم', 'New connections': 'اتصالات جديدة', 'Minutes': 'الدقائق', 'No packets in this capture.': 'لا توجد حزم في هذا الالتقاط.' }],
    ['chattiest', 'Busiest hosts per second', 'أكثر الأجهزة كلاماً في الثانية', ['Host', 'Packets', 'Per second', 'Bytes'], 'Hosts ranked by packets per second over the whole capture.', 'الأجهزة مرتبة حسب الحزم في الثانية على مدى الالتقاط.', { 'Host': 'الجهاز', 'Packets': 'الحزم', 'Per second': 'في الثانية', 'Bytes': 'البايتات', 'Hosts': 'الأجهزة', 'Capture seconds': 'ثواني الالتقاط', 'No hosts in this capture.': 'لا توجد أجهزة في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p10' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
