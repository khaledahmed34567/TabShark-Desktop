/* TabShark TCP options and windows (web + desktop): what each side offered in the handshake (MSS, window scale, SACK, timestamps) and how small its window got. */
(function () {
  'use strict';
  function analyze(P) {
    var H = {}, W = {}, hs = [], wins = [];
    P.forEach(function (p, idx) {
      var m = p.m || {}, tc = m.tcp; if (!tc || !m.ipSrc) return; var f = tc.flags || 0, side = m.ipSrc + ':' + m.sp, conn = m.ipSrc + ':' + m.sp < m.ipDst + ':' + m.dp ? m.ipSrc + ':' + m.sp + ' <-> ' + m.ipDst + ':' + m.dp : m.ipDst + ':' + m.dp + ' <-> ' + m.ipSrc + ':' + m.sp;
      if ((f & 2) && !(f & 4)) {
        var o = m.opts || '', mss = /MSS=(\d+)/.exec(o), ws = /WS=(\d+)/.exec(o);
        hs.push({ side: side, kind: (f & 16) ? 'SYN-ACK' : 'SYN', no: p.no, idx: idx, mss: mss ? Number(mss[1]) : null, ws: ws ? Number(ws[1]) : null, sack: /SACK_PERM/.test(o), ts: /TSval=/.test(o), win: tc.win });
      } else if (!(f & 4)) {
        var w = W[side + '>' + conn]; if (!w) { w = W[side + '>' + conn] = { side: side, conn: conn, min: tc.win, max: tc.win, zero: 0, no: p.no, idx: idx, n: 0 }; wins.push(w); }
        w.n++; if (tc.win < w.min) w.min = tc.win; if (tc.win > w.max) w.max = tc.win; if (tc.win === 0 && !(f & 1)) { if (!w.zero) { w.no = p.no; w.idx = idx; } w.zero++; }
      }
    });
    var notes = []; hs.forEach(function (h) { if (h.mss !== null && h.mss < 536) notes.push({ no: h.no, idx: h.idx, text: 'Very small MSS' }); if (!h.sack) notes.push({ no: h.no, idx: h.idx, text: 'No SACK' }); });
    return { handshakes: hs, windows: wins.filter(function (w) { return w.n > 1; }), zero: wins.filter(function (w) { return w.zero > 0; }).length, notes: notes };
  }
  window.TabSharkTcpOptions = { analyze: analyze };
  var App = window.TabSharkInternals, TB = window.TabSharkToolbox; if (!App || !TB) return;
  var esc = TB.esc, t = TB.t;
  TB.addAR({ 'TCP options': 'خيارات TCP', 'Handshake offers': 'ما عرضه كل طرف في التصافح', 'Window sizes': 'أحجام النافذة', 'Side': 'الطرف', 'Type': 'النوع', 'Packet': 'الحزمة', 'Yes': 'نعم', 'No': 'لا', 'Zero-window packets': 'حزم النافذة الصفرية', 'Smallest window': 'أصغر نافذة', 'Largest window': 'أكبر نافذة', 'Connection': 'الاتصال', 'Zero windows': 'نوافذ صفرية', 'Receiver stalled the sender (zero window) in': 'المستقبل أوقف المرسل (نافذة صفر) في', 'connection(s).': 'اتصال.', 'No TCP handshakes in this capture.': 'لا يوجد تصافح TCP في هذا الالتقاط.', 'Go to packet': 'اذهب للحزمة', 'Window scale': 'تحجيم النافذة', 'Timestamps': 'الطوابع الزمنية' });
  function go(i, n) { return '<button class="btn ghost sm" type="button" data-xto-go="' + i + '">' + esc(t('Go to packet')) + ' #' + n + '</button>'; }
  TB.register({ id: 'tcpoptions', g: 'h', n: 'TCP options', form: [], out: function () {
    var P = App.state.packets; if (!P || !P.length) return TB.needCap()(); var a = analyze(P); if (!a.handshakes.length) return '<p>' + esc(t('No TCP handshakes in this capture.')) + '</p>';
    var yn = function (b) { return esc(t(b ? 'Yes' : 'No')); };
    var h = '<h4>' + esc(t('Handshake offers')) + '</h4><table class="xtable"><thead><tr><th>' + esc(t('Side')) + '</th><th>' + esc(t('Type')) + '</th><th class="num">MSS</th><th class="num">' + esc(t('Window scale')) + '</th><th>SACK</th><th>' + esc(t('Timestamps')) + '</th><th class="num">Win</th><th></th></tr></thead><tbody>' +
      a.handshakes.map(function (x) { return '<tr><td dir="ltr">' + esc(x.side) + '</td><td>' + x.kind + '</td><td class="num">' + (x.mss === null ? '' : x.mss) + '</td><td class="num">' + (x.ws === null ? '' : 'x' + x.ws) + '</td><td>' + yn(x.sack) + '</td><td>' + yn(x.ts) + '</td><td class="num">' + x.win + '</td><td>' + go(x.idx, x.no) + '</td></tr>'; }).join('') + '</tbody></table>';
    if (a.windows.length) h += '<h4>' + esc(t('Window sizes')) + '</h4><p>' + esc(t('Zero-window packets')) + ': <b data-xto="z">' + a.zero + '</b></p><table class="xtable"><thead><tr><th>' + esc(t('Side')) + '</th><th>' + esc(t('Connection')) + '</th><th class="num">' + esc(t('Smallest window')) + '</th><th class="num">' + esc(t('Largest window')) + '</th><th class="num">' + esc(t('Zero windows')) + '</th><th></th></tr></thead><tbody>' +
      a.windows.map(function (w) { return '<tr><td dir="ltr">' + esc(w.side) + '</td><td dir="ltr">' + esc(w.conn) + '</td><td class="num">' + w.min + '</td><td class="num">' + w.max + '</td><td class="num">' + w.zero + '</td><td>' + go(w.idx, w.no) + '</td></tr>'; }).join('') + '</tbody></table>';
    return h;
  } });
  document.addEventListener('click', function (e) { var g = e.target.closest && e.target.closest('[data-xto-go]'); if (!g) return; var idx = Number(g.getAttribute('data-xto-go')), st = App.state; if (st.view.indexOf(idx) < 0) App.setFilter(''); var vi = st.view.indexOf(idx); if (vi >= 0) App.selectView(vi, true); });
})();
