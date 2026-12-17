/* TabShark pack 42 (web): upload vs download per service, average packet size per device. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var KNOWN = {};
  [20, 21, 22, 23, 25, 53, 67, 68, 69, 80, 110, 123, 135, 137, 138, 139, 143, 161, 179, 389, 443, 445, 465, 514, 587, 636, 853, 993, 995, 1433, 2049, 3306, 3389, 5432, 5900, 6379, 8080, 8443, 27017].forEach(function (p) { KNOWN[p] = 1; });
  function serverPort(m) {
    var a = m.sp || 0, b = m.dp || 0;
    if (!a || !b) return 0;
    if (KNOWN[a] && !KNOWN[b]) return a;
    if (KNOWN[b] && !KNOWN[a]) return b;
    return Math.min(a, b);
  }
  var T = {};
  T.portdirections = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, port = serverPort(m); if (!port) return;
      var h = H[port];
      if (!h) { h = H[port] = { p: port, up: 0, down: 0, idx: i, no: p.no }; order.push(port); }
      if (m.dp === port) h.up += p.origLen || 0; else h.down += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return (b.up + b.down) - (a.up + a.down); }).slice(0, 15);
    return { rows: rows.map(function (h) {
      var t = h.up + h.down, d = 'Both';
      if (t && h.up / t > 0.85) d = 'Upload'; else if (t && h.down / t > 0.85) d = 'Download';
      return { c: [h.p, h.down, h.up, d], idx: h.idx, no: h.no };
    }), sum: [['Service ports', order.length]], emptyNote: 'No service traffic in this capture.' };
  };
  T.avgpacket = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      [m.ipSrc, m.ipDst].forEach(function (a) {
        if (!a) return;
        var h = H[a];
        if (!h) { h = H[a] = { a: a, n: 0, by: 0, max: 0, idx: i, no: p.no }; order.push(a); }
        var l = p.origLen || 0;
        h.n++; h.by += l; if (l > h.max) { h.max = l; h.idx = i; h.no = p.no; }
      });
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.n >= 5; })
      .map(function (h) { h.avg = h.by / h.n; return h; }).sort(function (a, b) { return b.avg - a.avg; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.a, h.n, Math.round(h.avg), h.max], idx: h.idx, no: h.no }; }), sum: [['Hosts measured', rows.length]], emptyNote: 'Not enough traffic to measure packet sizes (five packets per host minimum).' };
  };
  window.TabSharkPack42 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['portdirections', 'Upload and download per service', 'الرفع والتنزيل لكل خدمة', ['Service port', 'From server (bytes)', 'From client (bytes)', 'Direction'], 'For each service, how many bytes went each way. "Upload" on a service that should only send you data is the one line worth reading twice.', 'لكل خدمة، كم بايتاً ذهب في كل اتجاه. "رفع" على خدمة يُفترض أن ترسل إليك فقط هو السطر الذي يستحق القراءة مرتين.', { 'Service port': 'منفذ الخدمة', 'From server (bytes)': 'من الخادم (بايت)', 'From client (bytes)': 'من العميل (بايت)', 'Direction': 'الاتجاه', 'Upload': 'رفع', 'Download': 'تنزيل', 'Both': 'الاثنان', 'Service ports': 'منافذ خدمات', 'No service traffic in this capture.': 'لا توجد حركة خدمات في هذا الالتقاط.' }],
    ['avgpacket', 'Average packet size per device', 'متوسط حجم الحزمة لكل جهاز', ['Host', 'Packets', 'Average (bytes)', 'Largest (bytes)'], 'The average size of each device packets, with its largest. Big averages mean bulk transfer; small ones mean chat, acknowledgements and keep-alives.', 'متوسط حجم حزم كل جهاز، مع أكبرها. المتوسط الكبير يعني نقل بيانات كثيف، والصغير يعني أحاديث وإقرارات وحفاظاً على الاتصال.', { 'Host': 'الجهاز', 'Packets': 'الحزم', 'Average (bytes)': 'المتوسط (بايت)', 'Largest (bytes)': 'الأكبر (بايت)', 'Hosts measured': 'أجهزة مقيسة', 'Not enough traffic to measure packet sizes (five packets per host minimum).': 'لا توجد حركة كافية لقياس أحجام الحزم (خمس حزم لكل جهاز كحد أدنى).' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p42' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
