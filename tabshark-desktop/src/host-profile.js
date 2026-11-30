/* TabShark host profile (web + desktop): pick an IP address and see everything the capture shows about it. */
(function () {
  'use strict';
  function profile(P, ip) {
    var h = { ip: ip, sentPk: 0, recvPk: 0, sentB: 0, recvB: 0, protos: {}, peers: {}, ports: {}, names: {}, sni: {}, macs: {}, ttl: {}, first: null, last: null, problems: 0 };
    P.forEach(function (p) {
      var m = p.m || {}, out = m.ipSrc === ip, inn = m.ipDst === ip; if (!out && !inn) return; var len = p.origLen || 0;
      if (out) { h.sentPk++; h.sentB += len; if (m.ethSrc) h.macs[m.ethSrc] = (h.macs[m.ethSrc] || 0) + 1; if (m.ttl !== undefined && m.ttl !== null) h.ttl[m.ttl] = (h.ttl[m.ttl] || 0) + 1; } else { h.recvPk++; h.recvB += len; }
      var peer = out ? m.ipDst : m.ipSrc; if (peer) h.peers[peer] = (h.peers[peer] || 0) + len;
      var pr = String(m.proto || 'other'); h.protos[pr] = (h.protos[pr] || 0) + 1;
      var port = out ? m.sp : m.dp; if (port) { var k = (m.l4 || '') + ' ' + port; h.ports[k] = (h.ports[k] || 0) + 1; }
      if (out && m.dnsNames && /query 0x/.test(m.info || '') && !/response/.test(m.info || '')) m.dnsNames.forEach(function (n) { h.names[n] = (h.names[n] || 0) + 1; });
      if (out && m.sni) h.sni[m.sni] = (h.sni[m.sni] || 0) + 1;
      if (m.error) h.problems++;
      if (h.first === null) h.first = p.rel_t; h.last = p.rel_t;
    });
    var top = function (o, n) { return Object.keys(o).map(function (k) { return { name: k, n: o[k] }; }).sort(function (a, b) { return b.n - a.n || (a.name < b.name ? -1 : 1); }).slice(0, n || 8); };
    return { ip: ip, sent: { packets: h.sentPk, bytes: h.sentB }, recv: { packets: h.recvPk, bytes: h.recvB }, protos: top(h.protos), peers: top(h.peers), ports: top(h.ports), names: top(h.names), sni: top(h.sni), macs: top(h.macs, 3), ttl: top(h.ttl, 3), first: h.first, last: h.last, problems: h.problems, found: h.sentPk + h.recvPk > 0 };
  }
  function hosts(P) { var c = {}; P.forEach(function (p) { var m = p.m || {}; [m.ipSrc, m.ipDst].forEach(function (x) { if (x) c[x] = (c[x] || 0) + 1; }); }); return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || (a < b ? -1 : 1); }); }
  window.TabSharkHostProfile = { profile: profile, hosts: hosts };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t, F = TB.fmtBytes || String;
  TB.addAR({ 'Host profile': 'ملف الجهاز', 'IP address (empty = busiest host)': 'عنوان IP (فارغ = الأكثر نشاطًا)', 'Sent': 'أرسل', 'Received': 'استقبل', 'Protocols': 'البروتوكولات', 'Talks to': 'يتحدث مع', 'Ports used': 'المنافذ المستخدمة', 'DNS names asked': 'أسماء DNS المطلوبة', 'TLS server names': 'أسماء خوادم TLS', 'MAC addresses': 'عناوين MAC', 'TTL values': 'قيم TTL', 'Problems': 'مشاكل', 'This address does not appear in the capture.': 'هذا العنوان غير موجود في الالتقاط.', 'Packets': 'الحزم' });
  function list(title, rows, bytes) { if (!rows.length) return ''; return '<h4>' + esc(t(title)) + '</h4><table class="xtable"><tbody>' + rows.map(function (r) { return '<tr><td dir="ltr">' + esc(r.name) + '</td><td class="num" dir="ltr">' + (bytes ? esc(F(r.n)) : r.n) + '</td></tr>'; }).join('') + '</tbody></table>'; }
  TB.register({ id: 'hostprofile', g: 'v', n: 'Host profile', form: [{ id: 'ip', label: 'IP address (empty = busiest host)', def: '', type: 'text' }], out: function (v) {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var ip = String(v.ip || '').trim() || hosts(P)[0]; if (!ip) return '<p>' + esc(t('This address does not appear in the capture.')) + '</p>';
    var r = profile(P, ip); if (!r.found) return '<p>' + esc(t('This address does not appear in the capture.')) + '</p>';
    return '<div class="xsummary"><div><span>IP</span><b dir="ltr" data-xhp="ip">' + esc(ip) + '</b></div><div><span>' + esc(t('Sent')) + '</span><b dir="ltr" data-xhp="sent">' + r.sent.packets + ' / ' + esc(F(r.sent.bytes)) + '</b></div><div><span>' + esc(t('Received')) + '</span><b dir="ltr" data-xhp="recv">' + r.recv.packets + ' / ' + esc(F(r.recv.bytes)) + '</b></div><div><span>' + esc(t('Problems')) + '</span><b>' + r.problems + '</b></div></div>' +
      list('Protocols', r.protos) + list('Talks to', r.peers, true) + list('Ports used', r.ports) + list('DNS names asked', r.names) + list('TLS server names', r.sni) + list('MAC addresses', r.macs) + list('TTL values', r.ttl);
  } });
})();
