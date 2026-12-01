/* TabShark pack 19 (web + desktop): DHCPv6 - who asked, what address came back, how long
   it lasts, and which DNS servers were handed out. */
(function () {
  'use strict';
  var T = {};

  function shortDuid(d) {
    /* the hardware type and address are what a person recognises; the DUID type is not */
    var m = /^DUID-\S+ (?:Ethernet|hw \d+) (\S+)/.exec(d || '');
    return m ? m[1] : (d || '');
  }

  /* DHCPv6 runs on UDP 546/547 and has no lease table in the packet: an address and its
     two lifetimes live inside the identity association of one message. One row per client,
     filled in as the exchange goes on, is what a person reads. */
  T.dhcp6 = function (P) {
    var by = {}, order = [], msgs = 0, servers = {}, refused = 0, withDns = {}, addrCount = 0;
    P.forEach(function (p) {
      var m = p.m || {}, d = m.dhcp6; if (!d) return;
      msgs++;
      if (d.serverId) servers[d.serverId] = 1;
      if (d.status && d.status !== 'Success') refused++;
      var client = d.clientId || ('transaction ' + (d.xid !== undefined ? '0x' + Number(d.xid).toString(16) : '?'));
      var r = by[client];
      if (!r) {
        r = by[client] = { client: client, addr: '', pref: '-', valid: '-', dns: '-', server: '', msgs: {}, status: '', n: 0, first: p.no, idx: P.indexOf(p) };
        order.push(client);
      }
      r.n++;
      r.msgs[d.name] = (r.msgs[d.name] || 0) + 1;
      if (d.serverId) r.server = shortDuid(d.serverId);
      if (d.status) r.status = d.status;
      if (d.addrs && d.addrs.length) {
        if (!r.addr) addrCount++;
        r.addr = d.addrs[0].addr;
        r.pref = d.addrs[0].preferred + 's';
        r.valid = d.addrs[0].valid + 's';
      }
      if (d.dns && d.dns.length) {
        r.dns = d.dns[0] + (d.dns.length > 1 ? ' +' + (d.dns.length - 1) : '');
        withDns[client] = 1;
      }
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    /* the question a person asks of a DHCPv6 exchange is whether the client got an address,
       and if not, why - not the list of messages it took to find out */
    function outcome(r) {
      if (r.addr) return 'answered (' + r.n + ')';
      if (r.status && r.status !== 'Success') return 'refused: ' + r.status;
      return 'waiting (' + Object.keys(r.msgs).join(', ') + ')';
    }
    return {
      rows: rows.map(function (r) {
        var life = r.pref === '-' ? '-' : r.pref + ' / ' + r.valid;
        return { c: [shortDuid(r.client), r.addr || '-', life, r.dns, outcome(r)], idx: r.idx, no: r.first, tr: [1] };
      }),
      sum: [['DHCPv6 messages', msgs], ['Clients', rows.length], ['Addresses handed out', addrCount],
        ['Servers', Object.keys(servers).length], ['Clients given DNS servers', Object.keys(withDns).length],
        ['Refused or failed', refused]],
      emptyNote: 'No DHCPv6 in this capture. It runs on UDP 546 and 547 over IPv6, so a capture that only saw IPv4 DHCP will not have it - the IPv4 leases view covers that case.'
    };
  };

  window.TabSharkPack19 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dhcp6', 'DHCPv6 addresses and lifetimes', 'عناوين DHCPv6 ومدد صلاحيتها',
      ['Client', 'Address', 'Preferred / valid', 'DNS servers', 'Outcome'],
      'DHCPv6 has no fixed lease block in the packet. A client asks with a solicit, a server answers with an advertise that carries the address inside an identity association, and both lifetimes travel with the address: preferred is how long the address stays preferred, valid is how long it may still be used. This table follows one client through the exchange and shows the address it ended up with, its lifetimes, the DNS servers it was given, and whether the exchange ended in an address, a refusal or no answer at all. A client with no address either has not been answered yet or was refused, and the summary counts the refusals.',
      'DHCPv6 لا يحمل كتلة إجارة ثابتة في الحزمة. الجهاز يسأل بـ solicit، والخادم يرد بـ advertise يحمل العنوان داخل identity association، ومدة الصلاحية تسافر مع العنوان: preferred هي مدة بقاء العنوان مفضلاً، وvalid هي المدة التي يجوز فيها استخدامه. هذا الجدول يتابع جهازاً واحداً خلال التبادل ويعرض العنوان الذي حصل عليه ومدتيه وخوادم DNS التي أُعطيت له، وهل انتهى التبادل بعنوان أو رفض أو بلا رد. الجهاز بلا عنوان إما لم يُجب بعد أو رُفض طلبه، والملخص يحصي حالات الرفض.',
      { 'Client': 'الجهاز', 'Address': 'العنوان', 'Preferred / valid': 'مفضّل / صالح', 'DNS servers': 'خوادم DNS', 'Outcome': 'النتيجة',
        'DHCPv6 messages': 'رسائل DHCPv6', 'Clients': 'الأجهزة', 'Addresses handed out': 'عناوين مُنحت',
        'Servers': 'الخوادم', 'Clients given DNS servers': 'أجهزة أُعطيت خوادم DNS', 'Refused or failed': 'مرفوضة أو فاشلة',
        'No DHCPv6 in this capture. It runs on UDP 546 and 547 over IPv6, so a capture that only saw IPv4 DHCP will not have it - the IPv4 leases view covers that case.': 'لا يوجد DHCPv6 في هذا الالتقاط. يعمل على UDP 546 و547 عبر IPv6، لذلك الالتقاط الذي رأى DHCPv4 فقط لن يحتويه، وعرض إجارات IPv4 يغطي هذه الحالة.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p19' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
