/* TabShark pack63: keyboard, focus and panel polish (features 91-95).
   91 opening a tool closes the filter suggestion list
   92 the selected packet row shows a focus ring while the list has focus
   93 the number of results is announced when a tool panel opens
   94 Escape closes an open tool panel and returns focus to its trigger
   95 the packet grid describes itself with the current packet counts
   Every part no-ops when its element is absent. */
(function () {
  'use strict';
  if (window.__ts63) { return; }
  window.__ts63 = true;

  var L = {
    results: ['{n} results.', '{n} نتيجة.'],
    result1: ['1 result.', 'نتيجة واحدة.'],
    count: ['{n} of {m} packets shown.', 'يُعرض {n} من {m} حزمة.']
  };
  var lang = function () { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; };
  var tr = function (k, a) {
    var p = L[k]; if (!p) { return k; }
    var s = p[lang() === 'ar' ? 1 : 0];
    if (a) { Object.keys(a).forEach(function (x) { s = s.replace('{' + x + '}', a[x]); }); }
    return s;
  };

  var CSS = [
    '.p63-sr{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;',
    'clip-path:inset(50%);white-space:nowrap;border:0}',
    '#filter-suggest[hidden]{display:none!important}',
    '#plist:focus .row.sel{outline:2px solid var(--accent-2,#38bdf8);outline-offset:-2px;',
    'box-shadow:inset 0 0 0 1px rgba(56,189,248,.45)}'
  ].join('');

  function style() {
    if (document.getElementById('p63-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p63-style'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function srRegion(id) {
    var d = document.getElementById(id);
    if (d) { return d; }
    d = document.createElement('div');
    d.id = id;
    d.className = 'p63-sr';
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.setAttribute('aria-atomic', 'true');
    document.body.appendChild(d);
    return d;
  }
  function say(msg) {
    var live = document.getElementById('p62-live') || srRegion('p63-live');
    live.textContent = '';
    setTimeout(function () { live.textContent = msg; }, 60);
  }

  /* ---------- 91: opening a tool closes the filter suggestion list ---------- */
  function hideSuggest() {
    var s = document.getElementById('filter-suggest');
    if (!s) { return; }
    s.hidden = true;
    if (s.style && s.style.display !== 'none') { s.style.display = 'none'; }
  }

  /* ---------- 93: announce the result count ---------- */
  function announceResults(p) {
    var rows = p.querySelectorAll('table tbody tr');
    var n = rows.length;
    if (n === 1) { say(tr('result1')); }
    else if (n) { say(tr('results', { n: n })); }
  }

  /* ---------- 95: the grid describes itself with the counts ---------- */
  function counts() {
    var list = document.getElementById('plist');
    if (!list) { return; }
    var d = document.getElementById('p63-count');
    if (!d) {
      d = document.createElement('div');
      d.id = 'p63-count';
      d.className = 'p63-sr';
      document.body.appendChild(d);
      list.setAttribute('aria-describedby', 'p63-count');
    }
    var st = window.TabSharkInternals && window.TabSharkInternals.state;
    if (!st || !st.packets) { d.textContent = ''; return; }
    var n = st.view ? st.view.length : 0, m = st.packets.length;
    d.textContent = tr('count', { n: n, m: m });
  }

  /* ---------- 94 + 91 + 93: react to a tool panel ---------- */
  var opener = null, seenPanel = null;
  function panelWatch() {
    if (!window.MutationObserver) { return; }
    new MutationObserver(function () {
      var p = document.getElementById('xtoolbox');
      if (p && p !== seenPanel) {
        seenPanel = p;
        opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
        hideSuggest();
        setTimeout(function () { announceResults(p); }, 260);
      } else if (!p && seenPanel) {
        seenPanel = null;
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  function escClose() {
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') { return; }
      var p = document.getElementById('xtoolbox');
      if (!p) { return; }
      var btn = p.querySelector('.xtb-x,.xtbclose,[data-close],button[aria-label*="Close"],button[aria-label*="إغلاق"],button[title*="Close"]');
      if (btn) { btn.click(); } else { p.parentNode.removeChild(p); }
      var t = opener;
      setTimeout(function () {
        if (t && document.documentElement.contains(t) && t.focus) { try { t.focus(); } catch (x) {} }
      }, 40);
    }, true);
  }

  function boot() {
    style();
    counts();
    panelWatch();
    escClose();
    var filter = document.getElementById('filter');
    if (filter) {
      filter.addEventListener('input', function () { setTimeout(counts, 240); });
      filter.addEventListener('keydown', function () { setTimeout(counts, 240); });
    }
    var rows = document.getElementById('vrows');
    if (rows && window.MutationObserver) {
      new MutationObserver(counts).observe(rows, { childList: true });
    }
    document.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'file') { setTimeout(counts, 900); }
    });
    if (window.MutationObserver) {
      new MutationObserver(function () { counts(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
