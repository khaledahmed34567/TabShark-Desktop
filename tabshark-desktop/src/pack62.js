/* TabShark pack 62 (web + desktop): requests that keep coming back.
   A machine that asks for the same thing every few seconds is either polling or stuck retrying,
   and both are invisible in a packet list sorted by time. This reads the HTTP requests in the open
   capture, groups them by what was asked for, and reports the ones that repeat, with how many times
   and how regularly. Read-only: nothing is uploaded and the capture is not changed. */
(function () {
  'use strict';
  var App = window.TabSharkInternals;
  var T = {};
  var TT = (window.TabSharkToolbox && window.TabSharkToolbox.t) || function (s) { return s; };
  var FSI = '\u2068', PDI = '\u2069';
  function tr(s) { return TT(s); }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* the readable text of a frame, enough to see a request line and its Host header */
  T.text = function (bytes) {
    var s = '', run = '';
    for (var i = 0; i < bytes.length; i++) {
      var b = bytes[i];
      if (b === 10 || b === 13 || b === 9 || (b >= 32 && b < 127)) run += String.fromCharCode(b);
      else { if (run.length >= 4) s += run + '\n'; run = ''; }
    }
    if (run.length >= 4) s += run;
    return s;
  };

  /* "GET /api/ping HTTP/1.1" plus the Host header becomes one key: what was asked for */
  T.request = function (text) {
    var m = String(text).match(/\b(GET|POST|PUT|DELETE|HEAD|PATCH|OPTIONS)\s+(\S+)\s+HTTP\/1\.[01]/);
    if (!m) return null;
    var h = String(text).match(/\bHost:\s*([^\s\r\n]+)/i);
    return { method: m[1], path: m[2], host: h ? h[1] : '', key: m[1] + ' ' + (h ? h[1] : '') + m[2] };
  };

  function median(list) {
    if (!list.length) return 0;
    var a = list.slice().sort(function (x, y) { return x - y; }), mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  /* every request seen at least `min` times, busiest first, with its typical gap */
  T.build = function (packets, min) {
    min = min || 3;
    var byKey = {}, i;
    for (i = 0; i < packets.length; i++) {
      var p = packets[i];
      if (!p.data || !p.data.length) continue;
      var r = T.request(T.text(p.data));
      if (!r) continue;
      var e = byKey[r.key] || (byKey[r.key] = { key: r.key, method: r.method, path: r.path, host: r.host, times: [], nos: [] });
      e.times.push(p.rel_t || 0);
      e.nos.push(p.no);
    }
    var rows = [];
    Object.keys(byKey).forEach(function (k) {
      var e = byKey[k];
      if (e.times.length < min) return;
      var gaps = [], j;
      for (j = 1; j < e.times.length; j++) gaps.push(e.times[j] - e.times[j - 1]);
      var med = median(gaps);
      /* regular means every gap is within a quarter of the typical one, ignoring the very first */
      var regular = gaps.length > 0 && gaps.every(function (g) { return med > 0 && Math.abs(g - med) <= Math.max(0.05, med * 0.25); });
      rows.push({ key: e.key, method: e.method, path: e.path, host: e.host, count: e.times.length,
        gap: med, regular: regular, first: e.nos[0], last: e.nos[e.nos.length - 1] });
    });
    rows.sort(function (a, b) { return b.count - a.count || (a.key < b.key ? -1 : 1); });
    return rows;
  };

  T.render = function (packets) {
    var rows = T.build(packets, 3);
    var h = '<p class="note">' + esc(tr('Groups the HTTP requests in this capture by what was asked for and lists the ones that repeat. A request that comes back on a steady gap is a poll or a retry loop; an irregular one is usually normal browsing.')) + '</p>';
    if (!rows.length) return h + '<p>' + esc(tr('No request repeats three times or more in this capture.')) + '</p>';
    var steady = rows.filter(function (r) { return r.regular; }).length;
    var arOn = false;
    try { arOn = window.localStorage.getItem('tabshark.lang') === 'ar'; } catch (e) { arOn = false; }
    var repTxt = arOn ? (rows.length === 1 ? '\u0637\u0644\u0628 \u0645\u062a\u0643\u0631\u0631' : '\u0637\u0644\u0628\u0627\u062a \u0645\u062a\u0643\u0631\u0631\u0629')
                      : (rows.length === 1 ? 'request repeats' : tr('requests repeat'));
    var steadyTxt = '';
    if (steady) {
      steadyTxt = arOn
        ? (steady === 1 ? '\u060c \u0648\u0627\u062d\u062f \u0645\u0646\u0647\u0627 \u0628\u0641\u0627\u0635\u0644 \u062b\u0627\u0628\u062a' : '\u060c ' + FSI + steady + PDI + ' \u0645\u0646\u0647\u0627 \u0628\u0641\u0627\u0635\u0644 \u062b\u0627\u0628\u062a')
        : ', ' + FSI + steady + PDI + ' ' + esc(tr('of them on a steady gap'));
    }
    h += '<p><b>' + FSI + rows.length + PDI + ' ' + esc(repTxt) + '</b>' + steadyTxt + '.</p>';
    h += '<table class="xtable"><thead><tr><th>' + esc(tr('Request')) + '</th><th>' + esc(tr('Times')) + '</th><th>' + esc(tr('Typical gap')) + '</th><th>' + esc(tr('Pattern')) + '</th><th>' + esc(tr('First')) + '</th><th>' + esc(tr('Last')) + '</th></tr></thead><tbody>';
    h += rows.slice(0, 40).map(function (r) {
      return '<tr><td dir="ltr">' + esc(r.key) + '</td><td class="num">' + r.count + '</td><td class="num" dir="ltr">' + (r.gap ? r.gap.toFixed(r.gap < 10 ? 2 : 0) + ' s' : '-') + '</td>' +
        '<td>' + esc(tr(r.regular ? 'steady' : 'irregular')) + '</td>' +
        '<td><button class="btn ghost sm" type="button" data-no="' + r.first + '">#' + r.first + '</button></td>' +
        '<td><button class="btn ghost sm" type="button" data-no="' + r.last + '">#' + r.last + '</button></td></tr>';
    }).join('') + '</tbody></table>';
    if (rows.length > 40) h += '<p class="note">' + esc(tr('Showing the first 40 by number of repeats.')) + '</p>';
    return h;
  };

  T.panel = function () {
    var P = App && App.state && App.state.packets;
    if (!P || !P.length) return '<p class="note">' + esc(tr('Open a capture first: this looks for repeated requests in the capture you have open.')) + '</p>';
    return T.render(P);
  };

  window.TabSharkPack62 = T;
  var TB = window.TabSharkToolbox; if (!TB || !App) return;
  TB.addAR({
    'Requests that keep coming back': 'طلبات تتكرر',
    'Open a capture first: this looks for repeated requests in the capture you have open.': 'افتح التقاطًا أولًا: هذه الأداة تبحث عن الطلبات المتكررة في الالتقاط المفتوح.',
    'Groups the HTTP requests in this capture by what was asked for and lists the ones that repeat. A request that comes back on a steady gap is a poll or a retry loop; an irregular one is usually normal browsing.': 'تجمع طلبات HTTP في هذا الالتقاط حسب المطلوب وتسرد المتكرر منها. الطلب الذي يعود بفاصل ثابت هو استطلاع أو حلقة إعادة محاولة، وغير المنتظم عادةً تصفّح عادي.',
    'No request repeats three times or more in this capture.': 'لا طلب يتكرر ثلاث مرات أو أكثر في هذا الالتقاط.',
    'requests repeat': 'طلبًا متكررًا', 'of them on a steady gap': 'منها بفاصل ثابت',
    'Request': 'الطلب', 'Times': 'المرات', 'Typical gap': 'الفاصل المعتاد', 'Pattern': 'النمط',
    'First': 'الأول', 'Last': 'الأخير', 'steady': 'ثابت', 'irregular': 'غير منتظم',
    'Showing the first 40 by number of repeats.': 'يُعرض أول 40 حسب عدد التكرار.'
  });
  TB.register({ id: 'polling', g: 'h', n: 'Requests that keep coming back', form: [], out: function () { return T.panel(); } });
})();
