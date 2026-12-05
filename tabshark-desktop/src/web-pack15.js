/* TabShark pack 15 (web): host first/last seen, protocols per host, longest silences, trouble timeline, one-table report export. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  T.hostspan = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};[m.ipSrc, m.ipDst].forEach(function (ip) {
        if (!ip) return; var h = H[ip]; if (!h) { h = H[ip] = { ip: ip, a: p.rel_t, b: p.rel_t, n: 0, idx: i, no: p.no }; order.push(ip); }
        h.n++; if (p.rel_t < h.a) h.a = p.rel_t; if (p.rel_t > h.b) h.b = p.rel_t;
      });
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (x, y) { return x.a - y.a; });
    return { rows: rows.map(function (h) { return { c: [h.ip, h.a.toFixed(3), h.b.toFixed(3), (h.b - h.a).toFixed(3), h.n], idx: h.idx, no: h.no }; }), sum: [['Hosts', rows.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  T.hostprotos = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = m.ipSrc; if (!ip) return; var h = H[ip]; if (!h) { h = H[ip] = { ip: ip, pr: {}, n: 0, idx: i, no: p.no }; order.push(ip); }
      h.pr[m.proto || 'Unknown'] = (h.pr[m.proto || 'Unknown'] || 0) + 1; h.n++;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (x, y) { return keys(y.pr).length - keys(x.pr).length || y.n - x.n; });
    return { rows: rows.map(function (h) { return { c: [h.ip, keys(h.pr).length, keys(h.pr).sort(function (a, b) { return h.pr[b] - h.pr[a]; }).slice(0, 6).join(', '), h.n], idx: h.idx, no: h.no }; }), sum: [['Hosts', rows.length]], emptyNote: 'No IP traffic in this capture.' };
  };
  T.silences = function (P) {
    var g = [];
    for (var i = 1; i < P.length; i++) { var d = P[i].rel_t - P[i - 1].rel_t; if (d > 0) g.push({ d: d, from: P[i - 1].rel_t, idx: i, no: P[i].no }); }
    g.sort(function (a, b) { return b.d - a.d; }); g = g.slice(0, 10);
    return { rows: g.map(function (x) { return { c: [x.d.toFixed(3), x.from.toFixed(3), (x.from + x.d).toFixed(3)], idx: x.idx, no: x.no }; }), sum: [['Longest silence (s)', g.length ? g[0].d.toFixed(3) : '0']], emptyNote: 'Not enough packets to find gaps.' };
  };
  T.trouble = function (P) {
    var S = {}, F = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, t = m.tcp, bad = (t && (t.flags & 4) ? 1 : 0) + (m.retrans ? 1 : 0) + (m.errKind ? 1 : 0) + (m.dns && m.dns.qr && m.dns.rc ? 1 : 0); if (!bad) return;
      var s = Math.floor(p.rel_t || 0), r = S[s] || (S[s] = { s: s, rst: 0, rt: 0, er: 0, dn: 0, idx: i, no: p.no });
      if (t && (t.flags & 4)) r.rst++; if (m.retrans) r.rt++; if (m.errKind) r.er++; if (m.dns && m.dns.qr && m.dns.rc) r.dn++;
    });
    var rows = keys(S).map(function (k) { return S[k]; }).sort(function (a, b) { return (b.rst + b.rt + b.er + b.dn) - (a.rst + a.rt + a.er + a.dn) || a.s - b.s; }).slice(0, 15);
    return { rows: rows.map(function (r) { return { c: [r.s, r.rst, r.rt, r.er, r.dn], idx: r.idx, no: r.no }; }), sum: [['Seconds with trouble', rows.length]], emptyNote: 'No resets, retransmissions, errors or DNS failures in this capture.' };
  };
  T.reportcsv = function (P) {
    var rows = [], F = window.TabSharkPack14 ? window.TabSharkPack14.facts(P).rows : [];
    F.forEach(function (r) { rows.push({ c: ['Capture facts', r.c[0], '', '', r.c[1]] }); });
    if (window.TabSharkPack13) window.TabSharkPack13.triage(P).rows.forEach(function (r) { rows.push({ c: ['Where to look first', r.c[1], r.c[0], r.c[2], r.c[3]], idx: r.idx, no: r.no }); });
    if (window.TabSharkPack4) { var pv = window.TabSharkPack4.pivot(P, 'Protocol', 'Packets', 5); pv.rows.forEach(function (r) { rows.push({ c: ['Top protocols', r.k, '', '', r.n] }); }); }
    return { rows: rows, sum: [['Lines', rows.length]], emptyNote: 'Nothing to export.' };
  };
  window.TabSharkPack15 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['hostspan', 'Host first and last seen', 'أول وآخر ظهور للأجهزة', ['Host', 'First seen (s)', 'Last seen (s)', 'Active (s)', 'Packets'], 'When each host first and last appeared, so late joiners and short visitors stand out.', 'متى ظهر كل جهاز لأول وآخر مرة، لتتبين الأجهزة المتأخرة والزائرة لفترة قصيرة.', { 'Host': 'الجهاز', 'First seen (s)': 'أول ظهور (ث)', 'Last seen (s)': 'آخر ظهور (ث)', 'Active (s)': 'مدة النشاط (ث)', 'Packets': 'الحزم', 'Hosts': 'الأجهزة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }],
    ['hostprotos', 'Protocols per host', 'البروتوكولات لكل جهاز', ['Host', 'Protocols', 'Which', 'Packets sent'], 'Which protocols each host sent. A host using many different protocols is worth a look.', 'أي بروتوكولات أرسلها كل جهاز. الجهاز الذي يستخدم بروتوكولات كثيرة يستحق النظر.', { 'Host': 'الجهاز', 'Protocols': 'البروتوكولات', 'Which': 'ما هي', 'Packets sent': 'حزم مرسلة', 'Hosts': 'الأجهزة', 'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.' }],
    ['silences', 'Longest silences', 'أطول فترات الصمت', ['Gap (s)', 'From (s)', 'To (s)'], 'The longest pauses between two packets. A long pause can mean a stall, a timeout or a gap in the capture.', 'أطول فترات التوقف بين حزمتين. التوقف الطويل قد يعني تعطلاً أو انتهاء مهلة أو فجوة في الالتقاط.', { 'Gap (s)': 'الفجوة (ث)', 'From (s)': 'من (ث)', 'To (s)': 'إلى (ث)', 'Longest silence (s)': 'أطول صمت (ث)', 'Not enough packets to find gaps.': 'لا توجد حزم كافية لإيجاد فجوات.' }],
    ['trouble', 'Trouble timeline', 'خط زمني للمشكلات', ['Second', 'Resets', 'Retransmissions', 'Errors', 'DNS failures'], 'The seconds where resets, retransmissions, errors or DNS failures cluster.', 'الثواني التي تتجمع فيها إعادة الضبط وإعادة الإرسال والأخطاء وفشل DNS.', { 'Second': 'الثانية', 'Resets': 'إعادة ضبط', 'Retransmissions': 'إعادة إرسال', 'Errors': 'أخطاء', 'DNS failures': 'فشل DNS', 'Seconds with trouble': 'ثوانٍ فيها مشكلات', 'No resets, retransmissions, errors or DNS failures in this capture.': 'لا إعادة ضبط ولا إعادة إرسال ولا أخطاء ولا فشل DNS في هذا الالتقاط.' }],
    ['reportcsv', 'Report data (one table)', 'بيانات التقرير (جدول واحد)', ['Section', 'Item', 'Level', 'Detail', 'Value'], 'Capture facts, where to look first and top protocols in one table. Download CSV to attach to a ticket or report.', 'حقائق الالتقاط ومن أين تبدأ وأهم البروتوكولات في جدول واحد. نزّل CSV لإرفاقه بتذكرة أو تقرير.', { 'Section': 'القسم', 'Item': 'البند', 'Level': 'المستوى', 'Detail': 'التفاصيل', 'Value': 'القيمة', 'Lines': 'أسطر', 'Capture facts': 'حقائق الالتقاط', 'Where to look first': 'من أين تبدأ', 'Top protocols': 'أهم البروتوكولات', 'Nothing to export.': 'لا شيء للتصدير.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p15' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();

/* TabShark pack 15 (web + desktop): the two things a switch does before anything else -
   DHCP handing out addresses, and 802.1Q tags saying which VLAN a frame belongs to. */
(function () {
  'use strict';
  var T = {};

  function when(p) { return (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function dur(sec) {
    if (!sec) return '-';
    if (sec >= 86400) return (sec / 86400).toFixed(sec % 86400 ? 1 : 0) + 'd';
    if (sec >= 3600) return (sec / 3600).toFixed(sec % 3600 ? 1 : 0) + 'h';
    if (sec >= 60) return Math.round(sec / 60) + 'm';
    return sec + 's';
  }
  function bytes(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return (n / 1024).toFixed(1) + ' KB';
    return n + ' B';
  }
  var FLOW = { 1: 'D', 2: 'O', 3: 'R', 4: 'X', 5: 'A', 6: 'N', 7: 'L', 8: 'I' };

  /* One row per client MAC: the four-message handshake read as one story - what was offered,
     what was acknowledged, who the server was, and how long the address is good for. */
  T.dhcp = function (P) {
    var by = {}, order = [], total = 0, naks = 0, pending = 0;
    P.forEach(function (p) {
      var m = p.m || {}, g = m.dhcp; if (!g) return;
      total++;
      var key = g.chaddr || ('xid ' + g.xid);
      var r = by[key];
      if (!r) {
        r = by[key] = { mac: key, flow: '', n: 0, offer: '', ack: '', server: '', lease: 0, host: '', domain: '', mask: '', router: '', dns: '',
          xid: g.xid, first: p.no, idx: P.indexOf(p), nak: false, req: '', state: '' };
        order.push(key);
      }
      r.n++;
      r.flow += (FLOW[g.type] || '?');
      r.xid = g.xid;
      if (g.name === 'Offer') { r.offer = g.yiaddr; r.server = g.server || r.server; }
      if (g.name === 'ACK') { r.ack = g.yiaddr; r.server = g.server || r.server; r.lease = g.lease || r.lease; }
      if (g.name === 'NAK') { r.nak = true; naks++; }
      if (g.name === 'Request' && g.requested) r.req = g.requested;
      if (g.hostname) r.host = g.hostname;
      if (g.domain) r.domain = g.domain;
      if (g.mask) r.mask = g.mask;
      if (g.routers && g.routers.length) r.router = g.routers[0];
      if (g.dns && g.dns.length) r.dns = g.dns[0];
      if (g.op === 2 && !r.lease && g.lease) r.lease = g.lease;
    });
    order.forEach(function (k) {
      var r = by[k];
      if (r.nak) r.state = 'NAK';
      else if (r.ack) r.state = 'Bound';
      else if (r.offer) { r.state = 'Offered, not ACKed'; pending++; }
      else r.state = 'Discover only';
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.map(function (r) {
        var addr = r.ack || r.offer || r.req || '-';
        return {
          c: [r.mac, addr, r.server || '-', dur(r.lease), r.host || '-', r.flow, r.state],
          idx: r.idx, no: r.first, tr: [2, 5]
        };
      }),
      sum: [['DHCP messages', total], ['Clients', rows.length], ['Bound leases', rows.filter(function (r) { return r.state === 'Bound'; }).length],
        ['Offered, never ACKed', pending], ['NAKs', naks]],
      emptyNote: 'No DHCP in this capture. If the hosts already had addresses, the handshake happened before the capture started.'
    };
  };

  /* VLAN tags: the inner-most tag is the one the host is actually in, the outer ones are the
     provider/backbone path. Priority (PCP) is carried here too, which is where QoS is decided. */
  T.vlan = function (P) {
    var by = {}, order = [], tagged = 0, untagged = 0, qinq = 0, bytesTotal = 0;
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.vlans || !m.vlans.length) { untagged++; return; }
      tagged++; bytesTotal += p.origLen || 0;
      if (m.vlans.length > 1) qinq++;
      var stack = m.vlanStack.join('/');
      var r = by[stack];
      if (!r) {
        r = by[stack] = { stack: stack, depth: m.vlans.length, vid: m.vlan, frames: 0, bytes: 0, pcp: {}, protos: {},
          first: p.no, last: p.no, idx: P.indexOf(p), t0: when(p), t1: when(p) };
        order.push(stack);
      }
      r.frames++; r.bytes += p.origLen || 0;
      r.last = p.no; r.t1 = when(p);
      m.vlans.forEach(function (v) { r.pcp[v.pcp] = (r.pcp[v.pcp] || 0) + 1; });
      var pr = m.proto || 'Ethernet';
      r.protos[pr] = (r.protos[pr] || 0) + 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.frames - a.frames; });
    var top = function (o) { var best = '-', n = 0; Object.keys(o).forEach(function (k) { if (o[k] > n) { n = o[k]; best = k; } }); return best; };
    return {
      rows: rows.map(function (r) {
        return {
          c: ['VLAN ' + r.stack + (r.depth > 1 ? ' (' + r.depth + ' tags)' : ''), r.frames, bytes(r.bytes),
            Object.keys(r.pcp).sort().join(', '), top(r.protos), '#' + r.first],
          idx: r.idx, no: r.first, tr: [3, 4]
        };
      }),
      sum: [['Tagged frames', tagged], ['Untagged frames', untagged], ['VLANs seen', rows.length],
        ['Frames with stacked tags', qinq], ['Tagged bytes', bytes(bytesTotal)]],
      emptyNote: 'No 802.1Q tags in this capture. On an access port the switch strips the tag before the frame reaches the host.'
    };
  };

  window.TabSharkPack15 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dhcp', 'DHCP leases', 'عقود DHCP',
      ['Client', 'Address', 'Server', 'Lease', 'Hostname', 'Flow', 'State'],
      'Every DHCP exchange read as one story per client: the address that was offered, the one that was acknowledged, the server that gave it, the lease time and the hostname. The flow column is the four message types in order - D discover, O offer, R request, A ack, N nak. A client stuck at "Offered, not ACKed" never finished the handshake.',
      'كل تبادل DHCP مقروء كقصة واحدة لكل عميل: العنوان المعروض، والمؤكد، والخادم الذي أعطاه، ومدة العقد، واسم الجهاز. عمود التدفق هو أنواع الرسائل بالترتيب - D اكتشاف، O عرض، R طلب، A تأكيد، N رفض. العميل الذي يبقى عند "معروض بدون تأكيد" لم يكمل المصافحة.',
      { 'Client': 'العميل', 'Address': 'العنوان', 'Server': 'الخادم', 'Lease': 'المدة', 'Hostname': 'اسم الجهاز', 'Flow': 'التدفق', 'State': 'الحالة',
        'DHCP messages': 'رسائل DHCP', 'Clients': 'العملاء', 'Bound leases': 'عقود مكتملة', 'Offered, never ACKed': 'معروض بلا تأكيد', 'NAKs': 'رسائل رفض',
        'Bound': 'مكتمل', 'Offered, not ACKed': 'معروض بدون تأكيد', 'Discover only': 'اكتشاف فقط',
        'No DHCP in this capture. If the hosts already had addresses, the handshake happened before the capture started.': 'لا يوجد DHCP في هذا الالتقاط. إن كانت الأجهزة تملك عناوين بالفعل فالمصافحة حدثت قبل بدء الالتقاط.' }],
    ['vlan', '802.1Q VLAN tags', 'وسوم VLAN في 802.1Q',
      ['VLAN', 'Frames', 'Bytes', 'Priority', 'Top protocol', 'First'],
      'Which VLAN each frame belongs to, how much traffic each one carries, the priority bits (PCP) in use, and where tags are stacked - an 802.1ad QinQ frame carries a provider tag outside the customer tag. The inner tag is the VLAN the host is actually in.',
      'إلى أي VLAN تنتمي كل حزمة، وحجم الحركة في كل واحدة، وبتات الأولوية (PCP) المستخدمة، وأين تتراكم الوسوم - حزمة 802.1ad QinQ تحمل وسم المزود خارج وسم العميل. الوسم الداخلي هو VLAN الذي يوجد فيه الجهاز فعلاً.',
      { 'VLAN': 'VLAN', 'Frames': 'الحزم', 'Bytes': 'البايتات', 'Priority': 'الأولوية', 'Top protocol': 'البروتوكول الأكثر', 'First': 'الأول',
        'Tagged frames': 'حزم موسومة', 'Untagged frames': 'حزم بلا وسم', 'VLANs seen': 'شبكات VLAN', 'Frames with stacked tags': 'حزم بأوسمة متراكبة', 'Tagged bytes': 'بايتات موسومة',
        'No 802.1Q tags in this capture. On an access port the switch strips the tag before the frame reaches the host.': 'لا توجد أوسمة 802.1Q في هذا الالتقاط. في منفذ الوصول يزيل السويتش الوسم قبل وصول الحزمة للجهاز.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p15' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
