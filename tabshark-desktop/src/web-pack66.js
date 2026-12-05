/* TabShark pack66: the protocol tree becomes one keyboard stop (feature 106).
   106 the protocol tree is a single tab stop: it takes focus on its first item, the arrow keys
       move between the visible items, Home and End jump to the first and last, and focus is kept
       on the same item when a new packet rebuilds the tree.
   The tree container itself leaves the tab order so the browser does not stop on it twice.
   No-ops when the tree is absent. */
(function () {
  'use strict';
  if (window.__ts66) { return; }
  window.__ts66 = true;

  /* the ring carries the focus: no colour override, so the label stays readable in the light theme too */
  var CSS = [
    '#tree .trow:focus{outline:2px solid var(--accent-2,#38bdf8);outline-offset:-2px;',
    'background:rgba(56,189,248,.14)}'
  ].join('');

  function style() {
    if (document.getElementById('p66-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p66-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function treeEl() { return document.getElementById('tree'); }
  function allRows(t) { return Array.prototype.slice.call(t.querySelectorAll('.trow')); }
  function inClosedBranch(r) {
    var p = r.parentElement;
    while (p && p.id !== 'tree') {
      if (p.classList && p.classList.contains('tkids')) {
        var w = p.parentElement;
        if (!(w && w.classList && w.classList.contains('open'))) { return true; }
      }
      p = p.parentElement;
    }
    return false;
  }
  /* a branch that is collapsing still reports box rectangles for its children while it animates,
     so visibility is decided by the open state of the branch as well */
  function shown(r) { return !inClosedBranch(r) && !!(r.getClientRects().length && r.getBoundingClientRect().height > 0); }
  function visible(t) { return allRows(t).filter(shown); }

  var lastIndex = 0, inside = false, curVis = 0;

  function rove(t) {
    var rows = allRows(t), vis = rows.filter(shown);
    if (!vis.length) {
      if (t.getAttribute('tabindex') !== '0') { t.setAttribute('tabindex', '0'); }
      return;
    }
    if (t.getAttribute('tabindex') !== '-1') { t.setAttribute('tabindex', '-1'); }
    var target = vis[Math.max(0, Math.min(vis.length - 1, lastIndex))];
    for (var i = 0; i < rows.length; i++) {
      var want = rows[i] === target ? '0' : '-1';
      if (rows[i].getAttribute('tabindex') !== want) { rows[i].setAttribute('tabindex', want); }
    }
  }

  function focusRow(r) {
    if (!r) { return; }
    if (r.getAttribute('tabindex') !== '0') { r.setAttribute('tabindex', '0'); }
    try { r.focus(); } catch (e) { /* ignore */ }
  }

  function step(t, delta) {
    var vis = visible(t), cur = vis.indexOf(document.activeElement);
    if (cur < 0) { cur = 0; }
    var next = Math.max(0, Math.min(vis.length - 1, cur + delta));
    focusRow(vis[next]);
  }

  function onKey(e) {
    var t = treeEl();
    if (!t || !e.target || !e.target.closest || !e.target.closest('#tree .trow')) { return; }
    var vis, i;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      step(t, e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Home' || e.key === 'End') {
      vis = visible(t);
      if (!vis.length) { return; }
      focusRow(e.key === 'Home' ? vis[0] : vis[vis.length - 1]);
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  function onFocusIn(e) {
    var t = treeEl();
    if (!t) { return; }
    inside = true;
    var row = e.target && e.target.closest ? e.target.closest('#tree .trow') : null;
    if (!row) { return; }
    var vis = visible(t);
    curVis = vis.indexOf(row);
    if (curVis >= 0) { lastIndex = curVis; }
    var rows = allRows(t);
    for (var k = 0; k < rows.length; k++) {
      var want = rows[k] === row ? '0' : '-1';
      if (rows[k].getAttribute('tabindex') !== want) { rows[k].setAttribute('tabindex', want); }
    }
    /* keep the app's own selection model in step with the keyboard */
    if (row.getAttribute('aria-selected') !== 'true' && row.click) { row.click(); }
  }

  function onFocusOut(e) {
    var t = treeEl();
    if (!t) { return; }
    if (e.relatedTarget && t.contains(e.relatedTarget)) { return; }
    inside = false;
    /* a rebuild removes the focused row: put focus back on the tree instead of dropping it on the page */
    var row = e.target && e.target.closest ? e.target.closest('#tree .trow') : null;
    if (!row) { return; }
    setTimeout(function () {
      if (row.isConnected || document.activeElement !== document.body) { return; }
      var vis = visible(t);
      if (!vis.length) { return; }
      focusRow(vis[Math.max(0, Math.min(vis.length - 1, lastIndex))]);
    }, 0);
  }

  function boot() {
    style();
    var t = treeEl();
    if (!t) { return; }
    rove(t);
    t.addEventListener('keydown', onKey, true);
    t.addEventListener('focusin', onFocusIn, true);
    t.addEventListener('focusout', onFocusOut, true);
    if (window.MutationObserver) {
      new MutationObserver(function () {
        rove(t);
        if (inside) {
          var vis = visible(t);
          if (vis.length) { focusRow(vis[Math.max(0, Math.min(vis.length - 1, lastIndex))]); }
        }
      }).observe(t, { childList: true, subtree: true });
    }
    /* the tree is rebuilt on every packet: keep one stop after that rebuild too */
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#plist')) { setTimeout(function () { rove(t); }, 0); }
    }, true);
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
