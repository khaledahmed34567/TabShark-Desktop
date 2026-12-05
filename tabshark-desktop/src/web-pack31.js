/* TabShark pack 31 (web): names used without a DNS lookup, HTTP requests that got no answer, encrypted share per host. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var PLAIN = { 21: 1, 23: 1, 25: 1, 80: 1, 110: 1, 143: 1, 8080: 1 };
  function encClass(m) {
    if (/^(TLS|SSL|HTTPS)/i.test(m.proto || '')) return 'e';
    if (/^HTTP/i.test(m.proto || '') || m.method || m.status) return 'p';
    if (m.sni) return 'e';
    var a = m.sp || 0, b = m.dp || 0, lo = a && b ? Math.min(a, b) : (a || b);
    if (lo === 443) return 'e';
    if (PLAIN[lo]) return 'p';
    return '';
  }
  var T = {};
  T.nodnsnames = function (P) {
    var asked = {}, H = {}, order = [];
    P.forEach(function (p) {
      var m = p.m || {};
      if (m.dns && !m.dns.qr && m.dnsNames) m.dnsNames.forEach(function (n) { asked[String(n).toLowerCase().replace(/\.$/, '')] = 1; });
    });
    P.forEach(function (p, i) {
      var m = p.m || {}, n = '';
      if (m.sni) n = m.sni;
      else if (m.host && m.method) n = String(m.host).replace(/:\d+$/, '');
      if (!n) return;
      n = String(n).toLowerCase().replace(/\.$/, '');
      if (asked[n]) return;
      var h = H[n]; if (!h) { h = H[n] = { n: n, pk: 0, b: 0, idx: i, no: p.no }; order.push(n); }
      h.pk++; h.b += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.pk - a.pk; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.pk, h.b], idx: h.idx, no: h.no }; }), sum: [['Names with no lookup', order.length]], emptyNote: 'Every name in this capture was also looked up through DNS.' };
  };
  T.unansweredrequests = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, n = m.host ? String(m.host).replace(/:\d+$/, '').toLowerCase() : (m.ipDst || '');
      if (!n) return;
      var req = !!m.method, res = typeof m.status === 'number';
      if (!req && !res) return;
      var h = H[n]; if (!h) { h = H[n] = { n: n, req: 0, res: 0, idx: i, no: p.no }; order.push(n); }
      if (req) h.req++; else h.res++;
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.req > 0; })
      .map(function (h) { h.miss = Math.max(0, h.req - h.res); return h; })
      .sort(function (a, b) { return b.miss - a.miss || b.req - a.req; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.n, h.req, h.res, h.miss], idx: h.idx, no: h.no }; }), sum: [['Servers asked', rows.length]], emptyNote: 'No HTTP requests in this capture.' };
  };
  T.encryptionhosts = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc) return;
      var c = encClass(m); if (!c) return;
      var h = H[m.ipSrc]; if (!h) { h = H[m.ipSrc] = { ip: m.ipSrc, e: 0, p: 0, idx: i, no: p.no }; order.push(m.ipSrc); }
      if (c === 'e') h.e += p.origLen || 0; else h.p += p.origLen || 0;
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.p > 0; })
      .sort(function (a, b) { return b.p - a.p; }).slice(0, 15);
    return { rows: rows.map(function (h) { var t = h.e + h.p; return { c: [h.ip, h.e, h.p, (t ? Math.round(h.e / t * 100) : 0) + '%'], idx: h.idx, no: h.no }; }), sum: [['Hosts with plain traffic', rows.length]], emptyNote: 'No host sent plain traffic in this capture.' };
  };
  window.TabSharkPack31 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['nodnsnames', 'Names used without a DNS lookup', 'أسماء استُخدمت بدون استعلام DNS', ['Name', 'Packets', 'Bytes'], 'Names that appear in TLS or HTTP but were never looked up in DNS during the capture. A hardcoded address, a cache or a DNS method this app cannot see looks like this.', 'أسماء تظهر في TLS أو HTTP ولم يُبحث عنها في DNS خلال الالتقاط. العنوان المكتوب مسبقاً أو الذاكرة المؤقتة أو طريقة DNS لا يراها التطبيق تبدو هكذا.', { 'Name': 'الاسم', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Names with no lookup': 'أسماء بدون استعلام', 'Every name in this capture was also looked up through DNS.': 'كل اسم في هذا الالتقاط تم البحث عنه في DNS أيضاً.' }],
    ['unansweredrequests', 'Requests that got no answer', 'طلبات بلا رد', ['Server', 'Requests', 'Responses', 'Missing'], 'HTTP requests per server compared with the responses seen. A gap means a request was sent and no answer was captured.', 'طلبات HTTP لكل خادم مقارنة بالردود الظاهرة. الفرق يعني أن طلباً أُرسل ولم يُلتقط له رد.', { 'Server': 'الخادم', 'Requests': 'الطلبات', 'Responses': 'الردود', 'Missing': 'ناقص', 'Servers asked': 'خوادم سُئلت', 'No HTTP requests in this capture.': 'لا توجد طلبات HTTP في هذا الالتقاط.' }],
    ['encryptionhosts', 'Encrypted share per host', 'نسبة التشفير لكل جهاز', ['Host', 'Encrypted bytes', 'Plain bytes', 'Encrypted share'], 'For each device, how much it sent encrypted and how much in the clear, so you can point at the device that still talks plainly.', 'لكل جهاز، كم أرسل مشفراً وكم مكشوفاً، لتحديد الجهاز الذي ما زال يتحدث بلا تشفير.', { 'Host': 'الجهاز', 'Encrypted bytes': 'بايتات مشفرة', 'Plain bytes': 'بايتات مكشوفة', 'Encrypted share': 'نسبة التشفير', 'Hosts with plain traffic': 'أجهزة بها حركة مكشوفة', 'No host sent plain traffic in this capture.': 'لا يوجد جهاز أرسل حركة مكشوفة في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p31' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
