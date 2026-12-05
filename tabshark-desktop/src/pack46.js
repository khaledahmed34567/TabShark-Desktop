/* TabShark pack 46 (web + desktop): the DNS servers that answer with an error.
   A failed lookup is easy to miss: the reply is a normal DNS packet whose reply code is not
   NOERROR, and in the packet list it looks like any other response. This table lists the servers
   that sent one, which code they sent, and how many times, so a resolver that keeps failing is a
   row rather than something to find by scrolling. */
(function () {
  'use strict';
  var T = {};

  T.dnserr = function (P) {
    var by = {}, order = [], replies = 0, bad = 0, servers = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, d = m.dns;
      if (!d || !d.qr) return;
      replies++;
      if (!d.rc) return;
      bad++;
      var srv = m.ipSrc || '?';
      servers[srv] = 1;
      var key = srv + '/' + d.rc;
      var r = by[key];
      if (!r) {
        r = by[key] = { srv: srv, code: d.rcn || ('Rcode ' + d.rc), n: 0, idx: i, no: p.no };
        order.push(key);
      }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) {
      return b.n - a.n || (a.srv < b.srv ? -1 : 1);
    });
    return {
      sum: [['Servers answering with an error', Object.keys(servers).length], ['Error replies', bad],
        ['DNS replies', replies], ['Share of replies', replies ? Math.round(bad / replies * 100) + '%' : '0%']],
      rows: rows.map(function (r) { return { c: [r.srv, r.code, r.n], idx: r.idx, no: r.no }; }),
      emptyNote: 'No DNS reply in this capture carries an error code. Every answer was NOERROR, so no lookup failed at the DNS level.'
    };
  };

  window.TabSharkPack46 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'dnserr',
    n: 'DNS servers answering with errors',
    ar: 'خوادم DNS التي ترد بأخطاء',
    cols: ['Server', 'Reply code', 'Replies'],
    desc: 'A failed lookup is an ordinary DNS packet whose reply code is not NOERROR, so in the packet list it looks like every other answer. This table lists each server that sent an error, which code it sent and how often: a resolver that keeps returning SERVFAIL or NXDOMAIN is a row here instead of something to find by scrolling.',
    descAr: 'الاستعلام الفاشل حزمة DNS عادية يحمل رمز رد ليس NOERROR، فيبدو في قائمة الحزم كأي إجابة أخرى. يسرد هذا الجدول كل خادم أرسل خطأً، وأي رمز أرسل، وكم مرة: الخادم الذي يكرر SERVFAIL أو NXDOMAIN يصبح سطرًا هنا بدل أن تبحث عنه بالتمرير.',
    tr: {
      'Server': 'الخادم', 'Reply code': 'رمز الرد', 'Replies': 'الردود',
      'Servers answering with an error': 'خوادم ترد بأخطاء', 'Error replies': 'ردود الخطأ',
      'DNS replies': 'ردود DNS', 'Share of replies': 'نسبة الردود'
    },
    fn: T.dnserr
  });
})();

/* Arabic for the empty-state line: it was added after the Arabic table and had no key, so an Arabic panel showed English. */
(function () { try { var TB = window.TabSharkToolbox; if (TB && TB.addAR) TB.addAR({"No DNS reply in this capture carries an error code. Every answer was NOERROR, so no lookup failed at the DNS level.": "لا يحمل أي رد DNS في هذا الالتقاط رمز خطأ. كل إجابة كانت NOERROR، فلم يفشل أي استعلام على مستوى DNS."}); } catch (e) { /* no toolbox */ } })();
