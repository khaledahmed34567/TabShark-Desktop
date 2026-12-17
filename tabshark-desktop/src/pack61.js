/* TabShark pack61: accessibility and usability pass (features 81-85).
   81 skip link to the packet list
   82 touch target sizing on coarse pointers
   83 empty filter result gets a working "clear filters" action
   84 screen-reader row semantics for the virtualised packet list
   85 focus moves into tool panels and returns to the trigger on close
   Everything degrades to a no-op if the element it targets is absent. */
(function () {
  'use strict';
  if (window.__ts61) { return; }
  window.__ts61 = true;

  var T = {
    skip: ['Skip to packet list', 'تخطَّ إلى قائمة الحزم'],
    clear: ['Clear filters', 'مسح عوامل التصفية']
  };
  var lang = function () { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; };
  var tr = function (k) { var p = T[k]; return p ? p[lang() === 'ar' ? 1 : 0] : k; };

  var CSS = [
    '.p61-skip{position:fixed;top:8px;inset-inline-start:8px;z-index:9999;',
    'transform:translateY(-220%);background:var(--accent,#14b8a6);color:#06221f;',
    'font:600 14px/1 system-ui,-apple-system,sans-serif;padding:11px 15px;border-radius:8px;',
    'text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.35);transition:transform .12s ease}',
    '.p61-skip:focus{transform:translateY(0);outline:2px solid #fff;outline-offset:2px}',
    '#list-empty.p61-act:not([hidden]){display:flex;flex-direction:column;align-items:center;gap:12px}',
    '#list-empty .p61-clear{min-height:36px;cursor:pointer}',
    '@media (pointer:coarse){',
    '.btn,.chip,#find-prev,#find-next,#filter-clear,.p61-clear{min-height:44px}',
    '.chip{min-width:44px;padding-top:9px;padding-bottom:9px}',
    '.p61-skip{padding:14px 18px}',
    '}'
  ].join('');

  function style() {
    if (document.getElementById('p61-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p61-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- 81: skip link ---------- */
  var skipEl = null;
  function skipLink() {
    var list = document.getElementById('plist');
    if (!list || document.getElementById('p61-skip')) { return; }
    var a = document.createElement('a');
    a.id = 'p61-skip';
    a.className = 'p61-skip';
    a.href = '#plist';
    a.textContent = tr('skip');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var p = document.getElementById('plist');
      if (!p) { return; }
      p.focus();
      p.scrollIntoView({ block: 'nearest' });
    });
    document.body.insertBefore(a, document.body.firstChild);
    skipEl = a;
  }

  /* ---------- 83: empty filter result gets a recovery action ---------- */
  function emptyAction() {
    var box = document.getElementById('list-empty');
    if (!box || box.querySelector('.p61-clear')) { return; }
    box.classList.add('p61-act');
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn p61-clear';
    b.textContent = tr('clear');
    b.addEventListener('click', function () {
      var c = document.getElementById('filter-clear');
      if (c) { c.click(); return; }
      var f = document.getElementById('filter');
      if (f) { f.value = ''; f.dispatchEvent(new Event('input', { bubbles: true })); f.focus(); }
    });
    box.appendChild(b);
  }

  /* ---------- 84: screen-reader semantics for the virtualised rows ---------- */
  function rowSemantics() {
    var list = document.getElementById('plist');
    var rows = document.getElementById('vrows');
    if (!list || !rows) { return; }
    var st = (window.TabSharkInternals && window.TabSharkInternals.state) || null;
    var n = st && st.view ? st.view.length : rows.querySelectorAll('.row').length;
    list.setAttribute('aria-rowcount', String(n));
    list.setAttribute('aria-multiselectable', 'false');
    var all = rows.querySelectorAll('.row');
    for (var i = 0; i < all.length; i++) {
      var r = all[i];
      var v = parseInt(r.getAttribute('data-v'), 10);
      if (!isNaN(v)) { r.setAttribute('aria-rowindex', String(v + 2)); }
      r.setAttribute('aria-selected', r.classList.contains('sel') ? 'true' : 'false');
    }
  }

  function watchRows() {
    var rows = document.getElementById('vrows');
    if (!rows) { return; }
    if (!window.MutationObserver) { return; }
    var obs = new MutationObserver(function () { rowSemantics(); });
    obs.observe(rows, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    rowSemantics();
  }

  /* ---------- 85: focus handling for tool panels and dialogs ---------- */
  var returnTo = null, openPanel = null;
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function focusables(root) {
    var out = [];
    var nodes = root.querySelectorAll(FOCUSABLE);
    for (var i = 0; i < nodes.length; i++) {
      var e = nodes[i];
      var r = e.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && e.getAttribute('aria-hidden') !== 'true') { out.push(e); }
    }
    return out;
  }
  function panelOpen(el) {
    if (openPanel === el) { return; }
    if (!openPanel) {
      returnTo = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    }
    openPanel = el;
    var f = focusables(el);
    if (f.length) { try { f[0].focus(); } catch (e) {} }
    else { el.setAttribute('tabindex', '-1'); try { el.focus(); } catch (e) {} }
  }
  function panelClosed() {
    openPanel = null;
    var t = returnTo;
    returnTo = null;
    if (t && document.documentElement.contains(t) && t.focus) { try { t.focus(); } catch (e) {} }
  }
  function panels() {
    var found = document.querySelectorAll('#xtoolbox,[role="dialog"],.xmodal');
    var top = found.length ? found[found.length - 1] : null;
    if (top && top.offsetParent !== null) { panelOpen(top); }
    else if (openPanel) { panelClosed(); }
  }
  function trapTab(e) {
    if (e.key !== 'Tab' || !openPanel) { return; }
    var f = focusables(openPanel);
    if (!f.length) { return; }
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (e.shiftKey && (a === first || !openPanel.contains(a))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (a === last || !openPanel.contains(a))) { e.preventDefault(); first.focus(); }
  }

  function watchPanels() {
    if (!window.MutationObserver) { return; }
    var obs = new MutationObserver(function () { panels(); });
    obs.observe(document.body, { childList: true, subtree: false });
    document.addEventListener('keydown', trapTab, true);
  }

  /* ---------- language switch keeps the added labels in sync ---------- */
  function watchLang() {
    if (!window.MutationObserver) { return; }
    var obs = new MutationObserver(function () {
      if (skipEl) { skipEl.textContent = tr('skip'); }
      var b = document.querySelector('#list-empty .p61-clear');
      if (b) { b.textContent = tr('clear'); }
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
  }

  function boot() {
    style();
    skipLink();
    emptyAction();
    watchRows();
    watchPanels();
    watchLang();
    /* the packet list is re-created content: re-check the empty state after filters run */
    var filter = document.getElementById('filter');
    if (filter) {
      filter.addEventListener('input', function () { setTimeout(emptyAction, 220); });
      filter.addEventListener('keydown', function () { setTimeout(emptyAction, 220); });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
