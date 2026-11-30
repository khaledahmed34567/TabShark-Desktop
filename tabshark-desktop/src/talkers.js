/* TabShark Top talkers: a bar chart of the busiest IP addresses, split into data sent and data received, ranked by bytes or packets.
   Built only from the packets already decoded on this device. Click a bar's button to filter the packet list to that address. Nothing leaves the device. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox;
  if (!App || !TB) return;
  var esc = TB.esc, t = TB.t, A = TB.A;
  var kb = function (n) { return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB'; };

  /* Pure. Per IP: bytes and packets sent and received. Sorted by `by` ('bytes' | 'packets'), at most `limit` rows. */
  function talkers(P, by, limit) {
    var H = {}, i, p, m, len, a, b;
    for (i = 0; i < P.length; i++) {
      p = P[i]; m = p.m || {}; if (!m.ipSrc || !m.ipDst) continue; len = p.origLen || 0;
      a = H[m.ipSrc] || (H[m.ipSrc] = { ip: m.ipSrc, sentB: 0, recvB: 0, sentP: 0, recvP: 0 });
      b = H[m.ipDst] || (H[m.ipDst] = { ip: m.ipDst, sentB: 0, recvB: 0, sentP: 0, recvP: 0 });
      a.sentB += len; a.sentP++; b.recvB += len; b.recvP++;
    }
    var key = by === 'packets' ? function (h) { return h.sentP + h.recvP; } : function (h) { return h.sentB + h.recvB; };
    return Object.keys(H).map(function (k) { return H[k]; }).sort(function (x, y) { return key(y) - key(x) || (x.ip < y.ip ? -1 : 1); }).slice(0, limit || 10);
  }
  function render(P, by, limit) {
    var list = talkers(P, by, limit), pk = by === 'packets';
    if (!list.length) return '<p class="note">' + esc(t('No IP traffic in this capture.')) + '</p>';
    var sv = function (h) { return pk ? h.sentP : h.sentB; }, rv = function (h) { return pk ? h.recvP : h.recvB; };
    var max = Math.max.apply(null, list.map(function (h) { return sv(h) + rv(h); })) || 1;
    var fmt = function (n) { return pk ? String(n) : kb(n); };
    var rows = list.map(function (h, i) {
      var s = sv(h), r = rv(h), ws = (s / max * 100).toFixed(2), wr = (r / max * 100).toFixed(2);
      return '<div class="xtk-row" dir="ltr"><button type="button" class="xtk-ip" data-tk-ip="' + esc(h.ip) + '" title="' + esc(t('Show packets')) + '">' + (i + 1) + '. ' + esc(h.ip) + '</button>' +
        '<div class="xtk-bar" role="img" aria-label="' + esc(h.ip + ': ' + t('Sent') + ' ' + fmt(s) + ', ' + t('Received') + ' ' + fmt(r)) + '"><span class="xtk-s" style="width:' + ws + '%"></span><span class="xtk-r" style="width:' + wr + '%"></span></div>' +
        '<span class="xtk-n">' + esc(fmt(s + r)) + '</span></div>';
    }).join('');
    return '<div class="xtkwrap"><p class="note">' + esc(t('The busiest addresses. Click an address to filter the packet list to it.')) + '</p>' + rows +
      '<p class="xlegend"><span class="dot xtk-ds"></span>' + esc(t('Sent')) + ' <span class="dot xtk-dr"></span>' + esc(t('Received')) + '</p></div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.xtkwrap .xtk-ip'); if (!b) return;
    var f = document.getElementById('filter'); if (!f) return;
    f.value = 'ip.addr == ' + b.getAttribute('data-tk-ip'); f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    document.querySelectorAll('.xdlg').forEach(function (x) { x.remove(); });
  });
  TB.addAR({ 'Top talkers': 'أكثر الأجهزة نشاطًا', 'Rank by': 'الترتيب حسب', 'Bytes': 'البايتات', 'Packets': 'الحزم', 'Show top': 'عرض الأعلى', '5 addresses': '5 عناوين', '10 addresses': '10 عناوين', '20 addresses': '20 عنوانًا',
    'No IP traffic in this capture.': 'لا توجد حركة IP في هذا الالتقاط.', 'The busiest addresses. Click an address to filter the packet list to it.': 'أنشط العناوين. اضغط على عنوان لتصفية قائمة الحزم عليه.', 'Sent': 'مُرسَل', 'Received': 'مُستلَم', 'Show packets': 'عرض الحزم' });
  TB.register({ id: 'talkers', g: 'v', n: 'Top talkers', form: [{ id: 'by', label: 'Rank by', def: 'Bytes', type: 'select', opts: ['Bytes', 'Packets'] }, { id: 'n', label: 'Show top', def: '10 addresses', type: 'select', opts: ['5 addresses', '10 addresses', '20 addresses'] }],
    out: function (v) { if (!App.state.packets || !App.state.packets.length) return TB.needCap()(); return render(App.state.packets, /pack|حزم/i.test(String(v.by)) ? 'packets' : 'bytes', Number(String(v.n).replace(/\D/g, '')) || 10); } });
  window.TabSharkTalkers = { talkers: talkers, render: render };
})();
