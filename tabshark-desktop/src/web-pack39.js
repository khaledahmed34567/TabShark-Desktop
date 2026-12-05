/* TabShark pack 39 (web): destination ports with no known service, outside addresses contacted. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function isPriv(ip) {
    var m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip || ''); if (!m) return /^(fe80|fc|fd)/i.test(ip || '');
    var a = +m[1], b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127;
  }
  var KNOWN = {};
  [20, 21, 22, 23, 25, 53, 67, 68, 69, 80, 110, 123, 135, 137, 138, 139, 143, 161, 162, 179, 389, 443, 445, 465, 500, 514, 587, 631, 636, 853, 993, 995, 1080, 1194, 1433, 1521, 1701, 1883, 2049, 3128, 3306, 3389, 4500, 5060, 5061, 5222, 5432, 5672, 5900, 6379, 8080, 8443, 8883, 8888, 9090, 9200, 9418, 11211, 27017, 32400, 51820].forEach(function (p) { KNOWN[p] = 1; });
  var T = {};
  T.mysteryports = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, port = m.dp;
      if (!port || KNOWN[port]) return;
      var h = H[port];
      if (!h) { h = H[port] = { p: port, n: 0, by: 0, hosts: {}, idx: i, no: p.no }; order.push(port); }
      h.n++; h.by += p.origLen || 0; if (m.ipDst) h.hosts[m.ipDst] = 1;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.p, keys(h.hosts).length, h.n, h.by], idx: h.idx, no: h.no }; }), sum: [['Ports with no known service', order.length]], emptyNote: 'Every port in this capture belongs to a known service.' };
  };
  T.externalhosts = function (P) {
    var H = {}, order = [], devs = {};
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipDst || isPriv(m.ipDst)) return;
      var k = m.ipDst, h = H[k];
      if (!h) { h = H[k] = { a: k, n: 0, ports: {}, devs: {}, idx: i, no: p.no }; order.push(k); }
      h.n++; if (m.dp) h.ports[m.dp] = 1; if (m.ipSrc) { h.devs[m.ipSrc] = 1; devs[m.ipSrc] = 1; }
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.a, keys(h.devs).length, keys(h.ports).length, h.n], idx: h.idx, no: h.no }; }), sum: [['Outside addresses', order.length], ['Inside devices involved', keys(devs).length]], emptyNote: 'Nothing went to an address outside the network in this capture.' };
  };
  window.TabSharkPack39 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['mysteryports', 'Ports with no known service', 'منافذ بلا خدمة معروفة', ['Port', 'Hosts', 'Packets', 'Bytes'], 'Destination ports that do not belong to any common service. A port nobody can name is where an unusual program usually shows up.', 'منافذ الوجهة التي لا تنتمي إلى خدمة شائعة. المنفذ الذي لا يعرفه أحد هو عادة مكان ظهور برنامج غير معتاد.', { 'Port': 'المنفذ', 'Hosts': 'الأجهزة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Ports with no known service': 'منافذ بلا خدمة معروفة', 'Every port in this capture belongs to a known service.': 'كل منفذ في هذا الالتقاط ينتمي إلى خدمة معروفة.' }],
    ['externalhosts', 'Outside addresses contacted', 'عناوين خارجية جرى الاتصال بها', ['Address', 'Devices', 'Ports', 'Packets'], 'Public addresses this network talked to, how many devices used each one and over how many ports. A single outside address used by every device is usually a service; one used by a single device is worth a look.', 'العناوين العامة التي تحدثت معها الشبكة، وعدد الأجهزة التي استخدمت كل عنوان وعلى كم منفذ. عنوان خارجي واحد تستخدمه كل الأجهزة هو عادة خدمة؛ وعنوان يستخدمه جهاز واحد يستحق النظر.', { 'Address': 'العنوان', 'Devices': 'الأجهزة', 'Ports': 'المنافذ', 'Packets': 'الحزم', 'Outside addresses': 'عناوين خارجية', 'Inside devices involved': 'أجهزة داخلية مشاركة', 'Nothing went to an address outside the network in this capture.': 'لم يذهب شيء إلى عنوان خارج الشبكة في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p39' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
