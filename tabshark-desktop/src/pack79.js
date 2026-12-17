/* TabShark pack79: the language switch works before sign-in (feature 119).
   The sign-in gate (#xgate, z-index 900) covers the page and marks #app inert, and the
   first-run theme chooser (#xtheme, z-index 99999) covers it again, so the top bar's
   العربية button cannot be clicked by a real visitor until they are through both. A
   visitor who cannot read English then has no way to reach Arabic at all.
   This puts a floating switch above every gate: it writes the stored language key and
   reloads, exactly like the top-bar button, and it re-labels itself for the other language.
   It hides itself once no gate is up, so the top bar button is the only one in the app. */
(function () {
  'use strict';
  if (window.__ts79) { return; }
  window.__ts79 = true;

  var KEY = 'tabshark.lang';
  var OLD = 'ts.lang';

  function get() {
    try { var v = localStorage.getItem(KEY); return v === 'ar' || v === 'en' ? v : ''; } catch (e) { return ''; }
  }
  function current() {
    var v = get();
    if (v) return v;
    return document.documentElement.classList.contains('ar') || document.documentElement.getAttribute('lang') === 'ar' ? 'ar' : 'en';
  }

  var CSS = [
    '#ts79-lang{position:fixed;top:14px;inset-inline-end:16px;z-index:2147483000;',
    'display:none;align-items:center;gap:7px;height:36px;padding:0 15px;',
    'border:1px solid var(--line,#3a3a44);border-radius:999px;cursor:pointer;',
    'background:var(--panel,#1d1d24);color:var(--text,#e8e8ee);',
    'box-shadow:0 6px 20px rgba(0,0,0,.28);',
    'font:600 13px/1 var(--ui,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);}',
    '#ts79-lang.ts79-on{display:inline-flex;}',
    '#ts79-lang:hover{border-color:var(--accent-2,#38bdf8);}',
    '#ts79-lang:focus-visible{outline:2px solid var(--accent-2,#38bdf8);outline-offset:2px;}',
    '#ts79-lang .globe{display:inline-flex;width:15px;height:15px;line-height:1;}',
    '#ts79-lang .globe svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;}'
  ].join('');

  function style() {
    if (document.getElementById('ts79-style')) return;
    var s = document.createElement('style');
    s.id = 'ts79-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function label(b) {
    var ar = current() === 'ar';
    b.textContent = '';
    var g = document.createElement('span'); g.className = 'globe'; g.setAttribute('aria-hidden', 'true'); var NS = 'http://www.w3.org/2000/svg', sv = document.createElementNS(NS, 'svg');
    sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('aria-hidden', 'true');
    var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', '12'); c.setAttribute('cy', '12'); c.setAttribute('r', '9');
    var pth = document.createElementNS(NS, 'path'); pth.setAttribute('d', 'M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18');
    sv.appendChild(c); sv.appendChild(pth); g.appendChild(sv);
    var t = document.createElement('span'); t.textContent = ar ? 'English' : 'العربية';
    if (ar) { t.setAttribute('lang', 'en'); t.setAttribute('dir', 'ltr'); }
    else { t.setAttribute('lang', 'ar'); t.setAttribute('dir', 'rtl'); }
    b.appendChild(g); b.appendChild(t);
    b.title = ar ? 'Switch to English' : 'التبديل إلى العربية';
    b.setAttribute('aria-label', b.title);
  }

  function switchTo(next) {
    try { localStorage.setItem(KEY, next); } catch (e) { /* storage blocked: nothing to do */ }
    try { localStorage.setItem(OLD, next); } catch (e) { /* the older key some builds read */ }
    var go = function () { location.reload(); };
    if (window.TabSharkKeep && window.TabSharkKeep.beforeReload) {
      window.TabSharkKeep.beforeReload().then(go, go);
    } else { go(); }
  }

  var btn = null;
  function make() {
    if (btn && btn.parentNode) return btn;
    style();
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'ts79-lang';
    btn.setAttribute('data-ts-lang', '1');
    label(btn);
    btn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      switchTo(current() === 'ar' ? 'en' : 'ar');
    });
    (document.body || document.documentElement).appendChild(btn);
    return btn;
  }

  function sync() {
    var gate = document.getElementById('xgate');
    var theme = document.getElementById('xtheme');
    var lgate = document.getElementById('langgate');
    var langGateUp = !!(lgate && !lgate.hidden);
    var need = !langGateUp && !!(gate || theme);
    var b = make();
    label(b);
    b.classList.toggle('ts79-on', need);
  }

  var scheduled = false;
  function soon() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () { scheduled = false; try { sync(); } catch (e) { /* never break the page */ } }, 40);
  }

  var mo = new MutationObserver(soon);
  function start() {
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    soon();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('load', soon);
})();
