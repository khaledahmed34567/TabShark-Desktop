/* TabShark pack 12 (web): ports each host contacted, DNS servers per client, traffic per named site, TLS versions, top destinations. */
(function () {
  'use strict';
  function keys(o) { return Object.keys(o); }
  var T = {};
  function namesByIp(P) {
    var map = {};
    P.forEach(function (p) {
      var m = p.m || {}, ip = m.ipDst; if (!ip) return;
      if (m.sni) { map[ip] = map[ip] || {}; map[ip][m.sni] = 1; }
      if (m.host) { map[ip] = map[ip] || {}; map[ip][m.host] = 1; }
      if (m.dns && m.dns.qr) {
        var y = (m.dnsNames || [])[0], a = /([\d]{1,3}(?:\.[\d]{1,3}){3})\s*$/.exec(m.info || '');
        if (y && a) { map[a[1]] = map[a[1]] || {}; map[a[1]][y] = 1; }
      }
    });
    return map;
  }
  T.clientports = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, sp = m.sp || 0, dp = m.dp || 0; if (!sp || !dp) return;
      var client = sp > dp ? m.ipSrc : m.ipDst, server = sp > dp ? dp : sp, host = sp > dp ? m.ipDst : m.ipSrc;
      if (!client) return;
      var r = by[client]; if (!r) { r = by[client] = { ip: client, ports: {}, peers: {}, n: 0, idx: i, no: p.no }; order.push(client); }
      r.ports[server] = 1; if (host) r.peers[host] = 1; r.n++;
    });
    var rows = order.map(function (k) { return by[k]; }).map(function (r) { r.pc = keys(r.ports).length; return r; })
      .sort(function (a, b) { return b.pc - a.pc; });
    return { rows: rows.map(function (r) { return { c: [r.ip, r.pc, keys(r.peers).length, r.n], idx: r.idx, no: r.no, tr: [1, 2, 3] }; }),
      sum: [['Hosts', rows.length], ['Most ports from one host', rows.length ? rows[0].pc : 0]],
      emptyNote: 'No port traffic in this capture.' };
  };
  T.dnsservers = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns) return;
      var client = m.dns.qr ? m.ipDst : m.ipSrc, server = m.dns.qr ? m.ipSrc : m.ipDst;
      if (!client || !server) return;
      var k = client + '|' + server, r = by[k];
      if (!r) { r = by[k] = { c: client, s: server, n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.c, r.s, r.n], idx: r.idx, no: r.no, tr: [2] }; }),
      sum: [['Client and server pairs', rows.length], ['Resolvers', (function () { var s = {}; rows.forEach(function (r) { s[r.s] = 1; }); return keys(s).length; })()]],
      emptyNote: 'No DNS traffic in this capture.' };
  };
  T.sitetraffic = function (P) {
    var map = namesByIp(P), by = {}, order = [], total = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = m.ipDst; if (!ip || !map[ip]) return;
      var name = keys(map[ip])[0], b = p.origLen || 0, r = by[name];
      if (!r) { r = by[name] = { name: name, b: 0, n: 0, ips: {}, idx: i, no: p.no }; order.push(name); }
      r.b += b; r.n++; r.ips[ip] = 1; total += b;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.b - a.b; });
    return { rows: rows.map(function (r) { return { c: [r.name, keys(r.ips).length, r.n, r.b, total ? (r.b * 100 / total).toFixed(1) : '0.0'], idx: r.idx, no: r.no, tr: [2, 3, 4] }; }),
      sum: [['Named sites', rows.length], ['Bytes to named sites', total]],
      emptyNote: 'No named destinations in this capture.' };
  };
  T.tlsversions = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, pr = m.proto || ''; if (!/^TLS/.test(pr)) return;
      var r = by[pr]; if (!r) { r = by[pr] = { pr: pr, n: 0, hosts: {}, idx: i, no: p.no }; order.push(pr); }
      r.n++; if (m.ipDst) r.hosts[m.ipDst] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; });
    return { rows: rows.map(function (r) { return { c: [r.pr, r.n, keys(r.hosts).length], idx: r.idx, no: r.no, tr: [1, 2] }; }),
      sum: [['Versions seen', rows.length]],
      emptyNote: 'No TLS traffic in this capture.' };
  };
  T.topdest = function (P) {
    var map = namesByIp(P), by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, ip = m.ipDst; if (!ip) return;
      var r = by[ip]; if (!r) { r = by[ip] = { ip: ip, n: 0, b: 0, ports: {}, idx: i, no: p.no }; order.push(ip); }
      r.n++; r.b += p.origLen || 0; if (m.dp) r.ports[m.dp] = 1;
    });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 40);
    return { rows: rows.map(function (r) { var nm = map[r.ip] ? keys(map[r.ip])[0] : ''; return { c: [r.ip, nm || '-', keys(r.ports).length, r.n, r.b], idx: r.idx, no: r.no, tr: [2, 3, 4] }; }),
      sum: [['Destinations', order.length]],
      emptyNote: 'No destinations in this capture.' };
  };
  window.TabSharkPack12 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['clientports', 'Ports each host contacted', 'المنافذ التي تواصل معها كل جهاز', ['Host', 'Different ports', 'Servers', 'Packets'], 'How many different server ports each host talked to. A host touching many ports on many servers is worth a look.', 'كم منفذاً مختلفاً تواصل معه كل جهاز. الجهاز الذي يلمس منافذ كثيرة على خوادم كثيرة يستحق النظر.', { 'Host': 'الجهاز', 'Different ports': 'منافذ مختلفة', 'Servers': 'الخوادم', 'Packets': 'الحزم', 'Hosts': 'الأجهزة', 'Most ports from one host': 'أكثر منافذ من جهاز واحد', 'No port traffic in this capture.': 'لا توجد حركة منافذ في هذا الالتقاط.' }],
    ['dnsservers', 'DNS server per client', 'خادم DNS لكل عميل', ['Client', 'Resolver', 'Queries'], 'Which name server each device used, so you can see a device bypassing the local resolver.', 'أي خادم أسماء استخدمه كل جهاز، لترى جهازاً يتجاوز خادم الشبكة.', { 'Client': 'العميل', 'Resolver': 'الخادم', 'Queries': 'الاستعلامات', 'Client and server pairs': 'أزواج العميل والخادم', 'Resolvers': 'الخوادم', 'No DNS traffic in this capture.': 'لا توجد حركة DNS في هذا الالتقاط.' }],
    ['sitetraffic', 'Traffic per named site', 'الحركة لكل موقع باسمه', ['Site', 'Addresses', 'Packets', 'Bytes', 'Share %'], 'Bytes sent to each named destination, so the busiest site is a name and not just an address.', 'البايتات المرسلة لكل وجهة باسمها، ليظهر أكثر موقع استخداماً باسمه لا بعنوانه فقط.', { 'Site': 'الموقع', 'Addresses': 'العناوين', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Share %': 'النسبة %', 'Named sites': 'مواقع بأسماء', 'Bytes to named sites': 'بايتات لمواقع بأسماء', 'No named destinations in this capture.': 'لا توجد وجهات بأسماء في هذا الالتقاط.' }],
    ['tlsversions', 'TLS versions seen', 'إصدارات TLS الظاهرة', ['Version', 'Packets', 'Hosts'], 'Which TLS versions the capture used. An old version still in use is a security point.', 'أي إصدارات TLS استُخدمت. استمرار إصدار قديم نقطة أمنية.', { 'Version': 'الإصدار', 'Packets': 'الحزم', 'Hosts': 'الأجهزة', 'Versions seen': 'إصدارات ظاهرة', 'No TLS traffic in this capture.': 'لا توجد حركة TLS في هذا الالتقاط.' }],
    ['topdest', 'Top destinations', 'أكثر الوجهات', ['Address', 'Name', 'Ports', 'Packets', 'Bytes'], 'Where the most packets went, with the name when one was seen.', 'إلى أين ذهبت أكثر الحزم، مع الاسم إن ظهر.', { 'Address': 'العنوان', 'Name': 'الاسم', 'Ports': 'المنافذ', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Destinations': 'الوجهات', 'No destinations in this capture.': 'لا توجد وجهات في هذا الالتقاط.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p12' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
