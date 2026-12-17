/* TabShark pack 50 (web + desktop): which DNS server actually answers fast.
   Every name that has to be resolved waits on whichever server the machine asks, and the wait is
   invisible: the query and the answer are two ordinary packets with nothing between them. This
   table pairs each query with its answer and ranks the servers by the time they took, so a
   resolver that is slow, or one that quietly ignores part of what it is asked, is a row instead of
   a feeling that the network is sluggish. */
(function () {
  'use strict';
  var T = {};

  T.dnssrvtime = function (P) {
    var open = {}, by = {}, order = [], answered = 0, lost = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, d = m.dns;
      if (!d || d.id == null) return;
      var peer = d.qr ? m.ipSrc : m.ipDst;
      var key = d.id + '|' + peer;
      if (!d.qr) { open[key] = { t: p.rel_t, idx: i, no: p.no, srv: m.ipDst || '?' }; return; }
      var o = open[key];
      if (!o) return;
      delete open[key];
      var ms = (p.rel_t - o.t) * 1000;
      if (!(ms >= 0)) return;
      answered++;
      var r = by[o.srv];
      if (!r) { r = by[o.srv] = { srv: o.srv, n: 0, sum: 0, max: 0, lost: 0, idx: o.idx, no: o.no }; order.push(o.srv); }
      r.n++; r.sum += ms; if (ms > r.max) r.max = ms;
      if (o.idx < r.idx) { r.idx = o.idx; r.no = o.no; }
    });
    Object.keys(open).forEach(function (k) {
      lost++;
      var srv = open[k].srv, r = by[srv];
      if (!r) { r = by[srv] = { srv: srv, n: 0, sum: 0, max: 0, lost: 0, idx: open[k].idx, no: open[k].no }; order.push(srv); }
      r.lost++;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) {
      var aa = a.n ? a.sum / a.n : -1, bb = b.n ? b.sum / b.n : -1;
      return bb - aa || b.lost - a.lost;
    });
    var slow = rows.length && rows[0].n ? rows[0].srv : '';
    return {
      sum: [['Servers', rows.length], ['Lookups answered', answered], ['Queries with no answer', lost],
        ['Slowest server', slow || '-']],
      rows: rows.map(function (r) {
        return { c: [r.srv, r.n, r.n ? (r.sum / r.n).toFixed(1) : '-', r.n ? r.max.toFixed(1) : '-', r.lost], idx: r.idx, no: r.no };
      }),
      emptyNote: 'No DNS query got an answer in this capture, so no server has a time to compare. Either there is no DNS here or every lookup went unanswered.'
    };
  };

  window.TabSharkPack50 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'dnssrvtime',
    n: 'DNS servers ranked by answer time',
    ar: 'خوادم DNS مرتبة حسب زمن الإجابة',
    cols: ['Server', 'Lookups', 'Average (ms)', 'Slowest (ms)', 'No answer'],
    desc: 'Every name that has to be resolved waits on whichever server the machine asks, and that wait is invisible: the query and the answer are two ordinary packets with nothing between them. This table pairs each query with its answer and ranks the servers by how long they took, so a resolver that is slow, or one that quietly ignores part of what it is asked, becomes a row instead of a vague feeling that the network is sluggish.',
    descAr: 'كل اسم يحتاج إلى تحويل ينتظر الخادم الذي يسأله الجهاز، وهذا الانتظار غير مرئي: السؤال والجواب حزمتان عاديتان لا شيء بينهما. يقارن هذا الجدول كل سؤال بجوابه ويرتب الخوادم حسب الزمن الذي استغرقته، فيصبح الخادم البطيء، أو الذي يتجاهل بهدوء بعض ما يُسأل عنه، سطرًا بدل إحساس غامض بأن الشبكة بطيئة.',
    tr: {
      'Server': 'الخادم', 'Lookups': 'الاستعلامات', 'Average (ms)': 'المتوسط (م.ث)',
      'Slowest (ms)': 'الأبطأ (م.ث)', 'No answer': 'بلا إجابة',
      'Servers': 'الخوادم', 'Lookups answered': 'استعلامات تمت الإجابة عليها',
      'Queries with no answer': 'استعلامات بلا إجابة', 'Slowest server': 'الخادم الأبطأ'
    },
    fn: T.dnssrvtime
  });
})();

/* Arabic for the empty-state line: it was added after the Arabic table and had no key, so an Arabic panel showed English. */
(function () { try { var TB = window.TabSharkToolbox; if (TB && TB.addAR) TB.addAR({"No DNS query got an answer in this capture, so no server has a time to compare. Either there is no DNS here or every lookup went unanswered.": "لم يحصل أي استعلام DNS على رد في هذا الالتقاط، فلا يوجد خادم له زمن للمقارنة. إما أنه لا يوجد DNS هنا أو أن كل استعلام ذهب بلا رد."}); } catch (e) { /* no toolbox */ } })();
