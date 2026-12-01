/* TabShark pack 37 (web + desktop): the IPv6 routers a capture shows, and what they offer.
   A Router Advertisement is the message that configures a host: which prefixes it may use, how
   long they last, the MTU for the link, and the DNS servers to ask. Read one by one they are
   scattered over the capture; this table puts each router's offer on one line. */
(function () {
  'use strict';
  var T = {};
  /* A lifetime is a number and a unit, and a reader reads the unit. ms stays as ms: it is an SI
     symbol like MTU. The column header names the unit, and the cell repeats it in Arabic so a
     row read on its own still says what the number means. */
  function isAr() {
    try {
      var de = document.documentElement;
      if (de.classList.contains('ar') || de.getAttribute('lang') === 'ar') return true;
      return localStorage.getItem('tabshark.lang') === 'ar';
    } catch (e) { return false; }
  }
  function secs(n) { return isAr() && typeof n === 'number' && n > 0 ? n + ' ثانية' : n; }

  T.routers = function (P) {
    var rows = [], order = [], byKey = {}, routers = {}, prefixes = 0, withDns = {}, withMtu = {}, hops = {};
    P.forEach(function (p) {
      var m = p.m || {};
      if (!m.icmp6 || m.icmp6.type !== 134 || !m.icmp6.router) return;
      var r = m.icmp6.router, from = m.ipSrc || '?';
      routers[from] = true;
      hops[r.hop] = true;
      if (r.mtu) withMtu[from] = r.mtu;
      if (r.dns && r.dns.length) withDns[from] = r.dns.map(function (x) { return x.addr; }).join(' ');
      var dns = r.dns && r.dns.length ? r.dns[0].addr : '';
      if (!r.prefixes || !r.prefixes.length) {
        var k0 = from + '|' + '|' + '|';
        if (!byKey[k0]) { byKey[k0] = { c: [from, '', '', '', r.mtu || '', dns], idx: P.indexOf(p), no: p.no }; order.push(k0); }
        return;
      }
      r.prefixes.forEach(function (x) {
        prefixes++;
        var key = from + '|' + x.prefix + '/' + x.plen;
        if (byKey[key]) return;
        byKey[key] = { c: [from, x.prefix + '/' + x.plen, secs(x.valid), secs(x.pref), r.mtu || '', dns], idx: P.indexOf(p), no: p.no };
        order.push(key);
      });
    });
    order.forEach(function (k) { rows.push(byKey[k]); });
    return {
      /* addresses, prefixes and numbers only: the same table reads correctly in Arabic */
      rows: rows.map(function (r) { return { c: r.c, idx: r.idx, no: r.no, tr: [0, 1] }; }),
      sum: [['Routers', Object.keys(routers).length], ['Prefixes offered', prefixes],
        ['Routers offering a DNS server', Object.keys(withDns).length], ['Hop limits seen', Object.keys(hops).join(', ') || '']],
      emptyNote: 'No Router Advertisements in this capture. They are sent by a router to the whole link, so a capture taken on a switched network often has none: look for ICMPv6 type 134 from the router\'s own address to ff02::1.'
    };
  };

  T.ra = T.routers;
  window.TabSharkPack37 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ra', 'IPv6 routers and prefixes', 'موجّهات IPv6 وبادئاتها',
      ['Router', 'Prefix', 'Valid lifetime', 'Preferred lifetime', 'MTU', 'DNS server'],
      'A Router Advertisement is the message that configures an IPv6 host: the prefixes it may form an address from, how long each one stays valid and preferred, the MTU for the link, and the DNS servers to ask. One advertisement can offer several prefixes and can withdraw one by setting its lifetime to zero, so the lifetime columns matter as much as the prefix itself. This table lists every router the capture shows, the prefixes it offered and the values it set beside them.',
      'رسالة إعلان الموجّه هي التي تُهيّئ مضيف IPv6: البادئات التي يجوز له تكوين عنوان منها، وكم تبقى كل بادئة صالحة ومفضّلة، وحجم MTU للوصلة، وخوادم DNS التي يسألها. الإعلان الواحد قد يعرض عدة بادئات، وقد يسحب بادئة بجعل مدتها صفرًا، ولهذا لا تقل أعمدة المدد أهمية عن البادئة نفسها. هذا الجدول يسرد كل موجّه ظهر في الالتقاط، والبادئات التي عرضها، والقيم التي ضبطها بجانبها.',
      { 'Router': 'الموجّه', 'Prefix': 'البادئة', 'Valid lifetime': 'مدة الصلاحية', 'Preferred lifetime': 'المدة المفضّلة', 'DNS server': 'خادم DNS',
        'Routers': 'الموجّهات', 'Prefixes offered': 'البادئات المعروضة', 'Routers offering a DNS server': 'موجّهات تعرض خادم DNS', 'Hop limits seen': 'حدود القفزات الظاهرة' }]];
  D.forEach(function (d) {
    KIT.define({ id: d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] });
  });
})();
