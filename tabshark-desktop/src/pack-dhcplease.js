/* TabShark pack 49 (web + desktop): the addresses DHCP handed out.
   When a machine has no address yet it asks over DHCP, and the answer that gives it one is a
   broadcast nobody reads in the packet list. This table follows each client by its hardware
   address and shows the address it was given, the server that gave it, the lease it was given and
   the DNS servers it was told to use: the whole answer on one line, which is what tells you
   whether a machine is on the wrong subnet or pointed at a resolver that is down. */
(function () {
  'use strict';
  var T = {};

  function mins(sec) {
    if (!sec) return '-';
    if (sec >= 86400) return Math.round(sec / 86400) + 'd';
    if (sec >= 3600) return Math.round(sec / 3600) + 'h';
    return Math.round(sec / 60) + 'm';
  }

  T.dhcplease = function (P) {
    var by = {}, order = [], msgs = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, h = m.dhcp;
      if (!h) return;
      msgs++;
      var key = h.chaddr || ('xid ' + h.xid);
      var r = by[key];
      if (!r) { r = by[key] = { mac: key, host: '', addr: '', srv: '', lease: 0, dns: '', n: 0, idx: i, no: p.no }; order.push(key); }
      r.n++;
      if (h.hostname) r.host = h.hostname;
      if (h.server) r.srv = h.server;
      if (h.lease) r.lease = h.lease;
      if (h.dns && h.dns.length) r.dns = h.dns.join(', ');
      if (h.yiaddr && h.yiaddr !== '0.0.0.0' && (h.type === 2 || h.type === 5)) { r.addr = h.yiaddr; r.idx = i; r.no = p.no; }
      else if (h.yiaddr && h.yiaddr !== '0.0.0.0' && !r.addr) r.addr = h.yiaddr;
    });
    var rows = order.map(function (k) { return by[k]; });
    rows.sort(function (a, b) { return b.n - a.n || (a.mac < b.mac ? -1 : 1); });
    var servers = {}, handed = 0;
    rows.forEach(function (r) { if (r.srv) servers[r.srv] = 1; if (r.addr) handed++; });
    return {
      sum: [['Clients seen', rows.length], ['DHCP messages', msgs], ['Clients with an address', handed],
        ['Servers', Object.keys(servers).length]],
      rows: rows.map(function (r) {
        return { c: [r.mac, r.host || '-', r.addr || '-', r.srv || '-', mins(r.lease), r.dns || '-'], idx: r.idx, no: r.no };
      }),
      emptyNote: 'No DHCP in this capture. Every machine already had an address, or the capture started after the lease was taken.'
    };
  };

  window.TabSharkPack49 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  KIT.define({
    id: 'dhcplease',
    n: 'Addresses handed out by DHCP',
    ar: 'العناوين التي يمنحها DHCP',
    cols: ['Client', 'Hostname', 'Address', 'Server', 'Lease', 'DNS servers'],
    desc: 'A machine with no address asks for one over DHCP, and the answer is a broadcast that is easy to scroll past. This table follows each client by its hardware address and shows the address it was given, the server that gave it, the lease length and the DNS servers it was told to use. That is the whole answer on one line, which is what shows whether a machine sits on the wrong subnet or was pointed at a resolver that is not answering.',
    descAr: 'الجهاز الذي لا يملك عنوانًا يطلبه عبر DHCP، والإجابة بثّ يسهل تمريره في القائمة. يتابع هذا الجدول كل عميل عبر عنوان العتاد، ويعرض العنوان الذي أُعطي له، والخادم الذي أعطاه، ومدة الإجازة، وخوادم DNS التي أُبلغ باستخدامها. الإجابة كاملة في سطر واحد، وهي ما يبين هل الجهاز على شبكة فرعية خاطئة أو أُشير إلى خادم لا يجيب.',
    tr: {
      'Client': 'العميل', 'Hostname': 'اسم الجهاز', 'Address': 'العنوان', 'Server': 'الخادم',
      'Lease': 'مدة الإجازة', 'DNS servers': 'خوادم DNS',
      'Clients seen': 'أجهزة ظهرت', 'DHCP messages': 'رسائل DHCP',
      'Clients with an address': 'أجهزة لها عنوان', 'Servers': 'الخوادم'
    },
    fn: T.dhcplease
  });
})();

/* Arabic for the empty-state line: it was added after the Arabic table and had no key, so an Arabic panel showed English. */
(function () { try { var TB = window.TabSharkToolbox; if (TB && TB.addAR) TB.addAR({"No DHCP in this capture. Every machine already had an address, or the capture started after the lease was taken.": "لا يوجد DHCP في هذا الالتقاط. كل جهاز كان يملك عنوانًا بالفعل، أو بدأ الالتقاط بعد أخذ الإجازة."}); } catch (e) { /* no toolbox */ } })();
