/* TabShark pack71: the packet grid reports the selected row and announces it (feature 110).
   110 focus stays on the grid, so a screen reader had no way to know which row is selected and
       moving with the arrow keys said nothing. Now the grid points at the selected row with
       aria-activedescendant (kept in step as rows render and scroll) and a polite live region
       reads the frame number, protocol and endpoints when the selection moves by keyboard.
   No-ops when the list is absent. */
(function () {
  'use strict';
  if (window.__ts71) { return; }
  window.__ts71 = true;

  var L = {
    row: ['Frame {n}, {p}, {s} to {d}', 'الإطار {n}، {p}، من {s} إلى {d}'],
    rowNoEnds: ['Frame {n}, {p}', 'الإطار {n}، {p}']
  };
  var CSS = '.p71-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}';

  function style() {
    if (document.getElementById('p71-style')) { return; }
    var s = document.createElement('style');
    s.id = 'p71-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }
  function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
  function tr(k, a) {
    var p = L[k]; if (!p) { return ''; }
    var s = p[lang() === 'ar' ? 1 : 0];
    if (a) { Object.keys(a).forEach(function (x) { s = s.replace('{' + x + '}', a[x]); }); }
    return s;
  }
  function list() { return document.getElementById('plist'); }
  function body() { return document.getElementById('vrows'); }

  function live() {
    var el = document.getElementById('p71-live');
    if (!el) {
      el = document.createElement('div');
      el.id = 'p71-live';
      el.className = 'p71-sr';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      document.body.appendChild(el);
    }
    return el;
  }
  function say(msg) {
    var el = live();
    el.textContent = '';
    setTimeout(function () { el.textContent = msg; }, 40);
  }

  function state() { return window.TabSharkInternals && window.TabSharkInternals.state; }

  function ids() {
    var b = body();
    if (!b) { return; }
    var rows = b.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i].getAttribute('data-v');
      if (v === null) { continue; }
      var want = 'p71-row-' + v;
      if (rows[i].id !== want) { rows[i].id = want; }
    }
  }

  function active() {
    var g = list(), b = body(), st = state();
    if (!g || !b || !st) { return; }
    ids();
    var vi = st.view ? st.view.indexOf(st.sel) : -1;
    var row = vi >= 0 ? b.querySelector('.row[data-v="' + vi + '"]') : null;
    if (row) {
      if (g.getAttribute('aria-activedescendant') !== row.id) { g.setAttribute('aria-activedescendant', row.id); }
    } else if (g.hasAttribute('aria-activedescendant')) {
      g.removeAttribute('aria-activedescendant');
    }
  }

  function announce() {
    var st = state();
    if (!st || st.sel < 0) { return; }
    var p = st.packets[st.sel];
    if (!p || !p.m) { return; }
    var m = p.m, msg;
    if (m.src && m.dst) { msg = tr('row', { n: p.no, p: m.proto, s: m.src, d: m.dst }); }
    else { msg = tr('rowNoEnds', { n: p.no, p: m.proto }); }
    say(msg);
  }

  function boot() {
    style();
    var g = list(), b = body();
    if (!g) { return; }
    active();
    if (window.MutationObserver && b) {
      new MutationObserver(active).observe(b, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-v'] });
    }
    g.addEventListener('scroll', active, { passive: true });
    /* only keyboard moves are announced, and only while the list has focus */
    g.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k !== 'ArrowDown' && k !== 'ArrowUp' && k !== 'PageDown' && k !== 'PageUp' && k !== 'Home' && k !== 'End') { return; }
      setTimeout(function () { active(); announce(); }, 30);
    });
    document.addEventListener('tabshark:lang', function () { active(); });
  }

  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
})();
