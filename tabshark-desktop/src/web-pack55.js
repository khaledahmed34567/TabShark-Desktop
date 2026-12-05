/* TabShark pack 55 (web + desktop): wake-on-LAN knocks, connections cut off at hello, names
   asked for IPv6, devices announcing their own address, and unreachable answers. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, ACK = 0x10, RST = 0x04;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }

  /* A magic packet to UDP 7 or 9 wakes a sleeping machine. Seeing one means someone or something
     is waking devices remotely. */
  T.wol = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.dp !== 7 && m.dp !== 9) return;
      var k = (m.ipDst || m.ethDst || '?');
      var r = st[k];
      if (!r) { r = st[k] = { t: k, from: m.ipSrc || m.ethSrc || '?', n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.t, r.from, r.n], idx: r.idx, no: r.no };
      }),
      sum: [['Wake packets', nAll], ['Targets', rows.length]],
      emptyNote: 'No wake-on-LAN packets in this capture. Nothing is being woken remotely.'
    };
  };

  /* A handshake that finishes and then dies with a reset before any data is a caller that
     changed its mind at the last moment, or a service refusing right after saying hello. */
  T.rstearly = function (P) {
    var fl = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var a = ep(m, 'ipSrc', 'sp'), b = ep(m, 'ipDst', 'dp');
      var k = a < b ? a + '|' + b : b + '|' + a;
      var r = fl[k];
      if (!r) { r = fl[k] = { k: k, syn: false, open: false, data: 0, rst: '', rstNo: 0, idx: i, no: p.no }; order.push(k); }
      var f = tc.flags || 0;
      if (f & SYN) r.syn = true;
      else if (r.syn) r.open = true;
      if (tc.len > 0) r.data += tc.len;
      if ((f & RST) && !(f & SYN) && r.open && !r.data && !r.rst) { r.rst = m.ipSrc || '?'; r.rstNo = p.no; r.rstIdx = i; }
    });
    var rows = order.map(function (k) { return fl[k]; }).filter(function (r) { return r.rst; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k.split('|')[0] + ' <> ' + r.k.split('|')[1], r.rst, '#' + r.rstNo], idx: r.rstIdx, no: r.rstNo };
      }),
      sum: [['Connections cut at hello', rows.length]],
      emptyNote: 'No connection here was reset right after its handshake. Hellos led somewhere.'
    };
  };

  /* AAAA questions ask for a name's IPv6 address. Lots of them mean devices are ready for IPv6
     even where the network is not. */
  T.v6names = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr || (m.dns.qtype !== 28 && m.dns.qtype !== 'AAAA')) return;
      var names = (m.dnsNames || []).join(' ') || '-';
      var r = st[names];
      if (!r) { r = st[names] = { n: names, q: 0, idx: i, no: p.no }; order.push(names); }
      r.q++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.q - a.q; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.q], idx: r.idx, no: r.no };
      }),
      sum: [['IPv6 address questions', nAll], ['Names asked for', rows.length]],
      emptyNote: 'No IPv6 address questions in this capture. Devices are living on IPv4.'
    };
  };

  /* A gratuitous ARP is a device answering a question nobody asked, claiming its own address
     out loud. One is a device announcing itself; repeats can mean an address fight. */
  T.garp = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if ((m.proto || '').indexOf('ARP') !== 0 && (m.protos || []).indexOf('arp') < 0) return;
      var inf = m.info || '';
      var q = /Who has ([0-9.]+)\?\s*Tell ([0-9.]+)/i.exec(inf);
      var g = /Gratuitous ARP for ([0-9.]+)/i.exec(inf);
      var target = (q && q[1] === q[2]) ? q[1] : (g ? g[1] : '');
      if (!target) return;
      var r = st[target];
      if (!r) { r = st[target] = { t: target, from: m.ethSrc || '?', n: 0, idx: i, no: p.no }; order.push(target); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.t, r.from, r.n], idx: r.idx, no: r.no };
      }),
      sum: [['Self-announcements', nAll], ['Addresses announced', rows.length]],
      emptyNote: 'No gratuitous ARP here. Nobody announced their own address.'
    };
  };

  /* An ICMP unreachable answer is the network saying "nobody home" for a knock: a closed port,
     a missing host, a filtered path. */
  T.unreach = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if ((m.proto || '').indexOf('ICMP') !== 0) return;
      if (!/unreachable/i.test(m.info || '')) return;
      var k = (m.ipSrc || '?');
      var r = st[k];
      if (!r) { r = st[k] = { from: k, n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.from, r.n, '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['Unreachable answers', nAll], ['Sources', rows.length]],
      emptyNote: 'No unreachable answers in this capture. Every knock found someone home.'
    };
  };

  window.TabSharkPack55 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['wol', 'Wake-on-LAN knocks', 'طرقات إيقاظ الأجهزة',
      ['Target', 'Sent by', 'Packets'],
      'A magic packet to UDP 7 or 9 wakes a sleeping machine. Seeing one means someone or something is waking devices remotely.',
      'الحزمة السحرية إلى UDP 7 أو 9 توقظ جهازاً نائماً. رؤيتها تعني أن أحدهم يوقظ الأجهزة عن بُعد.',
      { 'Target': 'الهدف', 'Sent by': 'أرسلها', 'Packets': 'الحزم',
        'Wake packets': 'حزم الإيقاظ', 'Targets': 'الأهداف',
        'No wake-on-LAN packets in this capture. Nothing is being woken remotely.': 'لا حزم إيقاظ في هذا الالتقاط. لا شيء يُوقظ عن بُعد.' }],
    ['rstearly', 'Cut off at hello', 'قُطعت عند التحية',
      ['Flow', 'Reset by', 'Reset at'],
      'A handshake that finishes and then dies with a reset before any data is a caller that changed its mind at the last moment, or a service refusing right after saying hello.',
      'مصافحة تكتمل ثم تموت بإعادة قبل أي بيانات تعني متصلاً غيّر رأيه في اللحظة الأخيرة، أو خدمة ترفض بعد أن قالت مرحباً.',
      { 'Flow': 'التدفق', 'Reset by': 'أعادها', 'Reset at': 'الإعادة عند',
        'Connections cut at hello': 'اتصالات قُطعت عند التحية',
        'No connection here was reset right after its handshake. Hellos led somewhere.': 'لا اتصال هنا أُعيد بعد مصافحته مباشرة. التحيات قادت إلى شيء.' }],
    ['v6names', 'Names asked for IPv6', 'أسماء يُسأل عنها لـIPv6',
      ['Name', 'Questions'],
      'AAAA questions ask for a name\'s IPv6 address. Lots of them mean devices are ready for IPv6 even where the network is not.',
      'أسئلة AAAA تسأل عن عنوان IPv6 لاسم. كثرتها تعني أن الأجهزة جاهزة لـIPv6 حتى لو لم تكن الشبكة كذلك.',
      { 'Name': 'الاسم', 'Questions': 'الأسئلة',
        'IPv6 address questions': 'أسئلة عناوين IPv6', 'Names asked for': 'أسماء يُسأل عنها',
        'No IPv6 address questions in this capture. Devices are living on IPv4.': 'لا أسئلة عناوين IPv6 في هذا الالتقاط. الأجهزة تعيش على IPv4.' }],
    ['garp', 'Devices announcing their own address', 'أجهزة تعلن عنوانها بنفسها',
      ['Address', 'From hardware', 'Announcements'],
      'A gratuitous ARP is a device answering a question nobody asked, claiming its own address out loud. One is a device announcing itself; repeats can mean an address fight.',
      'ARP المجاني هو جهاز يجيب عن سؤال لم يطرحه أحد، معلناً عنوانه بصوت عالٍ. واحدة تعني جهازاً يعلن عن نفسه؛ وتكرارها قد يعني نزاعاً على عنوان.',
      { 'Address': 'العنوان', 'From hardware': 'من عتاد', 'Announcements': 'الإعلانات',
        'Self-announcements': 'إعلانات ذاتية', 'Addresses announced': 'عناوين أُعلنت',
        'No gratuitous ARP here. Nobody announced their own address.': 'لا ARP مجاني هنا. لا أحد أعلن عنوانه بنفسه.' }],
    ['unreach', 'Nobody home (unreachable)', 'لا أحد في المنزل (عدم الوصول)',
      ['Answered by', 'Answers', 'First'],
      'An ICMP unreachable answer is the network saying "nobody home" for a knock: a closed port, a missing host, a filtered path.',
      'إجابة ICMP بعدم الوصول هي قول الشبكة "لا أحد في المنزل" عن طرقة: منفذ مغلق، أو جهاز غائب، أو مسار مُرشَّح.',
      { 'Answered by': 'أجاب', 'Answers': 'الإجابات', 'First': 'الأول',
        'Unreachable answers': 'إجابات عدم الوصول', 'Sources': 'المصادر',
        'No unreachable answers in this capture. Every knock found someone home.': 'لا إجابات عدم الوصول في هذا الالتقاط. كل طرقة وجدت أحداً.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p55' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
