/* TabShark performance tools (web + desktop): Throughput per conversation and Jitter / inter-arrival timing. */
(function () {
  'use strict';
  function convs(P) {
    var C = {}, order = [];
    P.forEach(function (p, idx) {
      var m = p.m || {}; if (!m.ipSrc || (m.l4 !== 'tcp' && m.l4 !== 'udp')) return;
      var a = m.ipSrc + ':' + m.sp, b = m.ipDst + ':' + m.dp, key = m.l4 + ' ' + (a < b ? a + ' <-> ' + b : b + ' <-> ' + a), c = C[key];
      if (!c) { c = C[key] = { key: key, l4: m.l4, first: p.no, firstIdx: idx, ts: [], bytes: 0, sec: {} }; order.push(key); }
      var len = p.origLen || 0; c.ts.push(p.rel_t); c.bytes += len; var s = Math.floor(p.rel_t); c.sec[s] = (c.sec[s] || 0) + len;
    });
    return order.map(function (k) { return C[k]; });
  }
  function throughput(P) {
    var rows = convs(P).map(function (c) {
      var t0 = c.ts[0], t1 = c.ts[c.ts.length - 1], d = t1 - t0, peak = 0; Object.keys(c.sec).forEach(function (s) { if (c.sec[s] > peak) peak = c.sec[s]; });
      return { key: c.key, first: c.first, firstIdx: c.firstIdx, packets: c.ts.length, bytes: c.bytes, dur: d, avgKbps: d > 0 ? c.bytes * 8 / d / 1000 : 0, peakKbps: peak * 8 / 1000 };
    });
    rows.sort(function (a, b) { return b.bytes - a.bytes; });
    return { rows: rows, total: rows.reduce(function (n, r) { return n + r.bytes; }, 0) };
  }
  function jitter(P) {
    var rows = [];
    convs(P).forEach(function (c) {
      if (c.ts.length < 4) return; var g = [], i; for (i = 1; i < c.ts.length; i++) g.push((c.ts[i] - c.ts[i - 1]) * 1000);
      var mean = g.reduce(function (x, y) { return x + y; }, 0) / g.length, v = g.reduce(function (x, y) { return x + (y - mean) * (y - mean); }, 0) / g.length, j = 0;
      for (i = 1; i < g.length; i++) j += Math.abs(g[i] - g[i - 1]); j = g.length > 1 ? j / (g.length - 1) : 0;
      rows.push({ key: c.key, first: c.first, firstIdx: c.firstIdx, packets: c.ts.length, mean: mean, sd: Math.sqrt(v), max: Math.max.apply(null, g), jitter: j });
    });
    rows.sort(function (a, b) { return b.jitter - a.jitter; });
    return { rows: rows };
  }
  window.TabSharkPerf = { throughput: throughput, jitter: jitter, convs: convs };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'Throughput': 'معدل النقل', 'Jitter': 'التذبذب الزمني', 'Conversation': 'المحادثة', 'Packets': 'الحزم', 'Bytes': 'البايتات', 'Duration (s)': 'المدة (ث)', 'Average kbit/s': 'المتوسط كيلوبت/ث', 'Peak kbit/s (1 s)': 'الذروة كيلوبت/ث (ثانية)', 'Total bytes': 'إجمالي البايتات', 'Go to first packet': 'اذهب لأول حزمة', 'Mean gap (ms)': 'متوسط الفاصل (م.ث)', 'Std dev (ms)': 'الانحراف (م.ث)', 'Longest gap (ms)': 'أطول فاصل (م.ث)', 'Jitter (ms)': 'التذبذب (م.ث)', 'Needs at least 4 packets in a conversation.': 'يلزم 4 حزم على الأقل في المحادثة.', 'No TCP or UDP conversations in this capture.': 'لا توجد محادثات TCP أو UDP في هذا الالتقاط.', 'Jitter is the average change between one gap and the next. High values mean uneven timing (bad for voice and video).': 'التذبذب هو متوسط التغير بين فاصل والذي يليه. القيم العالية تعني توقيتاً غير منتظم (سيئ للصوت والفيديو).' });
  function go(r) { return '<td><button class="btn ghost sm" type="button" data-xpf-go="' + r.firstIdx + '">' + esc(t('Go to first packet')) + ' #' + r.first + '</button></td>'; }
  TB.register({ id: 'throughput', g: 'h', n: 'Throughput', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = throughput(P); if (!a.rows.length) return '<p>' + esc(t('No TCP or UDP conversations in this capture.')) + '</p>';
    return '<p>' + esc(t('Total bytes')) + ': <b data-xpf="total">' + a.total + '</b></p><table class="xtable"><thead><tr><th>' + esc(t('Conversation')) + '</th><th class="num">' + esc(t('Packets')) + '</th><th class="num">' + esc(t('Bytes')) + '</th><th class="num">' + esc(t('Duration (s)')) + '</th><th class="num">' + esc(t('Average kbit/s')) + '</th><th class="num">' + esc(t('Peak kbit/s (1 s)')) + '</th><th></th></tr></thead><tbody>' +
      a.rows.slice(0, 50).map(function (r) { return '<tr><td dir="ltr">' + esc(r.key) + '</td><td class="num">' + r.packets + '</td><td class="num">' + r.bytes + '</td><td class="num">' + r.dur.toFixed(3) + '</td><td class="num">' + r.avgKbps.toFixed(1) + '</td><td class="num">' + r.peakKbps.toFixed(1) + '</td>' + go(r) + '</tr>'; }).join('') + '</tbody></table>';
  } });
  TB.register({ id: 'jitter', g: 'h', n: 'Jitter', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = jitter(P); if (!a.rows.length) return '<p>' + esc(t('Needs at least 4 packets in a conversation.')) + '</p>';
    return '<p>' + esc(t('Jitter is the average change between one gap and the next. High values mean uneven timing (bad for voice and video).')) + '</p><table class="xtable"><thead><tr><th>' + esc(t('Conversation')) + '</th><th class="num">' + esc(t('Packets')) + '</th><th class="num">' + esc(t('Mean gap (ms)')) + '</th><th class="num">' + esc(t('Std dev (ms)')) + '</th><th class="num">' + esc(t('Longest gap (ms)')) + '</th><th class="num">' + esc(t('Jitter (ms)')) + '</th><th></th></tr></thead><tbody>' +
      a.rows.slice(0, 50).map(function (r) { return '<tr><td dir="ltr">' + esc(r.key) + '</td><td class="num">' + r.packets + '</td><td class="num">' + r.mean.toFixed(2) + '</td><td class="num">' + r.sd.toFixed(2) + '</td><td class="num">' + r.max.toFixed(2) + '</td><td class="num"><b data-xpf="j">' + r.jitter.toFixed(2) + '</b></td>' + go(r) + '</tr>'; }).join('') + '</tbody></table>';
  } });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-xpf-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xpf-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
})();
