'use strict';
/* TabShark in-app pages: Account and Features, rendered inside the app window (desktop app).
   External links go to the system browser through the preload bridge, never inside the window. */
(function () {
  var TB = window.TabSharkToolbox, A = window.TabSharkAccount;
  if (!TB) return;
  var esc = TB.esc, t = function (s) { return TB.t ? TB.t(s) : s; };
  var SITE = 'https://tabshark.qd.je/';
  var AR = {
    'Account': 'الحساب', 'Features': 'الميزات', 'Close': 'إغلاق', 'Signed in as': 'مسجّل الدخول باسم',
    'Verified email': 'بريد مؤكَّد', 'Email not verified yet': 'البريد غير مؤكد بعد', 'Checking the email': 'جارٍ التحقق من البريد',
    'Send verification email': 'أرسل رسالة التفعيل',
    'This device': 'هذا الجهاز', 'Sign out': 'تسجيل الخروج', 'Manage devices on the website': 'إدارة الأجهزة على الموقع',
    'You are not signed in': 'لم تسجّل الدخول', 'Sign in': 'تسجيل الدخول',
    'An account keeps your email, saved filters and language. Captures are never uploaded.': 'الحساب يحفظ بريدك والفلاتر المحفوظة واللغة. لا تُرفع ملفات الالتقاط أبداً.',
    'Private by design': 'خاص بالتصميم', 'Your captures are read on your device and never uploaded.': 'تُقرأ ملفاتك على جهازك ولا تُرفع أبداً.',
    'One free account, app and web': 'حساب مجاني واحد للتطبيق والويب', 'The Windows app and the web analyzer use the same free account.': 'تطبيق ويندوز والمحلل على الويب يستخدمان نفس الحساب المجاني.',
    'Arabic and English': 'العربية والإنجليزية', 'A full interface in both languages, including right-to-left.': 'واجهة كاملة باللغتين مع دعم الكتابة من اليمين إلى اليسار.',
    'Safe sign-in on every device': 'دخول آمن على كل جهاز', 'A new device must confirm a short code sent to your email.': 'الجهاز الجديد يؤكد رمزاً قصيراً يُرسل إلى بريدك.',
    'Works offline': 'يعمل بلا إنترنت', 'Reading and analysing a capture needs no connection.': 'قراءة الالتقاط وتحليله لا يحتاج اتصالاً.',
    'Tools in this build': 'أداة في هذا الإصدار', 'Every table exports CSV and jumps to the packet it came from.': 'كل جدول يصدّر CSV وينتقل إلى الحزمة التي جاء منها.',
    'Sync and account settings': 'المزامنة وإعدادات الحساب',
    'Support': 'الدعم', 'Write to us': 'راسلنا'
  };
  if (TB.addAR) TB.addAR(AR);

  function ext(url) {
    if (window.tabshark && window.tabshark.openExternal) { window.tabshark.openExternal(url); return; }
    try { window.open(url, '_blank', 'noopener'); } catch (e) { /* nothing else to do */ }
  }

  /* the account module answers isVerified() with a promise, so the badge starts as unknown and fills in */
  var verified = null, asked = false, cur = null;

  function readVerified() {
    var r = false;
    try { r = A && A.isVerified ? A.isVerified() : false; } catch (e) { r = false; }
    if (r && typeof r.then === 'function') return null;
    verified = !!r;
    return verified;
  }

  function askVerified() {
    if (asked) return;
    asked = true;
    var p = null;
    try { p = A && A.isVerified ? A.isVerified() : false; } catch (e) { p = false; }
    if (p && typeof p.then === 'function') {
      p.then(function (ok) { verified = !!ok; render(); }, function () { verified = false; render(); });
    } else { verified = !!p; }
  }

  function state() {
    var s = null, id = '';
    try { s = A && A.session ? A.session() : null; } catch (e) { s = null; }
    try { id = A && A.deviceId ? String(A.deviceId() || '') : ''; } catch (e) { id = ''; }
    if (verified === null) readVerified();
    return { signed: !!s, email: (s && s.email) || '', verified: s ? verified : false, device: id.slice(0, 8) };
  }

  function accountHTML(st) {
    st = st || state();
    var head = '<h2 id="xp-title">' + esc(t('Account')) + '</h2>';
    if (!st.signed) {
      return head + '<p class="xnote">' + esc(t('You are not signed in')) + '</p>' +
        '<p class="xnote">' + esc(t('An account keeps your email, saved filters and language. Captures are never uploaded.')) + '</p>' +
        '<div class="xrow"><button class="btn primary" type="button" data-xp="signin">' + esc(t('Sign in')) + '</button></div>';
    }
    var badge = st.verified === null
      ? '<span class="xpage-badge">' + esc(t('Checking the email')) + '</span>'
      : '<span class="xpage-badge ' + (st.verified ? 'ok' : 'warn') + '">' + esc(t(st.verified ? 'Verified email' : 'Email not verified yet')) + '</span>';
    return head +
      '<div class="xpage-me"><b dir="ltr">' + esc(st.email) + '</b>' + badge + '</div>' +
      '<dl class="xpage-kv"><dt>' + esc(t('This device')) + '</dt><dd dir="ltr">' + esc(st.device || '-') + '</dd></dl>' +
      '<div class="xrow">' +
      (st.verified === false ? '<button class="btn" type="button" data-xp="verify">' + esc(t('Send verification email')) + '</button>' : '') +
      '<button class="btn ghost" type="button" data-xp="settings">' + esc(t('Sync and account settings')) + '</button>' +
      '<button class="btn ghost" type="button" data-xp="signout">' + esc(t('Sign out')) + '</button></div>' +
      '<p class="xnote"><button class="mini" type="button" data-xp="devices">' + esc(t('Manage devices on the website')) + '</button></p>';
  }

  function featuresHTML() {
    var n = (window.TabSharkToolbox && window.TabSharkToolbox.tools) ? window.TabSharkToolbox.tools.length : 0;
    var cards = [
      ['Private by design', 'Your captures are read on your device and never uploaded.'],
      ['One free account, app and web', 'The Windows app and the web analyzer use the same free account.'],
      ['Arabic and English', 'A full interface in both languages, including right-to-left.'],
      ['Safe sign-in on every device', 'A new device must confirm a short code sent to your email.'],
      ['Works offline', 'Reading and analysing a capture needs no connection.'],
      ['Tools in this build', n + ' - ' + t('Every table exports CSV and jumps to the packet it came from.')]
    ];
    return '<h2 id="xp-title">' + esc(t('Features')) + '</h2><ul class="xpage-cards">' +
      cards.map(function (c) {
        return '<li class="xpage-card"><b>' + esc(t(c[0])) + '</b><span>' + esc(t(c[1])) + '</span></li>';
      }).join('') + '</ul>' +
      '<div class="xrow"><button class="btn ghost" type="button" data-xp="support">' + esc(t('Write to us')) + '</button></div>';
  }

  /* re-fills the open page without touching the overlay, so a slow email check can land later */
  function render() {
    var body = document.getElementById('xp-body');
    if (!cur || !body) return;
    body.innerHTML = cur.kind === 'features' ? featuresHTML() : accountHTML();
  }

  function close() { var el = document.getElementById('xpage'); if (el) el.remove(); cur = null; }
  function open(kind) {
    close();
    var el = document.createElement('div');
    el.id = 'xpage';
    el.className = 'xpage';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('tabindex', '-1');
    el.innerHTML = '<div class="xpage-card"><button class="xpage-x" type="button" data-xp="close" aria-label="' + esc(t('Close')) + '">&#10005;</button><div id="xp-body"></div></div>';
    cur = { kind: kind === 'features' ? 'features' : 'account' };
    document.body.appendChild(el);
    render();
    if (cur.kind === 'account' && state().signed) askVerified();
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-xp]') : null;
      if (e.target === el) { close(); return; }
      if (!b) return;
      var a = b.getAttribute('data-xp');
      if (a === 'close') { close(); return; }
      if (a === 'features' || a === 'account') { open(a); return; }
      if (a === 'signin') { close(); try { A.show(); } catch (x) { /* none */ } return; }
      if (a === 'signout') { close(); try { A.signOut(); } catch (x) { /* none */ } return; }
      if (a === 'verify') {
        b.disabled = true;
        try {
          var r = A.sendVerification();
          if (r && r.then) r.then(function () { b.disabled = false; }, function () { b.disabled = false; });
        } catch (x) { b.disabled = false; }
        return;
      }
      if (a === 'settings') { close(); try { A.show(); } catch (x) { /* none */ } return; }
      if (a === 'devices') { ext(SITE + '#/account'); return; }
      if (a === 'support') { ext(SITE + '#/support'); return; }
    });
    if (el.focus) el.focus();
    return el;
  }

  window.TabSharkPages = { open: open, close: close, accountHTML: accountHTML, featuresHTML: featuresHTML, state: state, render: render };

  var wired = false;
  function wire() {
    if (wired) return;
    wired = true;
    /* the profile avatar and the Account button in the tools bar open this page instead of the old dialog */
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('#xb-account, #xb-profile') : null;
      if (!b) return;
      e.preventDefault();
      e.stopPropagation();
      open('account');
    }, true);
    var fea = document.getElementById('btn-features');
    if (fea) fea.addEventListener('click', function () { open('features'); });
    if (window.tabshark && window.tabshark.onMenu) {
      window.tabshark.onMenu(function (a) {
        if (a === 'account' || a === 'features') open(a);
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
