'use strict';
/* TabShark community: join with a handle, follow people by handle, block, and choose who to send an analysis to.
   Everything goes through the TabShark Worker (/community/*). Only handles and display names are ever shown: no emails, no public list.
   People can be found only if they switch "Let people find me" on. */
(function () {
  var TB = window.TabSharkToolbox, A = window.TabSharkAccount;
  if (!TB || !A) return;
  var esc = TB.esc, t = TB.t;
  var AR = {
    'Community': 'المجتمع', 'Join the community': 'انضم إلى المجتمع', 'Your handle': 'معرّفك', 'Display name': 'الاسم الظاهر',
    'Letters, numbers and _ only, 3 to 20 characters.': 'حروف إنجليزية وأرقام و _ فقط، من 3 إلى 20 حرفًا.',
    'Let people find me by my handle': 'اسمح للناس بالعثور علي عبر معرّفي', 'Email me about community activity': 'راسلني عن نشاط المجتمع',
    'Join': 'انضم', 'Save settings': 'حفظ الإعدادات', 'Following': 'أتابعهم', 'Followers': 'المتابعون', 'Blocked': 'المحظورون',
    'Find a person by handle': 'ابحث عن شخص بالمعرّف', 'Find': 'بحث', 'Follow': 'متابعة', 'Unfollow': 'إلغاء المتابعة', 'Remove': 'إزالة',
    'Block': 'حظر', 'Unblock': 'إلغاء الحظر', 'Leave community': 'مغادرة المجتمع', 'Nobody yet.': 'لا أحد بعد.',
    'Not found. They may not be findable, or the handle is wrong.': 'غير موجود. قد لا يسمح بالعثور عليه، أو المعرّف خطأ.',
    'That handle is taken.': 'هذا المعرّف مأخوذ.', 'Use 3 to 20 letters, numbers or _ (some names are reserved).': 'استخدم من 3 إلى 20 حرفًا أو رقمًا أو _ (بعض الأسماء محجوزة).',
    'Enter a display name.': 'اكتب الاسم الظاهر.', 'Something went wrong. Try again.': 'حدث خطأ. حاول مرة أخرى.', 'Verify your email first.': 'أكّد بريدك الإلكتروني أولًا.',
    'Sign in first.': 'سجّل الدخول أولًا.', 'Done.': 'تم.', 'Followed.': 'تمت المتابعة.', 'Open community': 'فتح المجتمع',
    'Follow people by handle and send them capture analyses. Your email is never shown to anyone.': 'تابع الناس بمعرّفهم وأرسل لهم تحليلات الالتقاط. لا يظهر بريدك الإلكتروني لأي شخص.',
    'Leave the community and delete your handle and follow links?': 'مغادرة المجتمع وحذف معرّفك وروابط المتابعة؟', 'From my community': 'من مجتمعي',
    'People you follow or who follow you. They get the report invite by email. Your choice only.': 'من تتابعهم أو يتابعونك. تصلهم دعوة التقرير بالبريد. باختيارك فقط.'
  };
  TB.addAR(AR);
  var ERR = { taken: 'That handle is taken.', handle: 'Use 3 to 20 letters, numbers or _ (some names are reserved).', name: 'Enter a display name.', notfound: 'Not found. They may not be findable, or the handle is wrong.', verify: 'Verify your email first.', auth: 'Sign in first.' };
  var call = function (path, body) { return A.workerCall(path, body || {}); };
  var errText = function (e) { return t(ERR[e && e.code] || 'Something went wrong. Try again.'); };
  var $ = function (id) { return document.getElementById(id); };
  var cache = null;
  function chip(u, acts) {
    return '<li class="xcm-p"><span class="xcm-a" aria-hidden="true">' + esc((u.name || u.handle || '?').charAt(0).toUpperCase()) + '</span><span class="xcm-n" dir="auto"><b>' + esc(u.name) + '</b> <span dir="ltr" class="xcm-h">@' + esc(u.handle) + '</span></span><span class="xcm-b">' + acts + '</span></li>';
  }
  var btn = function (a, h, label) { return '<button class="btn ghost sm" type="button" data-cm="' + a + '" data-h="' + esc(h) + '">' + esc(t(label)) + '</button>'; };
  var list = function (arr, f) { return arr.length ? '<ul class="xcm-l">' + arr.map(f).join('') + '</ul>' : '<p class="note">' + esc(t('Nobody yet.')) + '</p>'; };
  function view(d) {
    var me = d.me, fo = d.following || [], fr = d.followers || [], bl = d.blocked || [];
    var fset = {}; fo.forEach(function (u) { fset[u.handle] = 1; });
    return '<div class="xcm-me"><span class="xcm-a big" aria-hidden="true">' + esc(me.name.charAt(0).toUpperCase()) + '</span><div><b dir="auto">' + esc(me.name) + '</b><div dir="ltr" class="xcm-h">@' + esc(me.handle) + '</div></div></div>' +
      '<label class="xcheck"><input id="xcm-find" type="checkbox"' + (me.findable ? ' checked' : '') + '> <span>' + esc(t('Let people find me by my handle')) + '</span></label>' +
      '<label class="xcheck"><input id="xcm-mail" type="checkbox"' + (me.notify ? ' checked' : '') + '> <span>' + esc(t('Email me about community activity')) + '</span></label>' +
      '<div class="xrow"><button class="btn sm" type="button" data-cm="save">' + esc(t('Save settings')) + '</button></div>' +
      '<h3>' + esc(t('Find a person by handle')) + '</h3><div class="xrow"><input id="xcm-q" dir="ltr" maxlength="21" placeholder="@handle" autocomplete="off"><button class="btn sm" type="button" data-cm="find">' + esc(t('Find')) + '</button></div><div id="xcm-res"></div>' +
      '<h3>' + esc(t('Following')) + ' (' + fo.length + ')</h3>' + list(fo, function (u) { return chip(u, btn('unfollow', u.handle, 'Unfollow') + btn('block', u.handle, 'Block')); }) +
      '<h3>' + esc(t('Followers')) + ' (' + fr.length + ')</h3>' + list(fr, function (u) { return chip(u, (fset[u.handle] ? '' : btn('follow', u.handle, 'Follow')) + btn('remove', u.handle, 'Remove') + btn('block', u.handle, 'Block')); }) +
      (bl.length ? '<h3>' + esc(t('Blocked')) + ' (' + bl.length + ')</h3>' + list(bl, function (u) { return chip(u, btn('unblock', u.handle, 'Unblock')); }) : '') +
      '<div class="xrow"><button class="btn ghost sm xdanger" type="button" data-cm="leave">' + esc(t('Leave community')) + '</button></div>';
  }
  function joinView() {
    return '<p>' + esc(t('Follow people by handle and send them capture analyses. Your email is never shown to anyone.')) + '</p>' +
      '<label>' + esc(t('Display name')) + '<input id="xcm-name" maxlength="40" autocomplete="name"></label>' +
      '<label>' + esc(t('Your handle')) + '<input id="xcm-handle" dir="ltr" maxlength="21" placeholder="@handle" autocomplete="off"></label><p class="note">' + esc(t('Letters, numbers and _ only, 3 to 20 characters.')) + '</p>' +
      '<label class="xcheck"><input id="xcm-find" type="checkbox"> <span>' + esc(t('Let people find me by my handle')) + '</span></label>' +
      '<label class="xcheck"><input id="xcm-mail" type="checkbox" checked> <span>' + esc(t('Email me about community activity')) + '</span></label>' +
      '<div class="xrow"><button class="btn primary" type="button" data-cm="join">' + esc(t('Join')) + '</button></div>';
  }
  function shell(body) {
    var old = $('xcommunity'); if (old) old.remove();
    var el = document.createElement('div'); el.id = 'xcommunity'; el.className = 'xdlg';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog xaccount" role="dialog" aria-modal="true" aria-label="' + esc(t('Community')) + '" style="max-height:90vh;overflow:auto">' +
      '<button class="x close" type="button" data-xclose aria-label="Close"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<img class="xlogo" src="wordmark.png" alt="TabShark" height="28"><h2 class="xtitle">' + esc(t('Community')) + '</h2><div id="xcm-body">' + body + '</div><div class="xmsg" id="xcm-msg" role="status"></div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) {
      if (e.target.closest('[data-xclose]')) { el.remove(); return; }
      var b = e.target.closest('[data-cm]'); if (b) act(b.getAttribute('data-cm'), b.getAttribute('data-h'), b);
    });
    return el;
  }
  var say = function (m, ok) { var x = $('xcm-msg'); if (x) { x.textContent = m; x.className = 'xmsg ' + (ok ? 'ok' : 'err'); } };
  async function load() {
    try { cache = await call('/community/me'); $('xcm-body').innerHTML = view(cache); }
    catch (e) { if (e && e.code === 'nojoin') { cache = null; $('xcm-body').innerHTML = joinView(); } else say(errText(e), false); }
  }
  async function act(a, h, b) {
    if (b) b.disabled = true;
    try {
      if (a === 'join') { await call('/community/join', { handle: $('xcm-handle').value, name: $('xcm-name').value, findable: $('xcm-find').checked, notify: $('xcm-mail').checked, lang: document.documentElement.classList.contains('ar') ? 'ar' : 'en' }); await load(); say(t('Done.'), true); return; }
      if (a === 'save') { await call('/community/update', { findable: $('xcm-find').checked, notify: $('xcm-mail').checked }); say(t('Done.'), true); return; }
      if (a === 'find') {
        var q = $('xcm-q').value, r = $('xcm-res'); r.innerHTML = '';
        try { var d = await call('/community/lookup', { handle: q }); r.innerHTML = '<ul class="xcm-l">' + chip(d.user, d.following ? '' : btn('follow', d.user.handle, 'Follow')) + '</ul>'; } catch (e) { r.innerHTML = '<p class="xmsg err">' + esc(errText(e)) + '</p>'; }
        return;
      }
      if (a === 'leave') { if (!window.confirm(t('Leave the community and delete your handle and follow links?'))) return; await call('/community/leave'); await load(); return; }
      await call('/community/' + a, { handle: h }); await load(); say(a === 'follow' ? t('Followed.') : t('Done.'), true);
    } catch (e) { say(errText(e), false); } finally { if (b) b.disabled = false; }
  }
  function open() {
    if (!A.session || !A.session()) { shell('<p class="note">' + esc(t('Sign in first.')) + '</p>'); return; }
    shell('<p class="note">…</p>'); load();
  }
  /* Entry points: Toolbox > Session and notes, and a button in the Account dialog. */
  TB.register({ id: 'community', g: 's', n: 'Community', form: [], out: function () {
    return '<p>' + esc(t('Follow people by handle and send them capture analyses. Your email is never shown to anyone.')) + '</p><p><button class="btn primary" type="button" data-community-open>' + esc(t('Open community')) + '</button></p>';
  } });
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-community-open]')) return;
    document.querySelectorAll('.xdlg').forEach(function (x) { x.remove(); }); open();
  });
  /* People you follow or who follow you, for the share dialog. Returns [{handle,name}] or []. */
  async function people() { try { var d = await call('/community/me'); var m = {}; (d.following || []).concat(d.followers || []).forEach(function (u) { m[u.handle] = u; }); return Object.keys(m).map(function (k) { return m[k]; }); } catch (e) { return []; } }
  /* Share dialogs: pick people from the community. The Worker turns handles into emails; the dialog never sees an email. */
  function selected(el) { return (el && el._cmSel) || []; }
  async function mountPicker(el, before) {
    if (!el || !before || !before.parentNode || !A.session || !A.session()) return;
    var ppl = await people(); if (!ppl.length || !el.isConnected) return;
    el._cmSel = [];
    var box = document.createElement('div'); box.className = 'xcm-pick';
    box.innerHTML = '<div class="note">' + esc(t('From my community')) + '. ' + esc(t('People you follow or who follow you. They get the report invite by email. Your choice only.')) + '</div><div class="shrow">' +
      ppl.map(function (u) { return '<button type="button" class="btn sm" data-cmpick="' + esc(u.handle) + '" aria-pressed="false" dir="auto">' + esc(u.name) + ' <span dir="ltr">@' + esc(u.handle) + '</span></button>'; }).join('') + '</div>';
    before.parentNode.insertBefore(box, before);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cmpick]'); if (!b) return;
      var h = b.getAttribute('data-cmpick'), i = el._cmSel.findIndex(function (x) { return x.handle === h; });
      if (i >= 0) { el._cmSel.splice(i, 1); b.setAttribute('aria-pressed', 'false'); b.classList.remove('primary'); }
      else if (el._cmSel.length < 3) { var u = ppl.filter(function (x) { return x.handle === h; })[0]; el._cmSel.push(u); b.setAttribute('aria-pressed', 'true'); b.classList.add('primary'); }
    });
  }
  window.TabSharkCommunity = { selected: selected, mountPicker: mountPicker, open: open, people: people, view: view, joinView: joinView };
})();
