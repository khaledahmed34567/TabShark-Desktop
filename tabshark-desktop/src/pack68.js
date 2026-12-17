/* TabShark pack68: the protocol tree follows the standard tree keyboard model (feature 107).
   107 ArrowRight opens a closed branch and then steps into its first field, ArrowLeft closes an
       open branch and otherwise steps back to the parent, and Enter or Space selects the item
       without scrolling the page. Before this pack the tree only added and removed the open
       class, so a keyboard user could never walk into a branch or back out of one.
   No-ops when the tree is absent. */
(function () {
  'use strict';
  if (window.__ts68) { return; }
  window.__ts68 = true;

  function treeEl() { return document.getElementById('tree'); }
  function shown(r) { return !!(r.getClientRects().length && r.getBoundingClientRect().height > 0); }
  function kids(row) { return row.parentElement ? row.parentElement.querySelector(':scope > .tkids') : null; }
  function hasKids(row) { return !!kids(row); }
  function isOpen(row) { return !!(row.parentElement && row.parentElement.classList.contains('open')); }

  function open(row) { if (row.parentElement) { row.parentElement.classList.add('open'); } }
  function close(row) { if (row.parentElement) { row.parentElement.classList.remove('open'); } }

  function focusRow(r) {
    var t = treeEl();
    if (!r || !t) { return; }
    var rows = t.querySelectorAll('.trow');
    for (var i = 0; i < rows.length; i++) { rows[i].setAttribute('tabindex', rows[i] === r ? '0' : '-1'); }
    try { r.focus(); } catch (e) { /* ignore */ }
  }

  function parentRow(row) {
    var t = treeEl(), node = row.parentElement;
    if (!node) { return null; }
    node = node.parentElement;
    while (node && node !== t) {
      if (node.classList && node.classList.contains('tnode')) {
        var r = node.querySelector(':scope > .trow');
        if (r) { return r; }
      }
      node = node.parentElement;
    }
    return null;
  }

  function firstChild(row) {
    var k = kids(row);
    if (!k) { return null; }
    var all = k.querySelectorAll('.trow');
    for (var i = 0; i < all.length; i++) { if (shown(all[i])) { return all[i]; } }
    return null;
  }

  function select(row) {
    if (row.getAttribute('aria-selected') !== 'true' && row.click) { row.click(); }
  }

  function onKey(e) {
    var t = treeEl();
    if (!t || !e.target || !e.target.closest) { return; }
    var row = e.target.closest('#tree .trow');
    if (!row) { return; }
    var k = e.key;
    if (k === 'ArrowRight') {
      if (hasKids(row) && !isOpen(row)) { open(row); }
      else {
        var c = firstChild(row);
        if (c) { focusRow(c); select(c); }
      }
    } else if (k === 'ArrowLeft') {
      if (hasKids(row) && isOpen(row)) { close(row); }
      else {
        var p = parentRow(row);
        if (p) { focusRow(p); select(p); }
      }
    } else if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      select(row);
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function boot() {
    var t = treeEl();
    if (!t) { return; }
    t.addEventListener('keydown', onKey, true);
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
