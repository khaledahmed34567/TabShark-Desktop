/* TabShark pack65: grid and tree structure for assistive tech (features 101-105).
   101 the packet list header cells are column headers
   102 the packet row cells are grid cells
   103 tree items report whether they are expanded
   104 tree items report their level and which one is selected
   105 the selected tree item shows a focus ring while the tree has focus
   Every part no-ops when its element is absent. */
(function () {
  'use strict';
  if (window.__ts65) { return; }
  window.__ts65 = true;

  var CSS = [
    '#tree:focus .trow.sel{outline:2px solid var(--accent-2,#38bdf8);outline-offset:-2px;',
    'box-shadow:inset 0 0 0 1px rgba(56,189,248,.4)}'
  ].join('');

  function style() {
    if (document.getElementById('p65-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p65-style'; s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ---------- 101: header cells ---------- */
  function headers() {
    var head = document.getElementById('phead');
    if (!head) { return; }
    var cells = head.children;
    for (var i = 0; i < cells.length; i++) {
      if (cells[i].getAttribute('role') !== 'columnheader') { cells[i].setAttribute('role', 'columnheader'); }
    }
  }

  /* ---------- 102: row cells ---------- */
  function cells() {
    var rows = document.getElementById('vrows');
    if (!rows) { return; }
    var all = rows.querySelectorAll('.row');
    for (var i = 0; i < all.length; i++) {
      var kids = all[i].children;
      for (var j = 0; j < kids.length; j++) {
        if (kids[j].getAttribute('role') !== 'gridcell') { kids[j].setAttribute('role', 'gridcell'); }
      }
    }
  }

  /* ---------- 103 + 104: tree items ---------- */
  function level(row) {
    var n = 0, el = row.parentElement;
    while (el) {
      if (el.classList && el.classList.contains('tnode')) { n++; }
      el = el.parentElement;
    }
    return n || 1;
  }
  function tree() {
    var t = document.getElementById('tree');
    if (!t) { return; }
    var items = t.querySelectorAll('.trow');
    for (var i = 0; i < items.length; i++) {
      var r = items[i];
      var wrap = r.parentElement;
      var hasKids = !!(wrap && wrap.querySelector(':scope > .tkids'));
      if (hasKids) {
        var open = wrap.classList.contains('open') ? 'true' : 'false';
        if (r.getAttribute('aria-expanded') !== open) { r.setAttribute('aria-expanded', open); }
      } else if (r.hasAttribute('aria-expanded')) {
        r.removeAttribute('aria-expanded');
      }
      var lv = String(level(r));
      if (r.getAttribute('aria-level') !== lv) { r.setAttribute('aria-level', lv); }
      var sel = r.classList.contains('sel') ? 'true' : 'false';
      if (r.getAttribute('aria-selected') !== sel) { r.setAttribute('aria-selected', sel); }
    }
  }

  function boot() {
    style();
    headers();
    cells();
    tree();
    if (!window.MutationObserver) { return; }
    var head = document.getElementById('phead');
    if (head) { new MutationObserver(headers).observe(head, { childList: true }); }
    var rows = document.getElementById('vrows');
    if (rows) {
      new MutationObserver(cells).observe(rows, { childList: true, subtree: true });
    }
    var t = document.getElementById('tree');
    if (t) {
      new MutationObserver(tree).observe(t, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
