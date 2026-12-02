/* TabShark pack 18 (web + desktop): the IPv6 neighbour table the capture implies.
   Who is on the link, which address belongs to which MAC, which of them are routers,
   and which entries have gone stale. */
(function () {
  'use strict';
  var T = {};

  /* Neighbour discovery runs on ICMPv6: 135 solicitation, 136 advertisement, 133 router
     solicitation, 134 router advertisement. The link-layer address is an option inside
     the message, so an entry is only as good as the option that carried it. */
  T.neigh = function (P) {
    var by = {}, order = [], nd = 0, ras = 0, stale = 0;
    function row(addr, role, p) {
      if (!addr) return null;
      var r = by[addr];
      if (!r) {
        r = by[addr] = { addr: addr, role: role, mac: '', state: '', life: '-', n: 0, first: p.no, idx: P.indexOf(p) };
        order.push(addr);
      }
      r.n++;
      return r;
    }
    P.forEach(function (p) {
      var m = p.m || {}, n = m.icmp6;
      if (!n || !n.type) return;
      if (n.type !== 133 && n.type !== 134 && n.type !== 135 && n.type !== 136) return;
      nd++;
      var r;
      if (n.type === 135) {
        /* the sender says which address it is looking for, and offers its own MAC */
        r = row(m.ipSrc, 'Host', p);
        if (r) {
          if (n.mac) r.mac = n.mac;
          r.state = 'resolving ' + (n.target || '?');
        }
      } else if (n.type === 136) {
        /* the advertisement is about the target address, and that is where the MAC belongs */
        r = row(n.target || m.ipSrc, (n.flags & 4) ? 'Router' : 'Host', p);
        if (r) {
          if (n.mac) r.mac = n.mac;
          r.state = (n.flags & 2) ? 'reachable' : 'stale';
          if (!(n.flags & 2)) stale++;
        }
      } else if (n.type === 134) {
        ras++;
        r = row(m.ipSrc, 'Router', p);
        if (r) {
          if (n.mac) r.mac = n.mac;
          r.state = 'advertising';
          if (n.router) r.life = n.router.lifetime + 's';
        }
      } else {
        r = row(m.ipSrc, 'Host', p);
        if (r) {
          if (n.mac) r.mac = n.mac;
          r.state = 'looking for a router';
        }
      }
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    var routers = rows.filter(function (r) { return r.role === 'Router'; });
    var withMac = rows.filter(function (r) { return !!r.mac; });
    return {
      rows: rows.map(function (r) {
        return { c: [r.addr, r.role, r.mac || '-', r.state || '-', r.life, r.n, '#' + r.first], idx: r.idx, no: r.first, tr: [1, 2] };
      }),
      sum: [['Neighbour discovery messages', nd], ['Addresses seen', rows.length], ['Routers', routers.length],
        ['Addresses with a MAC', withMac.length], ['Stale entries', stale], ['Router advertisements', ras]],
      emptyNote: 'No IPv6 neighbour discovery in this capture. It runs on ICMPv6 133-136 over the local link, so it only appears if the capture was taken on the same link as the devices.'
    };
  };

  window.TabSharkPack18 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['neigh', 'IPv6 neighbours, routers and stale entries', 'جيران IPv6 والموجّهات والمدخلات القديمة',
      ['Address', 'Role', 'MAC', 'State', 'Router lifetime', 'Messages', 'First'],
      'IPv6 does not use ARP. A host asks who owns an address with a neighbour solicitation and the owner answers with an advertisement that carries its MAC; routers announce themselves with router advertisements that also say how long they should be kept. This table is the neighbour table the capture implies: which address is on the link, which MAC it has, which of them are routers, and which entries have gone stale because the advertisement was unsolicited. An address with no MAC is one that was asked about but never answered.',
      'IPv6 لا يستخدم ARP. الجهاز يسأل من يملك العنوان عبر neighbour solicitation، والمالك يرد بـ advertisement يحمل عنوان MAC الخاص به، والراوترات تعلن عن نفسها بـ router advertisement تحدد أيضاً مدة الاحتفاظ بها. هذا الجدول هو جدول الجيران الذي يستنتجه الالتقاط: أي عنوان على الرابط، وأي MAC يخصه، وأيها راوترات، وأيها أصبح قديماً لأن الإعلان لم يكن مطلوباً. العنوان بلا MAC هو عنوان سُئل عنه ولم يُجب.',
      { 'Address': 'العنوان', 'Role': 'الدور', 'MAC': 'عنوان MAC', 'State': 'الحالة', 'Router lifetime': 'مدة الراوتر', 'Messages': 'الرسائل', 'First': 'الأول',
        'Host': 'جهاز', 'Router': 'راوتر', 'reachable': 'متاح', 'stale': 'قديم',
        'advertising': 'يعلن عن نفسه', 'looking for a router': 'يبحث عن راوتر', 'resolving': 'يسأل عن',
        'Neighbour discovery messages': 'رسائل اكتشاف الجيران', 'Addresses seen': 'عناوين ظهرت', 'Routers': 'الراوترات',
        'Addresses with a MAC': 'عناوين لها MAC', 'Stale entries': 'مدخلات قديمة', 'Router advertisements': 'إعلانات الراوتر',
        'No IPv6 neighbour discovery in this capture. It runs on ICMPv6 133-136 over the local link, so it only appears if the capture was taken on the same link as the devices.': 'لا يوجد اكتشاف جيران IPv6 في هذا الالتقاط. يعمل على ICMPv6 من 133 إلى 136 داخل الرابط المحلي، لذلك يظهر فقط إذا أُخذ الالتقاط على نفس الرابط الذي توجد عليه الأجهزة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p18' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
