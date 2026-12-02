/* TabShark pack 22 (web + desktop): who listens to which IPv6 multicast group, read from MLD. */
(function () {
  'use strict';
  var T = {};

  /* MLD is easy to ignore in a capture: a router asks, hosts answer, and every message looks
     like another ICMPv6 number. Grouped by multicast group it becomes a membership list: which
     group, which hosts listen to it, who asked, and when the last report came in. */
  T.mldgroups = function (P) {
    var by = {}, order = [], hosts = {}, queries = 0, reports = 0, dones = 0, t0 = null, t1 = null, base = null;
    P.forEach(function (p) { var t = (p.sec || 0) + (p.nsec || 0) / 1e9; if (base === null || t < base) base = t; });
    P.forEach(function (p) {
      var m = p.m || {}, d = m.mld;
      if (!d || !d.group) return;
      if (d.type === 130) queries++;
      else if (d.type === 131) reports++;
      else if (d.type === 132) dones++;
      if (d.type === 143) reports++;
      var t = (p.sec || 0) + (p.nsec || 0) / 1e9;
      if (t0 === null || t < t0) t0 = t;
      if (t1 === null || t > t1) t1 = t;
      var r = by[d.group];
      if (!r) {
        r = by[d.group] = { group: d.group, hosts: {}, q: 0, rep: 0, done: 0, first: t, last: t, records: {}, idx: P.indexOf(p), no: p.no };
        order.push(d.group);
      }
      if (t < r.first) r.first = t;
      if (t > r.last) r.last = t;
      if (d.type === 130) r.q++;
      else if (d.type === 131 || d.type === 143) { r.rep++; r.hosts[m.ipSrc] = 1; hosts[m.ipSrc] = 1; }
      else if (d.type === 132) { r.done++; r.hosts[m.ipSrc] = 1; hosts[m.ipSrc] = 1; }
      (d.records || []).forEach(function (rec) {
        if (!rec.group || rec.group === r.group) r.records[rec.type] = (r.records[rec.type] || 0) + 1;
        if (rec.group && rec.group !== r.group) {
          /* a v2 report can name other groups too; they belong in the list as well */
          var o = by[rec.group];
          if (!o) { o = by[rec.group] = { group: rec.group, hosts: {}, q: 0, rep: 0, done: 0, first: t, last: t, records: {}, idx: P.indexOf(p), no: p.no }; order.push(rec.group); }
          o.hosts[m.ipSrc] = 1; o.rep++; o.records[rec.type] = (o.records[rec.type] || 0) + 1;
        }
      });
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return Object.keys(b.hosts).length - Object.keys(a.hosts).length || b.rep - a.rep; });
    function recCount(r) { var n = 0; Object.keys(r.records).forEach(function (k) { n += r.records[k]; }); return n; }
    return {
      /* every cell is a number or an address, so the table reads the same in Arabic and English */
      rows: rows.map(function (r) {
        return { c: [r.group, Object.keys(r.hosts).length, r.rep, r.done, recCount(r),
          (r.first - (base || 0)).toFixed(1), (r.last - (base || 0)).toFixed(1)], idx: r.idx, no: r.no, tr: [0, 5, 6] };
      }),
      sum: [['Multicast groups', rows.length], ['Hosts listening', Object.keys(hosts).length],
        ['Queries', queries], ['Reports', reports], ['Dones', dones]],
      emptyNote: 'No MLD traffic in this capture. Multicast Listener Discovery is how IPv6 hosts tell a router which multicast groups they want, so it only appears on networks with IPv6 multicast in use.'
    };
  };

  window.TabSharkPack22 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['mldgroups', 'IPv6 multicast groups over time', 'مجموعات البث المتعدد IPv6 عبر الزمن',
      ['Group', 'Listeners', 'Reports', 'Dones', 'Records', 'First (s)', 'Last (s)'],
      'IPv6 hosts do not just receive multicast: they tell a router which groups they want, using Multicast Listener Discovery. A router sends a query, hosts answer with a report, and a host that leaves sends a done. Every one of those messages is a bare ICMPv6 number in a packet list, so a busy network looks like noise. Grouped by multicast group, the same traffic becomes a membership list: which group, how many hosts listen to it, and who asked.',
      'مضيفو IPv6 لا يستقبلون multicast فقط: بل يخبرون الراوتر بالمجموعات التي يريدونها باستخدام Multicast Listener Discovery. يرسل الراوتر استعلاماً، وترد المضيفات بتقرير، والمضيف الذي يغادر يرسل رسالة انتهاء. كل هذه الرسائل تظهر في قائمة الحزم كأرقام ICMPv6 مجردة، فتبدو الشبكة المزدحمة كضجيج. عند تجميعها حسب مجموعة multicast تتحول إلى قائمة أعضاء: أي مجموعة، وكم مضيفاً يستمع إليها، ومن سأل.',
      { 'Group': 'المجموعة', 'Listeners': 'المستمعون', 'Reports': 'التقارير', 'Dones': 'رسائل الانتهاء', 'Records': 'سجلات v2',
        'First (s)': 'الأولى (ث)', 'Last (s)': 'الأخيرة (ث)',
        'Multicast groups': 'مجموعات multicast', 'Hosts listening': 'مضيفون يستمعون', 'Queries': 'استعلامات',
        'No MLD traffic in this capture. Multicast Listener Discovery is how IPv6 hosts tell a router which multicast groups they want, so it only appears on networks with IPv6 multicast in use.': 'لا توجد حركة MLD في هذا الالتقاط. Multicast Listener Discovery هو طريقة إخبار مضيفي IPv6 للراوتر بالمجموعات التي يريدونها، لذلك يظهر فقط في الشبكات التي تستخدم multicast عبر IPv6.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p22' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
