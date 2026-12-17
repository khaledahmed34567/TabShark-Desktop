/* TabShark pack 53 (web + desktop): Windows name calls, call traffic, oversized DNS answers,
   connections joined mid-stream, and packets that only reach the first hop. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, ACK = 0x10, RST = 0x04;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* Windows machines that cannot resolve a name through DNS ask the whole local network with
     LLMNR. Anything answering those calls can pretend to be the name asked for. */
  T.llmnr = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.dp !== 5355 && m.sp !== 5355) return;
      var src = m.ipSrc || m.ethSrc || '?';
      var r = st[src];
      if (!r) { r = st[src] = { src: src, n: 0, names: (m.dnsNames || []).join(' ') || '', idx: i, no: p.no }; order.push(src); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.src, r.n, r.names || '-'], idx: r.idx, no: r.no };
      }),
      sum: [['LLMNR packets', nAll], ['Devices calling', rows.length]],
      emptyNote: 'No LLMNR name calls in this capture. Windows machines found their names elsewhere.'
    };
  };

  /* Calls and meetings keep their media flowing with STUN and TURN on UDP 3478 and 5349. Seeing
     them tells you a call is happening even when the media itself is encrypted. */
  T.stun = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      var p3478 = m.sp === 3478 || m.dp === 3478, p5349 = m.sp === 5349 || m.dp === 5349;
      if (!p3478 && !p5349) return;
      var srv = (m.dp === 3478 || m.dp === 5349) ? (m.ipDst || '?') : (m.ipSrc || '?');
      var r = st[srv];
      if (!r) { r = st[srv] = { srv: srv, n: 0, idx: i, no: p.no }; order.push(srv); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.srv, r.n, '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['STUN/TURN packets', nAll], ['Servers used', rows.length]],
      emptyNote: 'No STUN or TURN traffic in this capture. No call signalling showing.'
    };
  };

  /* DNS answers bigger than 512 bytes used to force a retry over TCP, and still hint at heavy
     records or DNSSEC. Oversized answers are worth a look when names behave oddly. */
  T.bigdns = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || !m.dns.qr) return;
      var sz = plen(p);
      if (sz <= 512) return;
      var names = (m.dnsNames || []).join(' ') || '-';
      var r = st[names];
      if (!r) { r = st[names] = { n: names, q: 0, max: 0, idx: i, no: p.no }; order.push(names); }
      r.q++; if (sz > r.max) r.max = sz;
      nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.max - a.max; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.q, r.max + ' B'], idx: r.idx, no: r.no };
      }),
      sum: [['Oversized answers', nAll], ['Names involved', rows.length]],
      emptyNote: 'Every DNS answer here fits in 512 bytes. Nothing oversized.'
    };
  };

  /* A flow whose first packet already carries data or acknowledgements was going before the
     capture started. Joined mid-stream, so its beginning is simply not here. */
  T.midstream = function (P) {
    var seen = {}, rows = [], order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var a = ep(m, 'ipSrc', 'sp'), b = ep(m, 'ipDst', 'dp');
      var k = a < b ? a + '|' + b : b + '|' + a;
      if (seen[k]) return;
      seen[k] = 1;
      if (tc.flags & SYN) return;
      rows.push({ c: [a + ' <> ' + b, tc.len > 0 ? 'Data' : 'Acknowledgement', '#' + p.no], idx: i, no: p.no });
      nAll++;
    });
    return {
      rows: rows.slice(0, 20),
      sum: [['Flows joined mid-stream', nAll]],
      emptyNote: 'Every flow here starts with a SYN. The capture caught each beginning.'
    };
  };

  /* A packet sent with TTL 1 dies at the first hop. Traceroute does this on purpose; so do some
     local discovery protocols. Anything else doing it deserves a second look. */
  T.ttlone = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.ttl !== 1 || !m.ipSrc) return;
      var k = (m.ipSrc || '?') + '|' + (m.proto || '?');
      var r = st[k];
      if (!r) { r = st[k] = { src: m.ipSrc, pr: m.proto || '?', n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.src, r.pr, r.n], idx: r.idx, no: r.no };
      }),
      sum: [['TTL-1 packets', nAll], ['Senders', rows.length]],
      emptyNote: 'No TTL-1 packets in this capture. Nothing died at the first hop.'
    };
  };

  window.TabSharkPack53 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['llmnr', 'Windows name calls (LLMNR)', 'نداءات أسماء ويندوز (LLMNR)',
      ['Device', 'Packets', 'Names asked for'],
      'Windows machines that cannot resolve a name through DNS ask the whole local network with LLMNR. Anything answering those calls can pretend to be the name asked for.',
      'أجهزة ويندوز التي لا تجد اسماً عبر DNS تسأل الشبكة المحلية كلها عبر LLMNR. وأي شيء يرد على تلك النداءات يستطيع انتحال الاسم المطلوب.',
      { 'Device': 'الجهاز', 'Packets': 'الحزم', 'Names asked for': 'أسماء يُسأل عنها',
        'LLMNR packets': 'حزم LLMNR', 'Devices calling': 'أجهزة تنادي',
        'No LLMNR name calls in this capture. Windows machines found their names elsewhere.': 'لا نداءات LLMNR في هذا الالتقاط. أجهزة ويندوز وجدت أسماءها في مكان آخر.' }],
    ['stun', 'Call traffic (STUN/TURN)', 'حركة المكالمات (STUN/TURN)',
      ['Server', 'Packets', 'First'],
      'Calls and meetings keep their media flowing with STUN and TURN on UDP 3478 and 5349. Seeing them tells you a call is happening even when the media itself is encrypted.',
      'المكالمات والاجتماعات تُبقي وسائطها متدفقة عبر STUN وTURN على UDP 3478 و5349. رؤيتها تخبرك أن مكالمة جارية حتى لو كانت الوسائط مشفرة.',
      { 'Server': 'الخادم', 'Packets': 'الحزم', 'First': 'الأول',
        'STUN/TURN packets': 'حزم STUN/TURN', 'Servers used': 'خوادم مستخدمة',
        'No STUN or TURN traffic in this capture. No call signalling showing.': 'لا حركة STUN أو TURN في هذا الالتقاط. لا إشارات مكالمات تظهر.' }],
    ['bigdns', 'Oversized DNS answers', 'إجابات DNS كبيرة',
      ['Name', 'Oversized answers', 'Largest'],
      'DNS answers bigger than 512 bytes used to force a retry over TCP, and still hint at heavy records or DNSSEC. Oversized answers are worth a look when names behave oddly.',
      'إجابات DNS الأكبر من 512 بايت كانت تجبر على إعادة المحاولة عبر TCP، وما تزال تلمح إلى سجلات ثقيلة أو DNSSEC. تستحق نظرة حين تتصرف الأسماء بغرابة.',
      { 'Name': 'الاسم', 'Oversized answers': 'إجابات كبيرة', 'Largest': 'الأكبر',
        'Oversized answers': 'إجابات كبيرة', 'Names involved': 'أسماء معنية',
        'Every DNS answer here fits in 512 bytes. Nothing oversized.': 'كل إجابات DNS هنا تتسع في 512 بايت. لا شيء كبير.' }],
    ['midstream', 'Connections joined mid-stream', 'اتصالات التُقطت وسط الجريان',
      ['Flow', 'First packet carried', 'First'],
      'A flow whose first packet already carries data or acknowledgements was going before the capture started. Joined mid-stream, so its beginning is simply not here.',
      'التدفق الذي تبدأ أول حزمة فيه حاملةً بيانات أو إقرارات كان يجري قبل بدء الالتقاط. التُقط وسط الجريان، فبدايته ببساطة ليست هنا.',
      { 'Flow': 'التدفق', 'First packet carried': 'حملت أول حزمة', 'First': 'الأول',
        'Flows joined mid-stream': 'تدفقات التُقطت وسط الجريان',
        'Every flow here starts with a SYN. The capture caught each beginning.': 'كل تدفق هنا يبدأ بـSYN. الالتقاط أمسك كل بداية.' }],
    ['ttlone', 'Packets that die at the first hop', 'حزم تموت عند أول قفزة',
      ['Sender', 'Protocol', 'Packets'],
      'A packet sent with TTL 1 dies at the first hop. Traceroute does this on purpose; so do some local discovery protocols. Anything else doing it deserves a second look.',
      'حزمة تُرسل بـTTL 1 تموت عند أول قفزة. Traceroute يفعل ذلك عمداً، وبعض بروتوكولات الاكتشاف المحلية أيضاً. وأي شيء آخر يفعله يستحق نظرة ثانية.',
      { 'Sender': 'المرسل', 'Protocol': 'البروتوكول', 'Packets': 'الحزم',
        'TTL-1 packets': 'حزم TTL 1', 'Senders': 'المرسلون',
        'No TTL-1 packets in this capture. Nothing died at the first hop.': 'لا حزم TTL 1 في هذا الالتقاط. لا شيء مات عند القفزة الأولى.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p53' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
