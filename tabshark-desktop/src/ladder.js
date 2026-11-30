/* TabShark Conversation ladder: a TCP conversation drawn as a ladder (sequence) diagram, one arrow per packet, built only from the
   packets already decoded on this device. Red = retransmission or reset, amber = connection setup or close. Click an arrow to jump to its packet.
   Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!App || !TB) return;
  var esc = TB.esc, t = TB.t, A = TB.A;
  var lang = function () { try { return localStorage.getItem('tabshark.lang') === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var NAMES = [[2, 'SYN'], [1, 'FIN'], [4, 'RST'], [8, 'PSH'], [16, 'ACK']];
  var fl = function (f) { var o = NAMES.filter(function (n) { return f & n[0]; }).map(function (n) { return n[1]; }); return o.length ? o.join(',') : '-'; };
  var secs = function (s) { return s < 1 ? (s * 1000).toFixed(s < 0.01 ? 1 : 0) + ' ms' : s.toFixed(2) + ' s'; };
  var kb = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; };

  /* Pure. Groups TCP packets into conversations (two endpoints, ip:port each), busiest first. */
  function conversations(P, limit) {
    var C = {}, i, p, m, a, b, k;
    for (i = 0; i < P.length; i++) {
      p = P[i]; m = p.m || {}; if (!m.tcp || !m.ipSrc || !m.ipDst) continue;
      a = m.ipSrc + ':' + m.sp; b = m.ipDst + ':' + m.dp;
      k = a < b ? a + '|' + b : b + '|' + a;
      var c = C[k] || (C[k] = { key: k, a: a < b ? a : b, b: a < b ? b : a, pkts: [], bytes: 0, bad: 0 });
      c.pkts.push(p); c.bytes += p.origLen || 0; if (m.retrans || (m.flags & 4)) c.bad++;
    }
    return Object.keys(C).map(function (x) { return C[x]; }).sort(function (x, y) { return (y.bad ? 1 : 0) - (x.bad ? 1 : 0) || y.pkts.length - x.pkts.length; }).slice(0, limit || 8);
  }
  function kind(m) { return m.retrans || (m.flags & 4) ? 'bad' : (m.flags & 3) ? 'setup' : 'data'; }
  var ROW = 26, TOP = 58, XA = 150, XB = 510;
  /* One diagram, at most `max` packets. */
  function diagram(c, max) {
    var rows = c.pkts.slice(0, max), t0 = rows[0].rel_t || 0, h = TOP + rows.length * ROW + 20, i, p, m, y, fromA, x1, x2, dir, lbl, ln, tip;
    var svg = '<svg class="xladder" viewBox="0 0 660 ' + h + '" role="img" aria-label="' + esc(t('Conversation ladder')) + '" dir="ltr">' +
      '<text class="xl-host" x="' + XA + '" y="20" text-anchor="middle">' + esc(c.a) + '</text><text class="xl-host" x="' + XB + '" y="20" text-anchor="middle">' + esc(c.b) + '</text>' +
      '<line class="xl-life" x1="' + XA + '" y1="30" x2="' + XA + '" y2="' + (h - 8) + '"/><line class="xl-life" x1="' + XB + '" y1="30" x2="' + XB + '" y2="' + (h - 8) + '"/>';
    for (i = 0; i < rows.length; i++) {
      p = rows[i]; m = p.m; y = TOP + i * ROW; fromA = (m.ipSrc + ':' + m.sp) === c.a; x1 = fromA ? XA : XB; x2 = fromA ? XB : XA; dir = fromA ? 1 : -1;
      ln = (m.tcp && m.tcp.len) || 0; lbl = fl(m.flags) + (ln ? ' · ' + ln + ' B' : '') + (m.retrans ? ' · ' + t('retransmission') : '');
      tip = '#' + p.no + '  ' + secs((p.rel_t || 0) - t0) + '  ' + lbl;
      svg += '<g class="xl-row ' + kind(m) + '" data-no="' + p.no + '" tabindex="0" role="button" aria-label="' + esc(tip) + '"><title>' + esc(tip) + '</title>' +
        '<rect class="xl-hit" x="0" y="' + (y - ROW / 2) + '" width="660" height="' + ROW + '"/>' +
        '<text class="xl-time" x="6" y="' + (y + 4) + '">+' + esc(secs((p.rel_t || 0) - t0)) + '</text>' +
        '<line class="xl-arrow" x1="' + x1 + '" y1="' + y + '" x2="' + (x2 - dir * 7) + '" y2="' + y + '"/>' +
        '<path class="xl-head" d="M' + x2 + ' ' + y + ' L' + (x2 - dir * 9) + ' ' + (y - 4.5) + ' L' + (x2 - dir * 9) + ' ' + (y + 4.5) + ' Z"/>' +
        '<text class="xl-lbl" x="' + ((XA + XB) / 2) + '" y="' + (y - 5) + '" text-anchor="middle">' + esc(lbl) + '</text></g>';
    }
    return svg + '</svg>';
  }
  function summary(c, shown) {
    var first = c.pkts[0].rel_t || 0, last = c.pkts[c.pkts.length - 1].rel_t || 0, rt = 0, rs = 0;
    c.pkts.forEach(function (p) { if (p.m.retrans) rt++; if (p.m.flags & 4) rs++; });
    return A.cards([['Packets', c.pkts.length], ['Duration', secs(last - first)], ['Retransmissions', rt], ['Resets', rs]]) +
      (c.pkts.length > shown ? '<p class="note">' + esc(t('Showing the first packets')) + ': ' + shown + ' / ' + c.pkts.length + '</p>' : '');
  }
  function render(P, max) {
    var list = conversations(P, 8), ar = lang() === 'ar';
    if (!list.length) return '<p class="note">' + esc(t('No TCP conversations in this capture.')) + '</p>';
    var btns = list.map(function (c, i) {
      return '<button type="button" class="xl-pick' + (i ? '' : ' on') + '" data-lad="' + i + '" dir="ltr"><b>' + esc(c.a) + '</b> &#8644; <b>' + esc(c.b) + '</b><small>' + c.pkts.length + (c.bad ? ' · !' : '') + '</small></button>';
    }).join('');
    var views = list.map(function (c, i) {
      var shown = Math.min(max, c.pkts.length);
      var f = 'tcp.port == ' + c.a.split(':').pop() + ' && ip.addr == ' + c.a.split(':')[0] + ' && ip.addr == ' + c.b.split(':')[0];
      return '<div class="xl-view" data-lad-view="' + i + '"' + (i ? ' hidden' : '') + '>' + summary(c, shown) + '<div class="xl-scroll">' + diagram(c, max) + '</div><p>' + A.fbtn(f, 'Show packets') + ' ' + A.cbtn(c.a + ' <-> ' + c.b) + '</p></div>';
    }).join('');
    return '<div class="xladwrap"><p class="note">' + esc(t('Pick a conversation. Click an arrow to jump to that packet.')) + '</p><div class="xl-picks">' + btns + '</div>' + views +
      '<p class="xlegend"><span class="dot data"></span>' + esc(t('Data')) + ' <span class="dot setup"></span>' + esc(t('Open or close')) + ' <span class="dot bad"></span>' + esc(t('Retransmission or reset')) + '</p></div>';
  }
  function pick(btn) {
    var wrap = btn.closest('.xladwrap'); if (!wrap) return; var i = btn.getAttribute('data-lad');
    Array.prototype.forEach.call(wrap.querySelectorAll('.xl-pick'), function (b) { b.classList.toggle('on', b === btn); });
    Array.prototype.forEach.call(wrap.querySelectorAll('.xl-view'), function (v) { v.hidden = v.getAttribute('data-lad-view') !== i; });
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.xladwrap .xl-pick'); if (b) pick(b); });
  document.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var r = e.target.closest && e.target.closest('.xladwrap .xl-row'); if (r) { e.preventDefault(); r.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });

  TB.addAR({ 'Conversation ladder': 'مخطط المحادثة', 'Packets to draw': 'عدد الحزم المرسومة', '30 packets': '30 حزمة', '60 packets': '60 حزمة', '120 packets': '120 حزمة',
    'No TCP conversations in this capture.': 'لا توجد محادثات TCP في هذا الالتقاط.', 'Pick a conversation. Click an arrow to jump to that packet.': 'اختر محادثة. اضغط على سهم للانتقال إلى حزمته.',
    'Showing the first packets': 'عرض أول الحزم', 'Data': 'بيانات', 'Open or close': 'فتح أو إغلاق', 'Retransmission or reset': 'إعادة إرسال أو إعادة ضبط', 'retransmission': 'إعادة إرسال', 'Resets': 'إعادة الضبط' });
  TB.register({ id: 'ladder', g: 'v', n: 'Conversation ladder', form: [{ id: 'max', label: 'Packets to draw', def: '60 packets', type: 'select', opts: ['30 packets', '60 packets', '120 packets'] }],
    out: function (v) { if (!App.state.packets || !App.state.packets.length) return TB.needCap()(); return render(App.state.packets, Number(String(v.max).replace(/\D/g, '')) || 60); } });
  window.TabSharkLadder = { conversations: conversations, diagram: diagram, render: render };
})();
