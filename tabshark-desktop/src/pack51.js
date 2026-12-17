/* TabShark pack 51 (web + desktop): QUIC versus classic TLS, unusual TCP flag combinations,
   connection requests that were never answered, oversized packets, and traffic addressed to
   everyone on the network. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, PSH = 0x08, ACK = 0x10, URG = 0x20;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* Port 443 carries two different transports: classic TLS over TCP and QUIC over UDP. Which one
     a service uses tells you how it behaves on lossy networks and why it looks different here. */
  T.quic = function (P) {
    var st = {}, order = [], nQ = 0, nT = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp, udp = m.proto === 'UDP' || (m.protos || []).indexOf('udp') >= 0;
      if (!udp && !tc) return;
      var to443 = m.dp === 443, from443 = m.sp === 443;
      if (!to443 && !from443) return;
      var peer = to443 ? (m.ipDst || '?') : (m.ipSrc || '?');
      var r = st[peer];
      if (!r) { r = st[peer] = { peer: peer, q: 0, t: 0, idx: i, no: p.no }; order.push(peer); }
      if (udp) { r.q++; nQ++; } else { r.t++; nT++; }
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return (b.q + b.t) - (a.q + a.t); });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.peer, String(r.q), String(r.t), r.q && r.t ? 'Both' : r.q ? 'QUIC' : 'TLS'], idx: r.idx, no: r.no };
      }),
      sum: [['QUIC packets', nQ], ['TLS packets', nT], ['Addresses on 443', rows.length]],
      emptyNote: 'No traffic on port 443 in this capture, so nothing about QUIC or TLS to say.'
    };
  };

  /* Normal TCP packets carry well-known flag combinations. SYN with FIN, a FIN without ACK, a
     packet with no flags at all, or every flag set: these do not happen in healthy traffic and
     usually mean a scan, a broken stack, or a middlebox meddling. */
  T.flagmix = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var f = tc.flags || 0, odd = null;
      if ((f & SYN) && (f & FIN)) odd = 'SYN+FIN';
      else if (f === 0) odd = 'No flags';
      else if ((f & FIN) && (f & PSH) && (f & URG)) odd = 'FIN+PSH+URG';
      else if ((f & FIN) && !(f & (ACK | RST))) odd = 'FIN without ACK';
      if (!odd) return;
      var r = st[odd];
      if (!r) { r = st[odd] = { k: odd, n: 0, idx: i, no: p.no }; order.push(odd); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.n, '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['Unusual packets', nAll], ['Combinations seen', rows.length]],
      emptyNote: 'Every TCP packet here carries a normal flag combination. No scans, no broken stacks showing.'
    };
  };

  /* A connection request repeated with no answer back means something is filtered, down, or
     ignoring the caller. Each retry is the client asking again into silence. */
  T.synretry = function (P) {
    var asked = {}, answered = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var f = tc.flags || 0;
      if ((f & SYN) && !(f & ACK)) {
        var k = ep(m, 'ipSrc', 'sp') + '>' + ep(m, 'ipDst', 'dp');
        var r = asked[k];
        if (!r) { r = asked[k] = { c: ep(m, 'ipSrc', 'sp'), s: ep(m, 'ipDst', 'dp'), n: 0, first: rel(p), last: rel(p), idx: i, no: p.no }; order.push(k); }
        r.n++; r.last = rel(p);
        answered[ep(m, 'ipDst', 'dp') + '>' + ep(m, 'ipSrc', 'sp')] = answered[ep(m, 'ipDst', 'dp') + '>' + ep(m, 'ipSrc', 'sp')] || 0;
      } else if ((f & SYN) && (f & ACK)) {
        answered[ep(m, 'ipSrc', 'sp') + '>' + ep(m, 'ipDst', 'dp')] = 1;
      }
    });
    var rows = order.map(function (k) { return asked[k]; }).filter(function (r) {
      return !answered[r.s + '>' + r.c] && r.n >= 2;
    });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.c, r.s, r.n, (r.last - r.first).toFixed(1) + ' s'], idx: r.idx, no: r.no };
      }),
      sum: [['Unanswered calls', rows.length], ['Retries sent', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'Every connection request in this capture got an answer. Nothing called into silence.'
    };
  };

  /* A standard Ethernet frame carries 1514 bytes at most. Bigger packets mean jumbo frames are
     enabled on the path, or offloading is inflating sizes before the capture point. */
  T.jumbo = function (P) {
    var st = {}, order = [], nAll = 0, maxAll = 0;
    P.forEach(function (p, i) {
      var len = plen(p); if (len <= 1514) return;
      var m = p.m || {}, s = m.ipSrc || m.ethSrc || '?';
      var r = st[s];
      if (!r) { r = st[s] = { s: s, n: 0, max: 0, idx: i, no: p.no }; order.push(s); }
      r.n++; if (len > r.max) r.max = len;
      nAll++; if (len > maxAll) maxAll = len;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.s, r.n, r.max + ' B', '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['Oversized packets', nAll], ['Senders', rows.length], ['Largest', maxAll ? maxAll + ' B' : '-']],
      emptyNote: 'Every packet fits a standard Ethernet frame. No jumbo frames here.'
    };
  };

  /* Broadcast and multicast reach every device on the local network. A little is normal (name
     lookups, announcements); a lot of it is noise every device has to listen to. */
  T.mcast = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      var d = (m.ethDst || '').toLowerCase(), ip = m.ipDst || '';
      var bc = d === 'ff:ff:ff:ff:ff:ff' || d.indexOf('01:00:5e') === 0 || d.indexOf('33:33') === 0 ||
        ip === '255.255.255.255' || /^22[4-9]\.|^23[0-9]\./.test(ip) || ip.toLowerCase().indexOf('ff0') === 0;
      if (!bc) return;
      var pr = m.proto || 'Unknown';
      var r = st[pr];
      if (!r) { r = st[pr] = { pr: pr, n: 0, idx: i, no: p.no }; order.push(pr); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.pr, r.n, nAll ? Math.round(100 * r.n / nAll) + '%' : '-'], idx: r.idx, no: r.no };
      }),
      sum: [['Broadcast + multicast packets', nAll], ['Share of capture', P.length ? Math.round(100 * nAll / P.length) + '%' : '-']],
      emptyNote: 'No broadcast or multicast traffic in this capture.'
    };
  };

  window.TabSharkPack51 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['quic', 'QUIC or classic TLS?', 'QUIC أم TLS التقليدي؟',
      ['Address', 'QUIC packets', 'TLS packets', 'Uses'],
      'Port 443 carries two different transports: classic TLS over TCP and QUIC over UDP. Which one a service uses tells you how it behaves on lossy networks and why it looks different here.',
      'المنفذ 443 يحمل نقلين مختلفين: TLS التقليدي عبر TCP وQUIC عبر UDP. أيّهما تستخدمه الخدمة يخبرك كيف تتصرف على الشبكات الضعيفة ولماذا تبدو مختلفة هنا.',
      { 'Address': 'العنوان', 'QUIC packets': 'حزم QUIC', 'TLS packets': 'حزم TLS', 'Uses': 'يستخدم',
        'QUIC': 'QUIC', 'TLS': 'TLS', 'Both': 'كلاهما',
        'Addresses on 443': 'عناوين على 443',
        'No traffic on port 443 in this capture, so nothing about QUIC or TLS to say.': 'لا حركة على المنفذ 443 في هذا الالتقاط، فلا شيء عن QUIC أو TLS.' }],
    ['flagmix', 'Unusual TCP flag combinations', 'تركيبات رايات TCP غير معتادة',
      ['Combination', 'Packets', 'First'],
      'Normal TCP packets carry well-known flag combinations. SYN with FIN, a FIN without ACK, a packet with no flags at all, or every flag set: these do not happen in healthy traffic and usually mean a scan, a broken stack, or a middlebox meddling.',
      'حزم TCP الطبيعية تحمل تركيبات رايات معروفة. SYN مع FIN، أو FIN بلا ACK، أو حزمة بلا رايات، أو كل الرايات مرفوعة: هذه لا تحدث في حركة سليمة وتعني عادة فحصاً أو مكدساً معطلاً أو صندوقاً وسيطاً يعبث.',
      { 'Combination': 'التركيبة', 'Packets': 'الحزم', 'First': 'الأول',
        'Unusual packets': 'حزم غير معتادة', 'Combinations seen': 'تركيبات ظهرت',
        'Every TCP packet here carries a normal flag combination. No scans, no broken stacks showing.': 'كل حزمة TCP هنا تحمل تركيبة رايات طبيعية. لا فحص ولا مكدس معطل يظهر.' }],
    ['synretry', 'Calls that got no answer', 'نداءات لم يُرد عليها',
      ['Client', 'Server', 'Tries', 'Span'],
      'A connection request repeated with no answer back means something is filtered, down, or ignoring the caller. Each retry is the client asking again into silence.',
      'طلب اتصال يتكرر بلا رد يعني أن شيئاً ما مُرشَّح أو متوقف أو يتجاهل المتصل. كل محاولة هي العميل يسأل مجدداً في صمت.',
      { 'Client': 'العميل', 'Server': 'الخادم', 'Tries': 'المحاولات', 'Span': 'المدى',
        'Unanswered calls': 'نداءات لم يُرد عليها', 'Retries sent': 'محاولات أُرسلت',
        'Every connection request in this capture got an answer. Nothing called into silence.': 'كل طلب اتصال في هذا الالتقاط حصل على رد. لا شيء نادى في صمت.' }],
    ['jumbo', 'Oversized packets', 'حزم أكبر من المعتاد',
      ['Sender', 'Oversized packets', 'Largest', 'First'],
      'A standard Ethernet frame carries 1514 bytes at most. Bigger packets mean jumbo frames are enabled on the path, or offloading is inflating sizes before the capture point.',
      'إطار إيثرنت القياسي يحمل 1514 بايت كحد أقصى. الحزم الأكبر تعني أن الإطارات الضخمة مفعّلة على المسار، أو أن التفريغ ينفخ الأحجام قبل نقطة الالتقاط.',
      { 'Sender': 'المرسل', 'Oversized packets': 'حزم أكبر من المعتاد', 'Largest': 'الأكبر', 'First': 'الأول',
        'Oversized packets': 'حزم أكبر من المعتاد', 'Senders': 'المرسلون', 'Largest': 'الأكبر',
        'Every packet fits a standard Ethernet frame. No jumbo frames here.': 'كل حزمة تتسع في إطار إيثرنت قياسي. لا إطارات ضخمة هنا.' }],
    ['mcast', 'Traffic addressed to everyone', 'حركة موجهة للجميع',
      ['Protocol', 'Packets', 'Share'],
      'Broadcast and multicast reach every device on the local network. A little is normal (name lookups, announcements); a lot of it is noise every device has to listen to.',
      'البث العام والمتعدد يصلان إلى كل جهاز على الشبكة المحلية. القليل منهما طبيعي (استعلامات أسماء وإعلانات)؛ والكثير منهما ضجيج يضطر كل جهاز للإصغاء إليه.',
      { 'Protocol': 'البروتوكول', 'Packets': 'الحزم', 'Share': 'الحصة',
        'Broadcast + multicast packets': 'حزم البث العام والمتعدد', 'Share of capture': 'حصة الالتقاط',
        'No broadcast or multicast traffic in this capture.': 'لا حركة بث عام أو متعدد في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p51' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
