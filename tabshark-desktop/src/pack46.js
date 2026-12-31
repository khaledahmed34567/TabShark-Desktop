/* TabShark pack 46 (web + desktop): flow-control stalls, one address claimed by two devices,
   the TCP options each device opens with, how long a retransmission takes, and client ports reused fast. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function conv(m) { var x = ep(m, 'ipSrc', 'sp'), y = ep(m, 'ipDst', 'dp'); return x < y ? x + '  <->  ' + y : y + '  <->  ' + x; }
  function isV4(a) { return /^(\d{1,3}\.){3}\d{1,3}$/.test(a || ''); }

  /* A receiver advertises a zero window when its buffer is full; the sender has to stop until the
     window opens again. The wait is invisible in packet counts, so it is measured in seconds. */
  T.zerowin = function (P) {
    var st = {}, order = [], end = P.length ? rel(P[P.length - 1]) : 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (tc.flags & (SYN | FIN | RST)) return;
      var k = conv(m), s = ep(m, 'ipSrc', 'sp'), key = k + '|' + s, t = rel(p);
      var r = st[key];
      if (!r) { r = st[key] = { k: k, s: s, n: 0, stall: 0, total: 0, first: p.no, idx: i, open: false, since: 0 }; order.push(key); }
      if (tc.win === 0) {
        if (!r.open) { r.open = true; r.since = t; }
        r.n++;
      } else if (r.open) {
        var d = t - r.since; if (d > r.stall) r.stall = d; r.total += d; r.open = false;
      }
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return r.n > 0; });
    rows.forEach(function (r) { if (r.open) { var d = end - r.since; if (d > r.stall) r.stall = d; r.total += d; r.open = false; } });
    rows.sort(function (a, b) { return b.stall - a.stall; });
    var nAll = rows.reduce(function (a, r) { return a + r.n; }, 0);
    var longest = rows.length ? rows[0].stall : 0;
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.s, r.n, r.stall.toFixed(1), r.total.toFixed(1), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Conversations that hit a zero window', rows.length], ['Zero-window packets', nAll], ['Longest stall (s)', longest.toFixed(1)]],
      emptyNote: 'No receiver ever advertised a zero window in this capture. That means no buffer filled up long enough to be seen here.'
    };
  };

  /* One address used by two MAC addresses is a duplicate address, a spoof, or a device that changed
     identity. One MAC holding many addresses is a router, a proxy, or address hopping. */
  T.ipmac = function (P) {
    var ip = {}, mac = {}, ipOrder = [], macOrder = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!isV4(m.ipSrc) || !m.ethSrc || m.ethSrc === 'ff:ff:ff:ff:ff:ff' || m.ethSrc === '00:00:00:00:00:00') return;
      var a = ip[m.ipSrc];
      if (!a) { a = ip[m.ipSrc] = { a: m.ipSrc, macs: {}, n: 0, first: p.no, idx: i }; ipOrder.push(m.ipSrc); }
      a.macs[m.ethSrc] = (a.macs[m.ethSrc] || 0) + 1; a.n++;
      var d = mac[m.ethSrc];
      if (!d) { d = mac[m.ethSrc] = { a: m.ethSrc, ips: {}, n: 0, first: p.no, idx: i }; macOrder.push(m.ethSrc); }
      d.ips[m.ipSrc] = 1; d.n++;
    });
    var rows = [];
    ipOrder.forEach(function (k) {
      var a = ip[k], list = Object.keys(a.macs);
      if (list.length < 2) return;
      rows.push({ c: ['Two devices, one address', k, list.length, a.n, '#' + a.first], idx: a.idx, no: a.first, w: 0 });
    });
    macOrder.forEach(function (k) {
      var d = mac[k], list = Object.keys(d.ips);
      if (list.length < 3) return;
      rows.push({ c: ['One device, many addresses', k, list.length, d.n, '#' + d.first], idx: d.idx, no: d.first, w: 1 });
    });
    rows.sort(function (a, b) { return a.w - b.w || b.c[2] - a.c[2]; });
    var conflicts = rows.filter(function (r) { return r.w === 0; }).length;
    var hoppers = rows.length - conflicts;
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: r.c, idx: r.idx, no: r.no }; }),
      sum: [['Addresses claimed by more than one device', conflicts], ['Devices using three or more addresses', hoppers], ['Devices seen', macOrder.length]],
      emptyNote: 'Every address here belongs to exactly one device, and no device used three or more addresses. Nothing looks like a duplicate or a spoof.'
    };
  };

  /* The options a device puts on the first segment of a connection say how well it will recover from
     loss: without SACK or timestamps every retransmission is slower. */
  T.tcpopts = function (P) {
    var H = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (!(tc.flags & SYN) || (tc.flags & ACK)) return;
      var h = H[m.ipSrc];
      if (!h) { h = H[m.ipSrc] = { a: m.ipSrc, syn: 0, mss: {}, ws: {}, sack: 0, ts: 0, first: p.no, idx: i }; order.push(m.ipSrc); }
      h.syn++;
      var o = m.opts || '';
      var mm = /MSS=(\d+)/.exec(o); if (mm) h.mss[mm[1]] = 1;
      var w = /WS=(\d+)/.exec(o); if (w) h.ws['x' + w[1]] = 1;
      if (/SACK_PERM/.test(o)) h.sack++;
      if (/TSval=/.test(o)) h.ts++;
    });
    var rows = order.map(function (k) { return H[k]; }).sort(function (a, b) { return b.syn - a.syn; });
    function vals(o) { var k = Object.keys(o); if (!k.length) return '-'; k.sort(function (a, b) { return parseFloat(String(a).replace('x', '')) - parseFloat(String(b).replace('x', '')); }); return k.slice(0, 3).join(', ') + (k.length > 3 ? ' +' : ''); }
    function note(h) {
      if (!h.sack && !h.ws) return 'No SACK, no window scaling';
      if (!h.sack) return 'No SACK';
      if (!h.ws) return 'No window scaling';
      return 'Full set';
    }
    var noSack = rows.filter(function (h) { return !h.sack; }).length;
    var noWs = rows.filter(function (h) { return !h.ws; }).length;
    return {
      rows: rows.slice(0, 30).map(function (h) {
        return { c: [h.a, h.syn, vals(h.mss), vals(h.ws), h.sack ? 'Yes' : 'No', h.ts ? 'Yes' : 'No', note(h)], idx: h.idx, no: h.first };
      }),
      sum: [['Devices that opened connections', rows.length], ['Without SACK', noSack], ['Without window scaling', noWs]],
      emptyNote: 'No connection openings in this capture, so there are no option sets to compare.'
    };
  };

  /* How long the sender waited before resending tells you what the network thinks its round trip is:
     a fraction of a second is a fast retransmit, a second or more is a timeout. */
  T.rtotime = function (P) {
    var first = {}, by = {}, order = [], buckets = [0, 0, 0, 0, 0], n = 0, sum = 0, seen = 0;
    function bucket(d) { return d < 0.2 ? 0 : d < 0.5 ? 1 : d < 1 ? 2 : d < 3 ? 3 : 4; }
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (tc.len === 0) return;
      var key = ep(m, 'ipSrc', 'sp') + '>' + ep(m, 'ipDst', 'dp') + '|' + tc.seq, t = rel(p);
      if (!m.retrans) { if (first[key] === undefined) first[key] = t; return; }
      seen++; var t0 = first[key]; if (t0 === undefined) return;
      var d = t - t0; if (d < 0) d = 0;
      var k = conv(m), r = by[k];
      if (!r) { r = by[k] = { k: k, n: 0, tot: 0, worst: 0, first: p.no, idx: i }; order.push(k); }
      r.n++; r.tot += d; if (d > r.worst) r.worst = d;
      buckets[bucket(d)]++; n++; sum += d;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.n, (r.tot / r.n).toFixed(2), r.worst.toFixed(2), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Retransmissions measured', n],
        ['Under 0.2 s', buckets[0]], ['0.2 to 0.5 s', buckets[1]], ['0.5 to 1 s', buckets[2]],
        ['1 to 3 s', buckets[3]], ['Over 3 s', buckets[4]],
        ['Average wait (s)', n ? (sum / n).toFixed(2) : '-']],
      emptyNote: seen ? 'There are retransmissions here, but the first copy of each was lost before the point of capture, so the wait cannot be measured.' : 'No retransmissions in this capture, so there is no wait to measure.'
    };
  };

  /* A client port reused within a minute for a different destination means the client is cycling
     through its ports quickly: a busy NAT, a scanner, or a device short on ports. */
  T.portreuse = function (P) {
    var last = {}, by = {}, order = [], best = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if (!(tc.flags & SYN) || (tc.flags & ACK)) return;
      var cl = ep(m, 'ipSrc', 'sp'), dest = ep(m, 'ipDst', 'dp'), t = rel(p), l = last[cl];
      if (l && l.dest !== dest && (t - l.t) <= 60) {
        var r = by[cl];
        if (!r) { r = by[cl] = { a: cl, n: 0, dests: {}, gap: 1e9, first: p.no, idx: i }; order.push(cl); }
        r.n++; r.dests[dest] = 1;
        var g = t - l.t; if (g < r.gap) { r.gap = g; if (!best || g < best) best = g; }
      }
      last[cl] = { dest: dest, t: t };
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.a, r.n, Object.keys(r.dests).length, r.gap < 1e9 ? r.gap.toFixed(1) : '-', '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Devices reusing a port within a minute', rows.length], ['Reuses', rows.reduce(function (a, r) { return a + r.n; }, 0)], ['Shortest gap (s)', best ? best.toFixed(1) : '-']],
      emptyNote: 'Every connection here opened from a fresh client port. Nothing is cycling through ports.'
    };
  };

  window.TabSharkPack46 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['zerowin', 'Stalls when a receiver filled up', 'توقفات عندما يمتلئ مستقبل',
      ['Conversation', 'Who filled up', 'Zero-window packets', 'Longest stall (s)', 'Total wait (s)', 'First'],
      'A receiver advertises a zero window when its buffer is full and the sender has to stop. This measures how long each side held the other up, which is why a transfer can look idle while the packets are healthy.',
      'المستقبل يعلن نافذة صفر عندما يمتلئ مخزنه، وعلى المرسل أن يتوقف. هذا يقيس كم أبطأ كل طرف الآخر، وهو سبب ظهور النقل متوقفاً مع أن الحزم سليمة.',
      { 'Conversation': 'المحادثة', 'Who filled up': 'من امتلأ', 'Zero-window packets': 'حزم نافذة صفر', 'Longest stall (s)': 'أطول توقف (ث)', 'Total wait (s)': 'إجمالي الانتظار (ث)', 'First': 'الأول',
        'Conversations that hit a zero window': 'محادثات وصلت لنافذة صفر', 'Zero-window packets': 'حزم نافذة صفر', 'Longest stall (s)': 'أطول توقف (ث)',
        'No receiver ever advertised a zero window in this capture. That means no buffer filled up long enough to be seen here.': 'لا يوجد مستقبل أعلن نافذة صفر في هذا الالتقاط. أي لا مخزن امتلأ لمدة تُرى هنا.' }],
    ['ipmac', 'Two devices on one address', 'جهازان على عنوان واحد',
      ['What', 'Address or device', 'How many', 'Packets', 'First'],
      'The hardware address a packet actually came from, compared with the address it claims. Two devices behind one address is a duplicate, a spoof, or a device that changed identity; one device holding many addresses is a router, a proxy, or address hopping.',
      'عنوان العتاد الذي جاءت منه الحزمة فعلاً مقارنةً بالعنوان الذي تدّعيه. جهازان على عنوان واحد يعني تكراراً أو انتحالاً أو جهازاً غيّر هويته؛ وجهاز واحد بعدة عناوين يعني موجّهاً أو وسيطاً أو تنقلاً بين العناوين.',
      { 'What': 'النوع', 'Address or device': 'العنوان أو الجهاز', 'How many': 'العدد', 'Packets': 'الحزم', 'First': 'الأول',
        'Two devices, one address': 'جهازان، عنوان واحد', 'One device, many addresses': 'جهاز واحد، عناوين كثيرة',
        'Addresses claimed by more than one device': 'عناوين يدّعيها أكثر من جهاز', 'Devices using three or more addresses': 'أجهزة تستخدم ثلاثة عناوين أو أكثر', 'Devices seen': 'أجهزة ظاهرة',
        'Every address here belongs to exactly one device, and no device used three or more addresses. Nothing looks like a duplicate or a spoof.': 'كل عنوان هنا يخص جهازاً واحداً، ولا جهاز استخدم ثلاثة عناوين أو أكثر. لا شيء يبدو مكرراً أو منتحلاً.' }],
    ['tcpopts', 'How well each device recovers from loss', 'قدرة كل جهاز على التعافي من الفقد',
      ['Device', 'Connections opened', 'MSS', 'Window scale', 'SACK', 'Timestamps', 'Notes'],
      'The options a device puts on the first segment of a connection decide how it recovers from loss. Without SACK every loss waits for a timeout, and without window scaling a fast link is capped by the receive buffer.',
      'الخيارات التي يضعها الجهاز على أول قطعة من الاتصال تحدد كيف يتعافى من الفقد. بدون SACK كل فقد ينتظر انتهاء المهلة، وبدون توسيع النافذة يكون الاتصال السريع محدوداً بمخزن الاستقبال.',
      { 'Device': 'الجهاز', 'Connections opened': 'اتصالات فتحها', 'MSS': 'MSS', 'Window scale': 'توسيع النافذة', 'SACK': 'SACK', 'Timestamps': 'الطوابع الزمنية', 'Notes': 'ملاحظات',
        'Yes': 'نعم', 'No': 'لا', 'Full set': 'المجموعة كاملة', 'No SACK': 'بدون SACK', 'No window scaling': 'بدون توسيع النافذة', 'No SACK, no window scaling': 'بدون SACK وبدون توسيع النافذة',
        'Devices that opened connections': 'أجهزة فتحت اتصالات', 'Without SACK': 'بدون SACK', 'Without window scaling': 'بدون توسيع النافذة',
        'No connection openings in this capture, so there are no option sets to compare.': 'لا توجد اتصالات جديدة في هذا الالتقاط، فلا خيارات للمقارنة.' }],
    ['rtotime', 'How long a resend takes', 'كم تستغرق إعادة الإرسال',
      ['Conversation', 'Retransmissions', 'Average wait (s)', 'Longest (s)', 'First'],
      'The time between a segment and its retransmission is what the sender believes the round trip is. Under a fraction of a second means loss was noticed by duplicate acknowledgements; a second or more means the sender waited for a timeout.',
      'الوقت بين القطعة وإعادة إرسالها هو ما يعتقده المرسل زمن الذهاب والعودة. أقل من جزء من الثانية يعني أن الفقد لُوحظ عبر تأكيدات مكررة؛ ثانية أو أكثر يعني أن المرسل انتظر انتهاء المهلة.',
      { 'Conversation': 'المحادثة', 'Retransmissions': 'إعادات الإرسال', 'Average wait (s)': 'متوسط الانتظار (ث)', 'Longest (s)': 'الأطول (ث)', 'First': 'الأول',
        'Retransmissions measured': 'إعادات إرسال مقاسة', 'Under 0.2 s': 'أقل من 0.2 ث', '0.2 to 0.5 s': 'من 0.2 إلى 0.5 ث', '0.5 to 1 s': 'من 0.5 إلى 1 ث',
        '1 to 3 s': 'من 1 إلى 3 ث', 'Over 3 s': 'أكثر من 3 ث', 'Average wait (s)': 'متوسط الانتظار (ث)',
        'There are retransmissions here, but the first copy of each was lost before the point of capture, so the wait cannot be measured.': 'توجد إعادات إرسال هنا، لكن النسخة الأولى من كل منها ضاعت قبل نقطة الالتقاط، فلا يمكن قياس الانتظار.',
        'No retransmissions in this capture, so there is no wait to measure.': 'لا توجد إعادات إرسال في هذا الالتقاط، فلا انتظار لقياسه.' }],
    ['portreuse', 'Ports reused within a minute', 'منافذ يُعاد استخدامها خلال دقيقة',
      ['Device and port', 'Reuses', 'Destinations', 'Shortest gap (s)', 'First'],
      'A client port reused for a different destination within a minute means the device is cycling through its ports fast: a busy NAT, a scanner, or a device running out of ports.',
      'إعادة استخدام منفذ العميل لوجهة مختلفة خلال دقيقة تعني أن الجهاز يبدّل منافذه بسرعة: وسيط NAT مشغول، أو فاحص، أو جهاز أوشك على نفاد منافذه.',
      { 'Device and port': 'الجهاز والمنفذ', 'Reuses': 'مرات الإعادة', 'Destinations': 'الوجهات', 'Shortest gap (s)': 'أقصر فاصل (ث)', 'First': 'الأول',
        'Devices reusing a port within a minute': 'أجهزة تعيد استخدام منفذ خلال دقيقة', 'Reuses': 'مرات الإعادة', 'Shortest gap (s)': 'أقصر فاصل (ث)',
        'Every connection here opened from a fresh client port. Nothing is cycling through ports.': 'كل اتصال هنا فُتح من منفذ عميل جديد. لا شيء يبدّل المنافذ.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p46' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
