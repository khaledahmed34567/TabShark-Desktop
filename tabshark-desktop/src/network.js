/* TabShark network view: Hosts (who sent and received how much) and TCP handshake latency.
   Works on packets already decoded on the device. Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var AR = {
    'Hosts and latency': 'الأجهزة وزمن الاستجابة', 'Insights': 'تحليلات', 'Share analytics by email': 'مشاركة التحليلات بالبريد', 'DNS': 'DNS', 'HTTP': 'HTTP', 'Hosts': 'الأجهزة', 'Host': 'الجهاز',
    'Sent': 'مُرسَل', 'Received': 'مُستقبَل', 'Packets': 'الحزم', 'Bytes': 'البايتات',
    'TCP handshake time': 'زمن مصافحة TCP', 'Handshakes measured': 'مصافحات تم قياسها',
    'Fastest': 'الأسرع', 'Median': 'الوسيط', 'Slowest': 'الأبطأ',
    'No TCP handshakes in this capture.': 'لا توجد مصافحات TCP في هذا الالتقاط.',
    'Slowest connections': 'أبطأ الاتصالات', 'Connection': 'الاتصال', 'Filter to host': 'فلتر لهذا الجهاز',
    'Packet sizes': 'أحجام الحزم', 'DNS insights': 'تحليل DNS', 'HTTP insights': 'تحليل HTTP', 'Requests': 'الطلبات', 'Responses': 'الردود', 'Client errors (4xx)': 'أخطاء العميل (4xx)', 'Server errors (5xx)': 'أخطاء الخادم (5xx)', 'Request': 'الطلب', 'Status': 'الحالة', 'Response time': 'زمن الرد', 'Methods': 'الطرق', 'Status codes': 'رموز الحالة', 'Unencrypted HTTP': 'HTTP غير مشفر', 'No HTTP traffic in this capture.': 'لا توجد حركة HTTP في هذا الالتقاط.', 'Queries': 'الاستعلامات', 'Answered': 'تم الرد', 'Unanswered': 'بدون رد', 'Failed replies': 'ردود فاشلة', 'Slowest reply': 'أبطأ رد', 'Query types': 'أنواع الاستعلام', 'Reply codes': 'رموز الرد', 'Unanswered queries': 'استعلامات بدون رد', 'Name': 'الاسم', 'Time': 'الزمن', 'No DNS traffic in this capture.': 'لا توجد حركة DNS في هذا الالتقاط.', 'Nothing to show.': 'لا يوجد ما يُعرض.'
  };
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var t = function (s) { return lang() === 'ar' && AR[s] ? AR[s] : s; };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var fmtBytes = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };
  var fmtMs = function (s) { return (s * 1000).toFixed(s < 0.01 ? 2 : 1) + ' ms'; };

  /* per IP: packets and bytes sent and received, biggest first */
  function hosts(packets) {
    var h = {};
    packets.forEach(function (p) {
      var m = p.m; if (!m || !m.ipSrc) return;
      var a = h[m.ipSrc] || (h[m.ipSrc] = { ip: m.ipSrc, sentPackets: 0, sentBytes: 0, recvPackets: 0, recvBytes: 0 });
      a.sentPackets++; a.sentBytes += p.origLen;
      var b = h[m.ipDst] || (h[m.ipDst] = { ip: m.ipDst, sentPackets: 0, sentBytes: 0, recvPackets: 0, recvBytes: 0 });
      b.recvPackets++; b.recvBytes += p.origLen;
    });
    return Object.keys(h).map(function (k) { return h[k]; }).sort(function (x, y) {
      return (y.sentBytes + y.recvBytes) - (x.sentBytes + x.recvBytes) || (x.ip < y.ip ? -1 : 1);
    });
  }

  /* time from the first SYN to the matching SYN-ACK, per connection (first handshake only) */
  function handshakes(packets) {
    var open = {}, done = {}, out = [];
    packets.forEach(function (p) {
      var m = p.m; if (!m || !m.tcp || !m.ipSrc) return;
      var f = m.tcp.flags, syn = f & 2, ack = f & 16;
      var fwd = m.ipSrc + ':' + m.sp + '>' + m.ipDst + ':' + m.dp;
      var rev = m.ipDst + ':' + m.dp + '>' + m.ipSrc + ':' + m.sp;
      if (syn && !ack) { if (!open[fwd] && !done[fwd]) open[fwd] = p; }
      else if (syn && ack && open[rev]) {
        var s = open[rev]; delete open[rev]; done[rev] = true;
        var dt = p.rel_t - s.rel_t;
        if (dt >= 0) out.push({ conn: s.m.ipSrc + ':' + s.m.sp + ' -> ' + s.m.ipDst + ':' + s.m.dp, server: s.m.ipDst, rtt: dt, syn: s.no, synack: p.no });
      }
    });
    return out;
  }
  function summary(list) {
    if (!list.length) return null;
    var v = list.map(function (x) { return x.rtt; }).sort(function (a, b) { return a - b; });
    var mid = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
    return { count: v.length, min: v[0], median: mid, max: v[v.length - 1] };
  }
  /* packet length buckets */
  function sizes(packets) {
    var edges = [64, 128, 256, 512, 1024, 1519], names = ['<64', '64-127', '128-255', '256-511', '512-1023', '1024-1518', '1519+'];
    var c = names.map(function () { return 0; });
    packets.forEach(function (p) { var i = 0; while (i < edges.length && p.origLen >= edges[i]) i++; c[i]++; });
    return names.map(function (n, i) { return { range: n, count: c[i] }; });
  }

  /* pair each DNS query with its reply (same client, port and transaction id) */
  function dnsInsights(packets) {
    var open = {}, pairs = [], types = {}, codes = {}, queries = 0, replies = 0;
    var bump = function (o, k) { o[k] = (o[k] || 0) + 1; };
    packets.forEach(function (p) {
      var m = p.m; if (!m || !m.dns || !m.ipSrc) return;
      var d = m.dns;
      if (!d.qr) {
        queries++; if (d.qtype) bump(types, d.qtype);
        var k = m.ipSrc + ':' + m.sp + '|' + m.ipDst + ':' + m.dp + '|' + d.id;
        if (!open[k]) open[k] = { pkt: p, name: m.dnsNames[0] || '', t: p.rel_t };
      } else {
        replies++; bump(codes, d.rcn);
        var rk = m.ipDst + ':' + m.dp + '|' + m.ipSrc + ':' + m.sp + '|' + d.id;
        var q = open[rk];
        if (q) { delete open[rk]; pairs.push({ name: q.name, ms: Math.max(0, p.rel_t - q.t), rc: d.rc, rcn: d.rcn, query: q.pkt.no, reply: p.no }); }
      }
    });
    var unanswered = Object.keys(open).map(function (k) { return { name: open[k].name, query: open[k].pkt.no }; });
    var times = pairs.map(function (x) { return x.ms; }).sort(function (a, b) { return a - b; });
    var list = function (o) { return Object.keys(o).map(function (k) { return { name: k, count: o[k] }; }).sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : 1); }); };
    return { queries: queries, replies: replies, answered: pairs.length, unanswered: unanswered, failed: pairs.filter(function (x) { return x.rc !== 0; }).length,
      slowest: pairs.slice().sort(function (a, b) { return b.ms - a.ms; })[0] || null, median: times.length ? (times.length % 2 ? times[(times.length - 1) / 2] : (times[times.length / 2 - 1] + times[times.length / 2]) / 2) : null,
      types: list(types), codes: list(codes), pairs: pairs };
  }

  /* pair each HTTP request with the next response on the same connection */
  function httpInsights(packets) {
    var open = {}, rows = [], methods = {}, codes = {}, req = 0, res = 0, repeats = 0;
    var bump = function (o, k) { o[k] = (o[k] || 0) + 1; };
    packets.forEach(function (p) {
      var m = p.m; if (!m || !m.ipSrc || !m.tcp) return;
      if (m.method) {
        /* A retransmitted request is the same request again; counting it here would also leave it waiting
           for a response that the one reply already answered. */
        if (m.retrans) { repeats++; return; }
        req++; bump(methods, m.method);
        var parts = String(m.info || '').split(' ');
        var k = m.ipSrc + ':' + m.sp + '|' + m.ipDst + ':' + m.dp;
        (open[k] = open[k] || []).push({ pkt: p, method: m.method, host: m.host || m.ipDst, path: parts[1] || '/', t: p.rel_t });
      } else if (m.status) {
        res++; bump(codes, String(m.status));
        var rk = m.ipDst + ':' + m.dp + '|' + m.ipSrc + ':' + m.sp, q = open[rk] && open[rk].shift();
        if (q) rows.push({ method: q.method, host: q.host, path: q.path, status: m.status, ms: Math.max(0, p.rel_t - q.t), request: q.pkt.no, response: p.no });
      }
    });
    var list = function (o) { return Object.keys(o).map(function (k) { return { name: k, count: o[k] }; }).sort(function (a, b) { return b.count - a.count || (a.name < b.name ? -1 : 1); }); };
    var cls = function (lo, hi) { return rows.filter(function (r) { return r.status >= lo && r.status < hi; }).length; };
    return { requests: req, responses: res, repeats: repeats, paired: rows, methods: list(methods), codes: list(codes), client: cls(400, 500), server: cls(500, 600),
      slowest: rows.slice().sort(function (a, b) { return b.ms - a.ms; })[0] || null };
  }

  function dialog(title, body) {
    var old = $('xnet'); if (old) old.remove();
    var el = document.createElement('div');
    el.id = 'xnet'; el.className = 'xdlg';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<button class="x close" type="button" data-xclose aria-label="Close"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<h2 class="xtitle">' + esc(title) + '</h2>' + body + '</div>';
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) el.remove(); });
    document.body.appendChild(el);
    return el;
  }

  function hostsBody() {
    var pk = App.state.packets;
    var hs = hosts(pk).slice(0, 15), hk = handshakes(pk), sm = summary(hk);
    var rows = hs.map(function (r) {
      return '<tr><td class="mono" dir="ltr">' + esc(r.ip) + '</td><td class="num">' + r.sentPackets + ' / ' + fmtBytes(r.sentBytes) + '</td><td class="num">' +
        r.recvPackets + ' / ' + fmtBytes(r.recvBytes) + '</td><td><button class="mini" type="button" data-ip="' + esc(r.ip) + '">' + t('Filter to host') + '</button></td></tr>';
    }).join('');
    var lat;
    if (!sm) lat = '<p>' + t('No TCP handshakes in this capture.') + '</p>';
    else {
      lat = '<div class="xsummary"><div><span>' + t('Handshakes measured') + '</span><b>' + sm.count + '</b></div><div><span>' + t('Fastest') + '</span><b dir="ltr">' + fmtMs(sm.min) +
        '</b></div><div><span>' + t('Median') + '</span><b dir="ltr">' + fmtMs(sm.median) + '</b></div><div><span>' + t('Slowest') + '</span><b dir="ltr">' + fmtMs(sm.max) + '</b></div></div>' +
        '<h3>' + t('Slowest connections') + '</h3><table class="xtable"><tbody>' + hk.slice().sort(function (a, b) { return b.rtt - a.rtt; }).slice(0, 5).map(function (x) {
          return '<tr><td class="mono" dir="ltr">' + esc(x.conn) + '</td><td class="num" dir="ltr">' + fmtMs(x.rtt) + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
    var sz = sizes(pk), mx = Math.max.apply(null, sz.map(function (s) { return s.count; })) || 1;
    var szHtml = '<table class="xtable"><tbody>' + sz.map(function (s) {
      return '<tr><td dir="ltr">' + s.range + '</td><td class="num">' + s.count + '</td><td class="barcell"><span class="bar" style="width:' + (s.count / mx * 100).toFixed(1) + '%"></span></td></tr>';
    }).join('') + '</tbody></table>';
    return ('<h3>' + t('Hosts') + '</h3><table class="xtable"><thead><tr><th>' + t('Host') + '</th><th class="num">' + t('Sent') + '</th><th class="num">' + t('Received') + '</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h3>' + t('TCP handshake time') + '</h3>' + lat + '<h3>' + t('Packet sizes') + '</h3>' + szHtml);
  }

  function dnsBody() {
    var pk = App.state.packets, r = dnsInsights(pk);
    if (!r.queries && !r.replies) return '<p>' + t('No DNS traffic in this capture.') + '</p>';
    var tbl = function (rows) { return '<table class="xtable"><tbody>' + rows.map(function (x) { return '<tr><td class="mono" dir="ltr">' + esc(x.name) + '</td><td class="num" dir="ltr">' + x.v + '</td></tr>'; }).join('') + '</tbody></table>'; };
    var cards = [['Queries', r.queries], ['Answered', r.answered], ['Unanswered', r.unanswered.length], ['Failed replies', r.failed], ['Median', r.median == null ? '-' : fmtMs(r.median)]];
    var body = '<div class="xsummary">' + cards.map(function (c) { return '<div><span>' + t(c[0]) + '</span><b dir="ltr">' + c[1] + '</b></div>'; }).join('') + '</div>' +
      '<h3>' + t('Query types') + '</h3>' + tbl(r.types.map(function (x) { return { name: x.name, v: x.count }; })) +
      '<h3>' + t('Reply codes') + '</h3>' + tbl(r.codes.map(function (x) { return { name: x.name, v: x.count }; })) +
      (r.slowest ? '<h3>' + t('Slowest reply') + '</h3>' + tbl([{ name: r.slowest.name, v: fmtMs(r.slowest.ms) }]) : '') +
      (r.unanswered.length ? '<h3>' + t('Unanswered queries') + '</h3>' + tbl(r.unanswered.slice(0, 10).map(function (x) { return { name: x.name, v: '#' + x.query }; })) : '');
    return body;
  }

  function httpBody() {
    var r = httpInsights(App.state.packets);
    if (!r.requests && !r.responses) return '<p>' + t('No HTTP traffic in this capture.') + '</p>';
    var tbl = function (rows) { return '<table class="xtable"><tbody>' + rows.map(function (x) { return '<tr><td class="mono" dir="ltr">' + esc(x.name) + '</td><td class="num" dir="ltr">' + esc(x.v) + '</td></tr>'; }).join('') + '</tbody></table>'; };
    var cards = [['Requests', r.requests], ['Responses', r.responses], ['Client errors (4xx)', r.client], ['Server errors (5xx)', r.server]];
    if (r.repeats) cards.push(['Repeated (not counted)', r.repeats]);
    var body = '<p class="note">' + t('Unencrypted HTTP') + '</p><div class="xsummary">' + cards.map(function (c) { return '<div><span>' + t(c[0]) + '</span><b dir="ltr">' + c[1] + '</b></div>'; }).join('') + '</div>' +
      '<h3>' + t('Methods') + '</h3>' + tbl(r.methods.map(function (x) { return { name: x.name, v: x.count }; })) +
      '<h3>' + t('Status codes') + '</h3>' + tbl(r.codes.map(function (x) { return { name: x.name, v: x.count }; })) +
      (r.paired.length ? '<h3>' + t('Request') + '</h3>' + tbl(r.paired.slice(0, 15).map(function (x) { return { name: x.method + ' ' + x.host + x.path, v: x.status + ' / ' + fmtMs(x.ms) }; })) : '');
    return body;
  }

  var TABS = [['hosts', 'Hosts', hostsBody], ['dns', 'DNS', dnsBody], ['http', 'HTTP', httpBody]];
  function showInsights(tab) {
    if (!App.state.packets.length) { App.toast(t('Nothing to show.'), true); return; }
    tab = tab || 'hosts';
    var nav = '<div class="xtabs" role="tablist">' + TABS.map(function (x) {
      return '<button type="button" role="tab" class="btn ghost sm xtab" data-tab="' + x[0] + '" aria-selected="' + (x[0] === tab) + '">' + esc(t(x[1])) + '</button>';
    }).join('') + '</div>';
    var cur = TABS.filter(function (x) { return x[0] === tab; })[0] || TABS[0];
    var share = window.TabSharkShareSummary ? '<div class="xactions"><button class="btn ghost" type="button" data-sharesum>' + esc(t('Share analytics by email')) + '</button></div>' : '';
    var el = dialog(t('Insights'), nav + '<div class="xtabbody">' + cur[2]() + '</div>' + share);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-sharesum]')) { el.remove(); window.TabSharkShareSummary.open(); return; }
      var tb = e.target.closest('[data-tab]'); if (tb) { showInsights(tb.getAttribute('data-tab')); return; }
      var b = e.target.closest('[data-ip]'); if (!b) return;
      App.setFilter('ip.addr == ' + b.getAttribute('data-ip')); el.remove();
    });
  }
  function addButton() {
    var wrap = $('xbtns'); if (!wrap || $('xb-insights')) return;
    var btn = document.createElement('button');
    btn.className = 'btn ghost sm'; btn.type = 'button'; btn.id = 'xb-insights'; btn.textContent = t('Insights');
    btn.addEventListener('click', function () { showInsights('hosts'); });
    wrap.appendChild(btn);
  }
  addButton();
  window.TabSharkNetwork = { showInsights: showInsights, hosts: hosts, handshakes: handshakes, summary: summary, sizes: sizes, dnsInsights: dnsInsights, httpInsights: httpInsights };
})();
