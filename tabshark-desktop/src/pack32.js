/* TabShark pack 32 (web + desktop): DHCP leases, who asked for what and who answered. */
(function () {
  'use strict';
  var T = {};

  /* DHCP is how a device gets an address, a gateway and a name server, and it does all of it in
     the clear with no authentication. One row per client hardware address shows what the client
     was offered, by which server, for how long, and what it asked for. A client that never got an
     offer, or a second server answering for the same network, is visible at a glance. */
  T.dhcp = function (P) {
    var rows = {}, order = [], requests = 0, replies = 0, servers = {}, clients = {};
    P.forEach(function (p) {
      var m = p.m || {}, h = m.dhcp;
      if (!h || !h.chaddr) return;
      if (h.op === 1) requests++; else if (h.op === 2) replies++;
      clients[h.chaddr] = 1;
      if (h.server) servers[h.server] = 1;
      var r = rows[h.chaddr];
      if (!r) { r = rows[h.chaddr] = { c: [h.chaddr, '', '', '', ''], idx: P.indexOf(p), no: p.no }; order.push(h.chaddr); }
      if (h.hostname) r.c[1] = h.hostname;
      if (h.yiaddr && h.yiaddr !== '0.0.0.0') r.c[2] = h.yiaddr;
      else if (h.requested && !r.c[2]) r.c[2] = h.requested;
      if (h.server) r.c[3] = h.server;
      if (h.lease) r.c[4] = Math.round(h.lease / 60);
    });
    return {
      /* hardware addresses, names and numbers only: the same table reads correctly in Arabic */
      rows: order.map(function (k) { var r = rows[k]; return { c: r.c, idx: r.idx, no: r.no, tr: [0, 1, 2, 3] }; }),
      sum: [['Requests', requests], ['Replies', replies], ['Clients', Object.keys(clients).length], ['Servers', Object.keys(servers).length]],
      emptyNote: 'No DHCP in this capture. DHCP is how a device asks for an address when it joins a network, so a capture taken after the device was already configured will not contain any.'
    };
  };

  window.TabSharkPack32 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dhcp', 'DHCP requests and replies per client', 'طلبات وردود DHCP لكل عميل',
      ['Client', 'Host name', 'Address', 'Server', 'Lease min'],
      'DHCP hands a device its address, its gateway and its name servers, and it does all of it in the clear with nothing proving who answered. This table lists every client that spoke DHCP, the host name it gave, the address it was offered or asked for, which server answered and how long the lease lasts. A client with no address never completed the exchange, and two different servers answering for one network is worth a look.',
      'DHCP يعطي الجهاز عنوانه وبوابته وخوادم الأسماء، وكل ذلك غير مشفر ولا يثبت من أجاب. هذا الجدول يسرد كل عميل تحدث DHCP والاسم الذي قدّمه والعنوان الذي عُرض عليه أو طلبه والخادم الذي أجاب ومدة الإجارة. العميل بلا عنوان لم يكمل التبادل، وخادمان مختلفان يجيبان عن شبكة واحدة أمر يستحق النظر.',
      { 'Client': 'العميل', 'Host name': 'اسم الجهاز', 'Address': 'العنوان', 'Server': 'الخادم', 'Lease min': 'الإجارة (دقيقة)',
        'Requests': 'الطلبات', 'Replies': 'الردود', 'Clients': 'العملاء', 'Servers': 'الخوادم',
        'No DHCP in this capture. DHCP is how a device asks for an address when it joins a network, so a capture taken after the device was already configured will not contain any.': 'لا يوجد DHCP في هذا الالتقاط. DHCP هو كيف يطلب الجهاز عنوانًا عند انضمامه للشبكة، لذلك الالتقاط المأخوذ بعد إعداد الجهاز لا يحتوي عليه.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p32' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
