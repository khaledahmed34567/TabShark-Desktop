/* TabShark pack 96 (web + desktop): five Toolbox tools for DNS, TLS and IPv6.
   1. IPv6 address types per device: link-local, unique local, global, and how the interface ID was built.
   2. DNS answer TTLs: the shortest and longest cache time each name was answered with.
   3. DNS CNAME chains: how many aliases stand between the name asked and the address.
   4. DNSSEC in use: which resolvers are asked for signatures, answer with them, or mark answers validated.
   5. TLS handshake time: the time from the Client Hello to the Server Hello and to the first data.
   Everything is read from the packets already decoded on this device. Nothing leaves it. */
(function () {
  'use strict';
  var T = {};
  function ipFilter(a) { return (a && a.indexOf(':') >= 0 ? 'ipv6.addr == ' : 'ip.addr == ') + a; }
  function rel(p) { var v = p.rel_t != null ? p.rel_t : 0; return Number(v) || 0; }
  function ms(v) { return v < 1 ? (v * 1000).toFixed(1) + ' ms' : v.toFixed(3) + ' s'; }
  function tree(p) { try { var TS = window.TabShark; return TS && TS.dissect ? TS.dissect(p, true) : null; } catch (e) { return null; } }
  function walk(n, fn) { if (!n) return; fn(n); (n.children || []).forEach(function (c) { walk(c, fn); }); }
  function kid(n, re) { var k = n && n.children || []; for (var i = 0; i < k.length; i++) if (re.test(k[i].label)) return k[i]; return null; }
  function dnsNode(t) { return t && t.root ? kid(t.root, /^Domain Name System/) : null; }

  /* ---------- 1. IPv6 address types ---------- */
  function v6bytes(s) {
    if (!s || s.indexOf(':') < 0) return null;
    s = s.split('%')[0];
    var parts = s.split('::'); if (parts.length > 2) return null;
    var head = parts[0] ? parts[0].split(':') : [], tail = parts.length > 1 && parts[1] ? parts[1].split(':') : [];
    var all;
    if (parts.length === 1) all = head;
    else { var fill = 8 - head.length - tail.length; if (fill < 0) return null; all = head.concat(new Array(fill + 1).join('0,').split(',').slice(0, fill), tail); }
    if (all.length !== 8) return null;
    var out = [];
    for (var i = 0; i < 8; i++) { var v = parseInt(all[i] || '0', 16); if (isNaN(v)) return null; out.push(v >> 8, v & 255); }
    return out;
  }
  function v6kind(b) {
    var zeros = b.every(function (x) { return x === 0; });
    if (zeros) return 'Unspecified (::)';
    if (b.slice(0, 15).every(function (x) { return x === 0; }) && b[15] === 1) return 'Loopback';
    if (b[0] === 0xff) return 'Multicast';
    if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return 'Link-local';
    if ((b[0] & 0xfe) === 0xfc) return 'Unique local';
    if ((b[0] & 0xe0) === 0x20) return 'Global';
    return 'Other';
  }
  function hx(n) { return (n < 16 ? '0' : '') + n.toString(16); }
  function v6iid(b, eth) {
    if (b[11] === 0xff && b[12] === 0xfe) {
      var mac = [b[8] ^ 2, b[9], b[10], b[13], b[14], b[15]].map(hx).join(':');
      if (eth && mac === String(eth).toLowerCase()) return ['Built from the device MAC (EUI-64)', mac];
      return ['EUI-64 pattern, MAC differs from the sender', mac];
    }
    if (b.slice(8, 14).every(function (x) { return x === 0; })) return ['Low number (set by hand or by DHCPv6)', ''];
    return ['Random-looking (privacy or opaque)', ''];
  }
  T.v6types = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, a = m.ipSrc; if (!a || a.indexOf(':') < 0) return;
      var r = by[a];
      if (!r) {
        var b = v6bytes(a); if (!b) return;
        var k = v6kind(b), id = k === 'Multicast' || k.indexOf('Unspecified') === 0 ? ['-', ''] : v6iid(b, m.ethSrc);
        r = by[a] = { a: a, kind: k, how: id[0], mac: id[1] || '-', eth: m.ethSrc || '-', n: 0, idx: i, no: p.no };
        order.push(a);
      }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; });
    var ord = { 'Global': 0, 'Unique local': 1, 'Link-local': 2 };
    rows.sort(function (x, y) { return (ord[x.kind] != null ? ord[x.kind] : 3) - (ord[y.kind] != null ? ord[y.kind] : 3) || y.n - x.n; });
    var own = rows.filter(function (r) { return r.how.indexOf('Built from') === 0; }).length;
    var gl = rows.filter(function (r) { return r.kind === 'Global'; }).length;
    return {
      sum: [['IPv6 sender addresses', rows.length], ['Global addresses', gl], ['Built from the device MAC', own]],
      rows: rows.map(function (r) { return { c: [r.a, r.kind, r.how, r.eth, r.n], idx: r.idx, no: r.no, f: ipFilter(r.a) }; }),
      emptyNote: 'No IPv6 packet was found in this capture.'
    };
  };

  /* ---------- 2. DNS answer TTLs ---------- */
  function ttlOf(rr) { var k = kid(rr, /^Time to live$/); var m = k && /(\d+)/.exec(String(k.value)); return m ? +m[1] : null; }
  function typeOf(rr) { var k = kid(rr, /^Type$/); var m = k && /^([A-Za-z0-9]+)/.exec(String(k.value)); return m ? m[1] : ''; }
  function nameOf(rr) { var k = kid(rr, /^Name$/); return k ? String(k.value) : ''; }
  function rrs(dns, sec) { var s = kid(dns, new RegExp('^' + sec + '$')); return s ? s.children : []; }
  function ttlNote(min, max) {
    if (min === 0) return 'TTL 0: not cached at all';
    if (min < 60) return 'Under 60 s: re-asked very often';
    if (max >= 86400) return 'A day or more: slow to change';
    return '';
  }
  T.dnsttl = function (P) {
    var by = {}, order = [], replies = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || m.dns.qr !== 1) return;
      var dns = dnsNode(tree(p)); if (!dns) return;
      var got = false;
      rrs(dns, 'Answers').forEach(function (rr) {
        var ty = typeOf(rr), t = ttlOf(rr); if (t === null || !ty || ty === 'OPT') return;
        var key = nameOf(rr) + '|' + ty, r = by[key];
        if (!r) { r = by[key] = { name: nameOf(rr), ty: ty, min: t, max: t, n: 0, idx: i, no: p.no }; order.push(key); }
        if (t < r.min) r.min = t; if (t > r.max) r.max = t; r.n++; got = true;
      });
      if (got) replies++;
    });
    var rows = order.map(function (k) { return by[k]; });
    rows.forEach(function (r) { r.note = ttlNote(r.min, r.max); });
    rows.sort(function (a, b) { return (b.note ? 1 : 0) - (a.note ? 1 : 0) || a.min - b.min || b.n - a.n; });
    var short = rows.filter(function (r) { return r.min < 60; }).length;
    return {
      sum: [['DNS replies with answers', replies], ['Names and types answered', rows.length], ['Under 60 seconds', short]],
      rows: rows.map(function (r) { return { c: [r.name, r.ty, r.min, r.max, r.n, r.note || '-'], idx: r.idx, no: r.no, f: 'dns.qry.name == "' + r.name + '"' }; }),
      emptyNote: 'No DNS reply with an answer record was found.'
    };
  };

  /* ---------- 3. CNAME chains ---------- */
  function rrData(rr, label) { var k = kid(rr, new RegExp('^' + label + '$')); return k ? String(k.value) : ''; }
  T.cname = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns || m.dns.qr !== 1) return;
      var dns = dnsNode(tree(p)); if (!dns) return;
      var q = kid(dns, /^Queries$/), qn = q && q.children[0] ? nameOf(q.children[0]) : '';
      var next = {}, cn = 0, last = '';
      rrs(dns, 'Answers').forEach(function (rr) {
        if (typeOf(rr) === 'CNAME') { next[nameOf(rr).toLowerCase()] = rrData(rr, 'CNAME'); cn++; }
      });
      if (!cn || !qn) return;
      var chain = [qn], cur = qn.toLowerCase(), seen = {}, loop = false;
      while (next[cur] != null) {
        if (seen[cur]) { loop = true; break; } seen[cur] = 1;
        chain.push(next[cur]); cur = next[cur].toLowerCase();
        if (chain.length > 32) break;
      }
      last = chain[chain.length - 1];
      var addr = 0;
      rrs(dns, 'Answers').forEach(function (rr) { var ty = typeOf(rr); if ((ty === 'A' || ty === 'AAAA') && nameOf(rr).toLowerCase() === cur) addr++; });
      var key = qn + '>' + last, r = by[key];
      if (!r) { r = by[key] = { q: qn, hops: chain.length - 1, end: last, addr: addr, loop: loop, n: 0, idx: i, no: p.no }; order.push(key); }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; });
    rows.forEach(function (r) { r.note = r.loop ? 'Loop: an alias points back to itself' : r.addr === 0 ? 'Chain ends without an address' : r.hops >= 4 ? 'Long chain: each hop is another lookup' : ''; });
    rows.sort(function (a, b) { return (b.note ? 1 : 0) - (a.note ? 1 : 0) || b.hops - a.hops || b.n - a.n; });
    var longest = rows.reduce(function (m, r) { return Math.max(m, r.hops); }, 0);
    return {
      sum: [['Names answered through aliases', rows.length], ['Longest chain', longest], ['Chains with a problem', rows.filter(function (r) { return r.note && r.note.indexOf('Long') !== 0; }).length]],
      rows: rows.map(function (r) { return { c: [r.q, r.hops, r.end, r.addr, r.n, r.note || '-'], idx: r.idx, no: r.no, f: 'dns.qry.name == "' + r.q + '"' }; }),
      emptyNote: 'No DNS reply in this capture answered through a CNAME alias.'
    };
  };

  /* ---------- 4. DNSSEC in use ---------- */
  var SIGNED = /^(RRSIG|DNSKEY|DS|NSEC|NSEC3|NSEC3PARAM)$/;
  T.dnssec = function (P) {
    var by = {}, order = [];
    function row(ip, i, no) { var r = by[ip]; if (!r) { r = by[ip] = { ip: ip, q: 0, qdo: 0, rep: 0, ad: 0, sig: 0, idx: i, no: no }; order.push(ip); } return r; }
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!m.dns) return;
      if (m.dns.qr === 0) {
        var r0 = row(m.ipDst, i, p.no); r0.q++; if (!m.edns) tree(p); if (m.edns && m.edns.do) r0.qdo++;
        return;
      }
      var r = row(m.ipSrc, i, p.no); r.rep++;
      var dns = dnsNode(tree(p)); if (!dns) return;
      var fl = kid(dns, /^Flags:/), ad = false;
      if (fl) walk(fl, function (n) { if (/Answer authenticated: Authenticated/.test(n.label)) ad = true; });
      if (ad) r.ad++;
      var signed = false;
      ['Answers', 'Authoritative nameservers', 'Additional records'].forEach(function (s) { rrs(dns, s).forEach(function (rr) { if (SIGNED.test(typeOf(rr))) signed = true; }); });
      if (signed) r.sig++;
    });
    var rows = order.map(function (k) { return by[k]; }).filter(function (r) { return r.q || r.rep; });
    rows.sort(function (a, b) { return (b.qdo + b.ad + b.sig) - (a.qdo + a.ad + a.sig) || (b.q + b.rep) - (a.q + a.rep); });
    var any = rows.filter(function (r) { return r.qdo || r.ad || r.sig; }).length;
    return {
      sum: [['DNS servers seen', rows.length], ['Servers where DNSSEC shows', any], ['Replies marked validated (AD)', rows.reduce(function (s, r) { return s + r.ad; }, 0)]],
      rows: rows.map(function (r) { return { c: [r.ip, r.q, r.qdo, r.rep, r.ad, r.sig], idx: r.idx, no: r.no, f: ipFilter(r.ip) + ' && dns' }; }),
      emptyNote: 'No DNS traffic was found in this capture.'
    };
  };

  /* ---------- 5. TLS handshake time ---------- */
  T.tlstime = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}; if (!/^TLS|^SSL/.test(m.proto || '') || !m.tcp || !m.ipSrc) return;
      var info = m.info || '';
      var isCH = /Client Hello/.test(info), isSH = /Server Hello/.test(info), isAD = /Application Data/.test(info);
      if (!isCH && !isSH && !isAD) return;
      var ck = isCH ? m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp : m.ipDst + ':' + m.dp + '>' + m.ipSrc + ':' + m.sp;
      var r = by[ck];
      if (isCH) {
        if (!r) { r = by[ck] = { c: m.ipSrc, s: m.ipDst, port: m.dp, sni: m.sni || '', t0: rel(p), sh: null, ad: null, ver: '', idx: i, no: p.no }; order.push(ck); }
        else if (r.t0 === null) r.t0 = rel(p);
        if (m.sni && !r.sni) r.sni = m.sni;
      } else if (r && r.t0 !== null) {
        if (isSH && r.sh === null) { r.sh = rel(p) - r.t0; r.ver = m.proto || ''; }
        if (isAD && !isSH && r.ad === null && r.sh !== null) r.ad = rel(p) - r.t0;
      }
    });
    var rows = order.map(function (k) { return by[k]; });
    rows.forEach(function (r) { r.note = r.sh === null ? 'No Server Hello seen' : r.sh > 0.5 ? 'Slow: over half a second to the Server Hello' : ''; });
    rows.sort(function (a, b) { return (b.note ? 1 : 0) - (a.note ? 1 : 0) || (b.sh || 0) - (a.sh || 0); });
    var done = rows.filter(function (r) { return r.sh !== null; });
    var worst = done.reduce(function (m, r) { return Math.max(m, r.sh); }, 0);
    return {
      sum: [['Handshakes started', rows.length], ['Server Hello seen', done.length], ['Slowest Server Hello', done.length ? ms(worst) : '-']],
      rows: rows.map(function (r) { return { c: [r.c, r.sni || r.s, r.port, r.sh === null ? '-' : ms(r.sh), r.ad === null ? '-' : ms(r.ad), r.ver || '-', r.note || '-'], idx: r.idx, no: r.no, f: ipFilter(r.s) + ' && tls.handshake' }; }),
      emptyNote: 'No TLS Client Hello was found in this capture.'
    };
  };

  window.TabSharkPack96 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;

  var COMMON = {
    'Packets': 'الحزم', 'Server': 'الخادم', 'Client': 'العميل', 'Name': 'الاسم', 'Type': 'النوع', 'Note': 'ملاحظة', 'Port': 'المنفذ',
    'Packet': 'الحزمة', 'Address': 'العنوان', 'Global': 'عام', 'Unique local': 'محلي فريد', 'Link-local': 'محلي على الوصلة',
    'Multicast': 'بث متعدد', 'Loopback': 'عودة ذاتية', 'Other': 'أخرى'
  };
  function tr(o) { var r = {}; Object.keys(COMMON).forEach(function (k) { r[k] = COMMON[k]; }); Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }

  KIT.define({
    id: 'p96v6', n: 'IPv6 address types per device', ar: 'أنواع عناوين IPv6 لكل جهاز',
    cols: ['Address', 'Type', 'Interface ID built', 'Sender MAC', 'Packets'],
    desc: 'Every IPv6 sender address is sorted into global, unique local or link-local. The last 64 bits, the interface ID, show how the address was made. An ID built from the device MAC (EUI-64) is the same on every network the device joins, so it can be followed. A random-looking ID is what privacy extensions produce.',
    descAr: 'يُصنَّف كل عنوان IPv6 مُرسِل إلى عام أو محلي فريد أو محلي على الوصلة. وتكشف آخر 64 خانة، وهي معرّف الواجهة، كيف صُنع العنوان. المعرّف المبني من عنوان MAC للجهاز (EUI-64) يبقى نفسه في كل شبكة ينضم إليها الجهاز فيمكن تتبّعه، أما المعرّف العشوائي فهو ما تنتجه إضافات الخصوصية.',
    tr: tr({
      'Interface ID built': 'كيف بُني معرّف الواجهة', 'Sender MAC': 'MAC المرسل', 'IPv6 sender addresses': 'عناوين IPv6 المرسِلة', 'Global addresses': 'العناوين العامة',
      'Built from the device MAC': 'المبنية من MAC الجهاز', 'Unspecified (::)': 'غير محدد (::)',
      'Built from the device MAC (EUI-64)': 'مبني من MAC الجهاز (EUI-64)', 'EUI-64 pattern, MAC differs from the sender': 'نمط EUI-64 لكن MAC مختلف عن المرسل',
      'Low number (set by hand or by DHCPv6)': 'رقم صغير (يدوي أو من DHCPv6)', 'Random-looking (privacy or opaque)': 'يبدو عشوائيًا (خصوصية أو معتم)'
    }),
    fn: T.v6types
  });
  KIT.define({
    id: 'p96ttl', n: 'DNS answer TTLs', ar: 'مدد صلاحية (TTL) إجابات DNS',
    cols: ['Name', 'Type', 'Shortest TTL (s)', 'Longest TTL (s)', 'Answers', 'Note'],
    desc: 'The TTL is how many seconds a resolver may keep an answer. A TTL of 0 or a few seconds means every client asks again each time, which loads the resolver and slows each page. Very long TTLs make a change slow to reach everyone.',
    descAr: 'مدة TTL هي عدد الثواني التي يجوز للمحلّل الاحتفاظ فيها بالإجابة. القيمة 0 أو بضع ثوانٍ تعني أن كل عميل يسأل من جديد في كل مرة، فيزداد الحمل على المحلّل وتبطؤ الصفحات. والقيم الطويلة جدًا تجعل أي تغيير بطيئًا في الوصول إلى الجميع.',
    tr: tr({
      'Shortest TTL (s)': 'أقصر TTL (ث)', 'Longest TTL (s)': 'أطول TTL (ث)', 'Answers': 'الإجابات', 'DNS replies with answers': 'ردود DNS فيها إجابات',
      'Names and types answered': 'أسماء وأنواع أُجيب عنها', 'Under 60 seconds': 'أقل من 60 ثانية',
      'TTL 0: not cached at all': 'TTL يساوي 0: لا يُحفظ إطلاقًا', 'Under 60 s: re-asked very often': 'أقل من 60 ث: يُسأل عنه كثيرًا جدًا', 'A day or more: slow to change': 'يوم أو أكثر: بطيء التغيّر'
    }),
    fn: T.dnsttl
  });
  KIT.define({
    id: 'p96cname', n: 'DNS CNAME chains', ar: 'سلاسل CNAME في DNS',
    cols: ['Name asked', 'Aliases', 'Ends at', 'Addresses', 'Replies', 'Note'],
    desc: 'A CNAME makes one name an alias of another. Some sites pass through four or five aliases before an address appears, and each extra hop is one more place a lookup can fail or slow down. A chain that loops, or ends without an address, never resolves.',
    descAr: 'يجعل CNAME اسمًا ما بديلًا لاسم آخر. بعض المواقع تمرّ عبر أربعة أو خمسة أسماء بديلة قبل ظهور العنوان، وكل حلقة إضافية موضع آخر قد يفشل فيه البحث أو يبطؤ. والسلسلة التي تدور على نفسها أو تنتهي بلا عنوان لا تُحَلّ أبدًا.',
    tr: tr({
      'Name asked': 'الاسم المسؤول عنه', 'Aliases': 'الأسماء البديلة', 'Ends at': 'تنتهي عند', 'Addresses': 'العناوين', 'Replies': 'الردود',
      'Names answered through aliases': 'أسماء أُجيب عنها عبر بدائل', 'Longest chain': 'أطول سلسلة', 'Chains with a problem': 'سلاسل فيها مشكلة',
      'Loop: an alias points back to itself': 'حلقة: اسم بديل يعود إلى نفسه', 'Chain ends without an address': 'السلسلة تنتهي بلا عنوان',
      'Long chain: each hop is another lookup': 'سلسلة طويلة: كل حلقة بحث إضافي'
    }),
    fn: T.cname
  });
  KIT.define({
    id: 'p96sec', n: 'DNSSEC in use', ar: 'استخدام DNSSEC',
    cols: ['DNS server', 'Questions', 'Asking for signatures', 'Replies', 'Marked validated', 'With signatures'],
    desc: 'DNSSEC signs DNS answers so they cannot be forged on the way. Clients ask for the signatures with the DO bit. A resolver that checked them sets the AD bit on its reply. Signature records (RRSIG, DNSKEY, DS, NSEC) in a reply show that the zone is signed. All zeros mean DNSSEC is not in use on this path.',
    descAr: 'يوقّع DNSSEC إجابات DNS حتى لا يمكن تزويرها في الطريق. يطلب العملاء التواقيع بإشارة DO. والمحلّل الذي تحقق منها يضع إشارة AD في رده. وسجلات التواقيع (RRSIG وDNSKEY وDS وNSEC) في الرد تدل على أن النطاق موقَّع. إن كانت كل القيم أصفارًا فـ DNSSEC غير مستخدم في هذا المسار.',
    tr: tr({
      'DNS server': 'خادم DNS', 'Questions': 'الأسئلة', 'Asking for signatures': 'تطلب التواقيع', 'Replies': 'الردود', 'Marked validated': 'معلَّمة بأنها مُتحقَّق منها', 'With signatures': 'فيها تواقيع',
      'DNS servers seen': 'خوادم DNS المرصودة', 'Servers where DNSSEC shows': 'خوادم يظهر فيها DNSSEC', 'Replies marked validated (AD)': 'ردود معلَّمة بالتحقق (AD)'
    }),
    fn: T.dnssec
  });
  KIT.define({
    id: 'p96tls', n: 'TLS handshake time', ar: 'زمن مصافحة TLS',
    cols: ['Client', 'Server', 'Port', 'To Server Hello', 'To first data', 'Version', 'Note'],
    desc: 'The time from the Client Hello to the Server Hello is one network round trip plus the server thinking time. The time to the first encrypted data is when the connection is really ready to use. A long wait here shows a slow path or a busy server before any web page content moves.',
    descAr: 'الزمن من Client Hello إلى Server Hello هو رحلة شبكة واحدة مع زمن تفكير الخادم. والزمن إلى أول بيانات مشفّرة هو اللحظة التي يصبح فيها الاتصال جاهزًا فعلًا. وطول الانتظار هنا يدل على مسار بطيء أو خادم مشغول قبل أن يتحرك أي محتوى للصفحة.',
    tr: tr({
      'To Server Hello': 'إلى Server Hello', 'To first data': 'إلى أول بيانات', 'Version': 'الإصدار', 'Handshakes started': 'مصافحات بدأت', 'Server Hello seen': 'Server Hello مرصود',
      'Slowest Server Hello': 'أبطأ Server Hello', 'No Server Hello seen': 'لم يُرصد Server Hello', 'Slow: over half a second to the Server Hello': 'بطيء: أكثر من نصف ثانية حتى Server Hello'
    }),
    fn: T.tlstime
  });
})();
