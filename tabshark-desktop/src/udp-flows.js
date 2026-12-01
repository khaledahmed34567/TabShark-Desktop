/* TabShark UDP flows (web + desktop): every UDP conversation with packets, bytes, duration, direction and a one-way / two-way verdict. */
(function () {
  'use strict';
  function analyze(P) {
    var C = {}, order = [];
    P.forEach(function (p, idx) {
      var m = p.m || {}; if (m.l4 !== 'udp' || !m.ipSrc) return;
      var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, key = a < b ? a + '|' + b : b + '|' + a, c = C[key];
      if (!c) { c = C[key] = { key: key, a: a, b: b, first: p.no, firstIdx: idx, t0: p.rel_t, t1: p.rel_t, ab: 0, ba: 0, bytes: 0, proto: m.proto || 'UDP' }; order.push(key); }
      if (a === c.a) c.ab++; else c.ba++;
      c.bytes += p.origLen || 0; if (p.rel_t > c.t1) c.t1 = p.rel_t; if (m.proto && m.proto !== 'UDP') c.proto = m.proto;
    });
    var rows = order.map(function (k) { var c = C[k]; c.packets = c.ab + c.ba; c.dur = c.t1 - c.t0; c.oneway = c.ba === 0 || c.ab === 0; return c; });
    return { rows: rows, oneway: rows.filter(function (r) { return r.oneway; }).length, packets: rows.reduce(function (n, r) { return n + r.packets; }, 0) };
  }
  window.TabSharkUdpFlows = { analyze: analyze };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'UDP flows': 'تدفقات UDP', 'Flows': 'التدفقات', 'One-way (no reply)': 'اتجاه واحد (بدون رد)', 'Two-way': 'اتجاهان', 'One-way': 'اتجاه واحد', 'Endpoint A': 'الطرف أ', 'Endpoint B': 'الطرف ب', 'Duration (s)': 'المدة (ث)', 'Go to first packet': 'اذهب لأول حزمة', 'No UDP traffic in this capture.': 'لا توجد حركة UDP في هذا الالتقاط.', 'Direction': 'الاتجاه', 'Protocol': 'البروتوكول', 'Packets': 'الحزم', 'Bytes': 'البايتات' });
  TB.register({ id: 'udpflows', g: 'h', n: 'UDP flows', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = analyze(P); if (!a.rows.length) return '<p>' + esc(t('No UDP traffic in this capture.')) + '</p>';
    return '<p>' + esc(t('Flows')) + ': <b data-xuf="n">' + a.rows.length + '</b> &middot; ' + esc(t('One-way (no reply)')) + ': <b data-xuf="o">' + a.oneway + '</b></p>' +
      '<table class="xtable"><thead><tr><th>' + esc(t('Endpoint A')) + '</th><th>' + esc(t('Endpoint B')) + '</th><th>' + esc(t('Protocol')) + '</th><th class="num">' + esc(t('Packets')) + '</th><th class="num">' + esc(t('Bytes')) + '</th><th class="num">' + esc(t('Duration (s)')) + '</th><th>' + esc(t('Direction')) + '</th><th></th></tr></thead><tbody>' + a.rows.map(function (r) {
        return '<tr><td dir="ltr">' + esc(r.a) + '</td><td dir="ltr">' + esc(r.b) + '</td><td>' + esc(r.proto) + '</td><td class="num">' + r.packets + ' (' + r.ab + '/' + r.ba + ')</td><td class="num">' + r.bytes + '</td><td class="num">' + r.dur.toFixed(3) + '</td><td>' + esc(t(r.oneway ? 'One-way' : 'Two-way')) + '</td><td><button class="btn ghost sm" type="button" data-xuf-go="' + r.firstIdx + '">' + esc(t('Go to first packet')) + ' #' + r.first + '</button></td></tr>'; }).join('') + '</tbody></table>';
  } });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-xuf-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xuf-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
})();
