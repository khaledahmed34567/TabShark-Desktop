/* TabShark pack 44 (web): devices that never answered, devices present the whole capture. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.receivers = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      [[m.ipDst, 'in'], [m.ipSrc, 'out']].forEach(function (x) {
        if (!x[0]) return;
        var h = H[x[0]];
        if (!h) { h = H[x[0]] = { a: x[0], in: 0, out: 0, by: 0, idx: i, no: p.no }; order.push(x[0]); }
        if (x[1] === 'in') { h.in++; h.by += p.origLen || 0; } else h.out++;
      });
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return h.out === 0 && h.in > 0; })
      .sort(function (a, b) { return b.in - a.in; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.a, h.in, h.by], idx: h.idx, no: h.no }; }), sum: [['Devices that never answered', rows.length], ['Devices seen', order.length]], emptyNote: 'Every device that received traffic also sent some.' };
  };
  T.alwayson = function (P) {
    var H = {}, order = [], last = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, t = p.rel_t || 0, sec = Math.floor(t); last = Math.max(last, t);
      [m.ipSrc, m.ipDst].forEach(function (a) {
        if (!a) return;
        var h = H[a];
        if (!h) { h = H[a] = { a: a, secs: {}, idx: i, no: p.no }; order.push(a); }
        h.secs[sec] = 1;
      });
    });
    var total = Math.max(1, Math.floor(last) + 1);
    var rows = order.map(function (k) { var h = H[k]; h.n = keys(h.secs).length; return h; })
      .filter(function (h) { return h.n > 1; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15);
    return { rows: rows.map(function (h) { return { c: [h.a, h.n, total, Math.round(h.n / total * 100) + '%'], idx: h.idx, no: h.no }; }), sum: [['Capture length (s)', total]], emptyNote: 'Not enough traffic to measure how present each device was.' };
  };
  window.TabSharkPack44 = T;
  var KIT = window.TabSharkKit, TB = window.TabSharkToolbox; if (!KIT || !TB) return;
  var D = [
    ['receivers', 'Devices that never answered', 'أجهزة لم ترد أبداً', ['Device', 'Packets received', 'Bytes received'], 'Devices that received traffic and never sent a single packet back. A powered-off device with a stale address, a blocked device, or something quietly listening.', 'أجهزة استقبلت حركة ولم ترسل حزمة واحدة. جهاز مُطفأ بعنوان قديم، أو جهاز محجوب، أو شيء يستمع بصمت.', { 'Device': 'الجهاز', 'Packets received': 'حزم مستلمة', 'Bytes received': 'بايتات مستلمة', 'Devices that never answered': 'أجهزة لم ترد أبداً', 'Devices seen': 'أجهزة ظاهرة', 'Every device that received traffic also sent some.': 'كل جهاز استقبل حركة أرسل شيئاً أيضاً.' }],
    ['alwayson', 'Devices present the whole capture', 'أجهزة حاضرة طوال الالتقاط', ['Device', 'Seconds active', 'Capture (s)', 'Share'], 'How many seconds of the capture each device was active in, and what share of the whole that is. A device at or near 100% is talking the entire time, which is what a stream or a constant poller looks like.', 'كم ثانية من الالتقاط كان كل جهاز نشطاً فيها، ونسبتها من الكل. جهاز قريب من 100% يتحدث طول الوقت، وهكذا يبدو البث أو الاستعلام المستمر.', { 'Device': 'الجهاز', 'Seconds active': 'ثوانٍ نشطة', 'Capture (s)': 'الالتقاط (ث)', 'Share': 'النسبة', 'Capture length (s)': 'طول الالتقاط (ث)', 'Not enough traffic to measure how present each device was.': 'لا توجد حركة كافية لقياس حضور كل جهاز.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p44' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
