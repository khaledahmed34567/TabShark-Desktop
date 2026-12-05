/* TabShark pack 57 (web + desktop): HTTP errors, mixed starting TTLs, tiny TCP segments, one-way
   UDP and devices that reach out to many hosts. */
(function () {
  'use strict';
  var T = {};
  function ep(m, a, b) { return (m[a] || '?') + ':' + (m[b] || 0); }
  function isCast(ip) {
    if (!ip) return true;
    var o = ip.split('.'); if (o.length !== 4) return ip.indexOf(':') >= 0 && ip.slice(0, 2).toLowerCase() === 'ff';
    var a = +o[0]; return (a >= 224 && a <= 239) || o[3] === '255';
  }

  /* An HTTP 4xx or 5xx answer is a server saying no or failing. Grouped by server. */
  T.httperr = function (P) {
    var st = {}, order = [], nAll = 0;
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!(m.status >= 400)) return;
      var k = m.ipSrc || '?';
      var r = st[k];
      if (!r) { r = st[k] = { k: k, n: 0, codes: {}, idx: i, no: p.no }; order.push(k); }
      r.n++; r.codes[m.status] = 1; nAll++;
    });
    var rows = order.map(function (k) { return st[k]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, r.n, Object.keys(r.codes).sort().join(', ')], idx: r.idx, no: r.no };
      }),
      sum: [['HTTP error answers', nAll], ['Servers', rows.length]],
      emptyNote: 'No HTTP error answers in this capture. Every web answer was a success or a redirect.'
    };
  };

  /* Operating systems start the TTL at different values (64, 128, 255). One address that sends
     packets with far-apart TTLs may be several devices behind one address. Only a spread of 16 or
     more is listed, so ordinary route changes stay out. */
  T.ttlvar = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.ipSrc || typeof m.ttl !== 'number' || m.ttl <= 0 || m.ipSrc.indexOf(':') >= 0) return;
      var r = st[m.ipSrc];
      if (!r) { r = st[m.ipSrc] = { k: m.ipSrc, t: {}, min: 999, max: 0, idx: i, no: p.no }; order.push(m.ipSrc); }
      r.t[m.ttl] = (r.t[m.ttl] || 0) + 1;
      if (m.ttl < r.min) r.min = m.ttl; if (m.ttl > r.max) r.max = m.ttl;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return r.max - r.min >= 16; });
    rows.sort(function (a, b) { return (b.max - b.min) - (a.max - a.min); });
    return {
      rows: rows.slice(0, 20).map(function (r) {
        return { c: [r.k, Object.keys(r.t).map(Number).sort(function (a, b) { return a - b; }).join(', '), r.max - r.min], idx: r.idx, no: r.no };
      }),
      sum: [['Addresses with mixed TTLs', rows.length]],
      emptyNote: 'No address here sends packets with far-apart TTL values.'
    };
  };

  /* A TCP stream made of many tiny segments is typing, a chatty protocol, or a sender that wastes
     the wire. Streams with 10 or more segments of 1 to 10 bytes are listed. */
  T.tinydata = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.tcp || !(m.tcp.len > 0)) return;
      var k = ep(m, 'ipSrc', 'sp') + ' > ' + ep(m, 'ipDst', 'dp');
      var r = st[k];
      if (!r) { r = st[k] = { k: k, tiny: 0, all: 0, idx: i, no: p.no }; order.push(k); }
      r.all++;
      if (m.tcp.len <= 10) { if (!r.tiny) { r.idx = i; r.no = p.no; } r.tiny++; }
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return r.tiny >= 10; });
    rows.sort(function (a, b) { return b.tiny - a.tiny; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.tiny, r.all], idx: r.idx, no: r.no }; }),
      sum: [['Streams with tiny segments', rows.length]],
      emptyNote: 'No TCP stream here is made of tiny segments.'
    };
  };

  /* UDP packets that only ever go one way: nothing answered. Normal for logging and streaming,
     odd for a question. Needs 3 or more packets and a non-broadcast target. */
  T.udponeway = function (P) {
    var st = {}, order = [], back = {};
    P.forEach(function (p, i) {
      var m = p.m || {};
      if ((m.proto || '') === '' || !m.sp || !m.dp || m.tcp || (m.protos || []).indexOf('udp') < 0 && m.proto !== 'UDP' && m.proto !== 'DNS') return;
      var k = ep(m, 'ipSrc', 'sp') + ' > ' + ep(m, 'ipDst', 'dp');
      back[ep(m, 'ipSrc', 'sp') + '|' + ep(m, 'ipDst', 'dp')] = 1;
      if (isCast(m.ipDst)) return;
      var r = st[k];
      if (!r) { r = st[k] = { k: k, n: 0, rev: ep(m, 'ipDst', 'dp') + '|' + ep(m, 'ipSrc', 'sp'), idx: i, no: p.no }; order.push(k); }
      r.n++;
    });
    var rows = order.map(function (k) { return st[k]; }).filter(function (r) { return r.n >= 3 && !back[r.rev]; });
    rows.sort(function (a, b) { return b.n - a.n; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.n, '#' + r.no], idx: r.idx, no: r.no }; }),
      sum: [['One-way UDP flows', rows.length]],
      emptyNote: 'Every UDP flow here got something back, or was too short to judge.'
    };
  };

  /* One device reaching many different hosts is a scan, a crawler, or a busy client. Listed from
     10 different destinations; multicast and broadcast do not count. */
  T.fanout = function (P) {
    var st = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {};
      if (!m.ipSrc || !m.ipDst || isCast(m.ipDst)) return;
      var r = st[m.ipSrc];
      if (!r) { r = st[m.ipSrc] = { k: m.ipSrc, d: {}, n: 0, idx: i, no: p.no }; order.push(m.ipSrc); }
      r.d[m.ipDst] = 1; r.n++;
    });
    var rows = order.map(function (k) { st[k].dn = Object.keys(st[k].d).length; return st[k]; }).filter(function (r) { return r.dn >= 10; });
    rows.sort(function (a, b) { return b.dn - a.dn; });
    return {
      rows: rows.slice(0, 20).map(function (r) { return { c: [r.k, r.dn, r.n], idx: r.idx, no: r.no }; }),
      sum: [['Devices reaching many hosts', rows.length]],
      emptyNote: 'No device here talks to an unusual number of different hosts.'
    };
  };

  window.TabSharkPack57 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;
  var D = [
    ['httperr', 'Web errors', 'أخطاء الويب',
      ['Server', 'Answers', 'Codes'],
      'An HTTP 4xx or 5xx answer is a web server refusing or failing. Grouped by server, with the codes it sent.',
      'إجابة HTTP برمز 4xx أو 5xx تعني أن خادم ويب رفض أو فشل. مجمعة حسب الخادم مع الرموز التي أرسلها.',
      { 'Server': 'الخادم', 'Answers': 'الإجابات', 'Codes': 'الرموز',
        'HTTP error answers': 'إجابات HTTP خاطئة', 'Servers': 'الخوادم',
        'No HTTP error answers in this capture. Every web answer was a success or a redirect.': 'لا إجابات HTTP خاطئة في هذا الالتقاط. كل إجابة ويب كانت نجاحاً أو تحويلاً.' }],
    ['ttlvar', 'Mixed TTL values', 'قيم TTL مختلطة',
      ['Address', 'TTL values seen', 'Spread'],
      'Systems start the TTL at different values (64, 128, 255). One address sending far-apart TTLs may be several devices behind it. Only a spread of 16 or more is listed.',
      'الأنظمة تبدأ TTL من قيم مختلفة (64 و128 و255). عنوان واحد يرسل قيماً متباعدة قد يخفي عدة أجهزة خلفه. تُعرض فقط الفروق من 16 فأكثر.',
      { 'Address': 'العنوان', 'TTL values seen': 'قيم TTL الظاهرة', 'Spread': 'الفرق',
        'Addresses with mixed TTLs': 'عناوين بقيم TTL مختلطة',
        'No address here sends packets with far-apart TTL values.': 'لا عنوان هنا يرسل حزماً بقيم TTL متباعدة.' }],
    ['tinydata', 'Streams of tiny segments', 'تدفقات من قطع صغيرة',
      ['Stream', 'Tiny segments', 'Data segments'],
      'A TCP stream made of many tiny segments is typing, a chatty protocol, or a sender wasting the wire. Streams with 10 or more segments of 1 to 10 bytes are listed.',
      'تدفق TCP مكوّن من قطع صغيرة كثيرة يعني كتابة أو بروتوكولاً ثرثاراً أو مرسلاً يهدر السلك. تُعرض التدفقات التي فيها 10 قطع أو أكثر بحجم 1 إلى 10 بايت.',
      { 'Stream': 'التدفق', 'Tiny segments': 'قطع صغيرة', 'Data segments': 'قطع البيانات',
        'Streams with tiny segments': 'تدفقات بقطع صغيرة',
        'No TCP stream here is made of tiny segments.': 'لا تدفق TCP هنا مكوّن من قطع صغيرة.' }],
    ['udponeway', 'UDP that nobody answered', 'UDP بلا رد',
      ['Flow', 'Packets', 'First'],
      'UDP packets that only ever go one way got nothing back. Normal for logging and streaming, odd for a question. Needs 3 or more packets.',
      'حزم UDP التي تذهب في اتجاه واحد فقط لم يأتِها رد. طبيعي للسجلات والبث، وغريب للأسئلة. يلزم 3 حزم أو أكثر.',
      { 'Flow': 'التدفق', 'Packets': 'الحزم', 'First': 'الأول',
        'One-way UDP flows': 'تدفقات UDP باتجاه واحد',
        'Every UDP flow here got something back, or was too short to judge.': 'كل تدفق UDP هنا حصل على رد، أو كان أقصر من أن يُحكم عليه.' }],
    ['fanout', 'Devices reaching many hosts', 'أجهزة تصل إلى مضيفين كثر',
      ['Device', 'Different hosts', 'Packets'],
      'One device reaching many different hosts is a scan, a crawler, or a busy client. Listed from 10 different destinations; multicast and broadcast do not count.',
      'جهاز واحد يصل إلى مضيفين كثر مختلفين هو فحص أو زاحف أو عميل نشيط. يُعرض من 10 وجهات مختلفة، والبث العام والجماعي لا يُحسب.',
      { 'Device': 'الجهاز', 'Different hosts': 'مضيفون مختلفون', 'Packets': 'الحزم',
        'Devices reaching many hosts': 'أجهزة تصل إلى مضيفين كثر',
        'No device here talks to an unusual number of different hosts.': 'لا جهاز هنا يتحدث مع عدد غير معتاد من المضيفين.' }]
  ];
  D.forEach(function (d) { KIT.define({ id: 'p57' + d[0], n: d[1], ar: d[2], cols: d[3], desc: d[4], descAr: d[5], tr: d[6], fn: T[d[0]] }); });
})();
