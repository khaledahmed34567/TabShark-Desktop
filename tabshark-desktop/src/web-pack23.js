/* TabShark pack 23 (web): hosts that only received, unusual DNS names, failed DNS lookups, bytes per host name. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.idlehosts = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, l = p.origLen || 0;
      if (m.ipSrc) { var a = H[m.ipSrc]; if (!a) { a = H[m.ipSrc] = { ip: m.ipSrc, s: 0, r: 0, b: 0, idx: i, no: p.no }; order.push(m.ipSrc); } a.s++; }
      if (m.ipDst) { var b = H[m.ipDst]; if (!b) { b = H[m.ipDst] = { ip: m.ipDst, s: 0, r: 0, b: 0, idx: i, no: p.no }; order.push(m.ipDst); } b.r++; b.b += l; }
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.s === 0 && h.r > 0; })
      .sort(function (a, b) { return b.r - a.r; }).slice(0, 20);
    return { rows: rows.map(function (h) { return { c: [h.ip, h.r, h.b || 0], idx: h.idx, no: h.no }; }), sum: [['Hosts that only received', rows.length]], emptyNote: 'Every host in this capture also sent something.' };
  };
  T.dga = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || m.dns.qr || !m.dnsNames) return;
      m.dnsNames.forEach(function (n) {
        var k = String(n).toLowerCase().replace(/\.$/, ''), h = H[k];
        if (!h) { h = H[k] = { n: k, q: 0, idx: i, no: p.no }; order.push(k); }
        h.q++;
      });
    });
    var rows = [];
    order.forEach(function (k) {
      var h = H[k], label = h.n.split('.')[0] || h.n, digits = (label.match(/\d/g) || []).length;
      if (label.length < 20 && digits < 6) return;
      total++;
      rows.push({ n: h.n, len: label.length, d: digits, q: h.q, idx: h.idx, no: h.no });
    });
    rows.sort(function (a, b) { return b.len - a.len || b.d - a.d; });
    return { rows: rows.slice(0, 15).map(function (r) { return { c: [r.n, r.len, r.d, r.q], idx: r.idx, no: r.no }; }), sum: [['Names worth a look', total]], emptyNote: 'Every name looked ordinary: short and not number-heavy.' };
  };
  T.dnsfails = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || !m.dns.qr || !m.dns.rc) return;
      var names = m.dnsNames && m.dnsNames.length ? m.dnsNames : ['(no name)'], code = m.dns.rcn || ('rc ' + m.dns.rc);
      names.forEach(function (n) {
        var k = String(n).toLowerCase().replace(/\.$/, '') + '|' + code, h = H[k];
        if (!h) { h = H[k] = { n: String(n).toLowerCase().replace(/\.$/, ''), c: code, t: 0, idx: i, no: p.no }; order.push(k); }
        h.t++; total++;
      });
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.t - a.t; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.c, h.t], idx: h.idx, no: h.no }; }), sum: [['Failed lookups', total]], emptyNote: 'Every DNS lookup in this capture got an answer.' };
  };
  T.namesbytes = function (P) {
    var map = {};
    P.forEach(function (p) {
      var m = p.m || {}, ip = m.ipDst || m.ipSrc; if (!ip) return;
      if (m.sni) map[ip] = m.sni;
      else if (m.host && m.method) map[ip] = String(m.host).replace(/:\d+$/, '');
      else if (m.dns && m.dns.qr && m.dnsNames && m.dnsNames.length) {
        var a = /([\d]{1,3}(?:\.[\d]{1,3}){3})\s*$/.exec(m.info || ''); if (a) map[a[1]] = m.dnsNames[0];
      }
    });
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = map[m.ipDst] ? m.ipDst : (map[m.ipSrc] ? m.ipSrc : '');
      if (!ip) return;
      var name = map[ip], h = H[name];
      if (!h) { h = H[name] = { n: name, b: 0, pk: 0, ips: {}, idx: i, no: p.no }; order.push(name); }
      h.b += p.origLen || 0; h.pk++; h.ips[ip] = 1;
    });
    var rows = order.map(function (k) { var h = H[k]; h.c = keys(h.ips).length; return h; }).sort(function (a, b) { return b.b - a.b; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.b, h.pk, h.c], idx: h.idx, no: h.no }; }), sum: [['Names', order.length]], emptyNote: 'No name could be tied to an address in this capture.' };
  };
  window.TabSharkPack23 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['idlehosts', 'Hosts that only received', 'أجهزة استقبلت فقط', ['Host', 'Packets received', 'Bytes received'], 'Addresses that appear as a destination but never as a sender. Often a device that is switched off, a wrong address or a probe target.', 'عناوين تظهر كوجهة ولا تظهر أبداً كمرسل. غالباً جهاز مغلق أو عنوان خاطئ أو هدف فحص.', { 'Host': 'الجهاز', 'Packets received': 'حزم مستلمة', 'Bytes received': 'بايتات مستلمة', 'Hosts that only received': 'أجهزة استقبلت فقط', 'Every host in this capture also sent something.': 'كل الأجهزة في هذا الالتقاط أرسلت شيئاً أيضاً.' }],
    ['dga', 'Unusual DNS names', 'أسماء DNS غير معتادة', ['Name', 'Length', 'Digits', 'Queries'], 'Names whose first part is very long or heavy with digits. Some harmful software builds names like this, but tracking and content services do too.', 'أسماء أول جزء منها طويل جداً أو مليء بالأرقام. بعض البرامج الضارة تبني أسماء هكذا، لكن خدمات التتبع والمحتوى تفعل ذلك أيضاً.', { 'Name': 'الاسم', 'Length': 'الطول', 'Digits': 'الأرقام', 'Queries': 'الاستعلامات', 'Names worth a look': 'أسماء تستحق نظرة', 'Every name looked ordinary: short and not number-heavy.': 'كل الأسماء بدت عادية: قصيرة وغير مليئة بالأرقام.' }],
    ['dnsfails', 'Failed DNS lookups', 'عمليات DNS فاشلة', ['Name', 'Answer', 'Times'], 'Names that did not resolve, with the answer the server gave. A misspelled name or a blocked service looks like this.', 'أسماء لم تُترجم، مع الرد الذي أعطاه الخادم. الاسم المكتوب خطأ أو الخدمة المحجوبة تبدو هكذا.', { 'Name': 'الاسم', 'Answer': 'الرد', 'Times': 'المرات', 'Failed lookups': 'عمليات فاشلة', 'Every DNS lookup in this capture got an answer.': 'كل عمليات DNS في هذا الالتقاط حصلت على رد.' }],
    ['namesbytes', 'Bytes per host name', 'البايتات لكل اسم', ['Name', 'Bytes', 'Packets', 'Addresses'], 'How much traffic each name carried, tying DNS, TLS and HTTP names to the addresses they used.', 'كم حمل كل اسم من الحركة، بربط أسماء DNS وTLS وHTTP بالعناوين التي استخدمتها.', { 'Name': 'الاسم', 'Bytes': 'البايتات', 'Packets': 'الحزم', 'Addresses': 'العناوين', 'Names': 'الأسماء', 'No name could be tied to an address in this capture.': 'لم يُربط أي اسم بعنوان في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p23' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
