/* TabShark pack 17 (web + desktop): what the network says when something does not work.
   ICMP errors read back to the flow that caused them, and SNMP community strings that
   are sitting in the capture in clear text. */
(function () {
  'use strict';
  var T = {};

  var PROTO = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 58: 'ICMPv6' };
  var CODE3 = { 0: 'network', 1: 'host', 2: 'protocol', 3: 'port', 4: 'fragmentation needed', 5: 'source route failed', 13: 'filtered' };

  function errName(e) {
    if (e.type === 3) return 'Unreachable: ' + (CODE3[e.code] || ('code ' + e.code));
    if (e.type === 11) return e.code === 0 ? 'TTL expired in transit' : 'TTL expired in reassembly';
    if (e.type === 12) return 'Parameter problem';
    if (e.type === 5) return 'Redirect';
    return e.name || ('type ' + e.type);
  }

  /* Errors are sent by the router back to the sender, so the interesting pair is the
     original flow, not the router that complained. */
  T.icmp = function (P) {
    var by = {}, order = [], errors = 0, dests = {}, mtu = 0, byKind = {};
    P.forEach(function (p) {
      var m = p.m || {}, e = m.icmp;
      if (!e || !e.orig) return;
      if (e.type !== 3 && e.type !== 11 && e.type !== 12 && e.type !== 5) return;
      errors++;
      var kind = errName(e);
      byKind[kind] = (byKind[kind] || 0) + 1;
      if (e.type === 3 && e.code === 4) mtu++;
      var o = e.orig;
      var key = o.dst + '|' + kind;
      var r = by[key];
      if (!r) {
        r = by[key] = { dst: o.dst, kind: kind, n: 0, flows: {}, first: p.no, idx: P.indexOf(p) };
        order.push(key);
        dests[o.dst] = 1;
      }
      r.n++;
      var flow = (PROTO[o.proto] || ('proto ' + o.proto)) + ' ' + o.src + (o.sp !== undefined ? ':' + o.sp : '') + ' -> ' + o.dst + (o.dp !== undefined ? ':' + o.dp : '');
      r.flows[flow] = (r.flows[flow] || 0) + 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    function flowOf(r) {
      var best = '', n = 0;
      Object.keys(r.flows).forEach(function (k) { if (r.flows[k] > n) { n = r.flows[k]; best = k; } });
      var extra = Object.keys(r.flows).length - 1;
      return best + (extra > 0 ? ' (+' + extra + ' more)' : '');
    }
    var top = '-', topN = 0;
    Object.keys(byKind).forEach(function (k) { if (byKind[k] > topN) { topN = byKind[k]; top = k; } });
    return {
      rows: rows.map(function (r) {
        return { c: [r.dst, r.kind, r.n, flowOf(r), '#' + r.first], idx: r.idx, no: r.first, tr: [1] };
      }),
      sum: [['ICMP errors', errors], ['Destinations that failed', Object.keys(dests).length], ['Most common', top], ['Fragmentation needed', mtu]],
      emptyNote: 'No ICMP errors in this capture. Only errors that carry the start of the original packet are listed - an echo request or reply is not an error.'
    };
  };

  /* SNMP v1 and v2c put the community string in the packet as plain text. Seeing it once
     in a capture is enough to query the device. */
  T.snmp = function (P) {
    var by = {}, order = [], messages = 0, communities = {}, devices = {};
    P.forEach(function (p) {
      var m = p.m || {}, s = m.snmp; if (!s) return;
      messages++;
      var dev = m.ipDst || m.ipSrc || '?';
      devices[dev] = 1;
      if (s.community) communities[s.community] = 1;
      var key = dev + '|' + s.community;
      var r = by[key];
      if (!r) {
        r = by[key] = { dev: dev, com: s.community, ver: s.verName, n: 0, pdus: {}, first: p.no, idx: P.indexOf(p) };
        order.push(key);
      }
      r.n++;
      r.pdus[s.pdu] = (r.pdus[s.pdu] || 0) + 1;
      if (s.verName === 'v3') r.ver = 'v3';
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    var note = function (r) {
      if (r.ver === 'v3') return 'encrypted, no readable community';
      if (r.com === 'public' || r.com === 'private') return 'default community name';
      return '';
    };
    return {
      rows: rows.map(function (r) {
        var pdus = Object.keys(r.pdus).join(', ');
        return { c: [r.dev, r.com || '(v3)', r.ver, pdus, r.n, note(r) || '-'], idx: r.idx, no: r.first, tr: [2] };
      }),
      sum: [['SNMP messages', messages], ['Devices', Object.keys(devices).length], ['Community strings', Object.keys(communities).length],
        ['Readable in clear text', rows.filter(function (r) { return r.ver !== 'v3'; }).length]],
      emptyNote: 'No SNMP in this capture. It usually appears on UDP 161 for queries and 162 for traps, and is common on printers, switches and UPS units.'
    };
  };

  window.TabSharkPack17 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['icmp', 'Network errors by destination', 'أخطاء الشبكة حسب الوجهة',
      ['Destination', 'Error', 'Count', 'Original flow', 'First'],
      'ICMP errors are sent by a router or host back to whoever sent the packet, and they carry the start of that packet. Reading it turns "destination unreachable" into the exact flow that failed: which host, which protocol, which port. A run of fragmentation needed means the path MTU is smaller than what the sender uses; a run of TTL expired usually means a routing loop.',
      'أخطاء ICMP يرسلها راوتر أو جهاز إلى من أرسل الحزمة، وتحمل بداية تلك الحزمة. قراءتها تحول "الوجهة غير قابلة للوصول" إلى التدفق الذي فشل بالضبط: أي جهاز وأي بروتوكول وأي منفذ. تكرار "الحاجة إلى تجزئة" يعني أن حجم MTU في المسار أصغر مما يستخدمه المرسل، وتكرار انتهاء TTL يعني عادة حلقة توجيه.',
      { 'Destination': 'الوجهة', 'Error': 'الخطأ', 'Count': 'العدد', 'Original flow': 'التدفق الأصلي', 'First': 'الأول',
        'ICMP errors': 'أخطاء ICMP', 'Destinations that failed': 'وجهات فشلت', 'Most common': 'الأكثر تكراراً', 'Fragmentation needed': 'يحتاج تجزئة',
        'No ICMP errors in this capture. Only errors that carry the start of the original packet are listed - an echo request or reply is not an error.': 'لا توجد أخطاء ICMP في هذا الالتقاط. تُعرض فقط الأخطاء التي تحمل بداية الحزمة الأصلية، وطلب الصدى أو رده ليس خطأً.' }],
    ['snmp', 'SNMP community strings', 'سلاسل مجتمع SNMP',
      ['Device', 'Community', 'Version', 'PDUs', 'Messages', 'Note'],
      'SNMP v1 and v2c send the community string in plain text, and that string is the whole password: anyone who can read the capture can query or change the device with it. The table shows each device, the community it was asked with, the versions and the request types. v3 encrypts the message, so nothing is readable there. A community of public or private is the factory default and should be changed.',
      'SNMP بنسختي v1 وv2c يرسل سلسلة المجتمع كنص صريح، وهي كلمة المرور كلها: أي شخص يقرأ الالتقاط يستطيع سؤال الجهاز أو تغييره بها. الجدول يعرض كل جهاز والسلسلة التي سُئل بها والإصدارات وأنواع الطلبات. النسخة v3 تشفر الرسالة فلا يُقرأ منها شيء. السلسلة public أو private هي الافتراضية من المصنع ويجب تغييرها.',
      { 'Device': 'الجهاز', 'Community': 'السلسلة', 'Version': 'الإصدار', 'PDUs': 'أنواع الطلبات', 'Messages': 'الرسائل', 'Note': 'ملاحظة',
        'SNMP messages': 'رسائل SNMP', 'Devices': 'الأجهزة', 'Community strings': 'سلاسل المجتمع', 'Readable in clear text': 'مقروءة كنص صريح',
        'default community name': 'اسم افتراضي من المصنع', 'encrypted, no readable community': 'مشفرة بلا سلسلة مقروءة',
        'No SNMP in this capture. It usually appears on UDP 161 for queries and 162 for traps, and is common on printers, switches and UPS units.': 'لا يوجد SNMP في هذا الالتقاط. يظهر عادة على UDP 161 للاستعلامات و162 للتنبيهات، وهو شائع في الطابعات والسويتشات وأجهزة UPS.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p17' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
