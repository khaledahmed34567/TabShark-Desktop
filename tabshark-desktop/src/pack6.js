/* TabShark pack 6 (web + desktop): MAC kinds, protocol hierarchy, idle gaps, conversation filters, size by protocol, first half vs second half. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  function sortBy(a, f) { return a.sort(function (x, y) { return f(y) - f(x); }); }
  function ck(m) { return m.ipSrc + ':' + m.sp < m.ipDst + ':' + m.dp ? m.ipSrc + ':' + m.sp + ' <-> ' + m.ipDst + ':' + m.dp : m.ipDst + ':' + m.dp + ' <-> ' + m.ipSrc + ':' + m.sp; }
  var VENDOR = { '00:50:56': 'VMware', '00:0c:29': 'VMware', '00:05:69': 'VMware', '08:00:27': 'VirtualBox', '00:15:5d': 'Microsoft Hyper-V', 'b8:27:eb': 'Raspberry Pi', 'dc:a6:32': 'Raspberry Pi', 'e4:5f:01': 'Raspberry Pi', '52:54:00': 'QEMU or KVM virtual machine', '00:16:3e': 'Xen virtual machine', '00:1c:42': 'Parallels' };
  var T = {};
  T.macs = function (P) {
    var M = {}; P.forEach(function (p, i) { var m = p.m || {}; [[m.ethSrc, m.ipSrc], [m.ethDst, m.ipDst]].forEach(function (x, side) { var mac = (x[0] || '').toLowerCase(); if (!mac) return; var o = M[mac] || (M[mac] = { mac: mac, ips: {}, n: 0, no: p.no, idx: i }); o.n++; if (x[1] && mac !== 'ff:ff:ff:ff:ff:ff') o.ips[x[1]] = 1; }); });
    var r = sortBy(keys(M).map(function (k) { return M[k]; }), function (x) { return x.n; });
    return { rows: r.map(function (o) { var b0 = parseInt(o.mac.slice(0, 2), 16), kind = o.mac === 'ff:ff:ff:ff:ff:ff' ? 'Broadcast' : (b0 & 1) ? 'Multicast' : (b0 & 2) ? 'Private or random' : 'Global (manufacturer)', ven = VENDOR[o.mac.slice(0, 8)] || ''; return { c: [o.mac, kind, ven, keys(o.ips).join(', '), o.n], idx: o.idx, no: o.no, tr: [1, 2] }; }), sum: [['MAC addresses', r.length], ['Private or random', r.filter(function (o) { var b = parseInt(o.mac.slice(0, 2), 16); return !(b & 1) && (b & 2); }).length]], emptyNote: 'No Ethernet addresses in this capture.' };
  };
  T.hier = function (P) {
    var N = {}, tot = P.length || 1; P.forEach(function (p) { var pr = (p.m && p.m.protos) || []; for (var i = 1; i <= pr.length; i++) { var k = pr.slice(0, i).join('>'), n = N[k] || (N[k] = { k: k, d: i - 1, name: pr[i - 1], n: 0, b: 0 }); n.n++; n.b += p.origLen || 0; } });
    var r = keys(N).sort().map(function (k) { return N[k]; });
    return { rows: r.map(function (n) { return { c: [new Array(n.d + 1).join('\u00a0\u00a0\u00a0') + n.name, n.n, (n.n * 100 / tot).toFixed(1) + '%', n.b] }; }), sum: [['Protocol layers', r.length]] };
  };
  T.idle = function (P) {
    var C = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc || !m.sp) return; var k = (m.l4 || '') + ' ' + ck(m), c = C[k] || (C[k] = { k: k, last: p.rel_t, gap: 0, at: p.rel_t, n: 0, no: p.no, idx: i, gi: i, gno: p.no }); c.n++; if (p.rel_t - c.last > c.gap) { c.gap = p.rel_t - c.last; c.at = c.last; c.gi = i; c.gno = p.no; } c.last = p.rel_t; });
    var r = sortBy(keys(C).map(function (k) { return C[k]; }).filter(function (c) { return c.n > 1; }), function (x) { return x.gap; }).slice(0, 50);
    return { rows: r.map(function (c) { return { c: [c.k, c.n, c.gap.toFixed(3), c.at.toFixed(3)], idx: c.gi, no: c.gno }; }), sum: [['Conversations', r.length]], emptyNote: 'No conversation has more than one packet.' };
  };
  T.convfilters = function (P) {
    var C = {}; P.forEach(function (p, i) { var m = p.m || {}; if (!m.ipSrc || !m.sp || (m.l4 !== 'tcp' && m.l4 !== 'udp')) return; var k = m.l4 + ' ' + ck(m), c = C[k] || (C[k] = { k: k, l4: m.l4, a: m.ipSrc, b: m.ipDst, pa: m.sp, pb: m.dp, n: 0, no: p.no, idx: i }); c.n++; });
    var r = sortBy(keys(C).map(function (k) { return C[k]; }), function (x) { return x.n; }).slice(0, 30);
    return { rows: r.map(function (c) { var f = 'ip.addr == ' + c.a + ' && ip.addr == ' + c.b + ' && ' + c.l4 + '.port == ' + c.pa + ' && ' + c.l4 + '.port == ' + c.pb; return { c: [c.k, c.n, f], idx: c.idx, no: c.no, f: f }; }), sum: [['Conversations', r.length]], emptyNote: 'No TCP or UDP conversations in this capture.' };
  };
  T.sizebyproto = function (P) {
    var S = {}; P.forEach(function (p) { var k = (p.m && p.m.proto) || 'Unknown', l = p.origLen || 0, s = S[k] || (S[k] = { k: k, n: 0, b: 0, min: l, max: l }); s.n++; s.b += l; if (l < s.min) s.min = l; if (l > s.max) s.max = l; });
    var r = sortBy(keys(S).map(function (k) { return S[k]; }), function (x) { return x.n; });
    return { rows: r.map(function (s) { return { c: [s.k, s.n, s.min, (s.b / s.n).toFixed(1), s.max] }; }), sum: [['Protocols', r.length]] };
  };
  T.halves = function (P) {
    if (P.length < 2) return { rows: [], sum: [], emptyNote: 'Capture too short to split.' }; var t0 = P[0].rel_t, mid = t0 + (P[P.length - 1].rel_t - t0) / 2, A = { n: 0, b: 0, h: {}, pr: {} }, B = { n: 0, b: 0, h: {}, pr: {} };
    P.forEach(function (p) { var o = p.rel_t < mid ? A : B, m = p.m || {}; o.n++; o.b += p.origLen || 0; if (m.ipSrc) { o.h[m.ipSrc] = 1; o.h[m.ipDst] = 1; } o.pr[m.proto || 'Unknown'] = 1; });
    function d(a, b) { return b - a; }
    var newH = keys(B.h).filter(function (h) { return !A.h[h]; }).length, newP = keys(B.pr).filter(function (h) { return !A.pr[h]; }).length;
    return { rows: [{ c: ['Packets', A.n, B.n, d(A.n, B.n)] }, { c: ['Bytes', A.b, B.b, d(A.b, B.b)] }, { c: ['Hosts', keys(A.h).length, keys(B.h).length, d(keys(A.h).length, keys(B.h).length)] }, { c: ['Protocols', keys(A.pr).length, keys(B.pr).length, d(keys(A.pr).length, keys(B.pr).length)] }], sum: [['Hosts first seen in the second half', newH], ['Protocols first seen in the second half', newP]] };
  };
  window.TabSharkPack6 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['macs', 'MAC addresses', 'عناوين MAC', ['MAC address', 'Kind', 'Maker hint', 'IP addresses', 'Packets'], 'Every Ethernet address, whether it is a real manufacturer address or a private (random) one, and virtual machine makers we can recognize.', 'كل عنوان إيثرنت، وهل هو عنوان مصنّع حقيقي أم خاص (عشوائي)، مع التعرف على مصنّعي الأجهزة الافتراضية.', { 'MAC address': 'عنوان MAC', 'Kind': 'النوع', 'Maker hint': 'تلميح المصنّع', 'IP addresses': 'عناوين IP', 'Broadcast': 'بث عام', 'Multicast': 'بث جماعي', 'Private or random': 'خاص أو عشوائي', 'Global (manufacturer)': 'عالمي (من المصنّع)', 'MAC addresses': 'عناوين MAC', 'No Ethernet addresses in this capture.': 'لا توجد عناوين إيثرنت في هذا الالتقاط.', 'VMware': 'VMware', 'VirtualBox': 'VirtualBox', 'Microsoft Hyper-V': 'Microsoft Hyper-V', 'Raspberry Pi': 'Raspberry Pi', 'QEMU or KVM virtual machine': 'جهاز افتراضي QEMU أو KVM', 'Xen virtual machine': 'جهاز افتراضي Xen', 'Parallels': 'Parallels' }],
    ['hier', 'Protocol hierarchy', 'التسلسل الهرمي للبروتوكولات', ['Protocol layer', 'Packets', 'Share', 'Bytes'], 'Every protocol stack in the capture as a tree: Ethernet, then IP, then TCP, then the application.', 'كل حزمة بروتوكولات في الالتقاط كشجرة: إيثرنت ثم IP ثم TCP ثم التطبيق.', { 'Protocol layer': 'طبقة البروتوكول', 'Protocol layers': 'طبقات البروتوكول' }],
    ['idle', 'Longest silence per conversation', 'أطول صمت في كل محادثة', ['Conversation', 'Packets', 'Longest silence (s)', 'Silence started at (s)'], 'The longest pause inside each conversation. Long pauses can mean timeouts, slow servers or idle sessions.', 'أطول توقف داخل كل محادثة. التوقفات الطويلة قد تعني انتهاء مهلة أو خوادم بطيئة أو جلسات خاملة.', { 'Conversation': 'المحادثة', 'Longest silence (s)': 'أطول صمت (ث)', 'Silence started at (s)': 'بدأ الصمت عند (ث)', 'Conversations': 'المحادثات', 'No conversation has more than one packet.': 'لا توجد محادثة فيها أكثر من حزمة.' }],
    ['convfilters', 'Conversation filters', 'فلاتر المحادثات', ['Conversation', 'Packets', 'Filter'], 'A ready display filter for each busy conversation. Press the button to apply it to the packet list.', 'فلتر عرض جاهز لكل محادثة نشطة. اضغط الزر لتطبيقه على قائمة الحزم.', { 'Filter': 'الفلتر', 'No TCP or UDP conversations in this capture.': 'لا توجد محادثات TCP أو UDP في هذا الالتقاط.' }],
    ['sizebyproto', 'Packet size by protocol', 'حجم الحزمة لكل بروتوكول', ['Protocol', 'Packets', 'Smallest', 'Average', 'Largest'], 'Smallest, average and largest packet for each protocol.', 'أصغر وأكبر ومتوسط حجم الحزمة لكل بروتوكول.', { 'Smallest': 'الأصغر', 'Average': 'المتوسط', 'Largest': 'الأكبر', 'Protocols': 'البروتوكولات' }],
    ['halves', 'First half and second half', 'النصف الأول والنصف الثاني', ['Measure', 'First half', 'Second half', 'Change'], 'Splits the capture in the middle and compares the two halves. Shows what appears or grows later.', 'يقسم الالتقاط من المنتصف ويقارن النصفين. يبين ما يظهر أو يزيد لاحقاً.', { 'Measure': 'المقياس', 'First half': 'النصف الأول', 'Second half': 'النصف الثاني', 'Change': 'التغيير', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Hosts': 'الأجهزة', 'Hosts first seen in the second half': 'أجهزة ظهرت لأول مرة في النصف الثاني', 'Protocols first seen in the second half': 'بروتوكولات ظهرت لأول مرة في النصف الثاني' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p6' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
