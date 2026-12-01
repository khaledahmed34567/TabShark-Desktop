/* TabShark tool kit (web + desktop): turns a small table definition into a Toolbox tool. */
(function () {
  'use strict';
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  var GO = { 'Go to packet': 'اذهب للحزمة', 'Result': 'النتيجة' };
  TB.addAR(GO);
  var REG = {};
  function csvCell(v) { v = String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCsv(d, P) { var a = d.fn(P); return '\ufeff' + [d.cols].concat(a.rows.map(function (r) { return r.c; })).map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
  function define(d) {
    var ar = {}; ar[d.n] = d.ar; ar[d.desc] = d.descAr; Object.keys(d.tr || {}).forEach(function (k) { ar[k] = d.tr[k]; }); d.cols.forEach(function (c) { if (d.tr && d.tr[c]) ar[c] = d.tr[c]; }); TB.addAR(ar);
    TB.register({ id: d.id, g: 'h', n: d.n, form: [], out: function () {
      var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = d.fn(P), h = '<p class="note">' + esc(t(d.desc)) + '</p>';
      if (a.sum && a.sum.length) h += '<p>' + a.sum.map(function (s, i) { return esc(t(s[0])) + ': <b data-xk="' + i + '">' + esc(String(s[1])) + '</b>'; }).join(' &middot; ') + '</p>';
      if (!a.rows.length) return h + '<p>' + esc(t(a.emptyNote || 'Nothing to show for this capture.')) + '</p>';
      var any = a.rows.some(function (r) { return r.idx !== undefined || r.f; });
      h += '<table class="xtable"><thead><tr>' + d.cols.map(function (c) { return '<th>' + esc(t(c)) + '</th>'; }).join('') + (any ? '<th></th>' : '') + '</tr></thead><tbody>';
      h += a.rows.slice(0, 200).map(function (r) { return '<tr>' + r.c.map(function (v, i) { var s = String(v), num = typeof v === 'number', trn = r.tr && r.tr.indexOf(i) >= 0; return '<td' + (num ? ' class="num"' : (/\d+\.\d+|:\d|<->/.test(s) ? ' dir="ltr"' : '')) + '>' + esc(num ? s : t(s)) + '</td>'; }).join('') + (any ? '<td>' + (r.idx !== undefined ? '<button class="btn ghost sm" type="button" data-xk-go="' + r.idx + '">' + esc(t('Go to packet')) + ' #' + r.no + '</button>' : '') + (r.f ? '<button class="btn ghost sm" type="button" data-xk-filter="' + esc(r.f) + '">' + esc(t('Use this filter')) + '</button>' : '') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table>';
      return h + '<p><button class="btn ghost sm" type="button" data-xk-csv="' + d.id + '">' + esc(t('Download CSV')) + '</button></p>';
    } });
    REG[d.id] = d;
  }
  TB.addAR({ 'Use this filter': 'استخدم هذا الفلتر', 'Download CSV': 'تنزيل CSV', 'Nothing to show for this capture.': 'لا شيء لعرضه في هذا الالتقاط.' });
  document.addEventListener('click', function (e) { var f = e.target.closest && e.target.closest('[data-xk-filter]'); if (f) { App.setFilter(f.getAttribute('data-xk-filter')); return; } var g = e.target.closest && e.target.closest('[data-xk-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xk-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-xk-csv]'); if (!b) return; var d = REG[b.getAttribute('data-xk-csv')], P = App.state.packets; if (!d || !P || !P.length) return; var url = URL.createObjectURL(new Blob([toCsv(d, P)], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'tabshark-' + d.id.replace(/^p\d/, '') + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000); });
  window.TabSharkKit = { define: define, toCsv: function (id, P) { return toCsv(REG[id], P); } };
})();
