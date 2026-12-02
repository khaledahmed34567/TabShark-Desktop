/* TabShark pack 42 (web + desktop): the DHCPv6 exchanges a capture contains, one line each.
   DHCPv6 is a conversation, not a packet: a client solicits, a server advertises, the client
   requests, the server replies, and the addresses and DNS servers arrive as options spread over
   those messages. Read one by one the pieces are scattered; the transaction id ties them
   together, so this table groups by it. */
(function () {
  'use strict';
  var T = {};

  var MSG = { 1: 'Solicit', 2: 'Advertise', 3: 'Request', 4: 'Confirm', 5: 'Renew', 6: 'Rebind', 7: 'Reply',
    8: 'Release', 9: 'Decline', 10: 'Reconfigure', 11: 'Information-request', 12: 'Relay-forward', 13: 'Relay-reply' };

  T.dhcp6 = function (P) {
    var order = [], byXid = {}, clients = {}, addrs = 0;
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.dhcp6) return;
      var d = m.dhcp6, key = d.xid || ('relay-' + p.no), r = byXid[key];
      if (!r) {
        r = byXid[key] = { xid: d.xid ? ('0x' + ('000000' + d.xid.toString(16)).slice(-6)) : '', client: '', server: '', msgs: 0, types: {}, addrs: [], dns: [], status: '', idx: P.indexOf(p), no: p.no };
        order.push(key);
      }
      r.msgs++;
      r.types[d.type] = (r.types[d.type] || 0) + 1;
      if (d.clientId && !r.client) { r.client = d.clientId; clients[d.clientId] = true; }
      if (d.serverId && !r.server) r.server = d.serverId;
      (d.addrs || []).forEach(function (a) { if (r.addrs.indexOf(a.addr) < 0) { r.addrs.push(a.addr); addrs++; } });
      (d.dns || []).forEach(function (a) { if (r.dns.indexOf(a) < 0) r.dns.push(a); });
      if (d.status && !r.status) r.status = d.status;
    });
    var rows = order.map(function (k) {
      var r = byXid[k];
      return { c: [r.xid, r.client, r.msgs, r.addrs.join(' '), r.dns.join(' '), r.status], idx: r.idx, no: r.no, tr: [0, 1, 3, 4] };
    });
    return {
      /* a transaction id, a DUID, addresses, a count and a short status token: no prose */
      rows: rows,
      sum: [['Transactions', rows.length], ['Clients', Object.keys(clients).length], ['Addresses offered', addrs]],
      emptyNote: 'No DHCPv6 in this capture. It runs over UDP 546 and 547 between a host and its DHCP server, so a capture taken after the host already has an address shows none: look for a Solicit and an Advertise at the start of a session.'
    };
  };

  T.dhcpv6 = T.dhcp6;
  window.TabSharkPack42 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dhcp6', 'DHCPv6 exchanges', 'تبادلات DHCPv6',
      ['Transaction', 'Client DUID', 'Messages', 'Addresses', 'DNS servers', 'Status'],
      'DHCPv6 is a conversation, not a packet: a client solicits, a server advertises, the client requests and the server replies, and the addresses and DNS servers arrive as options spread over those messages. Read one by one the pieces are scattered across frames; the transaction id ties them together. This table groups by transaction: the id, the client DUID, how many messages the exchange took, the addresses offered or assigned, the DNS servers, and the status code when the server refused something.',
      'DHCPv6 محادثة وليس حزمة واحدة: يطلب العميل، يعلن الخادم، ثم يطلب العميل ويجيب الخادم، وتصل العناوين وخوادم DNS كخيارات موزعة على تلك الرسائل. عند القراءة حزمةً حزمة تبدو الأجزاء متناثرة بين الحزم، ومعرّف التبادل يربطها. هذا الجدول يجمعها بالمعرّف: المعرّف، وDUID العميل، وعدد رسائل التبادل، والعناوين المعروضة أو المخصصة، وخوادم DNS، ورمز الحالة حين يرفض الخادم شيئًا.',
      { 'Transaction': 'التبادل', 'Client DUID': 'DUID العميل', 'Messages': 'الرسائل', 'Addresses': 'العناوين', 'DNS servers': 'خوادم DNS', 'Status': 'الحالة',
        'Transactions': 'التبادلات', 'Clients': 'العملاء', 'Addresses offered': 'العناوين المعروضة' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();
