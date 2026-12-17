/* TabShark pack 94 (web + desktop): two Toolbox tools.
   1. Likely operating system per host, read from the TTL and the first TCP handshake packet.
   2. HTTP User-Agent inventory, with the scripted clients called out.
   Both are built only from the packets already decoded on this device. Nothing leaves it. */
(function () {
  'use strict';
  var T = {};
  function ts(p) { var v = p.rel_t != null ? p.rel_t : 0; return Number(v) || 0; }
  function sec(v) { return v.toFixed(3) + ' s'; }
  function kb(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; }
  function isV4(a) { return /^\d+\.\d+\.\d+\.\d+$/.test(a || ''); }
  function ipFilter(a) { return (a && a.indexOf(':') >= 0 ? 'ipv6.addr == ' : 'ip.addr == ') + a; }

  /* ---------- 1. Likely operating system ---------- */
  function initTtl(t) { return t <= 32 ? 32 : t <= 64 ? 64 : t <= 128 ? 128 : 255; }
  function guess(h) {
    var it = initTtl(h.ttl), w = h.win, ws = h.ws, ts_ = h.hasTs;
    if (it === 128) return ['Windows', h.syn ? 'Medium' : 'Low'];
    if (it === 64) {
      if (h.syn) {
        if (w === 65535 && ts_) return ['Apple (macOS or iOS)', 'Medium'];
        if (w === 64240 || w === 29200 || w === 14600 || w === 5840 || w === 5792 || w === 32120 || w === 65160) return ['Linux or Android', 'Medium'];
      }
      return ['Linux, Android or Apple', 'Low'];
    }
    if (it === 255) return ['Network device or older Unix', 'Low'];
    return ['Embedded device or very old system', 'Low'];
  }
  T.os = function (P) {
    var by = {}, order = [];
    P.forEach(function (p, i) {
      var m = p.m || {}, a = m.ipSrc; if (!a || !m.ttl) return;
      var h = by[a];
      if (!h) { h = by[a] = { ip: a, ttl: m.ttl, win: 0, mss: 0, ws: 0, hasTs: false, syn: false, n: 0, idx: i, no: p.no }; order.push(a); }
      h.n++;
      var tc = m.tcp;
      if (tc && (tc.flags & 2) && !(tc.flags & 16) && !h.syn) {
        h.syn = true; h.ttl = m.ttl; h.win = tc.win || 0; h.idx = i; h.no = p.no;
        var o = m.opts || '', mm = /MSS=(\d+)/.exec(o), wm = /WS=(\d+)/.exec(o);
        h.mss = mm ? +mm[1] : 0; h.ws = wm ? +wm[1] : 0; h.hasTs = /TS|Timestamp/i.test(o) || (m.info || '').indexOf('TSval') >= 0;
      }
    });
    var hosts = order.map(function (k) { return by[k]; }).filter(function (h) { return isV4(h.ip) || h.ip.indexOf(':') >= 0; });
    var withSyn = hosts.filter(function (h) { return h.syn; }).length, counts = {};
    var rows = hosts.map(function (h) {
      var g = guess(h); counts[g[0]] = (counts[g[0]] || 0) + 1;
      return { c: [h.ip, g[0], g[1], initTtl(h.ttl), h.ttl, h.syn ? h.win : '-', h.syn && h.mss ? h.mss : '-', h.syn && h.ws ? h.ws : '-'], idx: h.idx, no: h.no, f: ipFilter(h.ip), _n: h.n };
    });
    rows.sort(function (a, b) { return (a.c[2] === 'Medium' ? 0 : 1) - (b.c[2] === 'Medium' ? 0 : 1) || b._n - a._n; });
    var top = '-', tn = 0; Object.keys(counts).forEach(function (k) { if (counts[k] > tn) { tn = counts[k]; top = k; } });
    return {
      sum: [['Hosts that sent packets', hosts.length], ['Seen opening a TCP connection', withSyn], ['Most common guess', top]],
      rows: rows,
      emptyNote: 'No host in this capture sent an IP packet with a TTL, so there is nothing to guess from.'
    };
  };

  /* ---------- 4. HTTP User-Agent inventory ---------- */
  var SCRIPTED = /curl\/|wget\/|python-requests|python-urllib|aiohttp|go-http-client|powershell|libwww|nikto|sqlmap|masscan|nmap|zgrab|java\/|okhttp|httpclient|scrapy|hydra/i;
  function text(d, a, b) { var s = ''; for (var i = a; i < b && i < d.length && i < a + 2048; i++) s += String.fromCharCode(d[i]); return s; }
  T.useragents = function (P) {
    var by = {}, order = [], reqs = 0;
    P.forEach(function (p, i) {
      var m = p.m || {}, tc = m.tcp; if (!tc || !m.method || !p.data || !(tc.pe > tc.ps)) return;
      var s = text(p.data, tc.ps, tc.pe), mm = /\r\nUser-Agent:[ \t]*([^\r\n]+)/i.exec(s);
      reqs++;
      var ua = mm ? mm[1].trim().slice(0, 200) : '(none sent)', key = m.ipSrc + '|' + ua, r = by[key];
      if (!r) { r = by[key] = { ip: m.ipSrc, ua: ua, n: 0, idx: i, no: p.no }; order.push(key); }
      r.n++;
    });
    var rows = order.map(function (k) { return by[k]; });
    rows.forEach(function (r) { r.flag = r.ua === '(none sent)' ? 'No User-Agent' : SCRIPTED.test(r.ua) ? 'Scripted client' : ''; });
    rows.sort(function (a, b) { return (b.flag ? 1 : 0) - (a.flag ? 1 : 0) || b.n - a.n; });
    var uas = {}, scripted = 0; rows.forEach(function (r) { uas[r.ua] = 1; if (r.flag === 'Scripted client') scripted++; });
    return {
      sum: [['HTTP requests read', reqs], ['Different User-Agents', Object.keys(uas).length], ['Scripted clients', scripted]],
      rows: rows.map(function (r) { return { c: [r.ip, r.ua, r.n, r.flag || '-'], idx: r.idx, no: r.no, f: 'ip.src == ' + r.ip + ' && http.request.method' }; }),
      emptyNote: 'No plain HTTP request was found. Encrypted traffic (HTTPS) hides the User-Agent, so it cannot be listed.'
    };
  };

  window.TabSharkPack94 = T;
  var KIT = window.TabSharkKit; if (!KIT || !window.TabSharkToolbox) return;

  var COMMON = {
    'Host': 'المضيف', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Yes': 'نعم', 'Hosts': 'المضيفون', 'Packet': 'الحزمة',
    'Medium': 'متوسطة', 'Low': 'منخفضة', 'High': 'عالية'
  };
  function tr(o) { var r = {}; Object.keys(COMMON).forEach(function (k) { r[k] = COMMON[k]; }); Object.keys(o).forEach(function (k) { r[k] = o[k]; }); return r; }

  KIT.define({
    id: 'p94os', n: 'Likely operating system per host', ar: 'نظام التشغيل المرجّح لكل مضيف',
    cols: ['Host', 'Likely system', 'Confidence', 'Starting TTL', 'TTL seen', 'TCP window', 'MSS', 'Window scale'],
    desc: 'Every system picks its own starting TTL and its own first TCP window, so the handshake gives it away. This is a guess from those two clues, not proof: a router, a VPN or a tuned machine can change them. Hosts seen opening a TCP connection get a better guess than hosts seen only by their TTL.',
    descAr: 'كل نظام يختار قيمة TTL البدائية ونافذة TCP الأولى بطريقته، فيكشف التصافح عنه. هذا تخمين من هاتين الإشارتين وليس إثباتًا: الموجّه أو الشبكة الخاصة الافتراضية أو جهاز معدَّل قد يغيّرها. المضيفون الذين شوهدوا يفتحون اتصال TCP يحصلون على تخمين أدق ممن عُرفوا من TTL فقط.',
    tr: tr({
      'Likely system': 'النظام المرجّح', 'Confidence': 'الثقة', 'Starting TTL': 'TTL البدائي', 'TTL seen': 'TTL المشاهد', 'TCP window': 'نافذة TCP', 'MSS': 'MSS', 'Window scale': 'مقياس النافذة',
      'Hosts that sent packets': 'مضيفون أرسلوا حزمًا', 'Seen opening a TCP connection': 'شوهدوا يفتحون اتصال TCP', 'Most common guess': 'التخمين الأكثر',
      'Windows': 'ويندوز', 'Apple (macOS or iOS)': 'آبل (macOS أو iOS)', 'Linux or Android': 'لينكس أو أندرويد', 'Linux, Android or Apple': 'لينكس أو أندرويد أو آبل',
      'Network device or older Unix': 'جهاز شبكة أو يونكس قديم', 'Embedded device or very old system': 'جهاز مدمج أو نظام قديم جدًا'
    }),
    fn: T.os
  });
  KIT.define({
    id: 'p94ua', n: 'HTTP User-Agent inventory', ar: 'قائمة User-Agent في HTTP',
    cols: ['Client', 'User-Agent', 'Requests', 'Note'],
    desc: 'The User-Agent says which program made each plain HTTP request: a browser, a phone app, or a script. Scripted clients and requests with no User-Agent are listed first, because those are the ones worth a second look. HTTPS hides this header, so only plain HTTP shows here.',
    descAr: 'يوضح User-Agent أي برنامج أرسل كل طلب HTTP عادي: متصفح أو تطبيق هاتف أو سكربت. العملاء الآليون والطلبات بلا User-Agent تأتي أولًا لأنها تستحق نظرة ثانية. يخفي HTTPS هذا الحقل، فلا يظهر هنا إلا HTTP العادي.',
    tr: tr({
      'Client': 'العميل', 'User-Agent': 'User-Agent', 'Requests': 'الطلبات', 'Note': 'ملاحظة', 'HTTP requests read': 'طلبات HTTP المقروءة',
      'Different User-Agents': 'قيم User-Agent مختلفة', 'Scripted clients': 'عملاء آليون', 'Scripted client': 'عميل آلي', 'No User-Agent': 'بلا User-Agent', '(none sent)': '(لم يُرسَل)'
    }),
    fn: T.useragents
  });
})();
