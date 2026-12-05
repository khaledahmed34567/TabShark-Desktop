/* TabShark pack64: input, chip and high-contrast polish (features 96-100).
   96 Escape in the filter box clears the filter
   97 quick filter chips report whether they are on (aria-pressed)
   98 the find box announces its match count
   99 Windows high-contrast (forced colors): sticky header and selected row stay readable
   100 a tool panel starts focus on its heading, so the title is read first
   Every part no-ops when its element is absent. */
(function () {
  'use strict';
  if (window.__ts64) { return; }
  window.__ts64 = true;

  var L = {
    found: ['{n} of {m} matches.', '{n} من {m} نتيجة.'],
    nomatch: ['No matches.', 'لا نتائج.']
  };
  var lang = function () { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; };
  var tr = function (k, a) {
    var p = L[k]; if (!p) { return k; }
    var s = p[lang() === 'ar' ? 1 : 0];
    if (a) { Object.keys(a).forEach(function (x) { s = s.replace('{' + x + '}', a[x]); }); }
    return s;
  };

  var CSS = [
    '@media (forced-colors:active){',
    '.phead{background:Canvas!important;border-bottom:1px solid CanvasText!important}',
    '.pane-head{background:Canvas!important;border-bottom:1px solid CanvasText!important}',
    '#plist .row.sel{outline:2px solid Highlight!important;outline-offset:-2px!important}',
    '.chip.on{border:2px solid Highlight!important}',
    '.btn:focus-visible,.chip:focus-visible,a:focus-visible,button:focus-visible{outline:2px solid Highlight!important;outline-offset:2px!important}',
    '.xtb-head,.xtb-top{background:Canvas!important}',
    '}'
  ].join('');

  function style() {
    if (document.getElementById('p64-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p64-style'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function say(msg) {
    var live = document.getElementById('p62-live') || document.getElementById('p63-live') || document.getElementById('p64-live');
    if (!live) {
      live = document.createElement('div');
      live.id = 'p64-live';
      live.className = 'p63-sr';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      document.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(function () { live.textContent = msg; }, 60);
  }

  /* ---------- 96: Escape clears the filter ---------- */
  function escFilter() {
    var f = document.getElementById('filter');
    if (!f) { return; }
    f.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !f.value) { return; }
      e.preventDefault();
      var c = document.getElementById('filter-clear');
      if (c && !c.hidden) { c.click(); setTimeout(function () { try { f.focus(); } catch (x) {} }, 30); return; }
      f.value = '';
      f.dispatchEvent(new Event('input', { bubbles: true }));
      f.focus();
    });
  }

  /* ---------- 97: chips report pressed state ---------- */
  function chips() {
    var box = document.getElementById('chips');
    if (!box) { return; }
    var all = box.querySelectorAll('.chip');
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.hasAttribute('data-clear')) { c.setAttribute('aria-label', (c.textContent || '').trim() + ' - remove'); }
      c.setAttribute('aria-pressed', c.classList.contains('on') ? 'true' : 'false');
    }
  }

  /* ---------- 98: find box announces its count ---------- */
  function findCount() {
    var f = document.getElementById('find');
    if (!f) { return; }
    var t = null;
    var check = function () {
      var c = document.getElementById('find-count') || document.querySelector('.find-count');
      if (!c) { return; }
      var txt = (c.textContent || '').trim();
      if (txt === t) { return; }
      t = txt;
      var m = txt.match(/(\d+)\s*\/\s*(\d+)/);
      if (m) { say(tr('found', { n: m[1], m: m[2] })); }
      else if (/^(0|)$/.test(txt.replace(/\s/g, '')) || /0\s*\/\s*0/.test(txt)) { say(tr('nomatch')); }
    };
    f.addEventListener('input', function () { setTimeout(check, 420); });
    f.addEventListener('keydown', function () { setTimeout(check, 420); });
    f.addEventListener('blur', function () { t = null; });
  }

  /* ---------- 100: a panel starts focus on its heading ---------- */
  var seen = null;
  function panelFocus() {
    if (!window.MutationObserver) { return; }
    new MutationObserver(function () {
      var p = document.getElementById('xtoolbox');
      if (!p || p === seen) { return; }
      seen = p;
      var head = p.querySelector('h1,h2,h3,h4,.xtb-title');
      if (!head) { return; }
      head.setAttribute('tabindex', '-1');
      setTimeout(function () {
        if (document.getElementById('xtoolbox') === p) { try { head.focus(); } catch (e) {} }
      }, 120);
    }).observe(document.body, { childList: true, subtree: true });
  }

  function boot() {
    style();
    escFilter();
    chips();
    findCount();
    panelFocus();
    var box = document.getElementById('chips');
    if (box && window.MutationObserver) {
      new MutationObserver(chips).observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
