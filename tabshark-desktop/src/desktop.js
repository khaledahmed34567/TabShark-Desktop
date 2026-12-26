/* TabShark desktop: connects the page to the native shell.
   Does nothing in a normal browser (window.tabshark is only set by preload.js). */
(function () {
  'use strict';
  var bridge = window.tabshark, app = window.TabSharkApp;
  if (!bridge || !app) return;
  document.documentElement.classList.add('desktop');

  function toArrayBuffer(u8) { return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength); }

  /* a capture opened from the OS, the dialog, a double-click or the command line */
  /* Opening a file from the system, the native dialog or the menu follows the same rule as the buttons in
     the window: no account, no capture. The file waits here and opens by itself after the sign-in. */
  var held = null, heldTimer = 0;
  function gated(then, what) { return app.requireAccount ? app.requireAccount(then, what) : then(); }
  function openHeld() {
    if (!held) { clearInterval(heldTimer); heldTimer = 0; return; }
    if (app.signedIn && !app.signedIn()) return;
    var p = held; held = null; clearInterval(heldTimer); heldTimer = 0;
    var buf = toArrayBuffer(p.data);
    gated(function () { return app.loadBuffer(buf, p.name); }, { size: buf.byteLength, name: p.name, buf: buf });
  }
  bridge.onFileOpened(function (p) {
    held = p;
    if (!app.signedIn || app.signedIn()) { openHeld(); return; }
    gated(function () {});
    if (!heldTimer) heldTimer = setInterval(openHeld, 1000);
  });

  /* replace the browser file picker with the native dialog */
  ['btn-open', 'drop-target'].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', function (e) { e.preventDefault(); e.stopImmediatePropagation(); bridge.openFile(); }, true);
  });
  var drop = document.getElementById('drop-target');
  if (drop) drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopImmediatePropagation(); bridge.openFile(); }
  }, true);

  /* application menu */
  bridge.onMenu(function (action) {
    if (action === 'sample') gated(app.loadSample, { sample: true });
    else if (action === 'close') app.closeCapture();
    else if (action === 'help') { var b = document.getElementById('btn-help'); if (b) b.click(); }
  });

  /* A tabshark:// link from the site. main.js has already checked it against the short list of words it
     knows, so this only does what the word says: show a page, open a tool, or read the plan again. */
  if (bridge.onLink) bridge.onLink(function (l) {
    var P = window.TabSharkPlan, T = window.TabSharkToolbox, pages = window.TabSharkPages;
    if (!l || (app.signedIn && !app.signedIn())) return; /* the sign-in screen is already in front */
    if (l.go === 'refresh' && P) {
      P.refresh(true).then(function () {
        var ar = document.documentElement.lang === 'ar', n = P.display(), I = window.TabSharkInternals;
        if (n && !P.state.error && I && I.toast) I.toast((ar ? 'باقتك دلوقتي: ' : 'Your plan now: ') + n);
        if (pages) pages.open('account');
      });
    } else if ((l.go === 'account' || l.go === 'plans') && pages) pages.open(l.go);
    else if (l.go === 'tool' && T && T.open && T.tools.some(function (x) { return x.id === l.id; })) T.open(l.id);
  });

  /* The download button is pinned to a release when the app is built, and a pinned link goes stale the moment a
     newer build ships. Ask GitHub once for the newest release: its installer replaces the pin, and a release with
     no installer sends the person to the releases page instead of handing them a 404. The pinned link stays as the
     answer when GitHub cannot be reached, so the button always does something. */
  (function downloadLink() {
    var b = document.getElementById('btn-dl-win');
    if (!b) return;
    var page = 'https://github.com/khaledahmed34567/TabShark-Desktop/releases/latest';
    var settled = false;
    var timer = setTimeout(function () { settled = true; }, 5000);
    function useFallback() { b.setAttribute('data-download-page', page); }
    fetch('https://api.github.com/repos/khaledahmed34567/TabShark-Desktop/releases/latest', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rel) {
        if (settled) return; settled = true; clearTimeout(timer);
        var assets = (rel && rel.assets) || [], exe = null;
        for (var i = 0; i < assets.length; i++) { if (/\.exe$/i.test(assets[i].name) && /setup/i.test(assets[i].name)) { exe = assets[i]; break; } }
        if (exe && exe.browser_download_url) { b.href = exe.browser_download_url; b.setAttribute('download', exe.name); return; }
        useFallback();
      })
      .catch(function () { settled = true; clearTimeout(timer); });
    /* only when the newest release has no installer: the releases page is the honest destination */
    b.addEventListener('click', function (e) {
      var to = b.getAttribute('data-download-page');
      if (!to) return;
      e.preventDefault();
      try { if (bridge.openExternal) { bridge.openExternal(to); return; } } catch (x) { /* fall through */ }
      window.open(to, '_blank', 'noopener');
    }, true);
  })();

  /* window title follows the open file */
  var name = document.getElementById('fi-name'), info = document.getElementById('fileinfo');
  function updateTitle() {
    document.title = (!info || info.hidden || !name.textContent) ? 'TabShark' : 'TabShark - ' + name.textContent;
  }
  if (name && info) {
    var mo = new MutationObserver(updateTitle);
    mo.observe(name, { childList: true, characterData: true, subtree: true });
    mo.observe(info, { attributes: true, attributeFilter: ['hidden'] });
  }
})();

/* v3.3: page text cannot be selected, copied, cut, dragged or opened in a context menu; form fields stay usable. */
(function () {
  function isField(el) { while (el && el.nodeType === 1) { var n = el.tagName; if (n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || el.isContentEditable) return true; el = el.parentNode; } return false; }
  ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (!isField(e.target)) e.preventDefault(); }, true); });
})();
