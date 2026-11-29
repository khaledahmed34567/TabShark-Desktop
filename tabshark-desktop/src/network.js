/* TabShark network view: Hosts (who sent and received how much) and TCP handshake latency.
   Works on packets already decoded on the device. Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  if (!App) return;
  var $ = function (id) { return document.getElementById(id); };
  var AR = {
    'Hosts and latency': 'الأجهزة وزمن الاستجابة', 'Hosts': 'الأجهزة', 'Host': 'الجهاز',
    'Sent': 'مُرسَل', 'Received': 'مُستقبَل', 'Packets': 'الحزم', 'Bytes': 'البايتات',
    'TCP handshake time': 'زمن مصافحة TCP', 'Handshakes measured': 'مصافحات تم قياسها',
    'Fastest': 'الأسرع', 'Median': 'الوسيط', 'Slowest': 'الأبطأ',
    'No TCP handshakes in this capture.': 'لا توجد مصافحات TCP في هذا الالتقاط.',
    'Slowest connections': 'أبطأ الاتصالات', 'Connection': 'الاتصال', 'Filter to host': 'فلتر لهذا الجهاز',
    'Packet sizes': 'أحجام الحزم', 'Nothing to show.': 'لا يوجد ما يُعرض.'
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

  function show() {
    var pk = App.state.packets;
    if (!pk.length) { App.toast(t('Nothing to show.'), true); return; }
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
    var el = dialog(t('Hosts and latency'),
      '<h3>' + t('Hosts') + '</h3><table class="xtable"><thead><tr><th>' + t('Host') + '</th><th class="num">' + t('Sent') + '</th><th class="num">' + t('Received') + '</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<h3>' + t('TCP handshake time') + '</h3>' + lat + '<h3>' + t('Packet sizes') + '</h3>' + szHtml);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ip]'); if (!b) return;
      App.setFilter('ip.addr == ' + b.getAttribute('data-ip')); el.remove();
    });
  }

  function addButton() {
    var wrap = $('xbtns'); if (!wrap || $('xb-net')) return;
    var btn = document.createElement('button');
    btn.className = 'btn ghost sm'; btn.type = 'button'; btn.id = 'xb-net'; btn.textContent = t('Hosts and latency');
    btn.addEventListener('click', show);
    wrap.appendChild(btn);
  }
  addButton();
  window.TabSharkNetwork = { hosts: hosts, handshakes: handshakes, summary: summary, sizes: sizes };
})();
