/* TabShark pack 16 (web + desktop): three questions about identity in a capture - who the
   TLS client really is (JA3 fingerprint), who really owns an IP address (ARP), and whether
   DNS is being used to carry data out of the network (tunneling). */
(function () {
  'use strict';
  var T = {};

  var V = { 0x300: 'SSLv3', 0x301: 'TLSv1', 0x302: 'TLSv1.1', 0x303: 'TLSv1.2', 0x304: 'TLSv1.3' };
  function ver(v) { return V[v] || ('0x' + Number(v || 0).toString(16)); }

  /* Shannon entropy over the characters of a name: how random the text looks. */
  function entropy(s) {
    if (!s.length) return 0;
    var f = {}, i, h = 0, n = s.length;
    for (i = 0; i < n; i++) f[s[i]] = (f[s[i]] || 0) + 1;
    Object.keys(f).forEach(function (k) { var p = f[k] / n; h -= p * Math.log(p) / Math.LN2; });
    return h;
  }

  function baseDomain(name) {
    var n = String(name || '').replace(/\.$/, '').toLowerCase();
    if (!n) return '';
    var p = n.split('.');
    return p.length <= 2 ? n : p.slice(-2).join('.');
  }

  /* JA3 / JA3S: a fingerprint of the TLS handshake itself. Same stack, same string; a
     different client, library or malware family lands on a different one. */
  T.ja3 = function (P) {
    var by = {}, order = [], handshakes = 0, cfp = {}, sfp = {}, names = {};
    P.forEach(function (p) {
      var m = p.m || {};
      if (m.ja3) {
        handshakes++;
        var key = 'c|' + m.ja3.hash + '|' + (m.ja3.sni || '');
        var r = by[key];
        if (!r) {
          r = by[key] = { side: 'Client', hash: m.ja3.hash, name: m.ja3.sni || '', ver: m.ja3.ver, alpn: m.ja3.alpn || '',
            n: 0, ciphers: m.ja3.ciphers, exts: m.ja3.exts, hosts: {}, first: p.no, idx: P.indexOf(p) };
          order.push(key);
        }
        r.n++; r.hosts[m.ipSrc || '?'] = 1;
        if (!r.alpn && m.ja3.alpn) r.alpn = m.ja3.alpn;
        cfp[m.ja3.hash] = 1;
        if (m.ja3.sni) names[m.ja3.sni] = 1;
      } else if (m.ja3s) {
        handshakes++;
        var k2 = 's|' + m.ja3s.hash + '|' + (m.ipDst || '');
        var r2 = by[k2];
        if (!r2) {
          r2 = by[k2] = { side: 'Server', hash: m.ja3s.hash, name: m.ipDst || '', ver: m.ja3s.ver, alpn: '',
            n: 0, ciphers: 1, exts: (m.ja3s.raw || '').split(',')[2] ? (m.ja3s.raw.split(',')[2] || '').split('-').length : 0, hosts: {}, first: p.no, idx: P.indexOf(p) };
          order.push(k2);
        }
        r2.n++; r2.hosts[m.ipDst || '?'] = 1;
        sfp[m.ja3s.hash] = 1;
      }
    });
    var rank = function (r) { return r.side === 'Client' ? 0 : 1; };
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return rank(a) - rank(b) || b.n - a.n; });
    function note(r) {
      var out = [];
      var h = Object.keys(r.hosts).length;
      if (h > 1) out.push('same fingerprint from ' + h + ' hosts');
      if (r.side === 'Client' && !r.name) out.push('no server name');
      if (r.side === 'Client' && !r.alpn) out.push('no ALPN');
      return out.join('; ') || '-';
    }
    return {
      rows: rows.map(function (r) {
        var bits = [ver(r.ver), (r.side === 'Server' ? 'chosen cipher' : (r.alpn || 'no ALPN')), r.ciphers + ' ciphers', r.exts + ' ext'];
        var flags = note(r);
        if (flags !== '-') bits.push(flags);
        /* the hash is shown in two halves so a narrow table can wrap it instead of pushing the dialog wide */
        var halves = r.hash.slice(0, 16) + ' ' + r.hash.slice(16);
        return { c: [halves, r.side, r.name || '-', r.n, bits.join(' \u00b7 ')], idx: r.idx, no: r.first, tr: [1] };
      }),
      sum: [['Handshakes', handshakes], ['Client fingerprints', Object.keys(cfp).length],
        ['Server fingerprints', Object.keys(sfp).length], ['Server names', Object.keys(names).length]],
      emptyNote: 'No TLS handshake in this capture. Only the Client Hello and Server Hello are readable - everything after them is encrypted, which is exactly why the fingerprint is taken from them.'
    };
  };

  /* ARP: the mapping between IP addresses and hardware addresses. Two MACs claiming one IP,
     or one MAC claiming many IPs, is how a spoofed gateway looks on the wire. */
  T.arp = function (P) {
    var by = {}, order = [], packets = 0, grat = 0, macIps = {};
    P.forEach(function (p) {
      var m = p.m || {}, a = m.arp; if (!a) return;
      packets++;
      if (a.grat) grat++;
      var r = by[a.spa];
      if (!r) {
        r = by[a.spa] = { ip: a.spa, macs: [], n: 0, grat: 0, first: p.no, last: p.no, idx: P.indexOf(p), announced: [] };
        order.push(a.spa);
      }
      r.n++; r.last = p.no;
      if (a.grat) r.grat++;
      if (r.macs.indexOf(a.sha) < 0) { r.macs.push(a.sha); r.announced.push('#' + p.no); }
      if (!macIps[a.sha]) macIps[a.sha] = {};
      macIps[a.sha][a.spa] = 1;
    });
    var conflicts = 0;
    order.forEach(function (k) { if (by[k].macs.length > 1) conflicts++; });
    var rows = order.map(function (k) { return by[k]; }).sort(function (a, b) { return b.macs.length - a.macs.length || b.n - a.n; });
    function note(r) {
      var out = [];
      var owner = macIps[r.macs[r.macs.length - 1]];
      var claims = owner ? Object.keys(owner).length : 0;
      if (claims > 1) out.push('this MAC also claims ' + (claims - 1) + ' other address' + (claims > 2 ? 'es' : ''));
      if (r.grat) out.push(r.grat + ' gratuitous');
      return out.join('; ') || '-';
    }
    return {
      rows: rows.map(function (r) {
        return { c: [r.ip, r.macs.join(' then '), r.macs.length - 1, r.grat, '#' + r.first, r.macs.length > 1 ? 'MAC changed' : 'One MAC', note(r)],
          idx: r.idx, no: r.first, tr: [5] };
      }),
      sum: [['ARP packets', packets], ['Addresses', rows.length], ['Addresses with more than one MAC', conflicts], ['Gratuitous ARP', grat]],
      emptyNote: 'No ARP in this capture. ARP only appears on the local network, so a capture taken at a router or from a mirrored port often has none.'
    };
  };

  /* DNS tunneling: a lot of different, long, random-looking names under one domain, often
     with TXT answers, is how data gets out through a resolver. A heuristic, not a verdict. */
  T.dnstunnel = function (P) {
    var by = {}, order = [], queries = 0;
    P.forEach(function (p) {
      var m = p.m || {}, d = m.dns;
      if (!d || d.qr !== 0) return;
      var name = (m.dnsNames && m.dnsNames[0]) || '';
      if (!name) return;
      queries++;
      var base = baseDomain(name);
      if (!base) return;
      var r = by[base];
      if (!r) {
        r = by[base] = { base: base, names: {}, chars: '', lens: [], n: 0, txt: 0, first: p.no, idx: P.indexOf(p), longest: 0 };
        order.push(base);
      }
      r.n++;
      r.names[name] = 1;
      var sub = name.slice(0, Math.max(0, name.length - base.length - 1));
      if (sub) {
        r.lens.push(sub.length);
        if (r.chars.length < 4000) r.chars += sub.replace(/\./g, '');
      }
      String(name).split('.').forEach(function (l) { if (l.length > r.longest) r.longest = l.length; });
      if (d.qtype === 'TXT' || d.qtype === 'NULL') r.txt++;
    });
    var rows = order.map(function (k) {
      var r = by[k];
      var unique = Object.keys(r.names).length;
      var avg = r.lens.length ? r.lens.reduce(function (a, b) { return a + b; }, 0) / r.lens.length : 0;
      var e = entropy(r.chars);
      var verdict = 'Normal';
      if (unique >= 15 && avg >= 18 && e >= 3.5) verdict = 'Possible tunnel';
      else if (unique >= 40 && avg >= 12) verdict = 'Unusual';
      else if (r.txt >= 5 && unique >= 10 && avg >= 15) verdict = 'Unusual';
      else if (unique >= 4 && avg >= 40 && e >= 3.5) verdict = 'Unusual'; /* few of them, but nobody names a server like that */
      r.unique = unique; r.avg = avg; r.ent = e; r.verdict = verdict;
      return r;
    });
    var risk = { 'Possible tunnel': 0, 'Unusual': 1, 'Normal': 2 };
    rows.sort(function (a, b) { return risk[a.verdict] - risk[b.verdict] || b.n - a.n; });
    var flagged = rows.filter(function (r) { return r.verdict === 'Possible tunnel'; }).length;
    var names = rows.reduce(function (a, r) { return a + r.unique; }, 0);
    return {
      rows: rows.map(function (r) {
        return { c: [r.base, r.n, r.unique, r.avg ? r.avg.toFixed(1) : '0', r.longest, Number(r.ent.toFixed(2)), r.txt, r.verdict],
          idx: r.idx, no: r.first, tr: [7] };
      }),
      sum: [['Domains', rows.length], ['Queries', queries], ['Different names', names], ['Possible tunnels', flagged]],
      emptyNote: 'No DNS queries in this capture. Only queries are counted; answers repeat the same names and would double every number.'
    };
  };

  window.TabSharkPack16 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['ja3', 'TLS fingerprints (JA3)', 'بصمات TLS (JA3)',
      ['Fingerprint', 'Side', 'Server name', 'Connections', 'Note'],
      'JA3 hashes the way a client asks for TLS: the version, the cipher list in order, the extensions, the curves and the point formats. The same fingerprint from several hosts usually means the same browser or the same tool; an unknown fingerprint talking to many sites is worth a look. The server side is JA3S, hashed from the version, the chosen cipher and the extensions. GREASE values are kept as sent, which is why one browser can show more than one fingerprint.',
      'JA3 يبصم طريقة طلب العميل لـ TLS: الإصدار وقائمة التشفير بالترتيب والامتدادات والمنحنيات وصيغ النقاط. نفس البصمة من عدة أجهزة تعني عادة نفس المتصفح أو نفس الأداة، وبصمة مجهولة تتصل بمواقع كثيرة تستحق نظرة. جانب الخادم هو JA3S، ويُحسب من الإصدار والتشفير المختار والامتدادات. قيم GREASE تُحفظ كما أُرسلت، لذلك قد يظهر للمتصفح الواحد أكثر من بصمة.',
      { 'Side': 'الجانب', 'Fingerprint': 'البصمة', 'Server name': 'اسم الخادم', 'Connections': 'الاتصالات', 'Note': 'ملاحظة',
        'Handshakes': 'المصافحات', 'Client fingerprints': 'بصمات العملاء', 'Server fingerprints': 'بصمات الخوادم', 'Server names': 'أسماء الخوادم',
        'Client': 'العميل', 'Server': 'الخادم', 'No TLS handshake in this capture. Only the Client Hello and Server Hello are readable - everything after them is encrypted, which is exactly why the fingerprint is taken from them.': 'لا توجد مصافحة TLS في هذا الالتقاط. المقروء هو Client Hello وServer Hello فقط، وكل ما بعدهما مشفر، ولهذا تؤخذ البصمة منهما.' }],
    ['arp', 'IP conflicts and ARP spoofing', 'تعارض العناوين وانتحال ARP',
      ['IP', 'MACs seen', 'Changes', 'Gratuitous', 'First seen', 'State', 'Note'],
      'Who owns each IP address on the local network. One address answered by two different MACs is either a duplicate address or a machine answering for someone else; a MAC that also claims several other addresses is the shape a spoofed gateway takes. Gratuitous ARP is not wrong by itself - phones and servers send it when they move - so read it next to the change, not alone.',
      'من يملك كل عنوان IP على الشبكة المحلية. عنوان واحد يرد عليه عنوانا MAC مختلفان يعني عنواناً مكرراً أو جهازاً يرد بدل غيره، وجهاز MAC يدّعي عدة عناوين أخرى هو شكل البوابة المنتحلة. ARP غير المطلوب ليس خطأ بحد ذاته - الهواتف والخوادم ترسله عند تغير المكان - فاقرأه مع التغير لا وحده.',
      { 'IP': 'العنوان', 'MACs seen': 'عناوين MAC', 'Changes': 'التغيرات', 'Gratuitous': 'غير مطلوب', 'First seen': 'أول ظهور', 'State': 'الحالة', 'Note': 'ملاحظة',
        'ARP packets': 'حزم ARP', 'Addresses': 'العناوين', 'Addresses with more than one MAC': 'عناوين بأكثر من MAC', 'Gratuitous ARP': 'ARP غير مطلوب',
        'One MAC': 'MAC واحد', 'MAC changed': 'تغير الـ MAC',
        'No ARP in this capture. ARP only appears on the local network, so a capture taken at a router or from a mirrored port often has none.': 'لا يوجد ARP في هذا الالتقاط. ARP يظهر على الشبكة المحلية فقط، لذلك قد لا يوجد في التقاط من راوتر أو من منفذ مرآة.' }],
    ['dnstunnel', 'DNS tunneling check', 'فحص أنفاق DNS',
      ['Domain', 'Queries', 'Unique names', 'Average label', 'Longest label', 'Randomness', 'TXT/NULL', 'Verdict'],
      'DNS is allowed out of almost every network, so it is a common way to carry data out. The shape to look for is many different names under one domain, each name long and random-looking, often asked as TXT. Randomness is bits per character - English words sit near 2, random text near 4. A content delivery network also asks thousands of different names, which is why the label length and the randomness are checked with the count.',
      'DNS مسموح للخروج من كل الشبكات تقريباً، لذلك يُستخدم كثيراً لتهريب البيانات. الشكل الذي يستحق النظر هو أسماء كثيرة مختلفة تحت نطاق واحد، كل اسم طويل ويبدو عشوائياً، وغالباً من نوع TXT. العشوائية هي بتات لكل حرف - الكلمات الإنجليزية قريبة من 2 والنص العشوائي قريب من 4. شبكات توصيل المحتوى تطلب أيضاً آلاف الأسماء المختلفة، ولهذا تُفحص طول التسمية والعشوائية مع العدد.',
      { 'Domain': 'النطاق', 'Queries': 'الاستعلامات', 'Unique names': 'أسماء مختلفة', 'Average label': 'متوسط التسمية', 'Longest label': 'أطول تسمية', 'Randomness': 'العشوائية', 'TXT/NULL': 'TXT/NULL', 'Verdict': 'الحكم',
        'Domains': 'النطاقات', 'Different names': 'أسماء مختلفة', 'Possible tunnels': 'أنفاق محتملة',
        'Normal': 'طبيعي', 'Unusual': 'غير معتاد', 'Possible tunnel': 'نفق محتمل',
        'No DNS queries in this capture. Only queries are counted; answers repeat the same names and would double every number.': 'لا توجد استعلامات DNS في هذا الالتقاط. تُحسب الاستعلامات فقط، فالإجابات تعيد نفس الأسماء وتضاعف كل رقم.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p16' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
