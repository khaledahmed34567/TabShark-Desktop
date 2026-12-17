/* TabShark pack 52 (web + desktop): which device leads off the network, conversations cut
   short, clock checks, devices announcing themselves, and who everyone asks about in ARP. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function priv(ip) { return /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || /^169\.254\./.test(ip); }
  function bcast(m) { var d = (m.ethDst || '').toLowerCase(); return d === 'ff:ff:ff:ff:ff:ff' || d.indexOf('01:00:5e') === 0 || d.indexOf('33:33') === 0; }

  /* Local devices send outside traffic through one gateway. The hardware address that carries
     the most packets from local addresses to outside addresses is almost always it. */
  T.gwfind = function (P) {
    var st = {}, order = [], byMac = {};
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.ethSrc && m.ipSrc && priv(m.ipSrc)) (byMac[m.ethSrc] = byMac[m.ethSrc] || {})[m.ipSrc] = 1;
      if (!m.ipSrc || !m.ipDst || !priv(m.ipSrc) || priv(m.ipDst) || bcast(m)) return;
      var r = st[m.ethDst];
      if (!r) { r = st[m.ethDst] = { mac: m.ethDst || '?', n: 0, senders: {}, idx: i, no: p.no }; order.push(m.ethDst); }
      r.n++; r.senders[m.ipSrc] = 1;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 10).map(function (r) {
        var ips = Object.keys(byMac[r.mac] || {}).join(' ');
        return { c: [r.mac, ips || '-', r.n, Object.keys(r.senders).length], idx: r.idx, no: r.no };
      }),
      sum: [['Gateways seen', rows.length], ['Outbound packets', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'No traffic from local addresses to outside addresses in this capture.'
    };
  };

  /* A reset after data flowed in both directions is a conversation cut short: one side gave up
     on something that had been working. Resets before any data are quieter and not listed. */
  T.rstmid = function (P) {
    var fl = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var a = ep(m, 'ipSrc', 'sp'), b = ep(m, 'ipDst', 'dp');
      var k = a < b ? a + '|' + b : b + '|' + a;
      var r = fl[k];
      if (!r) { r = fl[k] = { k: k, data: 0, rstFrom: '', idx: i, no: p.no, rstNo: 0 }; order.push(k); }
      if (tc.len > 0) r.data += tc.len;
      if ((tc.flags & RST) && !(tc.flags & SYN) && !r.rstFrom) { r.rstFrom = m.ipSrc || '?'; r.rstNo = p.no; r.rstIdx = i; }
    });
    var rows = order.map(function (k) { return fl[k]; }).filter(function (r) { return r.rstFrom && r.data > 0; });
    rows.sort(function (a, b) { return b.data - a.data; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k.split('|')[0] + ' <> ' + r.k.split('|')[1], r.rstFrom, r.data + ' B', '#' + r.rstNo], idx: r.rstIdx, no: r.rstNo };
      }),
      sum: [['Conversations cut short', rows.length], ['Data before the resets', rows.reduce(function (a, r) { return a + r.data; }, 0) + ' B']],
      emptyNote: 'No conversation here was reset after data had flowed. Resets, if any, came before things got going.'
    };
  };

  /* Devices check the time with NTP on UDP 123. Who they ask says who they trust for time, and
     how often they ask shows how much they care about being right. */
  T.ntp = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, udp = m.proto === 'NTP' || (m.protos || []).indexOf('ntp') >= 0 || m.sp === 123 || m.dp === 123;
      if (!udp || (m.sp !== 123 && m.dp !== 123)) return;
      var srv = m.dp === 123 ? (m.ipDst || '?') : (m.ipSrc || '?');
      var cli = m.dp === 123 ? (m.ipSrc || '?') : (m.ipDst || '?');
      var r = st[srv];
      if (!r) { r = st[srv] = { srv: srv, n: 0, clis: {}, idx: i, no: p.no }; order.push(srv); }
      r.n++; r.clis[cli] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.srv, r.n, Object.keys(r.clis).length], idx: r.idx, no: r.no };
      }),
      sum: [['NTP packets', nAll], ['Time servers', rows.length]],
      emptyNote: 'No clock checks in this capture. Nobody asked for the time.'
    };
  };

  /* UPnP devices announce themselves on UDP 1900 so others can find them. Handy for discovery,
     noisy for everyone else, and a surprise when you did not know a device could do it. */
  T.upnp = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (m.sp !== 1900 && m.dp !== 1900) return;
      var src = m.ipSrc || m.ethSrc || '?';
      var r = st[src];
      if (!r) { r = st[src] = { src: src, n: 0, idx: i, no: p.no }; order.push(src); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.src, r.n, '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['UPnP packets', nAll], ['Devices announcing', rows.length]],
      emptyNote: 'No UPnP announcements in this capture.'
    };
  };

  /* ARP asks out loud who holds an address. The addresses asked about most are the ones
     everything depends on: usually the gateway, sometimes a name server or a chatty neighbour. */
  T.arpwatch = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if ((m.proto || '').indexOf('ARP') !== 0 && (m.protos || []).indexOf('arp') < 0) return;
      var q = /Who has ([0-9.]+)/i.exec(m.info || '');
      var target = q ? q[1] : (m.ipDst && m.ipDst !== '0.0.0.0' ? m.ipDst : '');
      if (!target) return;
      var asker = m.ipSrc || m.ethSrc || '?';
      var r = st[target];
      if (!r) { r = st[target] = { t: target, n: 0, askers: {}, idx: i, no: p.no }; order.push(target); }
      r.n++; r.askers[asker] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.t, r.n, Object.keys(r.askers).length], idx: r.idx, no: r.no };
      }),
      sum: [['ARP questions', nAll], ['Addresses asked about', rows.length]],
      emptyNote: 'No ARP questions in this capture.'
    };
  };

  window.TabSharkPack52 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['gwfind', 'Which device leads off the network?', 'أي جهاز يقود إلى خارج الشبكة؟',
      ['Hardware address', 'Its address', 'Outbound packets', 'Senders using it'],
      'Local devices send outside traffic through one gateway. The hardware address that carries the most packets from local addresses to outside addresses is almost always it.',
      'الأجهزة المحلية ترسل الحركة الخارجية عبر بوابة واحدة. عنوان العتاد الذي يحمل أكثر الحزم من عناوين محلية إلى عناوين خارجية هو غالباً هي.',
      { 'Hardware address': 'عنوان العتاد', 'Its address': 'عنوانه', 'Outbound packets': 'حزم صادرة', 'Senders using it': 'مرسلون يستخدمونه',
        'Gateways seen': 'بوابات ظهرت', 'Outbound packets total': 'الحزم الصادرة',
        'No traffic from local addresses to outside addresses in this capture.': 'لا حركة من عناوين محلية إلى خارجية في هذا الالتقاط.' }],
    ['rstmid', 'Conversations cut short', 'محادثات قُطعت فجأة',
      ['Conversation', 'Reset by', 'Data before reset', 'Reset at'],
      'A reset after data flowed in both directions is a conversation cut short: one side gave up on something that had been working. Resets before any data are quieter and not listed.',
      'إعادة التعيين بعد أن تدفقت البيانات في الاتجاهين تعني محادثة قُطعت: طرف استسلم عن شيء كان يعمل. إعادات التعيين قبل أي بيانات أهدأ ولا تُدرج.',
      { 'Conversation': 'المحادثة', 'Reset by': 'أعاد تعيينها', 'Data before reset': 'بيانات قبل إعادة التعيين', 'Reset at': 'إعادة التعيين عند',
        'Conversations cut short': 'محادثات قُطعت فجأة', 'Data before the resets': 'بيانات قبل إعادات التعيين',
        'No conversation here was reset after data had flowed. Resets, if any, came before things got going.': 'لا محادثة هنا أُعيد تعيينها بعد تدفق البيانات. الإعادات إن وُجدت جاءت قبل أن تبدأ الأمور.' }],
    ['ntp', 'Clock checks', 'فحوصات الساعة',
      ['Time server', 'Packets', 'Asking devices'],
      'Devices check the time with NTP on UDP 123. Who they ask says who they trust for time, and how often they ask shows how much they care about being right.',
      'الأجهزة تفحص الوقت عبر NTP على UDP 123. مَن تسأل يدل على مَن تثق به للوقت، وكم مرة تسأل يدل على مدى اهتمامها بالدقة.',
      { 'Time server': 'خادم الوقت', 'Packets': 'الحزم', 'Asking devices': 'أجهزة تسأل',
        'NTP packets': 'حزم NTP', 'Time servers': 'خوادم الوقت',
        'No clock checks in this capture. Nobody asked for the time.': 'لا فحوصات ساعة في هذا الالتقاط. لا أحد سأل عن الوقت.' }],
    ['upnp', 'Devices announcing themselves', 'أجهزة تعلن عن نفسها',
      ['Device', 'Packets', 'First'],
      'UPnP devices announce themselves on UDP 1900 so others can find them. Handy for discovery, noisy for everyone else, and a surprise when you did not know a device could do it.',
      'أجهزة UPnP تعلن عن نفسها على UDP 1900 ليجدها الآخرون. مفيد للاكتشاف، وضجيج للباقين، ومفاجأة حين لا تعرف أن جهازاً يستطيع ذلك.',
      { 'Device': 'الجهاز', 'Packets': 'الحزم', 'First': 'الأول',
        'UPnP packets': 'حزم UPnP', 'Devices announcing': 'أجهزة تعلن',
        'No UPnP announcements in this capture.': 'لا إعلانات UPnP في هذا الالتقاط.' }],
    ['arpwatch', 'Who is everyone asking about?', 'عمّن يسأل الجميع؟',
      ['Address asked about', 'Questions', 'Asking devices'],
      'ARP asks out loud who holds an address. The addresses asked about most are the ones everything depends on: usually the gateway, sometimes a name server or a chatty neighbour.',
      'ARP يسأل بصوت عالٍ مَن يملك عنواناً. العناوين الأكثر سؤالاً هي ما يعتمد عليه كل شيء: غالباً البوابة، وأحياناً خادم أسماء أو جار ثرثار.',
      { 'Address asked about': 'عنوان يُسأل عنه', 'Questions': 'الأسئلة', 'Asking devices': 'أجهزة تسأل',
        'ARP questions': 'أسئلة ARP', 'Addresses asked about': 'عناوين يُسأل عنها',
        'No ARP questions in this capture.': 'لا أسئلة ARP في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p52' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
