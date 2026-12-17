/* TabShark pack 32 (web): one source hitting many hosts on one port, who sent the most outside, traffic between subnets. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function isPriv(ip) {
    var m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip || ''); if (!m) return /^(fe80|fc|fd)/i.test(ip || '');
    var a = +m[1], b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127;
  }
  function subnet(ip) {
    var m = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/.exec(ip || ''); if (m) return m[1] + '.0/24';
    var v = /^([0-9a-f]{1,4}:[0-9a-f:]*):/i.exec((ip || '') + ':'); return v ? v[1] + '::/64' : '';
  }
  var T = {};
  T.horizontalscan = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst || !m.dp) return;
      var k = m.ipSrc + '|' + m.dp, h = H[k];
      if (!h) { h = H[k] = { src: m.ipSrc, port: m.dp, dsts: {}, n: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.dsts[m.ipDst] = 1;
    });
    var rows = order.map(function (k) { var h = H[k]; h.t = keys(h.dsts).length; return h; })
      .filter(function (h) { return h.t >= 4; }).sort(function (a, b) { return b.t - a.t || b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.src, h.port, h.t, h.n], idx: h.idx, no: h.no }; }), sum: [['Sources probing many hosts', rows.length]], emptyNote: 'No source tried the same port on four or more hosts.' };
  };
  T.outboundtop = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, s = m.ipSrc, d = m.ipDst;
      if (!s || !d || !isPriv(s) || isPriv(d)) return;
      var h = H[s]; if (!h) { h = H[s] = { ip: s, b: 0, n: 0, dsts: {}, idx: i, no: p.no }; order.push(s); }
      h.b += p.origLen || 0; h.n++; h.dsts[d] = 1; total += p.origLen || 0;
    });
    var rows = order.map(function (k) { var h = H[k]; h.d = keys(h.dsts).length; return h; })
      .sort(function (a, b) { return b.b - a.b; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.ip, h.b, h.d, (total ? Math.round(h.b / total * 100) : 0) + '%'], idx: h.idx, no: h.no }; }), sum: [['Sent outside (bytes)', total]], emptyNote: 'Nothing went outside the network in this capture.' };
  };
  T.subnetpairs = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, a = subnet(m.ipSrc), b = subnet(m.ipDst);
      if (!a || !b) return;
      var k = a + ' -> ' + b, h = H[k];
      if (!h) { h = H[k] = { k: k, a: a, b: b, n: 0, by: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.by += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.by - a.by; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.a, h.b, h.n, h.by], idx: h.idx, no: h.no }; }), sum: [['Subnet pairs', order.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  window.TabSharkPack32 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['horizontalscan', 'One port on many hosts', 'منفذ واحد على أجهزة كثيرة', ['Source', 'Port', 'Hosts tried', 'Packets'], 'One device trying the same port on four or more different hosts. That is a horizontal sweep looking for a service across the network.', 'جهاز واحد يحاول نفس المنفذ على أربعة أجهزة أو أكثر. هذا مسح أفقي يبحث عن خدمة في الشبكة.', { 'Source': 'المصدر', 'Port': 'المنفذ', 'Hosts tried': 'أجهزة جُرّبت', 'Packets': 'الحزم', 'Sources probing many hosts': 'مصادر تفحص أجهزة كثيرة', 'No source tried the same port on four or more hosts.': 'لا يوجد مصدر جرب نفس المنفذ على أربعة أجهزة أو أكثر.' }],
    ['outboundtop', 'Who sent the most outside', 'من أرسل أكثر إلى الخارج', ['Inside host', 'Sent outside (bytes)', 'Destinations', 'Share'], 'Bytes each device sent to addresses outside the network, with the share of all outbound traffic. Useful when data leaving is the worry.', 'البايتات التي أرسلها كل جهاز إلى عناوين خارج الشبكة، مع نسبتها من كل الحركة الصادرة. مفيدة عند القلق من خروج البيانات.', { 'Inside host': 'الجهاز الداخلي', 'Sent outside (bytes)': 'أُرسل للخارج (بايت)', 'Destinations': 'الوجهات', 'Share': 'النسبة', 'Sent outside (bytes)': 'أُرسل للخارج (بايت)', 'Nothing went outside the network in this capture.': 'لم يخرج شيء من الشبكة في هذا الالتقاط.' }],
    ['subnetpairs', 'Traffic between subnets', 'الحركة بين الشبكات الفرعية', ['From subnet', 'To subnet', 'Packets', 'Bytes'], 'Which pairs of networks carried the most traffic, so you can see the main path between parts of the network.', 'أي أزواج الشبكات حملت أكبر حركة، لتعرف المسار الرئيسي بين أجزاء الشبكة.', { 'From subnet': 'من شبكة', 'To subnet': 'إلى شبكة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Subnet pairs': 'أزواج الشبكات', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p32' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
