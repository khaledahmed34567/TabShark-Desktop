/* TabShark pack 41 (web + desktop): the IPv6 multicast groups a capture shows, and who joined.
   MLD is how IPv6 tracks multicast membership: a router asks who is listening, hosts report the
   groups they joined and say when they leave. In the packet list every one of them is just an
   ICMPv6 number, so a busy link reads as noise; this table puts each group and each host on one
   line with the counts that matter. */
(function () {
  'use strict';
  var T = {};

  T.mld = function (P) {
    var order = [], byKey = {}, groups = {}, hosts = {}, queries = 0;
    function note(group, host, what, p) {
      if (!group) return;
      var k = group + '|' + host, r = byKey[k];
      if (!r) { r = byKey[k] = { g: group, h: host, q: 0, j: 0, l: 0, idx: P.indexOf(p), no: p.no }; order.push(k); }
      if (what === 'q') { r.q++; queries++; }
      else if (what === 'j') r.j++;
      else if (what === 'l') r.l++;
      groups[group] = true;
      if (host) hosts[host] = true;
    }
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.mld) return;
      var d = m.mld, from = m.ipSrc || '';
      if (d.type === 130) { note(d.group, '', 'q', p); return; }
      if (d.type === 131) { note(d.group, from, 'j', p); return; }
      if (d.type === 132) { note(d.group, from, 'l', p); return; }
      /* an MLDv2 report carries a list of records: allow means joined, block means left */
      (d.records || []).forEach(function (r) {
        note(r.group, from, r.type === 2 ? 'l' : 'j', p);
      });
    });
    var rows = order.map(function (k) {
      var r = byKey[k];
      return { c: [r.g, r.h, r.q, r.j, r.l], idx: r.idx, no: r.no, tr: [0, 1] };
    });
    return {
      /* addresses and numbers only: the same table reads correctly in Arabic */
      rows: rows,
      sum: [['Groups', Object.keys(groups).length], ['Hosts reporting', Object.keys(hosts).length], ['Queries', queries]],
      emptyNote: 'No Multicast Listener messages in this capture. MLD stays inside the local link, so a capture taken through a router shows none: look for ICMPv6 types 130, 131, 132 and 143, which most hosts send when they join a group.'
    };
  };

  T.groups6 = T.mld;
  window.TabSharkPack41 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['mld', 'IPv6 multicast membership per host', 'عضوية البث المتعدد لكل مضيف',
      ['Group', 'Host', 'Queries', 'Reports', 'Leaves'],
      'MLD is how IPv6 tracks multicast membership: a router asks who is listening, hosts report the groups they joined, and a host says when it leaves. In the packet list every one of these is an ICMPv6 number, so a busy link reads as noise. This table puts each group and host on one line: the group address, the host that reported it, how many queries were seen for it, how many joins and how many leaves. A group with joins and no leaves is still being listened to; a host that leaves and joins the same group again is usually a flapping application.',
      'بروتوكول MLD هو كيف يتتبع IPv6 عضوية البث المتعدد: يسأل الموجّه من يستمع، وتُبلغ المضيفات عن المجموعات التي انضمت إليها، ويقول المضيف حين يغادر. في قائمة الحزم كل واحدة من هذه مجرد رقم ICMPv6، فالوصلة المزدحمة تبدو ضجيجًا. هذا الجدول يضع كل مجموعة وكل مضيف في سطر: عنوان المجموعة، والمضيف الذي أبلغ عنها، وعدد الاستعلامات التي ظهرت لها، وعدد الانضمامات والمغادرات. المجموعة التي لها انضمام بلا مغادرة ما زال أحد يستمع إليها، والمضيف الذي يغادر مجموعة ثم يعود إليها عادة تطبيق يتذبذب.',
      { 'Group': 'المجموعة', 'Host': 'المضيف', 'Queries': 'الاستعلامات', 'Reports': 'الإبلاغات', 'Leaves': 'المغادرات',
        'Groups': 'المجموعات', 'Hosts reporting': 'المضيفات المُبلِّغة' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();
