/* TabShark pack 50 (web + desktop): failed DNS lookups, handshakes never finished, devices that
   never spoke IP, Windows file-sharing traffic, and names asked on the local network. */
(function () {
  'use strict';
  var T = {};
  var SYN = 0x02, FIN = 0x01, RST = 0x04, ACK = 0x10;
  function rel(p) { return typeof p.rel_t === 'number' ? p.rel_t : (p.sec || 0) + (p.nsec || 0) / 1e9; }
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function plen(p) { return p.origLen || (p.m && p.m.length) || 0; }

  /* A failed lookup means the name does not exist, the server refused, or something answered
     badly. Broken names point at typos, dead services, or something asking for names that should
     not be there. */
  T.dnsfail = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || !m.dns.qr || !m.dns.rc) return;
      var names = (m.dnsNames || []).join(' ') || '?';
      var k = names + '|' + m.dns.rcn;
      var r = st[k];
      if (!r) { r = st[k] = { n: names, rc: m.dns.rcn || String(m.dns.rc), q: 0, first: p.no, idx: i }; order.push(k); }
      r.q++; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.q - a.q; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.rc, r.q, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Failed answers', nAll], ['Distinct names', rows.length], ['Commonest failure', rows.length ? rows[0].rc : '-']],
      emptyNote: 'Every DNS answer in this capture succeeded. No broken names, no refusals.'
    };
  };

  /* The client asked, the server answered, and the client never finished the handshake. That is a
     connection abandoned at the last step: a crashed caller, a timeout, or a scan. */
  T.halfopen = function (P) {
    var syn = {}, done = {}, rows = [], order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc) return;
      var f = tc.flags, t = rel(p);
      if ((f & SYN) && !(f & ACK)) { syn[ep(m, 'ipSrc', 'sp') + '|' + ep(m, 'ipDst', 'dp')] = { t: t, no: p.no, idx: i, c: ep(m, 'ipSrc', 'sp'), s: ep(m, 'ipDst', 'dp') }; return; }
      if ((f & SYN) && (f & ACK)) {
        var k = ep(m, 'ipDst', 'dp') + '|' + ep(m, 'ipSrc', 'sp');
        if (syn[k]) syn[k].answered = t;
        return;
      }
      if (f & ACK) {
        var k2 = ep(m, 'ipSrc', 'sp') + '|' + ep(m, 'ipDst', 'dp');
        if (syn[k2] && syn[k2].answered !== undefined) done[k2] = 1;
      }
    });
    Object.keys(syn).forEach(function (k) {
      var q = syn[k];
      if (q.answered === undefined || done[k]) return;
      order.push(q);
    });
    order.sort(function (a, b) { return a.idx - b.idx; });
    return {
      rows: order.slice(0, 20).map(function (r) {
        return { c: [r.c, r.s, r.answered.toFixed(3) + 's in', '#' + r.no], idx: r.idx, no: r.no };
      }),
      sum: [['Handshakes never finished', order.length], ['Clients that walked away', (function () { var s = {}; order.forEach(function (r) { s[r.c] = 1; }); return Object.keys(s).length; })()], ['First at packet', order.length ? '#' + order[0].no : '-']],
      emptyNote: 'Every answered handshake in this capture was finished. Nobody walked away mid-greeting.'
    };
  };

  /* A hardware address that shows up but never sends an IP packet is a device that only talks
     local broadcasts, or something listening quietly. */
  T.straymac = function (P) {
    var ipMac = {}, st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.ethSrc || m.ethSrc === 'ff:ff:ff:ff:ff:ff' || m.ethSrc === '00:00:00:00:00:00') return;
      var r = st[m.ethSrc];
      if (!r) { r = st[m.ethSrc] = { mac: m.ethSrc, n: 0, protos: {}, speaksIp: false, first: p.no, idx: i }; order.push(m.ethSrc); }
      r.n++;
      if (m.ipSrc) r.speaksIp = true;
      (m.protos || []).forEach(function (x) { r.protos[String(x).toUpperCase()] = 1; });
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return !r.speaksIp; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.mac, r.n, Object.keys(r.protos).join(' '), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Devices that never spoke IP', rows.length], ['Hardware addresses seen', order.length], ['Their packets', rows.reduce(function (a, r) { return a + r.n; }, 0)]],
      emptyNote: 'Every hardware address here also spoke IP. Nothing stayed silent at that level.'
    };
  };

  /* File and printer sharing is loud and local. Seeing it tells you which devices offer shares
     and which keep knocking on them. */
  T.winshare = function (P) {
    var ports = { '137': 1, '138': 1, '139': 1, '445': 1 };
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      var port = ports[String(m.dp)] ? m.dp : (ports[String(m.sp)] ? m.sp : null);
      if (!port) return;
      var other = ports[String(m.dp)] ? m.ipSrc : m.ipDst;
      var k = other + '|' + port;
      var r = st[k];
      if (!r) { r = st[k] = { h: other, port: port, n: 0, b: 0, first: p.no, idx: i }; order.push(k); }
      r.n++; r.b += plen(p); nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.h, String(r.port), r.n, r.b, '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Devices in file-sharing traffic', rows.length], ['Packets', nAll], ['Ports touched', (function () { var s = {}; rows.forEach(function (r) { s[r.port] = 1; }); return Object.keys(s).length; })()]],
      emptyNote: 'No Windows file-sharing traffic in this capture.'
    };
  };

  /* Devices ask for local names out loud, and everyone hears the question. These are the names
     your devices looked for on the local network itself. */
  T.mdnsnames = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.dns || m.proto !== 'MDNS' || m.dns.qr) return;
      (m.dnsNames || []).forEach(function (n) {
        var r = st[n];
        if (!r) { r = st[n] = { n: n, q: 0, by: {}, first: p.no, idx: i }; order.push(n); }
        r.q++; r.by[m.ipSrc || m.ethSrc || '?'] = 1; nAll++;
      });
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.q - a.q; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.n, r.q, Object.keys(r.by).join(' '), '#' + r.first], idx: r.idx, no: r.first };
      }),
      sum: [['Local names asked for', rows.length], ['Questions', nAll], ['Devices asking', (function () { var s = {}; rows.forEach(function (r) { Object.keys(r.by).forEach(function (b) { s[b] = 1; }); }); return Object.keys(s).length; })()]],
      emptyNote: 'No local name lookups in this capture. Nobody asked for a .local name.'
    };
  };

  window.TabSharkPack50 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['dnsfail', 'Failed lookups', 'استعلامات فاشلة',
      ['Name', 'Failure', 'Answers', 'First'],
      'A failed lookup means the name does not exist, the server refused, or something answered badly. Broken names point at typos, dead services, or something asking for names that should not be there.',
      'الاستعلام الفاشل يعني أن الاسم غير موجود، أو المحلل رفض، أو شيء أجاب خطأً. الأسماء المكسورة تشير إلى أخطاء كتابة أو خدمات ميتة أو شيء يسأل عن أسماء لا ينبغي أن تكون هنا.',
      { 'Name': 'الاسم', 'Failure': 'الفشل', 'Answers': 'الإجابات', 'First': 'الأول',
        'Failed answers': 'إجابات فاشلة', 'Distinct names': 'أسماء مختلفة', 'Commonest failure': 'الفشل الأكثر شيوعاً',
        'Every DNS answer in this capture succeeded. No broken names, no refusals.': 'كل إجابة DNS في هذا الالتقاط نجحت. لا أسماء مكسورة ولا رفض.' }],
    ['halfopen', 'Handshakes never finished', 'مصافحات لم تكتمل',
      ['Client', 'Server', 'Answer came', 'First'],
      'The client asked, the server answered, and the client never finished the handshake. That is a connection abandoned at the last step: a crashed caller, a timeout, or a scan.',
      'العميل سأل، والخادم أجاب، والعميل لم يكمل المصافحة أبداً. هذا اتصال تُرك في الخطوة الأخيرة: متصل انهار، أو مهلة انتهت، أو فحص.',
      { 'Client': 'العميل', 'Server': 'الخادم', 'Answer came': 'الرد جاء بعد', 'First': 'الأول',
        'Handshakes never finished': 'مصافحات لم تكتمل', 'Clients that walked away': 'عملاء انسحبوا', 'First at packet': 'الأول عند حزمة',
        'Every answered handshake in this capture was finished. Nobody walked away mid-greeting.': 'كل مصافحة أُجيبت في هذا الالتقاط اكتملت. لا أحد انسحب وسط التحية.' }],
    ['straymac', 'Devices that never spoke IP', 'أجهزة لم تتكلم IP أبداً',
      ['Hardware address', 'Packets', 'Protocols', 'First'],
      'A hardware address that shows up but never sends an IP packet is a device that only talks local broadcasts, or something listening quietly.',
      'عنوان عتاد يظهر لكنه لا يرسل حزمة IP أبداً هو جهاز يتكلم البث المحلي فقط، أو شيء يستمع بصمت.',
      { 'Hardware address': 'عنوان العتاد', 'Packets': 'الحزم', 'Protocols': 'البروتوكولات', 'First': 'الأول',
        'Devices that never spoke IP': 'أجهزة لم تتكلم IP أبداً', 'Hardware addresses seen': 'عناوين عتاد ظهرت', 'Their packets': 'حزمها',
        'Every hardware address here also spoke IP. Nothing stayed silent at that level.': 'كل عنوان عتاد هنا تكلم IP أيضاً. لا شيء التزم الصمت على ذلك المستوى.' }],
    ['winshare', 'Windows file-sharing traffic', 'حركة مشاركة ملفات ويندوز',
      ['Device', 'Port', 'Packets', 'Bytes', 'First'],
      'File and printer sharing is loud and local. Seeing it tells you which devices offer shares and which keep knocking on them.',
      'مشاركة الملفات والطابعات صاخبة ومحلية. رؤيتها تخبرك أي الأجهزة تعرض مشاركات وأيها يظل يطرق عليها.',
      { 'Device': 'الجهاز', 'Port': 'المنفذ', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'First': 'الأول',
        'Devices in file-sharing traffic': 'أجهزة في حركة المشاركة', 'Packets': 'الحزم', 'Ports touched': 'منافذ لُمست',
        'No Windows file-sharing traffic in this capture.': 'لا حركة مشاركة ملفات ويندوز في هذا الالتقاط.' }],
    ['mdnsnames', 'Names asked on the local network', 'أسماء سُئل عنها على الشبكة المحلية',
      ['Name', 'Questions', 'Asked by', 'First'],
      'Devices ask for local names out loud, and everyone hears the question. These are the names your devices looked for on the local network itself.',
      'الأجهزة تسأل عن الأسماء المحلية بصوت عالٍ والجميع يسمع السؤال. هذه الأسماء التي بحثت عنها أجهزتك على الشبكة المحلية نفسها.',
      { 'Name': 'الاسم', 'Questions': 'الأسئلة', 'Asked by': 'سأل عنه', 'First': 'الأول',
        'Local names asked for': 'أسماء محلية سُئل عنها', 'Questions': 'الأسئلة', 'Devices asking': 'أجهزة تسأل',
        'No local name lookups in this capture. Nobody asked for a .local name.': 'لا استعلامات أسماء محلية في هذا الالتقاط. لا أحد سأل عن اسم محلي.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p50' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
