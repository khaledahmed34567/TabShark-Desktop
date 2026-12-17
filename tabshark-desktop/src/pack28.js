/* TabShark pack 28 (web): connections coming in from outside, how many devices use each service port, how busy each host is per second. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function isPriv(ip) {
    var m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip || ''); if (!m) return /^(fe80|fc|fd)/i.test(ip || '');
    var a = +m[1], b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127;
  }
  var T = {};
  T.externalexposure = function (P) {
    var H = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, s = m.ipSrc, d = m.ipDst, port = m.dp || 0;
      if (!s || !d || !port || isPriv(s) || !isPriv(d)) return;
      var k = d + '|' + s + '|' + port, h = H[k];
      if (!h) { h = H[k] = { in: d, out: s, port: port, n: 0, b: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.b += p.origLen || 0; total++;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.in, h.out, h.port, h.n], idx: h.idx, no: h.no }; }), sum: [['Packets from outside', total]], emptyNote: 'Nothing came in from outside the network in this capture.' };
  };
  T.portspread = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, a = m.sp || 0, b = m.dp || 0; if (!a || !b || !m.ipSrc) return;
      var k = (m.l4 || '') + ' ' + Math.min(a, b), h = H[k];
      if (!h) { h = H[k] = { k: k, clients: {}, n: 0, idx: i, no: p.no }; order.push(k); }
      h.n++; h.clients[m.ipSrc] = 1;
    });
    var rows = order.map(function (k) { var h = H[k]; h.c = keys(h.clients).length; return h; })
      .sort(function (a, b) { return b.c - a.c || b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.k, h.c, h.n], idx: h.idx, no: h.no }; }), sum: [['Service ports', order.length]], emptyNote: 'No port traffic in this capture.' };
  };
  T.talkative = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, rt = p.rel_t || 0;
      [[m.ipSrc], [m.ipDst]].forEach(function (x) {
        if (!x[0]) return; var h = H[x[0]];
        if (!h) { h = H[x[0]] = { ip: x[0], n: 1, f: rt, l: rt, idx: i, no: p.no }; order.push(x[0]); return; }
        h.n++; if (rt < h.f) h.f = rt; if (rt > h.l) h.l = rt;
      });
    });
    var rows = order.map(function (k) {
      var h = H[k], act = h.l - h.f; if (act <= 0) act = 1;
      h.act = act; h.rate = h.n / act; return h;
    }).filter(function (h) { return h.n >= 2; }).sort(function (a, b) { return b.rate - a.rate; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.ip, h.n, h.act.toFixed(1), h.rate.toFixed(2)], idx: h.idx, no: h.no }; }), sum: [['Hosts', order.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  window.TabSharkPack28 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['externalexposure', 'Traffic coming in from outside', 'حركة قادمة من الخارج', ['Inside host', 'Outside address', 'Port', 'Packets'], 'Connections started by an outside address towards a device on this network. A few can be normal replies from a service, many are worth a look.', 'اتصالات بدأها عنوان خارجي نحو جهاز في هذه الشبكة. القليل منها قد يكون رداً طبيعياً من خدمة، والكثير يستحق نظرة.', { 'Inside host': 'الجهاز الداخلي', 'Outside address': 'العنوان الخارجي', 'Port': 'المنفذ', 'Packets': 'الحزم', 'Packets from outside': 'حزم من الخارج', 'Nothing came in from outside the network in this capture.': 'لم يأتِ شيء من خارج الشبكة في هذا الالتقاط.' }],
    ['portspread', 'Devices using each service port', 'الأجهزة التي تستخدم كل منفذ خدمة', ['Port', 'Devices', 'Packets'], 'How many different devices used each service port. A port used by every device is a shared service; a port used by one device is private.', 'كم جهازاً مختلفاً استخدم كل منفذ خدمة. منفذ يستخدمه كل الأجهزة خدمة مشتركة، ومنفذ يستخدمه جهاز واحد خاص.', { 'Port': 'المنفذ', 'Devices': 'الأجهزة', 'Packets': 'الحزم', 'Service ports': 'منافذ الخدمات', 'No port traffic in this capture.': 'لا توجد حركة منافذ في هذا الالتقاط.' }],
    ['talkative', 'How busy each host was', 'مدى انشغال كل جهاز', ['Host', 'Packets', 'Active (s)', 'Packets per second'], 'Packets per second while the device was active. A very high rate in a short window is a burst; a steady low rate is background chatter.', 'الحزم في الثانية أثناء نشاط الجهاز. المعدل العالي جداً في نافذة قصيرة اندفاع، والمعدل المنخفض الثابت كلام خلفية.', { 'Host': 'الجهاز', 'Packets': 'الحزم', 'Active (s)': 'مدة النشاط (ث)', 'Packets per second': 'حزم في الثانية', 'Hosts': 'الأجهزة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p28' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
