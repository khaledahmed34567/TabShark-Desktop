/* The analyzer inside TabShark Students: it reports to the app around it, and leaves accounts, plans, the
   community and the language to that app. */
(function () {
  'use strict';
  var shell = window.parent !== window && window.parent.TabSharkShell, D = document; if (!shell) return;
  D.documentElement.classList.add('students');
  window.TabSharkHost = { done: function () { shell.done(); } };
  new MutationObserver(function () { shell.exam(D.documentElement.classList.contains('ts-exam')); }).observe(D.documentElement, { attributes: true, attributeFilter: ['class'] });
  window.TabSharkStudents = {
    /* a filter from the practice page: shown on the open capture, or on the sample when nothing is open */
    filter: function (f) { var X = window.TabSharkInternals, set = function () { X.setFilter(f); }; if (X.state.packets && X.state.packets.length) return set(); window.TabSharkApp.loadSample(); var n = 0, t = setInterval(function () { if (n++ > 60) clearInterval(t); if (X.state.packets && X.state.packets.length) { clearInterval(t); set(); } }, 150); }
  };
  var up = function () { requestAnimationFrame(function () { shell.ready(); }); };
  if (D.readyState === 'complete') up(); else addEventListener('load', up);
})();
