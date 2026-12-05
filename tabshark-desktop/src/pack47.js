/* TabShark pack 47 (web + desktop): DNS lookups that got no answer.
   A query with no reply never shows up as a fault anywhere: there is no error packet to look at,
   the client just waits and asks again. This table pairs every query with the replies that came
   back for the same name and server, and lists the names that were asked and never answered, with
   how many times the client tried. A name tried three times with nothing back is a resolver that
   is dropping the question, not a slow answer. */
(function () {
  'use strict';
  var T = {};

  T.dnsunans = function (P) {
    var by = {}, order = [], queries = 0, replies = 0;
    function slot(src, dst, name, type, i, no) {
      var key = src + '>' + dst + '|' + name + '|' + type;
      var r = by[key];
      if (!r) { r = by[key] = { src: src, dst: dst, name: name, type: type, q: 0, r: 0, idx: i, no: no }; order.push(key); }
      return r;
    }
    P.forEach(function (p, i) {
      var m = p.m || {}, d = m.dns;
      if (!d) return;
      var name = (m.dnsNames && m.dnsNames.length) ? m.dnsNames[0] : '-';
      var type = d.qtype || '-';
      if (!d.qr) {
        queries++;
        slot(m.ipSrc || '?', m.ipDst || '?', name, type, i, p.no).q++;
      } else {
        replies++;
        var back = slot(m.ipDst || '?', m.ipSrc || '?', name, type, i, p.no);
        if (!back.q) back.q = 0;
        back.r++;
      }
    });
    var all = order.map(function (k) { return by[k]; });
    var missing = all.filter(function (r) { return r.q > 0 && r.r === 0; });
    missing.sort(function (a, b) { return b.q - a.q || (a.name < b.name ? -1 : 1); });
    var tried = missing.reduce(function (s, r) { return s + r.q; }, 0);
    return {
      sum: [['Names asked', all.filter(function (r) { return r.q > 0; }).length], ['Names with no answer', missing.length],
        ['Queries sent', queries], ['Queries with no answer', tried],
        ['DNS replies', replies]],
      rows: missing.map(function (r) {
        return { c: [r.src, r.dst, r.name, r.type, r.q], idx: r.idx, no: r.no };
      }),
      emptyNote: 'Every DNS query in this capture has a reply. No client is waiting on an answer, so nothing here is silently retrying.'
    };
  };

  window.TabSharkPack47 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'dnsunans',
    n: 'DNS lookups with no answer',
    ar: 'استعلامات DNS بلا إجابة',
    cols: ['Client', 'Server', 'Name', 'Type', 'Queries'],
    desc: 'A query that never gets a reply produces no error packet, so nothing in the packet list marks it: the client simply waits and asks again. This table pairs each query with the replies that came back for the same name and server, and lists the names that were asked and never answered, with how many times the client tried. A name asked three times with nothing back is a server dropping the question rather than a slow answer.',
    descAr: 'الاستعلام الذي لا يصله رد لا ينتج حزمة خطأ، فلا شيء في قائمة الحزم يدل عليه: العميل ينتظر ثم يسأل مرة أخرى. يقارن هذا الجدول كل استعلام بالردود التي وصلت للاسم نفسه والخادم نفسه، ويسرد الأسماء التي سُئلت ولم تُجب، وكم مرة حاول العميل. اسم سُئل ثلاث مرات بلا رد يعني خادمًا يُسقط السؤال لا إجابة بطيئة.',
    tr: {
      'Client': 'العميل', 'Server': 'الخادم', 'Name': 'الاسم', 'Type': 'النوع', 'Queries': 'الاستعلامات',
      'Names asked': 'أسماء سُئلت', 'Names with no answer': 'أسماء بلا إجابة',
      'Queries sent': 'استعلامات أُرسلت', 'Queries with no answer': 'استعلامات بلا إجابة',
      'DNS replies': 'ردود DNS'
    },
    fn: T.dnsunans
  });
})();

/* Arabic for the empty-state line: it was added after the Arabic table and had no key, so an Arabic panel showed English. */
(function () { try { var TB = window.TabSharkToolbox; if (TB && TB.addAR) TB.addAR({"Every DNS query in this capture has a reply. No client is waiting on an answer, so nothing here is silently retrying.": "كل استعلام DNS في هذا الالتقاط له رد. لا يوجد عميل ينتظر ردًا، فلا شيء هنا يعيد المحاولة بصمت."}); } catch (e) { /* no toolbox */ } })();
