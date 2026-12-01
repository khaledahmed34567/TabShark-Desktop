/* TabShark pack 27 (web + desktop): SSH sessions and the algorithms each side offered. */
(function () {
  'use strict';
  var T = {};

  /* The first thing an SSH client and server do after the version line is list every algorithm
     they accept. Those lists are sent unencrypted, and they decide the security of the whole
     session: an old client that still offers a SHA-1 key exchange or a CBC cipher can be pushed
     down to it. One row per direction keeps that visible. */
  T.ssh = function (P) {
    var rows = [], seen = {}, sessions = 0, weakOffers = 0, weakNames = {}, versions = {};
    P.forEach(function (p) {
      var m = p.m || {}, s = m.ssh;
      if (s && s.software) versions[s.software] = 1;
      if (!s || !s.kex || !s.kex.length) return;
      sessions++;
      if (s.weak && s.weak.length) { weakOffers++; s.weak.forEach(function (a) { weakNames[a] = (weakNames[a] || 0) + 1; }); }
      var key = (m.ipSrc || '?') + '>' + (m.ipDst || '?') + '|' + s.kex.join(',');
      if (seen[key]) return;
      seen[key] = 1;
      rows.push({ side: (m.ipSrc || '?') + ' > ' + (m.ipDst || '?'), kex: s.kex.length, host: s.hostKey.length,
        enc: s.encC2S.length, weak: (s.weak || []).length, first: s.kex[0] || '', cipher: s.encC2S[0] || '',
        idx: P.indexOf(p), no: p.no });
    });
    return {
      /* names and counts only: the same table reads correctly in Arabic */
      rows: rows.map(function (r) {
        return { c: [r.side, r.kex, r.host, r.enc, r.weak, r.first, r.cipher], idx: r.idx, no: r.no, tr: [0, 5, 6] };
      }),
      sum: [['Key exchanges', rows.length], ['Software versions', Object.keys(versions).length],
        ['Offers with weak algorithms', weakOffers], ['Weak algorithm names', Object.keys(weakNames).length]],
      emptyNote: 'No SSH key exchange in this capture. SSH sends its version line and algorithm lists in the clear, so they appear whenever a session was captured from the start.'
    };
  };

  window.TabSharkPack27 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ssh', 'SSH sessions', 'جلسات SSH',
      ['Direction', 'Key exchanges', 'Host keys', 'Ciphers', 'Weak', 'First kex', 'First cipher'],
      'SSH opens with a plain version line and then a packet listing every algorithm each side accepts. Those lists are not encrypted, and they decide how strong the session can be: a client that still offers a SHA-1 key exchange, an RSA host key or a CBC cipher can be negotiated down to it by anyone in the middle who wants to. This table shows each side of each session, how many algorithms it offered, how many of them are known weak, and the first name in each list, which is the one that gets picked.',
      'SSH يبدأ بسطر إصدار غير مشفر ثم حزمة تسرد كل الخوارزميات التي يقبلها كل طرف. هذه القوائم غير مشفرة، وهي التي تحدد قوة الجلسة: العميل الذي لا يزال يعرض تبادل مفاتيح بـ SHA-1 أو مفتاح خادم RSA أو تشفير CBC يمكن إنزاله إليها من أي طرف في المنتصف يريد ذلك. هذا الجدول يبين كل طرف في كل جلسة وعدد الخوارزميات التي عرضها وكم منها ضعيف معروف وأول اسم في كل قائمة وهو الذي سيُختار.',
      { 'Direction': 'الاتجاه', 'Key exchanges': 'تبادل المفاتيح', 'Host keys': 'مفاتيح الخادم', 'Ciphers': 'التشفير', 'Weak': 'ضعيف', 'First kex': 'أول تبادل', 'First cipher': 'أول تشفير',
        'Software versions': 'إصدارات البرامج', 'Offers with weak algorithms': 'عروض بخوارزميات ضعيفة', 'Weak algorithm names': 'أسماء خوارزميات ضعيفة',
        'No SSH key exchange in this capture. SSH sends its version line and algorithm lists in the clear, so they appear whenever a session was captured from the start.': 'لا يوجد تبادل مفاتيح SSH في هذا الالتقاط. SSH يرسل سطر الإصدار وقوائم الخوارزميات غير مشفرة، لذلك تظهر متى تم التقاط الجلسة من بدايتها.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p27' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
