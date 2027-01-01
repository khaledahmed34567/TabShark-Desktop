'use strict';
/* TabShark in-app pages: Account and Features, rendered inside the app window (desktop app).
   External links go to the system browser through the preload bridge, never inside the window.
   The Telegram block mirrors the web account page (tabshark.cv/app/account) so the two do not drift. */
(function () {
  var TB = window.TabSharkToolbox, A = window.TabSharkAccount;
  if (!TB) return;
  var esc = TB.esc, t = function (s) { return TB.t ? TB.t(s) : s; };
  var SITE = 'https://tabshark.cv/';
  var BOT = 'tabshark_bot';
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
    'Works offline': 'يعمل بلا إنترنت', 'Reading and analysing a capture needs no connection. Your plan is checked online once a day.': 'قراءة الالتقاط وتحليله لا يحتاج اتصالاً. باقتك تُراجع عبر الإنترنت مرة في اليوم.',
    'Tools in this build': 'أداة في هذا الإصدار', 'Every table exports CSV and jumps to the packet it came from.': 'كل جدول يصدّر CSV وينتقل إلى الحزمة التي جاء منها.',
    'Sync and account settings': 'المزامنة وإعدادات الحساب',
    'Support': 'الدعم', 'Write to us': 'راسلنا',
    'Tell us what went wrong and what you were doing. We answer by email, usually within a day.': 'أخبرنا بما حدث وما كنت تفعله. نجيب على بريدك الإلكتروني، عادةً في غضون يوم.',
    'Your account email is attached so we can find your account:': 'بريد حسابك مرفق حتى نجد حسابك:',
    'Your message': 'رسالتك', 'Send': 'إرسال', 'Sending...': 'جارٍ الإرسال...',
    'For example: the filter box does not clear after I press Escape.': 'مثلاً: صندوق الفلتر لا يفرغ بعد الضغط على Escape.',
    'Sent. We answer by email at {email}, and a copy of your message is on its way there too.': 'تم الإرسال. نجيب على {email}، ونسخة من رسالتك في طريقها إلى هناك أيضاً.',
    'Write a little more so we can help: at least 10 characters.': 'اكتب أكثر قليلاً حتى نستطيع المساعدة: 10 أحرف على الأقل.',
    'That is longer than 3000 characters. Please shorten it, or send it in two parts.': 'الرسالة أطول من 3000 حرف. اختصرها أو أرسلها على جزأين.',
    'No internet connection. Your message is still here; send it when you are online.': 'لا يوجد اتصال بالإنترنت. رسالتك ما زالت هنا، أرسلها عند الاتصال.',
    'Too many messages today. Try again tomorrow.': 'رسائل كثيرة اليوم. حاول غداً.',
    'Could not send your message. Try again in a moment.': 'تعذر إرسال رسالتك. حاول بعد قليل.',
    'Sign in again, then write to us.': 'سجّل الدخول مرة أخرى ثم راسلنا.',

    /* Telegram, word for word from the web account page */
    'Telegram bot': 'بوت تيليجرام',
    'Get the same account notices as by email, and reach support and the community from Telegram with buttons, no commands.': 'تصلك تنبيهات حسابك نفسها التي تصل بالبريد، وتتواصل مع الدعم والمجتمع من تيليجرام بدون كتابة أوامر.',
    'Link my Telegram': 'ربط حسابي بتيليجرام',
    'Open the bot and finish linking': 'فتح البوت وإتمام الربط',
    'Or send this code to the bot with /link': 'أو أرسل هذا الرمز للبوت بالأمر /link',
    'Waiting for the link... code valid for ': 'بانتظار الربط... الرمز صالح ',
    'Copy code': 'نسخ الرمز', 'Copied': 'تم النسخ',
    '✓ The bot is linked to your account. We emailed you a confirmation.': '✓ البوت مربوط بحسابك. أرسلنا لك بريداً للتأكيد.',
    '✓ Linked. A confirmation email is on its way.': '✓ تم الربط. وصلك بريد تأكيد.',
    'Verification codes in the bot': 'رموز التحقق في البوت',
    'Off by default. Email always gets them either way.': 'متوقفة افتراضياً. البريد يصلك دائماً في الحالتين.',
    'On. Email still gets them too.': 'مفعّلة. البريد يصلك دائماً أيضاً.',
    'TabShark news': 'أخبار TabShark',
    'New releases and features, by email and in the bot.': 'إصدارات وميزات جديدة، على البريد وفي البوت.',
    'Open the bot': 'فتح البوت', 'Unlink': 'فك الربط',
    'Unlink the bot? We will email you a confirmation.': 'هل تريد فك ربط البوت؟ سنرسل لك بريد تأكيد.',
    'Unlinked. We emailed you a confirmation.': 'تم فك الربط. أرسلنا لك بريداً للتأكيد.',
    'Saved.': 'تم الحفظ.',
    'The bot is not available right now. Try later.': 'البوت غير متاح الآن. حاول لاحقاً.',
    'Too many tries today. Try later.': 'محاولات كثيرة اليوم. حاول لاحقاً.',
    'Something went wrong. Try again.': 'حدث خطأ. حاول مرة أخرى.',
    'No internet connection.': 'لا يوجد اتصال بالإنترنت.',
    'Could not reach the server. Try again.': 'تعذّر الوصول إلى الخادم. حاول مرة أخرى.',
    'Confirm this device again.': 'أكّد هذا الجهاز مرة أخرى.', 'Sign in again.': 'سجّل الدخول مرة أخرى.',
    'The code expired. Tap the button for a new one.': 'انتهى الرمز. اضغط الزر لرمز جديد.'
  };
  if (TB.addAR) TB.addAR(AR);
  if (TB.addAR) TB.addAR({ 'Compare the plans': 'قارن بين الباقات', 'Your plan could not be checked. The app tries again next time you open this page.': 'مش قادرين نتأكد من باقتك. التطبيق هيحاول تاني لما تفتح الصفحة دي.' });

  function ext(url) {
    if (window.tabshark && window.tabshark.openExternal) { window.tabshark.openExternal(url); return; }
    try { window.open(url, '_blank', 'noopener'); } catch (e) { /* nothing else to do */ }
  }

  function copy(text) {
    if (window.tabshark && window.tabshark.copyText) { try { window.tabshark.copyText(text); return true; } catch (e) { /* fall through */ } }
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text); return true; } } catch (e) { /* fall through */ }
    try {
      var a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', '');
      a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
      document.execCommand('copy'); a.remove(); return true;
    } catch (e) { return false; }
  }

  /* the account module answers isVerified() with a promise, so the badge starts as unknown and fills in */
  var verified = null, asked = false, cur = null;

  function readVerified() {
    var r = false;
    try { r = A && A.isVerified ? A.isVerified() : false; } catch (e) { r = false; }
    if (r && typeof r.then === 'function') {
      /* a promise cannot be caught by the try above: a rejected check (signed out, or offline) has to be
         absorbed here, or every render of this page leaves an unhandled rejection behind */
      r.then(null, function () { verified = false; });
      return null;
    }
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
    /* nothing to verify without a session, and asking would reject for no reason */
    if (verified === null && s) readVerified();
    return { signed: !!s, email: (s && s.email) || '', verified: s ? verified : false, device: id.slice(0, 8) };
  }

  /* ---------------------------- Telegram ---------------------------- */
  var tg = { linked: false, otp: false, sub: false, bot: BOT, code: '', until: 0, timer: 0, poll: 0, note: '', noteKind: '' };

  function tgStop() {
    if (tg.timer) { clearInterval(tg.timer); tg.timer = 0; }
    if (tg.poll) { clearInterval(tg.poll); tg.poll = 0; }
  }

  /* The page can be closed while a request is still in flight; a late answer must not
     reach for a document that is gone. */
  function live() { return typeof document !== 'undefined' && !!document && !!document.getElementById; }

  function tgSay(text, kind) { tg.note = text; tg.noteKind = kind || ''; paintTg(); }

  function tgError(e) {
    var code = e && e.code;
    if (code === 'off') return t('The bot is not available right now. Try later.');
    if (code === 'rate') return t('Too many tries today. Try later.');
    /* a server that cannot be reached is not the same as a device with no network: saying "no internet"
       to someone who has internet sends them to fix the wrong thing */
    if (code === 'offline') return t('No internet connection.');
    if (code === 'net') return t('Could not reach the server. Try again.');
    if (code === 'nosession' || code === 'auth') return t('Sign in again.');
    if (code === 'device' || code === 'bad') return t('Confirm this device again.');
    return t('Something went wrong. Try again.');
  }

  function botHref(code) {
    var name = String(tg.bot || BOT).replace(/^.*[\/@]/, '');
    return 'https://t.me/' + name + (code ? '?start=' + encodeURIComponent(code) : '');
  }

  function tgCall(path, body) {
    /* account.js exports tg as { call, devTok }. Calling A.tg(...) threw a TypeError before any request,
       which left the link button and every other Telegram control dead. Accept the old function shape too
       so a future change on either side cannot silently kill the page again. */
    var off = function () { var e = new Error('nobridge'); e.code = 'off'; return Promise.reject(e); };
    if (!A || !A.tg) return off();
    var fn = typeof A.tg === 'function' ? A.tg : (typeof A.tg.call === 'function' ? function (p, b) { return A.tg.call(p, b); } : null);
    if (!fn) return off();
    try { return Promise.resolve(fn(path, body || {})); } catch (e) { return Promise.reject(e); }
  }

  function paintTg() {
    if (!live()) return;
    var body = document.getElementById('xp-body');
    if (!body) return;
    var byId = function (id) { return document.getElementById(id); };
    var note = byId('xp-tg-note');
    if (note) { note.textContent = tg.note; note.className = 'xmsg' + (tg.noteKind ? ' ' + tg.noteKind : ''); }
    var linkRow = byId('xp-tg-linkrow'), box = byId('xp-tg-codebox'), on = byId('xp-tg-on');
    var linked = !!tg.linked, waiting = !!tg.until && !linked;
    if (linkRow) linkRow.hidden = linked || waiting;
    if (box) box.hidden = !waiting;
    if (on) on.hidden = !linked;
    var codeEl = byId('xp-tg-code'); if (codeEl) codeEl.textContent = tg.code || '';
    var openBtn = byId('xp-tg-open'); if (openBtn) openBtn.setAttribute('data-href', botHref(tg.code));
    var botBtn = byId('xp-tg-bot'); if (botBtn) botBtn.setAttribute('data-href', botHref(''));
    var left = byId('xp-tg-left'); if (left) left.textContent = tgLeft();
    var otp = byId('xp-tg-otp'); if (otp) otp.checked = !!tg.otp;
    var otpS = byId('xp-tg-otp-s'); if (otpS) otpS.textContent = t(tg.otp ? 'On. Email still gets them too.' : 'Off by default. Email always gets them either way.');
    var news = byId('xp-tg-news'); if (news) news.checked = !!tg.sub;
  }

  function tgLeft() {
    var s = Math.max(0, Math.round((tg.until - Date.now()) / 1000));
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function tgTick() {
    if (!live()) { tgStop(); return; }
    var left = document.getElementById('xp-tg-left');
    if (left) left.textContent = tgLeft();
    if (!tg.until || Date.now() >= tg.until) {
      tgStop(); tg.until = 0; tg.code = '';
      tgSay(t('The code expired. Tap the button for a new one.'), 'err');
    }
  }

  function tgLoad() {
    tgCall('/tg/status', {}).then(function (st) {
      tg.linked = !!st.linked; tg.otp = !!st.otp; tg.sub = !!st.sub;
      if (st.bot) tg.bot = st.bot;
      paintTg();
    }, function (e) { tgSay(tgError(e), 'err'); });
  }

  function tgStartPoll() {
    if (tg.poll) return;
    tg.poll = setInterval(function () {
      tgCall('/tg/status', {}).then(function (st) {
        if (!st.linked) return;
        tgStop(); tg.until = 0; tg.code = ''; tg.linked = true;
        tg.otp = !!st.otp; tg.sub = !!st.sub;
        tgSay(t('✓ Linked. A confirmation email is on its way.'), 'ok');
      }, function () { /* keep waiting */ });
    }, 5000);
  }

  function tgWire(a, b) {
    if (a === 'tg-code') {
      b.disabled = true;
      tgSay('', '');
      tgCall('/tg/code', { lang: (document.documentElement.lang === 'ar' ? 'ar' : 'en') }).then(function (r) {
        b.disabled = false;
        tg.code = String(r.code || '');
        if (r.bot) tg.bot = r.bot;
        tg.until = Date.now() + (Number(r.minutes) || 10) * 60000;
        if (tg.timer) clearInterval(tg.timer);
        tg.timer = setInterval(tgTick, 1000);
        paintTg();
        tgStartPoll();
      }, function (e) { b.disabled = false; tgSay(tgError(e), 'err'); });
      return true;
    }
    if (a === 'tg-copy') {
      var ok = copy(tg.code || '');
      var label = b.textContent;
      b.textContent = ok ? t('Copied') : label;
      setTimeout(function () { b.textContent = label; }, 1400);
      return true;
    }
    if (a === 'tg-open' || a === 'tg-bot') { ext(b.getAttribute('data-href') || botHref('')); return true; }
    if (a === 'tg-otp' || a === 'tg-news') {
      var on = !!b.checked, was = a === 'tg-otp' ? tg.otp : tg.sub;
      b.disabled = true;
      var p = a === 'tg-otp' ? tgCall('/tg/prefs', { otp: on }) : tgCall('/tg/news', { sub: on, lang: (document.documentElement.lang === 'ar' ? 'ar' : 'en') });
      p.then(function (r) {
        b.disabled = false;
        if (a === 'tg-otp') tg.otp = r && typeof r.otp === 'boolean' ? !!r.otp : on; else tg.sub = on;
        tgSay(t('Saved.'), 'ok');
      }, function (e) { b.disabled = false; b.checked = was; tgSay(tgError(e), 'err'); });
      return true;
    }
    if (a === 'tg-unlink') {
      if (!window.confirm(t('Unlink the bot? We will email you a confirmation.'))) return true;
      b.disabled = true;
      tgCall('/tg/unlink', {}).then(function () {
        b.disabled = false;
        tgStop(); tg.until = 0; tg.code = ''; tg.linked = false; tg.otp = false;
        tgSay(t('Unlinked. We emailed you a confirmation.'), 'ok');
      }, function (e) { b.disabled = false; tgSay(tgError(e), 'err'); });
      return true;
    }
    return false;
  }

  function tgHTML() {
    return '<h3 class="xsec">' + esc(t('Telegram bot')) + '</h3>' +
      '<p class="xnote">' + esc(t('Get the same account notices as by email, and reach support and the community from Telegram with buttons, no commands.')) + '</p>' +
      '<div id="xp-tg-note" class="xmsg" role="status"></div>' +
      '<div class="xrow" id="xp-tg-linkrow"><button class="btn" type="button" data-xp="tg-code">' + esc(t('Link my Telegram')) + '</button></div>' +
      '<div class="xp-code" id="xp-tg-codebox" hidden>' +
      '<div class="xp-codewrap"><code id="xp-tg-code" dir="ltr"></code>' +
      '<button class="btn ghost sm" type="button" data-xp="tg-copy">' + esc(t('Copy code')) + '</button></div>' +
      '<p class="xnote">' + esc(t('Or send this code to the bot with /link')) + '</p>' +
      '<p class="xnote xwait">' + esc(t('Waiting for the link... code valid for ')) + '<b id="xp-tg-left" dir="ltr">10:00</b></p>' +
      '<div class="xrow"><button class="btn" type="button" id="xp-tg-open" data-xp="tg-open" data-href="' + esc(botHref('')) + '">' + esc(t('Open the bot and finish linking')) + '</button></div></div>' +
      '<div id="xp-tg-on" hidden>' +
      '<p class="xok">' + esc(t('✓ The bot is linked to your account. We emailed you a confirmation.')) + '</p>' +
      '<div class="xrow"><button class="btn ghost" type="button" id="xp-tg-bot" data-xp="tg-bot" data-href="' + esc(botHref('')) + '">' + esc(t('Open the bot')) + '</button>' +
      '<button class="btn ghost" type="button" data-xp="tg-unlink">' + esc(t('Unlink')) + '</button></div></div>' +
      '<label class="xcheck"><input type="checkbox" id="xp-tg-otp" data-xp="tg-otp"><span><b>' + esc(t('Verification codes in the bot')) + '</b><i id="xp-tg-otp-s">' + esc(t('Off by default. Email always gets them either way.')) + '</i></span></label>' +
      '<label class="xcheck"><input type="checkbox" id="xp-tg-news" data-xp="tg-news"><span><b>' + esc(t('TabShark news')) + '</b><i>' + esc(t('New releases and features, by email and in the bot.')) + '</i></span></label>';
  }

  /* The plan, in plain words, with the day it runs to - the question the account page is opened
     for. It reads the same plan state the gate reads, so the two can never disagree. */
  function planDay(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try { return d.toLocaleDateString(document.documentElement.lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return String(iso).slice(0, 10); }
  }
  function num(n) { try { return Number(n || 0).toLocaleString(document.documentElement.lang === 'ar' ? 'ar-EG' : 'en-GB'); } catch (e) { return String(n || 0); } }
  /* One fragment, one text node. The Arabic layer swaps a text node only when the whole node is a
     known phrase, so a label glued to a number ("200 captures a day") would stay English. Each piece
     gets its own span and the numbers stay in Latin order. */
  function seg(txt, ltr) { return '<span' + (ltr ? ' dir="ltr"' : '') + '>' + esc(txt) + '</span>'; }
  function size(n) {
    var b = Number(n) || 0;
    if (b >= 1073741824) return (b / 1073741824).toFixed(1) + ' GB';
    if (b >= 1048576) return (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return b + ' B';
  }
  function planCells(j, failed) {
    var P = window.TabSharkPlan, ps = P && P.state ? P.state : null;
    var name = (j && j.plan_name) || (ps && ps.known ? ps.name : '');
    if (P && P.display && document.documentElement.lang === 'ar') name = P.display();
    var untilIso = (j && j.paid_until) || (ps && ps.paidUntil) || '';
    var label = '<dt>' + esc(t('Plan')) + '</dt>';
    if (!name) return label + '<dd>' + esc(t(failed ? 'Your plan could not be checked. The app tries again next time you open this page.' : 'Checking your plan…')) + '</dd>';
    var until = planDay(untilIso);
    /* The first paint has no entitlement answer in hand, and a later re-render can arrive after the
       refresh filled the row. Both must show the same thing, so the plan state is the fallback: it
       carries the same capabilities and blocks the refresh just read. */
    var caps = (j && j.capabilities) ? j.capabilities : (ps && ps.caps ? ps.caps : null);
    var extra = '';
    if (caps) {
      var blocks = (j && j.blocks) ? j.blocks.length : (ps && ps.blocks ? ps.blocks.length : 0), total = (j && j.blocks_total) || 10;
      extra = '<dt>' + esc(t('What the plan opens')) + '</dt><dd>'
        + seg(String(blocks) + '/' + String(total), true) + ' ' + seg(t('blocks'))
        + ' · ' + seg(String(caps.ai_per_day || 0), true) + ' ' + seg(t('AI notes a day'))
        + ' · ' + seg(t('compare')) + ' ' + seg(caps.compare ? '✓' : '—', true)
        + ' · ' + seg(t('lab')) + ' ' + seg(caps.lab ? '✓' : '—', true)
        + '</dd>';
      /* The ceilings the plan actually enforces, from the same entitlement answer: a paid person
         should be able to see what they bought without opening the website. */
      var ceil = [];
      if (caps.captures_per_day) ceil.push(seg(String(caps.captures_per_day), true) + ' ' + seg(t('captures a day')));
      if (caps.mb_per_capture) ceil.push(seg(String(caps.mb_per_capture), true) + ' MB ' + seg(t('per capture')));
      if (caps.devices) ceil.push(seg(String(caps.devices), true) + ' ' + seg(t('devices')));
      if (caps.keys) ceil.push(seg(String(caps.keys), true) + ' ' + seg(t('keys')));
      if (ceil.length) extra += '<dt>' + esc(t('Your ceilings')) + '</dt><dd>' + ceil.join(' · ') + '</dd>';
    }
    return label + '<dd><b>' + esc(name) + '</b>' + (until ? ' · ' + seg(t('until')) + ' <span dir="ltr">' + esc(until) + '</span>' : '') + '</dd>' + extra;
  }
  /* The same numbers the website's dashboard shows, from the same endpoint the gate reads: keys used,
     requests in the last day and month, and how much was analysed. Nothing is counted here. */
  function usageCells(j) {
    if (!j || !j.usage) return '';
    var u = j.usage;
    var rows = '<dt>' + esc(t('Keys used')) + '</dt><dd dir="ltr">' + esc(String(j.keys_used || 0)) + ' / ' + esc(String(j.keys_allowed || 0)) + '</dd>' +
      '<dt>' + esc(t('Requests, last 24 hours')) + '</dt><dd dir="ltr">' + esc(num(u.requests_24h)) + '</dd>' +
      '<dt>' + esc(t('Requests, last 30 days')) + '</dt><dd dir="ltr">' + esc(num(u.requests_30d)) + '</dd>' +
      '<dt>' + esc(t('Data analysed')) + '</dt><dd dir="ltr">' + esc(size(u.bytes_total)) + '</dd>';
    return '<h3 class="xpage-h3" style="margin:18px 0 6px">' + esc(t('Your usage')) + '</h3><dl class="xpage-kv" id="xp-usage">' + rows + '</dl>';
  }
  /* ---- the account as the site sees it: today's captures, the invite, and doors to what the plan opens ---- */
  function L(en, ar) { return document.documentElement.lang === 'ar' ? ar : en; }
  var home = null, homeFor = '';
  function homeHTML(h) {
    if (!h || !h.ok) return '';
    var c = h.captures || {}, v = h.invite, o = h.opens || {};
    var links = [[SITE + 'profile', L('Your profile on the site', 'ملفك الشخصي على الموقع')]];
    if (o.library) links.push([SITE + 'library', L('TabShark library', 'مكتبة تابشارك')]);
    if (o.training) links.push(['training', L('Training library', 'المكتبة العلمية')]);
    if (o.teacher) links.push(['https://api-v1.tabshark.cv/teacher-tools', L('Teacher tools', 'أدوات المعلم')]);
    if (o.company) links.push(['https://api-v1.tabshark.cv/company-tools', L('Company tools', 'أدوات الشركات')]);
    if (o.api) links.push(['https://apis.tabshark.cv/account', L('API dashboard', 'لوحة الواجهة API')]);
    links.push([SITE + 'verify/report', L('Check a report', 'تحقق من تقرير')]);
    return '<div class="xhome"><div><small>' + esc(L('Captures left today', 'باقي النهارده')) + '</small><b dir="ltr">' + esc(num(c.left)) + ' / ' + esc(num(c.limit)) + '</b></div>'
      + '<div><small>' + esc(L('Largest file', 'أكبر ملف')) + '</small><b dir="ltr">' + esc(String(c.mb || 0)) + ' MB</b></div>'
      + (h.until ? '<div><small>' + esc(h.renews ? L('Renews on', 'بتتجدد يوم') : L('Ends on', 'بتنتهي يوم')) + '</small><b>' + esc(planDay(h.until)) + '</b></div>' : '') + '</div>'
      + (v && v.url ? '<div class="xinv"><div><b>' + esc(L('Invite three people', 'ادعي تلات أشخاص')) + '</b>'
        + esc(L('Each one gets your plan for 7 days, free, once.', 'كل واحد بياخد نفس باقتك 7 أيام ببلاش، مرة واحدة.')) + ' ' + esc(L('Places left:', 'الأماكن الفاضية:')) + ' <span dir="ltr">' + esc(String(v.left)) + ' / 3</span>'
        + '<code dir="ltr">' + esc(v.url) + '</code></div><div style="flex:0 0 auto;display:flex;gap:8px;flex-wrap:wrap">'
        + '<button class="btn" type="button" data-xp-copy="' + esc(v.url) + '">' + esc(L('Copy the link', 'انسخ اللينك')) + '</button>'
        + '<button class="btn ghost" type="button" data-xp-url="' + SITE + 'profile#pf-invite">' + esc(L('Invite card', 'بطاقة الدعوة')) + '</button></div></div>' : '')
      + '<div class="xlinks">' + links.map(function (x) { return '<button class="btn ghost sm" type="button" data-xp-url="' + esc(x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
  }
  function loadHome() {
    var A = window.TabSharkAccount, who = state().email;
    if (!A || !A.appHome) return;
    if (homeFor !== who) home = null;
    A.appHome().then(function (h) {
      if (!h || !h.ok || state().email !== who) return;
      home = h; homeFor = who;
      if (window.TabSharkGate && h.captures) window.TabSharkGate.saw(h.captures.left);
      var el = document.getElementById('xp-home'); if (el) el.innerHTML = homeHTML(h);
    }, function () { /* the page works without it */ });
  }
  function refreshPlanRow() {
    try {
      var A = window.TabSharkAccount;
      if (!A || typeof A.entitlements !== 'function') return;
      A.entitlements().then(function (j) {
        var el = document.getElementById('xp-plan');
        if (el) el.innerHTML = planCells(j, !j);
        var u = document.getElementById('xp-usage-wrap');
        if (u && j && j.usage) u.innerHTML = usageCells(j);
      }, function () { var el = document.getElementById('xp-plan'); if (el) el.innerHTML = planCells(null, true); });
    } catch (e) { /* none */ }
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
      '<dl class="xpage-kv" id="xp-plan">' + planCells() + '</dl>' +
      '<div id="xp-home">' + (homeFor === st.email ? homeHTML(home) : '') + '</div>' +
      '<div id="xp-usage-wrap"></div>' +
      '<dl class="xpage-kv"><dt>' + esc(t('This device')) + '</dt><dd dir="ltr">' + esc(st.device || '-') + '</dd></dl>' +
      '<div class="xrow">' +
      (window.TabSharkAppLink ? '<button class="btn" type="button" data-xp="link">' + esc(L('My phone and devices', 'موبايلي وأجهزتي')) + '</button><button class="btn" type="button" data-xp="speed">' + esc(L('Internet speed', 'سرعة النت')) + '</button><button class="btn" type="button" data-xp="review">' + esc(L('Review cards', 'بطاقات المراجعة')) + '</button>' : '') +
      toolButtons() +
      (window.TabSharkPlansPage ? '<button class="btn ghost" type="button" data-xp="plans">' + esc(t('Compare the plans')) + '</button>' : '') +
      (st.verified === false ? '<button class="btn" type="button" data-xp="verify">' + esc(t('Send verification email')) + '</button>' : '') +
      '<button class="btn ghost" type="button" data-xp="settings">' + esc(t('Sync and account settings')) + '</button>' +
      '<button class="btn ghost" type="button" data-xp="signout">' + esc(t('Sign out')) + '</button></div>' +
      '<p class="xnote"><button class="mini" type="button" data-xp="devices">' + esc(t('Manage devices on the website')) + '</button></p>' +
      tgHTML();
  }

  /* The tools a plan opens, offered where the plan is shown: Pro's compare and the student pass's
     lab are one click from the account page instead of buried in the toolbox list. */
  function toolButtons() {
    var P = window.TabSharkPlan, st = P && P.state ? P.state : null;
    var caps = st && st.caps ? st.caps : null;
    if (!caps) return '';
    var out = '';
    if (P.can && P.can('rules')) out += '<button class="btn ghost" type="button" data-xp-tool="watchrules">' + esc(t('Watch rules')) + '</button>';
    if (P.can && P.can('quiz')) out += '<button class="btn ghost" type="button" data-xp-tool="labquiz">' + esc(t('Packet quiz')) + '</button>';
    if (caps.compare) out += '<button class="btn ghost" type="button" data-xp-tool="comparecaps">' + esc(t('Compare two captures')) + '</button>';
    if (caps.lab) out += '<button class="btn ghost" type="button" data-xp-tool="guidedwalk">' + esc(t('Read a capture step by step')) + '</button>';
    return out;
  }

  function supportHTML() {
    var st = state();
    return '<h2 id="xp-title">' + esc(t('Write to us')) + '</h2>' +
      '<p class="xnote">' + esc(t('Tell us what went wrong and what you were doing. We answer by email, usually within a day.')) + '</p>' +
      (st.signed ? '<p class="xnote">' + esc(t('Your account email is attached so we can find your account:')) + ' <b dir="ltr">' + esc(st.email || '') + '</b></p>' : '') +
      '<div class="xform"><label>' + esc(t('Your message')) + '<textarea id="xp-msg" rows="6" maxlength="3000" placeholder="' + esc(t('For example: the filter box does not clear after I press Escape.')) + '"></textarea></label>' +
      '<div class="xrow"><button class="btn" type="button" data-xp="sendmsg">' + esc(t('Send')) + '</button><span class="xnote" id="xp-count" dir="ltr"></span></div>' +
      '<div class="xmsg" id="xp-msgout" role="status"></div></div>';
  }
  /* one send at a time: the button is disabled while the message is in flight, so a double click cannot
     post twice. On failure the text stays exactly where the person left it. */
  function sendSupport(btn) {
    var box = document.getElementById('xp-msg'), out = document.getElementById('xp-msgout');
    if (!box || !out || !A || !A.sendSupport) return;
    var text = box.value;
    btn.disabled = true;
    out.className = 'xmsg'; out.textContent = t('Sending...');
    Promise.resolve(A.sendSupport(text)).then(function (r) {
      box.value = '';
      var c = document.getElementById('xp-count'); if (c) c.textContent = '';
      out.className = 'xmsg ok';
      out.textContent = t('Sent. We answer by email at {email}, and a copy of your message is on its way there too.').replace('{email}', (r && r.email) || '');
      btn.disabled = false;
    }, function (e) {
      out.className = 'xmsg err';
      out.textContent = t((e && e.message) || 'Could not send your message. Try again in a moment.');
      btn.disabled = false;
    });
  }
  function featuresHTML() {
    var n = (window.TabSharkToolbox && window.TabSharkToolbox.tools) ? window.TabSharkToolbox.tools.length : 0;
    var cards = [
      ['Private by design', 'Your captures are read on your device and never uploaded.'],
      ['One free account, app and web', 'The Windows app and the web analyzer use the same free account.'],
      ['Arabic and English', 'A full interface in both languages, including right-to-left.'],
      ['Safe sign-in on every device', 'A new device must confirm a short code sent to your email.'],
      ['Works offline', 'Reading and analysing a capture needs no connection. Your plan is checked online once a day.'],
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
    if (cur.kind === 'link') { if (body.firstChild) return; body.innerHTML = '<h2 id="xp-title">' + esc(L('My phone and devices', 'موبايلي وأجهزتي')) + '</h2><p class="xnote">' + esc(L('Notes, photos and files between your phone and this computer. They are sealed here and only your devices open them. A capture leaves this computer only when you send it.', 'ملاحظات وصور وملفات بين موبايلك والكمبيوتر ده. بتتقفل هنا وأجهزتك بس اللي بتفتحها. وملف الالتقاط مبيخرجش من الكمبيوتر إلا لو انت بعته.')) + '</p><div id="xp-link"></div>'; window.TabSharkAppLink.panel(document.getElementById('xp-link')); return; }
    if (cur.kind === 'review') { if (body.firstChild) return; body.innerHTML = '<h2 id="xp-title">' + esc(L('Review cards', 'بطاقات المراجعة')) + '</h2><div id="xp-review"></div>'; window.TabSharkAppLink.review(document.getElementById('xp-review')); return; }
    if (cur.kind === 'speed') { if (body.firstChild) return; body.innerHTML = '<h2 id="xp-title">' + esc(L('How fast is this line?', 'خطك سريع قد إيه؟')) + '</h2><p class="xnote">' + esc(L('Measured from this computer, beside the last result of your phone. Your account keeps only the last speed of each device.', 'بتتقاس من الكمبيوتر ده، وجنبها آخر نتيجة لموبايلك. حسابك بيحفظ آخر سرعة لكل جهاز بس.')) + '</p><div id="xp-speed"></div>'; window.TabSharkAppLink.speed(document.getElementById('xp-speed')); return; }
    body.innerHTML = cur.kind === 'features' ? featuresHTML() : cur.kind === 'support' ? supportHTML() : cur.kind === 'plans' ? window.TabSharkPlansPage.html() : accountHTML();
    if (cur.kind === 'account' && state().signed) paintTg();
  }

  function close() {
    var el = document.getElementById('xpage');
    if (el) el.remove();
    document.removeEventListener('keydown', onKey, true);
    cur = null;
    tgStop();
    var back = opener;
    opener = null;
    if (back && back.focus) { try { back.focus(); } catch (e) { /* the button may be gone */ } }
  }

  /* Keyboard use: Escape closes the page, Tab stays inside it, and focus returns to the button that opened it. */
  function focusables(el) {
    var list = el.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    var out = [];
    for (var i = 0; i < list.length; i++) { var n = list[i]; if (!n.disabled && n.getAttribute('aria-hidden') !== 'true') out.push(n); }
    return out;
  }
  function onKey(e) {
    var el = document.getElementById('xpage');
    if (!el || !cur) return;
    if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    var f = focusables(el);
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1], active = document.activeElement;
    if (e.shiftKey && (active === first || active === el)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  }

  var opener = null;
  function open(kind) {
    close();
    opener = document.activeElement || null;
    var el = document.createElement('div');
    el.id = 'xpage';
    el.className = 'xpage';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('tabindex', '-1');
    el.innerHTML = '<div class="xpage-card"><button class="xpage-x" type="button" data-xp="close" aria-label="' + esc(t('Close')) + '">&#10005;</button><div id="xp-body"></div></div>';
    cur = { kind: kind === 'features' ? 'features' : kind === 'support' ? 'support' : kind === 'plans' && window.TabSharkPlansPage ? 'plans' : (kind === 'link' || kind === 'speed' || kind === 'review') && window.TabSharkAppLink ? kind : 'account' };
    el.setAttribute('data-kind', cur.kind);
    document.body.appendChild(el);
    /* The handlers go on before anything is drawn: a throw inside render(), askVerified() or tgLoad()
       used to leave the page on screen with no click handler at all, so every button looked dead. */
    el.addEventListener('click', function (e) {
      var go = e.target.closest ? e.target.closest('[data-xp-url],[data-xp-copy]') : null;
      if (go) {
        if (go.getAttribute('data-xp-url') === 'training') return window.TabSharkTraining && window.TabSharkTraining.open();
        if (go.hasAttribute('data-xp-url')) return ext(go.getAttribute('data-xp-url'));
        if (copy(go.getAttribute('data-xp-copy'))) { go.textContent = L('Copied', 'اتنسخ'); setTimeout(function () { go.textContent = L('Copy the link', 'انسخ اللينك'); }, 1600); }
        return;
      }
      var b = e.target.closest ? e.target.closest('[data-xp],[data-xp-tool]') : null;
      if (e.target === el) { close(); return; }
      if (!b) return;
      var a = b.getAttribute('data-xp');
      if (!a && b.hasAttribute('data-xp-tool')) { close(); try { if (window.TabSharkToolbox && window.TabSharkToolbox.open) window.TabSharkToolbox.open(b.getAttribute('data-xp-tool')); } catch (x) { /* none */ } return; }
      if (a === 'close') { close(); return; }
      /* a tool button on the account page: close the page, then open the tool in the toolbox */
      if (b.hasAttribute && b.hasAttribute('data-xp-tool')) {
        var toolId = b.getAttribute('data-xp-tool');
        close();
        try { if (window.TabSharkToolbox && window.TabSharkToolbox.open) window.TabSharkToolbox.open(toolId); } catch (x) { /* none */ }
        return;
      }
      if (a === 'features' || a === 'account' || a === 'plans' || a === 'link' || a === 'speed' || a === 'review') { open(a); return; }
      if (a === 'signin') { close(); try { A.show(); } catch (x) { /* none */ } return; }
      /* Signing out from this page must land on the sign-in screen, exactly like the account panel:
         closing the page and clearing the session alone left the app open with nobody signed in. */
      if (a === 'signout') {
        close();
        try { A.signOut(true); } catch (x) { /* none */ }
        try { if (A.required && A.required() && A.gate) Promise.resolve(A.gate()).catch(function () { /* the startup path shows it */ }); } catch (x) { /* none */ }
        return;
      }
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
      if (a === 'support') { open('support'); return; }
      if (a === 'sendmsg') { sendSupport(b); return; }
      if (tgWire(a, b)) return;
    });
    el.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'xp-msg') { var c = document.getElementById('xp-count'); if (c) c.textContent = String(e.target.value.length) + ' / 3000'; }
    });
    el.addEventListener('change', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-xp]') : null;
      if (b) tgWire(b.getAttribute('data-xp'), b);
    });
    try { render(); } catch (e) { /* the page still closes */ }
    if (cur.kind === 'account' && state().signed) { try { askVerified(); } catch (e) { /* none */ } try { tgLoad(); } catch (e) { /* none */ } refreshPlanRow(); loadHome(); }
    /* A click can be swallowed before it reaches this page (another layer on top, a drag region).
       The close button also listens on pointerdown so the page always has a way out. */
    el.addEventListener('pointerdown', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-xp="close"]') : null;
      if (b) { e.preventDefault(); close(); }
    }, true);
    var title = el.querySelector('#xp-title');
    if (title) { if (!title.id) title.id = 'xp-title'; el.setAttribute('aria-labelledby', title.id); }
    document.addEventListener('keydown', onKey, true);
    if (el.focus) el.focus();
    return el;
  }

  window.TabSharkPages = { open: open, openLink: function () { return open(state().signed ? 'link' : 'account'); }, close: close, accountHTML: accountHTML, featuresHTML: featuresHTML, state: state, render: render };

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
