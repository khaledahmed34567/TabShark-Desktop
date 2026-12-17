/* TabShark pack62: screen-reader and pointer refinements (features 86-90).
   86 the packet grid tells screen readers which row is selected (aria-activedescendant)
   87 tool panels are announced as dialogs
   88 table headers in tool panels carry their column scope
   89 capture load and filter changes are announced politely
   90 the splitters have a wider grab area
   Every part no-ops when its element is absent. */
(function () {
  'use strict';
  if (window.__ts62) { return; }
  window.__ts62 = true;

  var L = {
    loaded: ['Capture loaded: {n} packets.', 'تم تحميل الالتقاط: {n} حزمة.'],
    shown: ['{n} of {m} packets shown.', 'يُعرض {n} من {m} حزمة.'],
    none: ['No packets match the filter.', 'لا توجد حزم تطابق الفلتر.']
  };
  var lang = function () { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; };
  var tr = function (k, a) {
    var p = L[k]; if (!p) { return k; }
    var s = p[lang() === 'ar' ? 1 : 0];
    if (a) { Object.keys(a).forEach(function (x) { s = s.replace('{' + x + '}', a[x]); }); }
    return s;
  };

  var CSS = [
    '.p62-sr{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;',
    'clip-path:inset(50%);white-space:nowrap;border:0}',
    '#split-h,#split-v{position:relative}',
    '#split-h::before,#split-v::before{content:"";position:absolute;inset:-5px 0;cursor:row-resize;z-index:2}',
    '#split-v::before{inset:0 -5px;cursor:col-resize}'
  ].join('');

  function style() {
    if (document.getElementById('p62-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p62-style'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- 89: polite live region ---------- */
  var live = null;
  function liveRegion() {
    if (document.getElementById('p62-live')) { live = document.getElementById('p62-live'); return; }
    var d = document.createElement('div');
    d.id = 'p62-live';
    d.className = 'p62-sr';
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.setAttribute('aria-atomic', 'true');
    document.body.appendChild(d);
    live = d;
  }
  function say(msg) {
    if (!live) { return; }
    live.textContent = '';
    setTimeout(function () { live.textContent = msg; }, 60);
  }

  /* ---------- 86: activedescendant on the packet grid ---------- */
  function rowsSemantics() {
    var list = document.getElementById('plist');
    var rows = document.getElementById('vrows');
    if (!list || !rows) { return; }
    var nodes = rows.querySelectorAll('.row');
    var sel = null;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i];
      var v = r.getAttribute('data-v');
      if (v === null) { continue; }
      var id = 'p62r' + v;
      if (r.id !== id) { r.id = id; }
      if (r.classList.contains('sel')) { sel = id; }
    }
    if (sel) { list.setAttribute('aria-activedescendant', sel); }
    else { list.removeAttribute('aria-activedescendant'); }
  }

  /* ---------- 87 + 88: dialog semantics and header scope for tool panels ---------- */
  function decoratePanel(p) {
    if (!p || p.getAttribute('role') === 'dialog') { return; }
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-modal', 'true');
    var head = p.querySelector('h1,h2,h3,h4,.xtb-title,.xtb-h');
    if (head) {
      if (!head.id) { head.id = 'p62-panel-title'; }
      p.setAttribute('aria-labelledby', head.id);
    } else {
      var t = (p.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (t) { p.setAttribute('aria-label', t); }
    }
  }
  function scopeHeaders(root) {
    var th = root.querySelectorAll('table thead th');
    for (var i = 0; i < th.length; i++) {
      if (!th[i].getAttribute('scope')) { th[i].setAttribute('scope', 'col'); }
    }
    var rh = root.querySelectorAll('table tbody th');
    for (var j = 0; j < rh.length; j++) {
      if (!rh[j].getAttribute('scope')) { rh[j].setAttribute('scope', 'row'); }
    }
  }

  /* ---------- wiring ---------- */
  function watch() {
    if (!window.MutationObserver) { return; }
    var rows = document.getElementById('vrows');
    if (rows) {
      new MutationObserver(rowsSemantics).observe(rows, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      rowsSemantics();
    }
    new MutationObserver(function () {
      var p = document.getElementById('xtoolbox');
      if (p) { decoratePanel(p); scopeHeaders(p); }
      var other = document.querySelectorAll('[role="dialog"]');
      for (var i = 0; i < other.length; i++) { scopeHeaders(other[i]); }
    }).observe(document.body, { childList: true, subtree: true });
  }

  function announce() {
    var st = (window.TabSharkInternals && window.TabSharkInternals.state) || null;
    var filter = document.getElementById('filter');
    if (filter) {
      filter.addEventListener('input', function () {
        setTimeout(function () {
          var s = window.TabSharkInternals && window.TabSharkInternals.state;
          if (!s || !s.packets) { return; }
          var n = s.view ? s.view.length : 0, m = s.packets.length;
          say(n ? tr('shown', { n: n, m: m }) : tr('none'));
        }, 260);
      });
    }
    var file = document.getElementById('file');
    if (file) {
      file.addEventListener('change', function () {
        var tries = 0;
        var t = setInterval(function () {
          tries++;
          var s = window.TabSharkInternals && window.TabSharkInternals.state;
          if (s && s.packets && s.packets.length) {
            clearInterval(t);
            say(tr('loaded', { n: s.packets.length }));
          } else if (tries > 40) { clearInterval(t); }
        }, 150);
      });
    }
    if (st && st.packets && st.packets.length) { /* already loaded before this pack ran */ }
  }

  function boot() {
    style(); liveRegion(); watch(); announce();
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
