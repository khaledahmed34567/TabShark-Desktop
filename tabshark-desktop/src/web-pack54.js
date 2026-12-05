/* TabShark pack 54 (web + desktop): reverse lookups, one device touching many UDP ports, the
   first thing each device did, TLS away from 443, and self-assigned addresses. */
(function () {
  'use strict';
  var T = {};
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* A reverse lookup asks "who lives at this address?" Devices do it for logs and names;
     people do it when something unfamiliar shows up. These are the addresses being asked about. */
  T.ptrlook = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.dns.qr) return;
      (m.dnsNames || []).forEach(function (nm) {
        if (!/\.(in-addr|ip6)\.arpa$/i.test(nm)) return;
        var r = st[nm];
        if (!r) { r = st[nm] = { n: nm, q: 0, askers: {}, idx: i, no: p.no }; order.push(nm); }
        r.q++; if (m.ipSrc) r.askers[m.ipSrc] = 1; nAll++;
      });
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.q - a.q; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.q, Object.keys(r.askers).length], idx: r.idx, no: r.no };
      }),
      sum: [['Reverse lookups', nAll], ['Addresses asked about', rows.length]],
      emptyNote: 'No reverse lookups in this capture. Nobody asked who lives at an address.'
    };
  };

  /* A device that touches many different UDP ports on one target is usually scanning or
     searching for a service. Legitimate traffic sticks to a handful. */
  T.udpwalk = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp;
      if (tc || !m.ipSrc || !m.ipDst || !m.dp) return;
      if (m.dp === 53 || m.dp === 5353 || m.dp === 5355 || m.dp === 1900 || m.dp === 123 || m.dp === 67 || m.dp === 68) return;
      var k = m.ipSrc + '>' + m.ipDst;
      var r = st[k];
      if (!r) { r = st[k] = { k: k, src: m.ipSrc, dst: m.ipDst, ports: {}, n: 0, idx: i, no: p.no }; order.push(k); }
      r.ports[m.dp] = 1; r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return Object.keys(r.ports).length >= 5; });
    rows.sort(function (a, b) { return Object.keys(b.ports).length - Object.keys(a.ports).length; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.src, r.dst, Object.keys(r.ports).length, r.n], idx: r.idx, no: r.no };
      }),
      sum: [['Pairs touching many UDP ports', rows.length]],
      emptyNote: 'No device here touches an unusual spread of UDP ports. Traffic sticks to known services.'
    };
  };

  /* The first packet a device sends says a lot: a DHCP request, a name lookup, a straight shot
     outside. This is what each device did first in this capture. */
  T.firstflow = function (P) {
    var seen = {}, rows = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, src = m.ipSrc || m.ethSrc;
      if (!src || seen[src]) return;
      seen[src] = 1;
      var what = m.proto || '?';
      var to = m.ipDst ? m.ipDst + (m.dp ? ':' + m.dp : '') : (m.ethDst || '?');
      rows.push({ c: [src, what, to, '#' + p.no], idx: i, no: p.no });
    });
    rows.sort(function (a, b) { return a.no - b.no; });
    return {
      rows: rows.slice(0, 25),
      sum: [['Devices seen', rows.length]],
      emptyNote: 'No senders in this capture at all.'
    };
  };

  /* TLS belongs anywhere, but 443 is its home. Encrypted sessions on other ports are often
     mail, VPNs, or things hiding in plain sight. */
  T.tlsport = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.sni) return;
      var port = m.dp === 443 ? 0 : m.dp;
      if (!port) return;
      var k = (m.ipDst || '?') + ':' + port;
      var r = st[k];
      if (!r) { r = st[k] = { k: k, sni: m.sni, n: 0, idx: i, no: p.no }; order.push(k); }
      r.n++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.sni, r.n], idx: r.idx, no: r.no };
      }),
      sum: [['TLS sessions off 443', nAll], ['Servers', rows.length]],
      emptyNote: 'Every TLS session here is on port 443. Nothing encrypted hiding on odd ports.'
    };
  };

  /* A device with a 169.254 address gave itself an address because nothing answered. That
     usually means a DHCP problem, an unplugged cable, or an isolated device. */
  T.apipa = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!/^169\.254\./.test(m.ipSrc || '')) return;
      var r = st[m.ipSrc];
      if (!r) { r = st[m.ipSrc] = { ip: m.ipSrc, n: 0, protos: {}, idx: i, no: p.no }; order.push(m.ipSrc); }
      r.n++; r.protos[m.proto || '?'] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.ip, r.n, Object.keys(r.protos).join(' ')], idx: r.idx, no: r.no };
      }),
      sum: [['Self-assigned addresses', rows.length], ['Their packets', nAll]],
      emptyNote: 'No self-assigned 169.254 addresses here. Every device got a real one.'
    };
  };

  window.TabSharkPack54 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ptrlook', 'Reverse lookups', 'استعلامات عكسية',
      ['Address asked about', 'Lookups', 'Asking devices'],
      'A reverse lookup asks "who lives at this address?" Devices do it for logs and names; people do it when something unfamiliar shows up. These are the addresses being asked about.',
      'الاستعلام العكسي يسأل "مَن يسكن هذا العنوان؟" الأجهزة تفعله للسجلات والأسماء، والناس حين يظهر شيء غير مألوف. هذه هي العناوين التي يُسأل عنها.',
      { 'Address asked about': 'عنوان يُسأل عنه', 'Lookups': 'الاستعلامات', 'Asking devices': 'أجهزة تسأل',
        'Reverse lookups': 'استعلامات عكسية', 'Addresses asked about': 'عناوين يُسأل عنها',
        'No reverse lookups in this capture. Nobody asked who lives at an address.': 'لا استعلامات عكسية في هذا الالتقاط. لا أحد سأل مَن يسكن عنواناً.' }],
    ['udpwalk', 'One device touching many UDP ports', 'جهاز يلمس منافذ UDP كثيرة',
      ['Device', 'Target', 'UDP ports', 'Packets'],
      'A device that touches many different UDP ports on one target is usually scanning or searching for a service. Legitimate traffic sticks to a handful.',
      'الجهاز الذي يلمس منافذ UDP كثيرة مختلفة على هدف واحد غالباً يفحص أو يبحث عن خدمة. الحركة الطبيعية تلتزم بحفنة من المنافذ.',
      { 'Device': 'الجهاز', 'Target': 'الهدف', 'UDP ports': 'منافذ UDP', 'Packets': 'الحزم',
        'Pairs touching many UDP ports': 'أزواج تلمس منافذ UDP كثيرة',
        'No device here touches an unusual spread of UDP ports. Traffic sticks to known services.': 'لا جهاز هنا يلمس انتشاراً غير معتاد من منافذ UDP. الحركة تلتزم بالخدمات المعروفة.' }],
    ['firstflow', 'The first thing each device did', 'أول ما فعله كل جهاز',
      ['Device', 'Protocol', 'Spoke to', 'At packet'],
      'The first packet a device sends says a lot: a DHCP request, a name lookup, a straight shot outside. This is what each device did first in this capture.',
      'أول حزمة يرسلها جهاز تقول الكثير: طلب DHCP، أو استعلام اسم، أو انطلاقة مباشرة إلى الخارج. هذا ما فعله كل جهاز أولاً في هذا الالتقاط.',
      { 'Device': 'الجهاز', 'Protocol': 'البروتوكول', 'Spoke to': 'تكلم مع', 'At packet': 'عند حزمة',
        'Devices seen': 'أجهزة ظهرت',
        'No senders in this capture at all.': 'لا مرسلين في هذا الالتقاط إطلاقاً.' }],
    ['tlsport', 'TLS away from 443', 'TLS بعيداً عن 443',
      ['Server', 'Name asked for', 'Packets'],
      'TLS belongs anywhere, but 443 is its home. Encrypted sessions on other ports are often mail, VPNs, or things hiding in plain sight.',
      'TLS يصلح في أي مكان، لكن 443 هو بيته. الجلسات المشفرة على منافذ أخرى غالباً بريد أو VPN أو أشياء تختبئ على مرأى.',
      { 'Server': 'الخادم', 'Name asked for': 'الاسم المطلوب', 'Packets': 'الحزم',
        'TLS sessions off 443': 'جلسات TLS خارج 443', 'Servers': 'الخوادم',
        'Every TLS session here is on port 443. Nothing encrypted hiding on odd ports.': 'كل جلسات TLS هنا على المنفذ 443. لا شيء مشفر يختبئ على منافذ غريبة.' }],
    ['apipa', 'Self-assigned addresses', 'عناوين ذاتية التعيين',
      ['Address', 'Packets', 'Protocols'],
      'A device with a 169.254 address gave itself an address because nothing answered. That usually means a DHCP problem, an unplugged cable, or an isolated device.',
      'الجهاز صاحب عنوان 169.254 عيّن عنوانه بنفسه لأن لا أحد أجاب. يعني ذلك غالباً مشكلة DHCP أو كابلًا مفصولًا أو جهازًا معزولًا.',
      { 'Address': 'العنوان', 'Packets': 'الحزم', 'Protocols': 'البروتوكولات',
        'Self-assigned addresses': 'عناوين ذاتية التعيين', 'Their packets': 'حزمها',
        'No self-assigned 169.254 addresses here. Every device got a real one.': 'لا عناوين 169.254 ذاتية هنا. كل جهاز حصل على عنوان حقيقي.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p54' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
