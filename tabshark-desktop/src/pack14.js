/* TabShark pack 14 (web): capture facts sheet, packet size spread, busiest seconds, one-way hosts, private vs public traffic. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function isPriv(ip) {
    var m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip || ''); if (!m) { return /^(fe80|fc|fd)/i.test(ip || ''); }
    var a = +m[1], b = +m[2];
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a === 127;
  }
  var T = {};
  T.facts = function (P) {
    var bytes = 0, hosts = {}, protos = {}, first = P.length ? P[0].rel_t : 0, last = first, tcp = 0, udp = 0;
    P.forEach(function (p) {
      var m = p.m || {}; bytes += p.origLen || 0; if (m.ipSrc) hosts[m.ipSrc] = 1; if (m.ipDst) hosts[m.ipDst] = 1;
      protos[m.proto || 'Unknown'] = 1; if (p.rel_t > last) last = p.rel_t; if (p.rel_t < first) first = p.rel_t;
      if (m.l4 === 'tcp') tcp++; else if (m.l4 === 'udp') udp++;
    });
    var dur = last - first, rows = [['Packets', P.length], ['Bytes', bytes], ['Duration (s)', dur.toFixed(3)], ['Hosts', keys(hosts).length], ['Protocols', keys(protos).length], ['TCP packets', tcp], ['UDP packets', udp], ['Average packet size (bytes)', P.length ? (bytes / P.length).toFixed(1) : '0'], ['Average rate (packets per second)', dur > 0 ? (P.length / dur).toFixed(1) : String(P.length)]];
    return { rows: rows.map(function (r) { return { c: r }; }), sum: [['Facts', rows.length]] };
  };
  T.sizedist = function (P) {
    var B = [['Under 64', 0, 63], ['64 to 127', 64, 127], ['128 to 255', 128, 255], ['256 to 511', 256, 511], ['512 to 1023', 512, 1023], ['1024 or more', 1024, 1e9]], cnt = B.map(function () { return 0; }), by = B.map(function () { return 0; }), idx = B.map(function () { return -1; }), no = B.map(function () { return 0; });
    P.forEach(function (p, i) { var l = p.origLen || 0; for (var k = 0; k < B.length; k++) if (l >= B[k][1] && l <= B[k][2]) { cnt[k]++; by[k] += l; if (idx[k] < 0) { idx[k] = i; no[k] = p.no; } break; } });
    var rows = []; B.forEach(function (b, k) { if (cnt[k]) rows.push({ c: [b[0], cnt[k], by[k], (cnt[k] * 100 / P.length).toFixed(1)], idx: idx[k], no: no[k] }); });
    return { rows: rows, sum: [['Packets', P.length]] };
  };
  T.busysec = function (P) {
    var S = {}, f = {}; P.forEach(function (p, i) { var s = Math.floor(p.rel_t || 0); var r = S[s] || (S[s] = { s: s, n: 0, b: 0, idx: i, no: p.no }); r.n++; r.b += p.origLen || 0; });
    var rows = keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 10);
    return { rows: rows.map(function (r) { return { c: [r.s, r.n, r.b], idx: r.idx, no: r.no }; }), sum: [['Busiest second', rows.length ? rows[0].s : 0]], emptyNote: 'No packets in this capture.' };
  };
  T.oneway = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst) return;
      var a = H[m.ipSrc] || (H[m.ipSrc] = { ip: m.ipSrc, sent: 0, got: 0, idx: i, no: p.no }); if (a.sent === 0 && a.got === 0) order.push(m.ipSrc); a.sent++;
      var b = H[m.ipDst] || (H[m.ipDst] = { ip: m.ipDst, sent: 0, got: 0, idx: i, no: p.no }); if (b.sent === 0 && b.got === 0) order.push(m.ipDst); b.got++;
    });
    var rows = order.map(function (k) { return H[k]; }).filter(function (h) { return (h.sent > 0 && h.got === 0) || (h.got > 0 && h.sent === 0); }).sort(function (a, b) { return (b.sent + b.got) - (a.sent + a.got); });
    return { rows: rows.map(function (h) { return { c: [h.ip, h.sent > 0 ? 'Only sends' : 'Only receives', h.sent + h.got], idx: h.idx, no: h.no }; }), sum: [['One-way hosts', rows.length]], emptyNote: 'Every host both sent and received packets.' };
  };
  T.scope = function (P) {
    var S = { 'Private to private': [0, 0], 'Private to public': [0, 0], 'Public to private': [0, 0], 'Public to public': [0, 0] }, F = {};
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.ipSrc || !m.ipDst) return;
      var k = (isPriv(m.ipSrc) ? 'Private' : 'Public') + ' to ' + (isPriv(m.ipDst) ? 'private' : 'public'); S[k][0]++; S[k][1] += p.origLen || 0; if (!F[k]) F[k] = { i: i, n: p.no };
    });
    var rows = keys(S).filter(function (k) { return S[k][0] > 0; }).map(function (k) { return { c: [k, S[k][0], S[k][1]], idx: F[k].i, no: F[k].n }; });
    return { rows: rows, sum: [['Directions', rows.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  window.TabSharkPack14 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['facts', 'Capture facts sheet', 'ورقة حقائق الالتقاط', ['Fact', 'Value'], 'The key numbers of the capture in one small table you can export, for a report or a ticket.', 'أهم أرقام الالتقاط في جدول صغير يمكن تصديره، للتقرير أو للتذكرة.', { 'Fact': 'المعلومة', 'Value': 'القيمة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Duration (s)': 'المدة (ث)', 'Hosts': 'الأجهزة', 'Protocols': 'البروتوكولات', 'TCP packets': 'حزم TCP', 'UDP packets': 'حزم UDP', 'Average packet size (bytes)': 'متوسط حجم الحزمة (بايت)', 'Average rate (packets per second)': 'متوسط المعدل (حزم في الثانية)', 'Facts': 'معلومات' }],
    ['sizedist', 'Packet size spread', 'توزيع أحجام الحزم', ['Size (bytes)', 'Packets', 'Bytes', 'Share %'], 'How packet sizes are spread. Many tiny packets or many full-size ones tell different stories.', 'كيف تتوزع أحجام الحزم. كثرة الحزم الصغيرة أو الكبيرة تحكي قصصاً مختلفة.', { 'Size (bytes)': 'الحجم (بايت)', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Share %': 'النسبة %', 'Under 64': 'أقل من 64', '64 to 127': '64 إلى 127', '128 to 255': '128 إلى 255', '256 to 511': '256 إلى 511', '512 to 1023': '512 إلى 1023', '1024 or more': '1024 أو أكثر' }],
    ['busysec', 'Busiest seconds', 'أكثر الثواني ازدحاماً', ['Second', 'Packets', 'Bytes'], 'The ten seconds with the most packets, with a jump to the first packet of each.', 'الثواني العشر الأكثر حزماً، مع انتقال إلى أول حزمة في كل منها.', { 'Second': 'الثانية', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Busiest second': 'أكثر ثانية ازدحاماً', 'No packets in this capture.': 'لا توجد حزم في هذا الالتقاط.' }],
    ['oneway', 'One-way hosts', 'أجهزة باتجاه واحد', ['Host', 'Behaviour', 'Packets'], 'Hosts that only send or only receive. Often a sniffer position, a scan or a broadcast source.', 'أجهزة ترسل فقط أو تستقبل فقط. غالباً موضع التقاط أو فحص أو مصدر بث.', { 'Host': 'الجهاز', 'Behaviour': 'السلوك', 'Packets': 'الحزم', 'Only sends': 'يرسل فقط', 'Only receives': 'يستقبل فقط', 'One-way hosts': 'أجهزة باتجاه واحد', 'Every host both sent and received packets.': 'كل جهاز أرسل واستقبل حزماً.' }],
    ['scope', 'Private vs public traffic', 'حركة خاصة مقابل عامة', ['Direction', 'Packets', 'Bytes'], 'Traffic inside your network versus traffic that crosses to the internet.', 'الحركة داخل شبكتك مقابل الحركة العابرة إلى الإنترنت.', { 'Direction': 'الاتجاه', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Private to private': 'خاص إلى خاص', 'Private to public': 'خاص إلى عام', 'Public to private': 'عام إلى خاص', 'Public to public': 'عام إلى عام', 'Directions': 'اتجاهات', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p14' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
