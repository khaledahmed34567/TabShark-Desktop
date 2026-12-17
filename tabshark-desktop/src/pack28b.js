/* TabShark pack 28 (web + desktop): ICMP redirects, who sent them and where they point traffic. */
(function () {
  'use strict';
  var T = {};

  /* An ICMP redirect tells a host that a better first hop exists for a destination and names the
     router to use instead. Nothing in the message is authenticated, so a forged redirect quietly
     moves a host's traffic through a machine that chose it. One row per sender and gateway keeps
     the pattern visible; the target comes from the packet quoted inside the redirect. */
  T.redir = function (P) {
    var rows = [], seen = {}, total = 0, senders = {}, gws = {}, targets = {};
    P.forEach(function (p) {
      var m = p.m || {}, i = m.icmp;
      if (!i || i.type !== 5 || !i.gw) return;
      total++;
      senders[m.ipSrc || '?'] = 1; gws[i.gw] = 1;
      var target = i.orig && i.orig.dst ? i.orig.dst : '?';
      targets[target] = 1;
      var key = (m.ipSrc || '?') + '>' + i.gw + '|' + (i.rtype || '') + '|' + target;
      if (seen[key]) { seen[key].count++; return; }
      var row = { c: [m.ipSrc || '?', i.gw, i.rtype || '?', target, 1], idx: P.indexOf(p), no: p.no, count: 1 };
      seen[key] = row; rows.push(row);
    });
    rows.forEach(function (r) { r.c[4] = r.count; });
    return {
      /* names and numbers only: the same table reads correctly in Arabic */
      rows: rows.map(function (r) { return { c: r.c, idx: r.idx, no: r.no, tr: [0, 1, 2, 3] }; }),
      sum: [['Redirects', total], ['Senders', Object.keys(senders).length],
        ['Gateways', Object.keys(gws).length], ['Distinct targets', Object.keys(targets).length]],
      emptyNote: 'No ICMP redirects in this capture. A redirect names a router to use instead of the current first hop, and routers only send them when a host has chosen the wrong gateway.'
    };
  };

  window.TabSharkPack28 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['redir', 'ICMP redirects', 'إعادة توجيه ICMP',
      ['From', 'Gateway', 'Type', 'Target', 'Packets'],
      'An ICMP redirect says a host picked the wrong first hop and names another router to send a destination through. Nothing in the message is authenticated, so anyone who can send one can move a host\'s traffic through a machine of their choosing, and a host that keeps receiving them is either badly routed or being steered. This table lists every redirect by sender and gateway, the kind of redirect, the destination it concerns and how many times it was sent.',
      'إعادة توجيه ICMP تقول إن الجهاز اختار بوابة أولى خاطئة وتذكر راوتر آخر لإرسال وجهة معينة عبره. لا شيء في هذه الرسالة موثّق، لذلك من يستطيع إرسالها يستطيع تحويل بيانات الجهاز عبر جهاز يختاره، والجهاز الذي يتلقاها باستمرار إما توجيهه خاطئ أو يتم توجيهه عن قصد. هذا الجدول يسرد كل إعادة توجيه حسب المرسل والبوابة ونوعها والوجهة التي تخصها وعدد مرات إرسالها.',
      { 'From': 'من', 'Gateway': 'البوابة', 'Type': 'النوع', 'Target': 'الهدف', 'Packets': 'الحزم',
        'Redirect for network': 'إعادة توجيه للشبكة', 'Redirect for host': 'إعادة توجيه للجهاز',
        'Redirect for TOS and network': 'إعادة توجيه لنوع الخدمة والشبكة', 'Redirect for TOS and host': 'إعادة توجيه لنوع الخدمة والجهاز',
        'Redirects': 'عمليات إعادة التوجيه', 'Senders': 'المرسلون', 'Gateways': 'البوابات', 'Distinct targets': 'وجهات مختلفة',
        'No ICMP redirects in this capture. A redirect names a router to use instead of the current first hop, and routers only send them when a host has chosen the wrong gateway.': 'لا توجد عمليات إعادة توجيه ICMP في هذا الالتقاط. إعادة التوجيه تذكر راوترًا يُستخدم بدل البوابة الأولى الحالية، والراوترات ترسلها فقط عندما يختار الجهاز بوابة خاطئة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p28' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
