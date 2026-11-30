/* TabShark Network map: who talks to whom, drawn from the packets already decoded on this device.
   Bigger circle = more traffic. Thicker line = more bytes between two hosts. Red ring = named in a Threat hunt finding.
   Click a host for its details. Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!App || !TB) return;
  var esc = TB.esc, t = TB.t, A = TB.A;
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var isPrivate = function (ip) { return window.TabSharkHunt ? window.TabSharkHunt.isPrivate(ip) : /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(ip); };

  /* Pure: build the graph. Returns { nodes, edges, totalHosts, shown } */
  function graph(P, limit, flagged) {
    var H = {}, E = {}, i, p, m;
    limit = limit || 20; flagged = flagged || {};
    for (i = 0; i < P.length; i++) {
      p = P[i]; m = p.m || {}; if (!m.ipSrc || !m.ipDst || m.ipSrc === m.ipDst) continue;
      [m.ipSrc, m.ipDst].forEach(function (ip) { var h = H[ip] || (H[ip] = { ip: ip, bytes: 0, pkts: 0, sent: 0, peers: {}, first: p.no, ports: {} }); h.bytes += p.origLen; h.pkts++; });
      H[m.ipSrc].sent += p.origLen; H[m.ipSrc].peers[m.ipDst] = (H[m.ipSrc].peers[m.ipDst] || 0) + p.origLen; H[m.ipDst].peers[m.ipSrc] = (H[m.ipDst].peers[m.ipSrc] || 0) + p.origLen;
      if (m.dp && (m.tcp || m.l4 === 'udp')) H[m.ipDst].ports[m.dp] = (H[m.ipDst].ports[m.dp] || 0) + 1;
      var k = m.ipSrc < m.ipDst ? m.ipSrc + '|' + m.ipDst : m.ipDst + '|' + m.ipSrc;
      var e = E[k] || (E[k] = { a: m.ipSrc < m.ipDst ? m.ipSrc : m.ipDst, b: m.ipSrc < m.ipDst ? m.ipDst : m.ipSrc, bytes: 0, pkts: 0 }); e.bytes += p.origLen; e.pkts++;
    }
    var all = Object.keys(H).map(function (k) { return H[k]; }).sort(function (a, b) { return b.bytes - a.bytes; });
    var keep = all.slice(0, limit), have = {}; keep.forEach(function (h) { have[h.ip] = 1; });
    all.slice(limit).forEach(function (h) { if (flagged[h.ip] && keep.length < limit + 6) { keep.push(h); have[h.ip] = 1; } });
    keep.forEach(function (h) { h.priv = isPrivate(h.ip); h.flag = flagged[h.ip] || null; });
    var edges = Object.keys(E).map(function (k) { return E[k]; }).filter(function (e) { return have[e.a] && have[e.b]; });
    return { nodes: keep, edges: edges, totalHosts: all.length, shown: keep.length };
  }
  function flaggedHosts(P) {
    var f = {}; if (!window.TabSharkHunt) return f;
    var ar = lang() === 'ar';
    window.TabSharkHunt.analyze(P).findings.forEach(function (x) {
      ['src', 'dst', 'ip'].forEach(function (k) { if (x.args && x.args[k]) { (f[x.args[k]] = f[x.args[k]] || []).push(x.id); } });
    });
    return f;
  }
  function layout(nodes) {
    var cx = 330, cy = 250, R = 175, n = nodes.length, order = nodes.slice().sort(function (a, b) { return (b.priv - a.priv) || (b.bytes - a.bytes); });
    order.forEach(function (h, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / n; h.x = cx + R * Math.cos(a); h.y = cy + R * Math.sin(a); h.ang = a; });
    return order;
  }
  function kb(n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function render(P, limit) {
    var fl = flaggedHosts(P), g = graph(P, limit, fl), ar = lang() === 'ar';
    if (!g.nodes.length) return A.none();
    var order = layout(g.nodes), pos = {}; order.forEach(function (h) { pos[h.ip] = h; });
    var mxB = Math.max.apply(null, g.nodes.map(function (h) { return h.bytes; })) || 1, mxE = Math.max.apply(null, g.edges.map(function (e) { return e.bytes; })) || 1;
    var svg = '<svg class="xmap" viewBox="0 0 660 500" role="img" aria-label="' + esc(t('Network map')) + '" dir="ltr">';
    g.edges.forEach(function (e) { var a = pos[e.a], b = pos[e.b]; svg += '<line class="xedge" data-a="' + esc(e.a) + '" data-b="' + esc(e.b) + '" x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) + '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) + '" stroke-width="' + (1 + 5 * Math.sqrt(e.bytes / mxE)).toFixed(1) + '"><title>' + esc(e.a + ' - ' + e.b + ': ' + kb(e.bytes)) + '</title></line>'; });
    order.forEach(function (h) {
      var r = 7 + 17 * Math.sqrt(h.bytes / mxB), lx = h.x + Math.cos(h.ang) * (r + 8), ly = h.y + Math.sin(h.ang) * (r + 8) + 4, anchor = Math.cos(h.ang) > 0.25 ? 'start' : Math.cos(h.ang) < -0.25 ? 'end' : 'middle';
      svg += '<g class="xnode ' + (h.priv ? 'in' : 'out') + (h.flag ? ' flag' : '') + '" data-node="' + esc(h.ip) + '" tabindex="0" role="button" aria-label="' + esc(h.ip) + '"><circle cx="' + h.x.toFixed(1) + '" cy="' + h.y.toFixed(1) + '" r="' + r.toFixed(1) + '"/>' + (h.flag ? '<circle class="ring" cx="' + h.x.toFixed(1) + '" cy="' + h.y.toFixed(1) + '" r="' + (r + 4).toFixed(1) + '"/>' : '') + '<text x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + anchor + '">' + esc(h.ip) + '</text></g>';
    });
    svg += '</svg>';
    var legend = '<p class="xlegend"><span class="dot in"></span>' + esc(t('Inside (private address)')) + ' <span class="dot out"></span>' + esc(t('Outside (internet)')) + ' <span class="dot flag"></span>' + esc(t('Named in a Threat hunt finding')) + '</p>';
    var info = order.map(function (h) {
      var peers = Object.keys(h.peers).sort(function (a, b) { return h.peers[b] - h.peers[a]; }).slice(0, 5);
      var ports = Object.keys(h.ports).sort(function (a, b) { return h.ports[b] - h.ports[a]; }).slice(0, 4);
      return '<div class="xmapinfo" data-for="' + esc(h.ip) + '" hidden><h4 dir="ltr">' + esc(h.ip) + '</h4>' +
        A.cards([['Packets', h.pkts], ['Bytes', kb(h.bytes)], ['Sent', kb(h.sent)], ['Talks to', Object.keys(h.peers).length]]) +
        '<p class="note">' + esc(t(h.priv ? 'Inside (private address)' : 'Outside (internet)')) + (h.flag ? ' · ' + esc(t('Named in a Threat hunt finding')) : '') + '</p>' +
        '<p>' + esc(t('Top peers')) + ': ' + peers.map(function (ip) { return A.mono(ip) + ' (' + kb(h.peers[ip]) + ')'; }).join(', ') + '</p>' +
        (ports.length ? '<p>' + esc(t('Ports it receives on')) + ': ' + ports.map(function (x) { return A.mono(x); }).join(', ') + '</p>' : '') +
        '<p>' + A.fbtn('ip.addr == ' + h.ip, 'Show packets') + ' ' + A.jbtn(h.first) + ' ' + A.cbtn(h.ip) + '</p></div>';
    }).join('');
    var note = g.totalHosts > g.shown ? '<p class="note">' + esc(t('Showing the busiest hosts')) + ': ' + g.shown + ' / ' + g.totalHosts + '</p>' : '';
    return '<div class="xmapwrap">' + svg + legend + note + '<div class="xmappanel"><p class="note">' + esc(t('Click a host to see its details.')) + '</p></div>' + info + '</div>';
  }
  /* click or Enter on a node: show its panel, dim unrelated lines */
  function pick(node) {
    var wrap = node.closest('.xmapwrap'); if (!wrap) return;
    var ip = node.getAttribute('data-node'), panel = wrap.querySelector('.xmappanel'), src = wrap.querySelector('.xmapinfo[data-for="' + ip.replace(/"/g, '') + '"]');
    Array.prototype.forEach.call(wrap.querySelectorAll('.xnode'), function (n) { n.classList.toggle('sel', n === node); });
    Array.prototype.forEach.call(wrap.querySelectorAll('.xedge'), function (e) { var on = e.getAttribute('data-a') === ip || e.getAttribute('data-b') === ip; e.classList.toggle('on', on); e.classList.toggle('dim', !on); });
    if (src) panel.innerHTML = src.innerHTML;
  }
  document.addEventListener('click', function (e) { var n = e.target.closest && e.target.closest('.xmapwrap .xnode'); if (n) pick(n); });
  document.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var n = e.target.closest && e.target.closest('.xmapwrap .xnode'); if (n) { e.preventDefault(); pick(n); } });

  TB.addAR({ 'Visual tools': 'أدوات مرئية', 'Network map': 'خريطة الشبكة', 'Hosts to show': 'عدد الأجهزة المعروضة', 'Inside (private address)': 'داخلي (عنوان خاص)', 'Outside (internet)': 'خارجي (الإنترنت)',
    'Named in a Threat hunt finding': 'مذكور في نتيجة صيد التهديدات', 'Click a host to see its details.': 'اضغط على جهاز لرؤية تفاصيله.', 'Showing the busiest hosts': 'الأجهزة الأكثر نشاطًا المعروضة', 'Top peers': 'أكثر الأجهزة اتصالًا به',
    'Ports it receives on': 'المنافذ التي يستقبل عليها', 'Sent': 'المُرسَل', 'Talks to': 'يتصل بـ', 'Top 12': 'أعلى 12', 'Top 20': 'أعلى 20', 'Top 30': 'أعلى 30' });
  TB.register({ id: 'netmap', g: 'v', n: 'Network map', form: [{ id: 'limit', label: 'Hosts to show', def: 'Top 20', type: 'select', opts: ['Top 12', 'Top 20', 'Top 30'] }],
    out: function (v) { if (!App.state.packets || !App.state.packets.length) return TB.needCap()(); return render(App.state.packets, Number(String(v.limit).replace(/\D/g, '')) || 20); } });
  window.TabSharkNetMap = { graph: graph, render: render, layout: layout };
})();
