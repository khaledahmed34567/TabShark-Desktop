'use strict';
/* Light protection for site content: no selecting, copying, cutting, context menu or dragging of page text.
   Form fields stay fully usable (typing, paste, selecting what you typed). This only deters casual copying. */
(function () {
  var d = document, root = d.documentElement;
  function isField(el) { while (el && el.nodeType === 1) { var n = el.tagName; if (n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || el.isContentEditable) return true; el = el.parentNode; } return false; }
  ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach(function (ev) {
    d.addEventListener(ev, function (e) { if (!isField(e.target)) e.preventDefault(); }, true);
  });
  /* low-end device: stop decorative animation (also covers reduced motion in CSS) */
  var weak = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.connection && navigator.connection.saveData);
  if (weak) root.classList.add('lite');
})();
