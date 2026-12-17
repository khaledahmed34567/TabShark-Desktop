/* TabShark pack 48 (web + desktop): duplicate acknowledgements, plain HTTP requests,
   TLS names never looked up in DNS, biggest transfers, and services hit hardest by loss. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function conv(m) { var x = ep(m, 'ipSrc', 'sp'), y = ep(m, 'ipDst', 'dp'); return x < y ? x + ' <-> ' + y : y + ' <-> ' + x; }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* A duplicate acknowledgement is the receiver saying "something I expected never arrived".
     One or two happen on any network; a steady stream means loss on the way to that receiver. */
  T.dupack = function (P) {
    var last = {}, st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      if ((tc.flags & (SYN | FIN | RST)) || !(tc.flags & ACK)) return;
      if (tc.len) return;
      var k = conv(m) + '|' + ep(m, 'ipSrc', 'sp');
      if (last[k] === tc.ack) {
        var r = st[k];
        if (!r) { r = st[k] = { k: conv(m), s: ep(m, 'ipSrc', 'sp'), n: 0, first: p.no, idx: i }; order.push(k); }
        r.n++;
      }
      last[k] = tc.ack;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    var nAll = rows.reduce(function (a, r) { return a + r.n; }, 0);
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.s, r.n, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Directions with duplicate acknowledgements', rows.length], ['Duplicate acknowledgements', nAll], ['Worst direction', rows.length ? rows[0].s : '-']],
      emptyNote: 'No duplicate acknowledgements in this capture. Nothing reported missing on the way in.'
    };
  };

  /* Plain HTTP sends everything readable: the name of the site, the page, and anything typed in.
     This lists every unencrypted request so you can see what anyone on the path could read. */
  T.plainhttp = function (P) {
    var st = {}, order = [], nAll = 0, repeats = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.method) return;
      if (m.retrans) { repeats++; return; } /* the same request again, not another request */
      var h = m.host || m.ipDst || '?';
      var r = st[h];
      if (!r) { r = st[h] = { h: h, n: 0, meth: {}, first: p.no, idx: i }; order.push(h); }
      r.n++; r.meth[m.method] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.h, r.n, Object.keys(r.meth).join(' '), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Sites contacted over plain HTTP', rows.length], ['Unencrypted requests', nAll], ['Busiest', rows.length ? rows[0].h : '-']].concat(repeats ? [['Repeated (not counted)', repeats]] : []),
      emptyNote: 'No plain HTTP in this capture. Everything visible here went over TLS.'
    };
  };

  /* A name contacted over TLS that never appears as a DNS question was reached another way: a
     hardcoded address, a local hosts file, or an answer cached before the capture started. */
  T.sninodns = function (P) {
    var asked = {}, st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.dns && !m.dns.qr) (m.dnsNames || []).forEach(function (n) { asked[n] = 1; });
    });
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.sni) return;
      var s = m.sni;
      var r = st[s];
      if (!r) { r = st[s] = { s: s, n: 0, ips: {}, first: p.no, idx: i, asked: !!asked[s] }; order.push(s); }
      r.n++; r.ips[m.ipDst || '?'] = 1;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return !r.asked; });
    rows.sort(function (a, b) { return b.n - a.n; });
    var all = order.length;
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.s, Object.keys(r.ips).join(' '), r.n, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['TLS names contacted', all], ['Never looked up here', rows.length], ['Lookups seen', all - rows.length]],
      emptyNote: 'Every TLS name in this capture was also asked over DNS, or there is no TLS here at all.'
    };
  };

  /* The conversations that moved the most data, with both directions split out. The fastest way
     to see what filled the capture and which direction the data went. */
  T.bigflows = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var k = conv(m), s = ep(m, 'ipSrc', 'sp');
      var r = st[k];
      if (!r) { r = st[k] = { k: k, a: s, up: 0, down: 0, first: p.no, idx: i }; order.push(k); }
      if (s === r.a) r.up += plen(p); else r.down += plen(p);
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return (b.up + b.down) - (a.up + a.down); });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.up, r.down, r.up + r.down, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Conversations', rows.length], ['Largest total (bytes)', rows.length ? rows[0].up + rows[0].down : 0], ['Bytes counted', rows.reduce(function (a, r) { return a + r.up + r.down; }, 0)]],
      emptyNote: 'No TCP conversations in this capture.'
    };
  };

  /* Retransmissions grouped by the service that suffered them. A busy server on a clean network
     resends little; a service that resends a lot sits behind a lossy path. */
  T.lossyports = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc || !m.retrans) return;
      var k = ep(m, 'ipSrc', 'sp');
      var r = st[k];
      if (!r) { r = st[k] = { k: k, n: 0, b: 0, first: p.no, idx: i }; order.push(k); }
      r.n++; r.b += tc.len || plen(p); nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.n, r.b, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Senders that retransmitted', rows.length], ['Retransmissions', nAll], ['Worst sender', rows.length ? rows[0].k : '-']],
      emptyNote: 'No retransmissions in this capture. Every segment arrived the first time.'
    };
  };

  window.TabSharkPack48 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dupack', 'Who keeps sending duplicate ACKs', 'من يكرر إرسال تأكيدات ACK',
      ['Conversation', 'Who kept asking', 'Duplicate acknowledgements', 'First'],
      'A duplicate acknowledgement is the receiver saying a packet it expected never arrived. One or two happen on any network; a steady stream means loss on the way to that receiver.',
      'التأكيد المكرر هو قول المستقبِل إن حزمة توقعها لم تصل. واحد أو اثنان يحدثان في أي شبكة؛ أما السيل المستمر فيعني فقداً في الطريق إلى ذلك المستقبِل.',
      { 'Conversation': 'المحادثة', 'Who kept asking': 'من ظل يسأل', 'Duplicate acknowledgements': 'تأكيدات مكررة', 'First': 'الأول',
        'Directions with duplicate acknowledgements': 'اتجاهات فيها تأكيدات مكررة', 'Worst direction': 'أسوأ اتجاه',
        'No duplicate acknowledgements in this capture. Nothing reported missing on the way in.': 'لا تأكيدات مكررة في هذا الالتقاط. لا شيء أُبلغ عن فقده في الطريق.' }],
    ['plainhttp', 'Plain HTTP requests', 'طلبات HTTP مكشوفة',
      ['Site', 'Requests', 'Methods', 'First'],
      'Plain HTTP sends everything readable: the name of the site, the page, and anything typed in. This lists every unencrypted request so you can see what anyone on the path could read.',
      'بروتوكول HTTP المكشوف يرسل كل شيء مقروءاً: اسم الموقع والصفحة وأي شيء كُتب فيها. هذا يسرد كل طلب غير مشفر لترى ما يمكن لأي أحد على الطريق قراءته.',
      { 'Site': 'الموقع', 'Requests': 'الطلبات', 'Methods': 'الطرق', 'First': 'الأول',
        'Sites contacted over plain HTTP': 'مواقع عبر HTTP مكشوف', 'Unencrypted requests': 'طلبات غير مشفرة', 'Busiest': 'الأنشط', 'Repeated (not counted)': 'مكررة (لم تُحسب)',
        'No plain HTTP in this capture. Everything visible here went over TLS.': 'لا يوجد HTTP مكشوف في هذا الالتقاط. كل ما هنا مرّ عبر TLS.' }],
    ['sninodns', 'TLS names never looked up', 'أسماء TLS لم يُبحث عنها',
      ['Name', 'Addresses', 'Connections', 'First'],
      'A name contacted over TLS that never appears as a DNS question was reached another way: a hardcoded address, a local hosts file, or an answer cached before the capture started.',
      'اسم اتُّصل به عبر TLS ولم يظهر أبداً كسؤال DNS وُصل إليه بطريقة أخرى: عنوان ثابت، أو ملف hosts محلي، أو إجابة مخزنة قبل بدء الالتقاط.',
      { 'Name': 'الاسم', 'Addresses': 'العناوين', 'Connections': 'الاتصالات', 'First': 'الأول',
        'TLS names contacted': 'أسماء TLS متصلة', 'Never looked up here': 'لم يُبحث عنها هنا', 'Lookups seen': 'عمليات بحث ظهرت',
        'Every TLS name in this capture was also asked over DNS, or there is no TLS here at all.': 'كل اسم TLS في هذا الالتقاط بُحث عنه أيضاً عبر DNS، أو لا يوجد TLS هنا أصلاً.' }],
    ['bigflows', 'Biggest transfers', 'أكبر عمليات النقل',
      ['Conversation', 'Sent one way (bytes)', 'Sent back (bytes)', 'Total (bytes)', 'First'],
      'The conversations that moved the most data, with both directions split out. The fastest way to see what filled the capture and which way the data went.',
      'المحادثات التي نقلت أكبر قدر من البيانات، مع فصل الاتجاهين. أسرع طريقة لترى ما ملأ الالتقاط وأي اتجاه سارت فيه البيانات.',
      { 'Conversation': 'المحادثة', 'Sent one way (bytes)': 'أُرسل ذهاباً (بايت)', 'Sent back (bytes)': 'أُرسل إياباً (بايت)', 'Total (bytes)': 'الإجمالي (بايت)', 'First': 'الأول',
        'Conversations': 'المحادثات', 'Largest total (bytes)': 'أكبر إجمالي (بايت)', 'Bytes counted': 'بايتات محسوبة',
        'No TCP conversations in this capture.': 'لا محادثات TCP في هذا الالتقاط.' }],
    ['lossyports', 'Services hit hardest by loss', 'خدمات تضررت أكثر من الفقد',
      ['Sender', 'Retransmissions', 'Bytes resent', 'First'],
      'Retransmissions grouped by the service that suffered them. A busy server on a clean network resends little; a service that resends a lot sits behind a lossy path.',
      'إعادات الإرسال مجمعة حسب الخدمة التي عانتها. الخادم المشغول على شبكة نظيفة يعيد قليلاً؛ أما الخدمة التي تعيد كثيراً فتقبع خلف طريق مفقود الحزم.',
      { 'Sender': 'المرسل', 'Retransmissions': 'إعادات الإرسال', 'Bytes resent': 'بايتات أُعيدت', 'First': 'الأول',
        'Senders that retransmitted': 'مرسلون أعادوا الإرسال', 'Worst sender': 'أسوأ مرسل',
        'No retransmissions in this capture. Every segment arrived the first time.': 'لا إعادات إرسال في هذا الالتقاط. كل قطعة وصلت من أول مرة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p48' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
