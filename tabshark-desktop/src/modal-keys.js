'use strict';
/* Keyboard for the full-screen dialogs that are always in the page (How to use, language chooser):
   Tab stays inside while one is open, and focus goes back to the button that opened it when it closes. */
(function () {
  var IDS = ['modal', 'langgate'], last = null, openers = {};
  var shown = function (el) { return el && !el.hidden && el.getClientRects().length > 0; };
  var open = function () { for (var i = 0; i < IDS.length; i++) { var e = document.getElementById(IDS[i]); if (shown(e)) return e; } return null; };
  document.addEventListener('focusin', function (e) {
    var t = e.target; if (!t || t === document.body) return;
    for (var i = 0; i < IDS.length; i++) { var d = document.getElementById(IDS[i]); if (d && d.contains(t)) return; }
    last = t;
  }, true);
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var d = open(); if (!d || (d.id !== 'langgate' && (document.getElementById('xgate') || document.getElementById('xtheme')))) return;
    var f = [].slice.call(d.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')).filter(function (n) { return !n.disabled && n.getAttribute('tabindex') !== '-1' && n.getClientRects().length; });
    if (!f.length) return;
    var i = f.indexOf(document.activeElement), n = i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length;
    e.preventDefault(); e.stopImmediatePropagation(); f[n].focus();
  }, true);
  function watch(id) {
    var d = document.getElementById(id); if (!d || d.getAttribute('data-mk')) return; d.setAttribute('data-mk', '1');
    var was = shown(d);
    new MutationObserver(function () {
      var now = shown(d);
      if (now && !was) openers[id] = last;
      if (!now && was) { var o = openers[id]; openers[id] = null; var a = document.activeElement; if (o && o.isConnected && (!a || a === document.body || d.contains(a))) { try { o.focus(); } catch (x) { /* none */ } } }
      was = now;
    }).observe(d, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] });
  }
  function init() { IDS.forEach(watch); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('load', init);
})();
