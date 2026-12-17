/* TabShark pack83 - the language switch, repaired.
   The top-bar button wrote tabshark.lang and reloaded. Three things could make that land in the
   chooser in English again: the write silently failing (i18n.js swallows the storage error), the
   choice being stored under the older key ts.lang that app/i18n.js never reads, or the reload never
   happening at all while TabSharkKeep.beforeReload() is still working. This pack owns the switch:
   it reads and writes every store the shells use, back-fills the key the core i18n reads, applies
   the language in place before any reload, and never lets a pending stash swallow the reload. */
(function () {
  var KEY = 'tabshark.lang';   /* what app/i18n.js reads and writes */
  var OLD = 'ts.lang';         /* what older shells and the pack79 pill write */
  var COOKIE = 'tabshark_lang';
  var WINNAME = 'tsLang:';

  function norm(v) { return (v === 'ar' || v === 'en') ? v : ''; }
  function fromLS(k) { try { return norm(localStorage.getItem(k)); } catch (e) { return ''; } }
  function fromSS() { try { return norm(sessionStorage.getItem(KEY)); } catch (e) { return ''; } }
  function fromCookie() {
    try { var m = document.cookie.match(/(?:^|;\s*)tabshark_lang=([^;]+)/); return norm(m ? decodeURIComponent(m[1]) : ''); }
    catch (e) { return ''; }
  }
  function fromName() {
    try { var v = String(window.name || ''); return v.indexOf(WINNAME) === 0 ? norm(v.slice(WINNAME.length)) : ''; }
    catch (e) { return ''; }
  }

  /* every place a choice can live, strongest first */
  function getLang() { return fromLS(KEY) || fromLS(OLD) || fromSS() || fromCookie() || fromName() || ''; }

  /* write everywhere and report whether at least one store kept it */
  function persist(v) {
    var ok = false;
    try { localStorage.setItem(KEY, v); if (localStorage.getItem(KEY) === v) ok = true; } catch (e) { }
    try { localStorage.setItem(OLD, v); if (localStorage.getItem(OLD) === v) ok = true; } catch (e) { }
    try { sessionStorage.setItem(KEY, v); if (sessionStorage.getItem(KEY) === v) ok = true; } catch (e) { }
    try { document.cookie = COOKIE + '=' + v + ';path=/;max-age=31536000;SameSite=Lax'; if (fromCookie() === v) ok = true; } catch (e) { }
    try { window.name = WINNAME + v; if (fromName() === v) ok = true; } catch (e) { }
    return ok;
  }

  function gate() { return document.getElementById('langgate'); }
  function hideGate() { var g = gate(); if (g) { g.hidden = true; g.style.display = 'none'; } }
  function isArabic() { return document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl'; }

  /* the app's own pick(), captured before this pack wraps it, so applying Arabic never re-enters us */
  var nativePick = null;
  function applyArabic() {
    if (nativePick && !applying) {
      applying = true;
      try { nativePick('ar'); } catch (e) { }
      applying = false;
    }
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    hideGate();
  }
  var applying = false;

  function label() {
    var b = document.getElementById('btn-lang'); if (!b) return;
    var ar = isArabic();
    b.textContent = ar ? 'English' : 'العربية';
    b.title = ar ? 'Switch to English' : 'التبديل إلى العربية';
    b.setAttribute('aria-label', b.title);
  }

  /* the app's own switch reloads for a clean render; a capture stash must never swallow that */
  function reloadSoon() {
    var done = false;
    var go = function () { if (done) return; done = true; try { location.reload(); } catch (e) { } };
    try {
      if (window.TabSharkKeep && window.TabSharkKeep.beforeReload) window.TabSharkKeep.beforeReload().then(go, go);
      else go();
    } catch (e) { go(); }
    setTimeout(go, 1500);
  }

  function switchTo(next, inPlace) {
    var v = norm(next) || (getLang() === 'ar' ? 'en' : 'ar');
    var commit = function () { persist(v); if (v === 'ar') { applyArabic(); } else { hideGate(); } label(); };
    if (inPlace) { commit(); return; }
    /* leaving the page is only safe once the open capture is stashed: the guard asks, and refuses to close it */
    var I = window.TabSharkI18n;
    if (I && I.safeReload) {
      I.safeReload(function () { commit(); try { location.reload(); } catch (e) { } });
      return;
    }
    commit();
    reloadSoon();
  }

  /* a stored choice wins over the chooser, whichever key it is in */
  function boot() {
    var v = getLang();
    if (!v) return;
    try { if (localStorage.getItem(KEY) !== v) localStorage.setItem(KEY, v); } catch (e) { }
    try { if (localStorage.getItem(OLD) !== v) localStorage.setItem(OLD, v); } catch (e) { }
    if (v === 'ar' && !isArabic()) applyArabic();
    hideGate();
    label();
  }

  function patchApi() {
    var I = window.TabSharkI18n;
    if (!I || I.__p83) return;
    try {
      if (typeof I.pick === 'function' && !nativePick) nativePick = I.pick;
      I.getLang = function () { return getLang(); };
      I.pick = function (l) {
        var v = norm(l) || getLang() || 'en';
        persist(v);
        if (v === 'ar') applyArabic(); else hideGate();
        label();
      };
      I.__p83 = true;
    } catch (e) { }
  }

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('#btn-lang, #ts79-lang, #lang-ar, #lang-en');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    var id = el.id;
    if (id === 'lang-ar') { switchTo('ar'); return; }
    if (id === 'lang-en') { switchTo('en', !isArabic()); return; }
    switchTo(getLang() === 'ar' ? 'en' : 'ar');
  }

  function start() {
    patchApi();
    try { boot(); } catch (e) { }
    document.addEventListener('click', onClick, true);
    var t = [120, 500, 1200, 2500];
    for (var i = 0; i < t.length; i++) setTimeout(function () { try { patchApi(); boot(); } catch (e) { } }, t[i]);
  }

  window.__ts83 = { getLang: getLang, persist: persist, boot: boot, switchTo: switchTo };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.addEventListener('load', function () { patchApi(); boot(); });
})();
