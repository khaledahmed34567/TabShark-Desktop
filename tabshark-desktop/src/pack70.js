/* TabShark pack70: the packet grid tells assistive tech its columns (feature 109).
   109 the header strip is a real row, the scrolling body is a row group, and the grid reports how
       many columns it has, with every header cell and every row cell carrying its column index.
       Before this pack the header cells were columnheaders with no row around them and the grid
       never said how many columns exist, so a screen reader could not pair a cell with its header.
   No-ops when the list is absent. */
(function () {
  'use strict';
  if (window.__ts70) { return; }
  window.__ts70 = true;

  function list() { return document.getElementById('plist'); }
  function head() { return document.getElementById('phead'); }
  function body() { return document.getElementById('vrows'); }

  function apply() {
    var g = list(), h = head(), b = body();
    if (!g) { return; }
    if (h) {
      if (h.getAttribute('role') !== 'row') { h.setAttribute('role', 'row'); }
      var cells = h.children, n = 0;
      for (var i = 0; i < cells.length; i++) {
        if (cells[i].nodeType !== 1) { continue; }
        n++;
        if (cells[i].getAttribute('role') !== 'columnheader') { cells[i].setAttribute('role', 'columnheader'); }
        if (cells[i].getAttribute('aria-colindex') !== String(n)) { cells[i].setAttribute('aria-colindex', String(n)); }
      }
      if (n && g.getAttribute('aria-colcount') !== String(n)) { g.setAttribute('aria-colcount', String(n)); }
    }
    if (b && b.getAttribute('role') !== 'rowgroup') { b.setAttribute('role', 'rowgroup'); }
    if (b) {
      var rows = b.querySelectorAll('.row');
      for (var r = 0; r < rows.length; r++) {
        var kids = rows[r].children, c = 0;
        for (var k = 0; k < kids.length; k++) {
          if (kids[k].nodeType !== 1) { continue; }
          c++;
          if (kids[k].getAttribute('role') !== 'gridcell') { kids[k].setAttribute('role', 'gridcell'); }
          if (kids[k].getAttribute('aria-colindex') !== String(c)) { kids[k].setAttribute('aria-colindex', String(c)); }
        }
      }
    }
  }

  function boot() {
    apply();
    if (!window.MutationObserver) { return; }
    var h = head(), b = body();
    if (h) { new MutationObserver(apply).observe(h, { childList: true }); }
    if (b) { new MutationObserver(apply).observe(b, { childList: true, subtree: true }); }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
