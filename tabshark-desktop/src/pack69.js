/* TabShark pack69: the protocol tree has a real tree structure and a name (feature 108).
   108 the wrapper divs between the tree and its items are presentational, the child lists are
       groups, and the tree takes its accessible name from the pane heading, so a screen reader
       announces "Protocol tree, tree" and reads each item inside its group instead of walking a
       pile of unroled divs. No-ops when the tree is absent. */
(function () {
  'use strict';
  if (window.__ts69) { return; }
  window.__ts69 = true;

  function treeEl() { return document.getElementById('tree'); }

  function heading() {
    var pane = document.getElementById('pane-tree');
    if (!pane) { return null; }
    return pane.querySelector('.pane-head h2, .pane-head h1, h2');
  }

  function name(t) {
    var h = heading();
    if (h) {
      if (!h.id) { h.id = 'p69-tree-label'; }
      if (t.getAttribute('aria-labelledby') !== h.id) { t.setAttribute('aria-labelledby', h.id); }
      if (t.hasAttribute('aria-label')) { t.removeAttribute('aria-label'); }
      return;
    }
    if (!t.getAttribute('aria-label')) { t.setAttribute('aria-label', 'Protocol tree'); }
  }

  function structure(t) {
    var wraps = t.querySelectorAll('.tnode');
    for (var i = 0; i < wraps.length; i++) {
      if (wraps[i].getAttribute('role') !== 'none') { wraps[i].setAttribute('role', 'none'); }
    }
    var kids = t.querySelectorAll('.tkids');
    for (var j = 0; j < kids.length; j++) {
      if (kids[j].getAttribute('role') !== 'group') { kids[j].setAttribute('role', 'group'); }
      var inner = kids[j].firstElementChild;
      while (inner) {
        if (inner.nodeType === 1 && inner.getAttribute('role') !== 'none') { inner.setAttribute('role', 'none'); }
        inner = inner.nextElementSibling;
      }
    }
    if (t.getAttribute('aria-multiselectable') !== 'false') { t.setAttribute('aria-multiselectable', 'false'); }
  }

  function apply() {
    var t = treeEl();
    if (!t) { return; }
    name(t);
    structure(t);
  }

  function boot() {
    apply();
    var t = treeEl();
    if (t && window.MutationObserver) {
      new MutationObserver(apply).observe(t, { childList: true, subtree: true });
    }
    var h = heading();
    if (h && window.MutationObserver) {
      new MutationObserver(function () { apply(); }).observe(h, { childList: true, characterData: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
