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

  /* The workspace, the lessons and the ambassadors open in a window of the app, signed in with this account. The page
     tells the main process who that is when it asks, and when it changes. */
  if (bridge.openSite) (function () {
    var acc = window.TabSharkAccount, actions = document.querySelector('#topbar .actions'), was = null;
    var ar = function () { return document.documentElement.lang === 'ar'; };
    /* the lessons are for the student plan and whoever has its library: the button shows when the server says so */
    function lessons(uid) {
      var b = document.getElementById('btn-learn'); if (!b) return;
      b.hidden = true; if (!uid || !acc.student) return;
      acc.student('status').then(function (n) { if (uid === was) b.hidden = !(n && n.ok && n.training); }, function () { /* no answer: it stays hidden */ });
    }
    if (acc && acc.hosted) {
      bridge.onSiteWho(function () { return acc.hosted(); });
      var tell = function () {
        var s = acc.session(), uid = s ? s.uid : '';
        if (s && app.signedIn && !app.signedIn()) uid = was || '';   /* still on the sign-in screen */
        if (uid !== was) { was = uid; bridge.siteAccount(uid); lessons(uid); }
      };
      tell(); setInterval(tell, 1500);
    }
    if (!actions) return;
    [['btn-space', 'workspace', 'Workspace', 'المساحة', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M12.500 9H18M12.500 13H16"/>'],
      ['btn-learn', 'learn', 'Learn programming', 'تعلّم البرمجة', '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M13.500 5l-3 14"/>'],
      ['btn-clubs', 'ambassadors', 'Ambassadors', 'سفراء تابشارك', '<path d="M5 21V4M5 5c5-3 8 3 14 0v9c-6 3-9-3-14 0"/>'],
      ['btn-class', 'page/class', 'Classes', 'الفصول', '<path d="M3 5h18v11H3zM8 20h8M12 16v4M7 9h6M7 12h9"/>'],
      ['btn-contest', 'page/site/contest', 'The weekly contest', 'المسابقة الأسبوعية', '<path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 15v4M8 20h8"/>'],
      ['btn-books', 'page/site/library', 'The library', 'مكتبة الكتيبات', '<path d="M5 4h5v16H5zM10 4h4v16h-4zM14 5l4-1 3 15-4 1z"/>'],
      ['btn-devs', '', 'My phone and devices', 'موبايلي وأجهزتي', '<rect x="3" y="5" width="12" height="9" rx="1.500"/><path d="M6 18h6M9 14v4"/><rect x="16" y="9" width="5.500" height="11" rx="1.500"/>'],
      ['btn-prefs', 'page/site/settings', 'Site settings', 'إعدادات الموقع', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'],
      ['btn-news', 'page/site/whats-new', 'What\'s new', 'الجديد', '<path d="M12 4v5M12 15v5M4 12h5M15 12h5M6.500 6.500 9 9M15 15l2.500 2.500M17.500 6.500 15 9M9 15l-2.500 2.500"/>']].forEach(function (x) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost'; b.id = x[0];
      b.innerHTML = '<svg class="ic ts-mi" viewBox="0 0 24 24" aria-hidden="true">' + x[4] + '</svg><span></span>';
      var name = function () { b.lastChild.textContent = ar() ? x[3] : x[2]; };
      name(); new MutationObserver(name).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
      b.addEventListener('click', function () { if (x[1]) bridge.openSite(x[1]); else if (window.TabSharkPages) window.TabSharkPages.openLink(); });
      if (x[1] === 'learn') b.hidden = true;
      actions.appendChild(b);
    });
    lessons(was);
    if (window.TabSharkShell) window.TabSharkShell.arrange();
  })();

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
