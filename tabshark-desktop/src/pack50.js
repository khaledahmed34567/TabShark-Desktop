/* TabShark pack 50 (web + desktop): the addresses nobody answered for.
   Before a host can send anything to a local address it asks who owns it, and that question is a
   broadcast. When no answer comes back the sender simply fails, usually with a timeout that says
   nothing about the cause: the machine is off, the address is stale in a table somewhere, or the
   host sits on another segment. This table lists the addresses that were asked for and never
   answered, who asked, and how many times, which is where to start looking. */
(function () {
  'use strict';
  var T = {};

  T.arpnoans = function (P) {
    var by = {}, order = [], answered = {}, requests = 0, replies = 0, grat = 0, askedFor = {};
    P.forEach(function (p, i) {
      var m = p.m || {}, a = m.arp;
      if (!a) return;
      if (a.grat) { grat++; return; }
      if (a.op === 1) {
        requests++;
        askedFor[a.tpa] = 1;
        var key = a.tpa + '|' + a.spa;
        var r = by[key];
        if (!r) { r = by[key] = { tpa: a.tpa, spa: a.spa, n: 0, idx: i, no: p.no }; order.push(key); }
        r.n++;
        r.idx = i; r.no = p.no;
      } else if (a.op === 2) {
        replies++;
        answered[a.spa] = 1;
      }
    });
    var missing = order.map(function (k) { return by[k]; }).filter(function (r) { return !answered[r.tpa]; });
    missing.sort(function (a, b) { return b.n - a.n || (a.tpa < b.tpa ? -1 : 1); });
    var tries = missing.reduce(function (s, r) { return s + r.n; }, 0);
    return {
      sum: [['Addresses asked for', Object.keys(askedFor).length], ['Requests', requests], ['Replies', replies],
        ['Never answered', missing.length], ['Questions with no answer', tries], ['Gratuitous announcements', grat]],
      rows: missing.map(function (r) {
        return { c: [r.tpa, r.spa, r.n], idx: r.idx, no: r.no };
      }),
      emptyNote: 'Every address asked for in this capture was answered. Nothing here is waiting on a neighbour that never replied.'
    };
  };

  window.TabSharkPack50 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'arpnoans',
    n: 'Addresses nobody answered for',
    ar: 'عناوين لم يجب عنها أحد',
    cols: ['Address asked for', 'Asked by', 'Times asked'],
    desc: 'Before sending to a local address a host asks who owns it, as a broadcast, and if nothing answers the sender just fails with a timeout that says nothing about why: the machine is off, the address is stale in a table, or the host is on another segment. This table lists the addresses that were asked for and never answered, who asked and how many times, which is where to start looking.',
    descAr: 'قبل أن يرسل جهاز إلى عنوان محلي يسأل من يملكه، سؤالًا عامًا، وإن لم يجبه أحد يفشل الإرسال بمهلة لا تقول السبب: الجهاز مغلق، أو العنوان قديم في جدول ما، أو الجهاز على قطعة شبكة أخرى. يسرد هذا الجدول العناوين التي سُئل عنها ولم يُجب، ومن سأل، وكم مرة، وهو موضع البدء في البحث.',
    tr: {
      'Address asked for': 'العنوان المطلوب', 'Asked by': 'السائل', 'Times asked': 'مرات السؤال',
      'Addresses asked for': 'عناوين سُئل عنها', 'Requests': 'الطلبات', 'Replies': 'الردود',
      'Never answered': 'بلا إجابة', 'Questions with no answer': 'أسئلة بلا رد',
      'Gratuitous announcements': 'إعلانات تلقائية'
    },
    fn: T.arpnoans
  });
})();
