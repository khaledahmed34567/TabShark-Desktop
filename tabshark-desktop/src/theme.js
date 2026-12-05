'use strict';
/* TabShark themes: "dark" (warm dusk, blue accent, the default) and "light" (Sunrise, blue accent).
   First run: a chooser shows both before the app opens. The choice is kept on this device and can be switched from the top bar. */
(function () {
  var KEY = 'ts.theme', root = document.documentElement;
  var get = function () { try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : ''; } catch (e) { return ''; } };
  var lang = function () { try { return (localStorage.getItem('ts.lang') || localStorage.getItem('tabshark.lang') || (navigator.language || '')).slice(0, 2) === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var TXT = { en: { title: 'Choose how TabShark looks', sub: 'You can change this any time from the top bar.', dark: 'Dark', light: 'Light', sw: 'Switch theme' }, ar: { title: 'اختر شكل TabShark', sub: 'تقدر تغيّره في أي وقت من الشريط العلوي.', dark: 'غامق', light: 'فاتح', sw: 'تبديل المظهر' } };
  function apply(m) {
    root.setAttribute('data-theme', m);
    var meta = document.querySelector('meta[name=theme-color]'); if (meta) meta.setAttribute('content', m === 'light' ? '#FAF7F2' : '#262335');
    var b = document.getElementById('xb-theme'); if (b) b.innerHTML = icon(m);
  }
  var icon = function (m) { return m === 'light' ? '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>' : '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'; };
  function set(m) { m = m === 'light' ? 'light' : 'dark'; try { localStorage.setItem(KEY, m); } catch (e) { /* session only */ } apply(m); tell(m); return m; }
  /* tell the desktop shell, so the update screen shown before the app opens uses the same theme */
  function tell(m) { try { if (bridge && bridge.setTheme) bridge.setTheme(m); } catch (e) { /* a plain browser has no shell */ } }
  apply(get() || 'dark');
  tell(get() || 'dark');
  function chooser() {
    var L = TXT[lang()], el = document.createElement('div'); el.id = 'xtheme'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('dir', lang() === 'ar' ? 'rtl' : 'ltr');
    var card = function (m) { return '<button type="button" class="xth-card ' + m + '" data-theme-pick="' + m + '"><span class="xth-prev" aria-hidden="true"><i class="a"></i><i class="b"></i><i class="c"></i></span><b>' + L[m] + '</b></button>'; };
    el.innerHTML = '<div class="xth-box"><h2>' + L.title + '</h2><p>' + L.sub + '</p><div class="xth-row">' + card('dark') + card('light') + '</div></div>';
    el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-theme-pick]'); if (!b) return; set(b.getAttribute('data-theme-pick')); el.remove(); back(); });
    var opener = document.activeElement; if (!opener || opener === document.body || el.contains(opener)) opener = null;
    document.body.appendChild(el);
    var cards = el.querySelectorAll('.xth-card'); el.addEventListener('mouseover', function (e) { var c = e.target.closest && e.target.closest('.xth-card'); if (c) apply(c.getAttribute('data-theme-pick')); });
    el.addEventListener('mouseleave', function () { apply(get() || 'dark'); }); if (cards[0]) cards[0].focus();
    /* Keyboard: focus stays on the chooser cards (other scripts may grab it while the page loads), Tab cycles between the two cards. */
    var keep = 0, kv = setInterval(function () { keep += 1; if (!el.isConnected || keep > 12) { clearInterval(kv); return; } if (!el.contains(document.activeElement) && cards[0]) cards[0].focus(); }, 250);
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var l = [].slice.call(cards), i = l.indexOf(document.activeElement), n = i < 0 ? (e.shiftKey ? l.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + l.length) % l.length;
      e.preventDefault(); e.stopPropagation(); l[n].focus();
    });
    window.addEventListener('keydown', function trap(e) {
      if (!el.isConnected) { window.removeEventListener('keydown', trap, true); return; }
      if (e.key === 'Tab' && !el.contains(document.activeElement) && cards[0]) { e.preventDefault(); e.stopImmediatePropagation(); (e.shiftKey ? cards[cards.length - 1] : cards[0]).focus(); }
    }, true);
    function back() {
      clearInterval(kv);
      var g = document.getElementById('xgate'), fine = false; try { fine = window.matchMedia('(pointer: fine)').matches; } catch (x) { /* none */ }
      var tg = opener && opener.isConnected ? opener : g && (fine ? g.querySelector('input:not([type=hidden]):not([type=checkbox])') : null) || g && g.querySelector('h2');
      if (tg) { if (tg.tagName === 'H2') tg.setAttribute('tabindex', '-1'); try { tg.focus({ preventScroll: true }); } catch (x) { /* none */ } }
    }
  }
  function button() {
    if (document.getElementById('xb-theme')) return;
    var anchor = document.getElementById('xb-community') || document.getElementById('xb-profile') || document.getElementById('btn-help'); if (!anchor || !anchor.parentNode) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'xb-theme'; b.className = 'btn ghost sm xth-btn'; b.title = TXT[lang()].sw; b.setAttribute('aria-label', TXT[lang()].sw);
    b.addEventListener('click', function () { set((get() || 'dark') === 'dark' ? 'light' : 'dark'); }); anchor.parentNode.insertBefore(b, anchor); b.innerHTML = icon(get() || 'dark');
  }
  function ready() { button(); if (!get()) chooser(); }
  window.TabSharkTheme = { get: function () { return get() || 'dark'; }, set: set, choose: chooser };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(ready, 0); }); else setTimeout(ready, 0);
  window.addEventListener('load', button);
})();
