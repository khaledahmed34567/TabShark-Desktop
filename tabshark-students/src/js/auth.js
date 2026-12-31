/* Getting in: an account, the emailed code, then the student form. Nothing of the app is drawn until the server
   says this account is a student's; no answer means the door stays shut and says why. */
(function () {
  'use strict';
  var S = window.S, A = S.A, L = S.L, D = document, timer = 0, mode = 'welcome', mail = '', told = '';
  S.err = function (e) { return A.words((e && e.message) || 'Something went wrong. Try again.'); };
  var STEP = [['Account', 'الحساب'], ['Email code', 'كود الإيميل'], ['Student form', 'نموذج الطلاب'], ['Review', 'المراجعة']];
  function screen(step, title, sub, html) {
    clearTimeout(timer); D.body.dataset.page = 'gate'; S.at = ''; S.$('#nav').hidden = true; S.$('#find').hidden = true; S.$('#lab').hidden = true;
    var v = S.$('#view'); v.hidden = false; v.className = 'gate';
    var old = S.$('.g-art', v);
    v.innerHTML = '<section class="g-art" aria-hidden="true"><div class="p-top"><span class="track">STUDENTS</span><span class="p-date" dir="ltr">' + new Date().getFullYear() + '<br>TABSHARK.CV</span></div>' +
      '<div class="g-big"><small>' + L('Captures for', 'ملفات') + '</small><b>' + L('training', 'تدريبية') + '</b><canvas class="word" data-word="PCAP"></canvas></div>' +
      '<div class="g-cards"><div class="tilt a"><h3>' + L('Twenty files', '20 ملف') + '</h3><p>' + L('from the first ping to a full investigation', 'من أول بينج لحد تحقيق كامل') + '</p></div>' + S.arrow + '<div class="tilt b"><h3>' + L('An analyzer', 'محلل كامل') + '</h3><p>' + L('that opens your own captures too', 'بيفتح ملفاتك إنت كمان') + '</p></div></div>' + S.chips(['SYN', 'ACK', 'DNS', 'TLS', 'DONE'], step || 0) + '</section>' +
      '<section class="g-form"><button class="btn sm g-lang" type="button" data-lang>' + (S.ar ? 'English' : 'العربية') + '</button>' +
      (step == null ? '' : '<ol class="steps">' + STEP.map(function (s, i) { return '<li class="' + (i < step ? 'done' : i === step ? 'now' : '') + '"' + (i === step ? ' aria-current="step"' : '') + '><i>' + (i + 1) + '</i>' + S.T(s) + '</li>'; }).join('') + '</ol>') +
      '<h1 data-in>' + title + '</h1>' + (sub ? '<p class="lead" data-in>' + sub + '</p>' : '') + '<div class="g-in" data-in>' + html + '</div></section>';
    if (!old) S.words(v);
    else { var c = S.$('canvas.word', v); c.dataset.now = 1; S.word(c); }
    S.enter(v); S.$('[data-lang]', v).onclick = function () { S.language(S.ar ? 'en' : 'ar'); };
    var f = S.$('[autofocus]', v); if (f) f.focus();
    return v;
  }
  S.language = function (l) { try { localStorage.setItem('tabshark.lang', l); localStorage.setItem('ts.lang', l); if (S.at) sessionStorage.setItem('stu.at', S.at); else sessionStorage.setItem('stu.mode', mode); } catch (e) { } window.tabshark.setLanguage(l); location.reload(); };
  var field = function (id, label, type, x) { return '<label class="f"><span>' + label + '</span><input id="' + id + '" name="' + id + '" type="' + type + '" ' + (x || '') + '></label>'; };
  var pass = function (id, label, x) { return '<label class="f"><span>' + label + '</span><span class="pw"><input id="' + id + '" type="password" dir="ltr" ' + x + '><button type="button" data-eye="' + id + '">' + L('Show', 'أظهر') + '</button></span></label>'; };
  var codeBox = '<label class="f"><span>' + L('The 6-digit code', 'الكود المكوّن من 6 أرقام') + '</span><input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" autofocus></label>';
  /* a form that shows its own errors and cannot be sent twice at once */
  function form(v, fn) {
    var f = S.$('form', v), m = S.$('.msg', f), b = S.$('[type=submit]', f);
    S.$$('[data-eye]', f).forEach(function (x) { x.onclick = function () { var i = S.$('#' + x.dataset.eye, f), on = i.type === 'password'; i.type = on ? 'text' : 'password'; x.textContent = on ? L('Hide', 'اخفي') : L('Show', 'أظهر'); i.focus(); }; });
    var c = S.$('.code', f); if (c) c.addEventListener('input', function () { c.value = c.value.replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/\D/g, ''); if (c.value.length === 6 && !b.disabled && !S.$('input:not(.code)', f)) f.requestSubmit(); });
    f.onsubmit = async function (e) {
      e.preventDefault(); if (b.disabled) return; m.textContent = ''; b.disabled = true; f.classList.add('busy');
      try { await fn(f); } catch (x) { if (f.isConnected) { m.textContent = S.err(x); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); } }
      if (f.isConnected) { b.disabled = false; f.classList.remove('busy'); }
    };
    return f;
  }
  S.form = form; S.field = field; S.passField = pass; S.codeBox = codeBox;
  var MSG = '<p class="msg" role="alert"></p>';
  function again(b, fn) { /* one more code, at most once a minute */
    if (!b) return; var n = 60, name = b.textContent; b.disabled = true;
    (function tick() { if (!b.isConnected) return; if (n-- <= 0) { b.disabled = false; b.textContent = name; return; } b.textContent = name + ' (' + n + ')'; setTimeout(tick, 1000); })();
    b.onclick = async function () { b.disabled = true; try { await fn(); S.toast(L('A new code is on its way', 'الكود الجديد في الطريق')); again(b, fn); } catch (e) { S.toast(S.err(e), 1); b.disabled = false; } };
  }

  /* GitHub, the way the site and TabShark Desktop do it: the app shows a short code, it is typed on GitHub in the
     person's own browser, and the app asks the server until it is done. No GitHub password passes through here. */
  var MARK = '<svg viewBox="0 0 16 16" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
  var GIT = '<div class="or"><span>' + L('or', 'أو') + '</span></div><button class="btn big gh" type="button" data-gh>' + MARK + '<span>' + L('Continue with GitHub', 'المتابعة باستخدام GitHub') + '</span></button>' + (window.TabSharkAppLink ? '<button class="btn big gh lkd-b" type="button" data-ph>' + window.TabSharkAppLink.icon + '<span>' + window.TabSharkAppLink.label() + '</span></button>' : '');
  function wireGit(v) {
    var b = S.$('[data-gh]', v), m = S.$('.msg', v);
    var ph = S.$('[data-ph]', v); if (ph) ph.onclick = phone;
    b.onclick = async function () {
      if (b.disabled) return; b.disabled = true; m.textContent = '';
      try { var st = await A.github.start(); if (b.isConnected) github(st); } catch (e) { m.textContent = S.err(e); } finally { b.disabled = false; }
    };
  }
  /* the phone app is signed in already: it reads a code from this screen and lets the computer in */
  function phone() {
    var back = mode === 'up' ? signUp : signIn, v = screen(null, L('In with your phone', 'ادخل بموبايلك'), L('The TabShark app on your phone lets this computer in, with your fingerprint. No password here.', 'تطبيق تابشارك على موبايلك بيدخّل الكمبيوتر ده ببصمتك. من غير كلمة سر هنا.'), '<div data-door></div>');
    window.TabSharkAppLink.door(S.$('[data-door]', v), function () { told = ''; window.tabshark.attention(); start(); }, back);
  }
  function github(st) {
    var back = mode === 'up' ? signUp : signIn, open = function () { window.tabshark.openExternal(st.verification_uri); }, end = Date.now() + (Number(st.expires_in) || 900) * 1000, gap = Math.max(5, Number(st.interval) || 5);
    var v = screen(null, L('One code, on GitHub', 'كود واحد على GitHub'), L('Your browser opened GitHub. Type this code there and approve. This page moves on by itself.', 'المتصفح فتح GitHub. الكود ده بيتكتب هناك، وبعده الموافقة. الصفحة دي هتكمّل لوحدها.'),
      '<div class="ghcode" dir="ltr"><b>' + S.esc(st.user_code) + '</b><button class="btn sm" type="button" data-copy>' + L('Copy', 'نسخ') + '</button></div><p class="fine" role="status" data-say>' + L('Waiting for GitHub', 'في انتظار GitHub') + '</p><p class="msg" role="alert"></p><button class="btn blue big" type="button" data-open autofocus>' + L('Open GitHub', 'فتح GitHub') + '</button><p class="fine"><button class="link" type="button" data-b>' + L('Back', 'رجوع') + '</button></p>');
    var here = S.$('[data-say]', v), stop = function (text) { here.textContent = ''; S.$('.msg', v).textContent = text; var o = S.$('[data-open]', v); o.textContent = L('Start again', 'من الأول'); o.onclick = async function () { o.disabled = true; try { github(await A.github.start()); } catch (e) { S.$('.msg', v).textContent = S.err(e); o.disabled = false; } }; };
    S.$('[data-copy]', v).onclick = function (e) { S.copy(st.user_code, e.currentTarget); }; S.$('[data-open]', v).onclick = open; S.$('[data-b]', v).onclick = back; open();
    (function ask() {
      timer = setTimeout(async function () {
        var r; try { r = await A.github.poll(st.poll, A.deviceId()); } catch (e) { r = { status: 'pending' }; } /* no internet for a moment: ask again */
        if (r.done) { told = ''; window.tabshark.attention(); return start(); }
        if (!here.isConnected) return;
        if (r.status === 'denied') return stop(L('GitHub says this was cancelled.', 'GitHub بيقول إن الطلب اتلغى.'));
        if (r.status === 'expired' || Date.now() > end) return stop(L('The code has expired.', 'الكود انتهت مدته.'));
        if (r.status === 'slow_down') gap += 5; ask();
      }, gap * 1000);
    })();
  }

  function welcome() {
    mode = 'welcome';
    var v = screen(null, L('Networks, the way they really look', 'الشبكات زي ما هي فعلًا'), L('An analyzer, training files, a library and daily practice. Made for students, free with the student plan.', 'محلل، وملفات تدريب، ومكتبة، وتدريب كل يوم. معمول للطلاب، ومجاني مع باقة الطلاب.'),
      '<div class="stack"><button class="btn blue big" type="button" data-up autofocus>' + L('Create a student account', 'أنشئ حساب طالب') + '</button><button class="btn big" type="button" data-in2>' + L('I have an account', 'عندي حساب') + '</button></div><p class="fine">' + L('You need a university email or a student card. The team reviews every form.', 'هتحتاج إيميل جامعي أو كارنيه طالب. وفريقنا بيراجع كل نموذج.') + '</p>');
    S.$('[data-up]', v).onclick = signUp; S.$('[data-in2]', v).onclick = signIn;
  }
  function signUp() {
    mode = 'up';
    var v = screen(0, L('Create your account', 'أنشئ حسابك'), L('First the account, then the student form.', 'الحساب الأول، وبعده نموذج الطلاب.'),
      '<form novalidate>' + field('name', L('Your name, as on your student card', 'اسمك زي ما هو في الكارنيه'), 'text', 'autocomplete="name" maxlength="80" autofocus') + field('email', L('Email', 'الإيميل'), 'email', 'autocomplete="email" dir="ltr" value="' + S.esc(mail) + '"') + pass('pw', L('Password, 8 characters or more', 'كلمة السر، 8 حروف أو أكتر'), 'autocomplete="new-password"') +
      '<div class="meter" aria-hidden="true"><i></i></div>' + MSG + '<button class="btn blue big" type="submit">' + L('Create the account', 'أنشئ الحساب') + '</button></form>' + GIT + '<p class="fine"><button class="link" type="button" data-in2>' + L('I already have an account', 'عندي حساب خلاص') + '</button> · <button class="link" type="button" data-u="https://tabshark.cv/terms">' + L('Terms', 'الشروط') + '</button> · <button class="link" type="button" data-u="https://tabshark.cv/privacy">' + L('Privacy', 'الخصوصية') + '</button></p>');
    wireGit(v); var p = S.$('#pw', v), bar = S.$('.meter i', v);
    p.oninput = function () { var x = p.value, n = (x.length >= 8) + (x.length >= 12) + (/\d/.test(x) && /\D/.test(x)) + /[^\w\s]|[A-Z].*[a-z]|[a-z].*[A-Z]/.test(x); bar.style.width = x ? 10 + n * 22.5 + '%' : 0; };
    S.$('[data-in2]', v).onclick = signIn;
    form(v, async function (f) { mail = S.$('#email', f).value; await A.signUpFull(mail, p.value, { name: S.$('#name', f).value, phone: '', consent: false }); told = 'verify'; await start(); });
  }
  function signIn() {
    mode = 'in';
    var v = screen(null, L('Welcome back', 'أهلًا بيك تاني'), L('The same account you use on tabshark.cv.', 'نفس حسابك على tabshark.cv.'),
      '<form novalidate>' + field('email', L('Email', 'الإيميل'), 'email', 'autocomplete="email" dir="ltr" autofocus value="' + S.esc(mail) + '"') + pass('pw', L('Password', 'كلمة السر'), 'autocomplete="current-password"') + MSG + '<button class="btn blue big" type="submit">' + L('Sign in', 'سجّل الدخول') + '</button></form>' + GIT + '<p class="fine"><button class="link" type="button" data-f>' + L('I forgot my password', 'نسيت كلمة السر') + '</button> · <button class="link" type="button" data-up>' + L('Create an account', 'أنشئ حساب') + '</button></p>');
    S.$('[data-up]', v).onclick = signUp; S.$('[data-f]', v).onclick = forgot; wireGit(v);
    form(v, async function (f) { mail = S.$('#email', f).value; await A.signIn(mail, S.$('#pw', f).value); await start(); });
  }
  function forgot() {
    mode = 'in';
    var v = screen(null, L('A new password', 'كلمة سر جديدة'), L('We email you a code.', 'هنبعت لك كود على الإيميل.'), '<form novalidate>' + field('email', L('Email', 'الإيميل'), 'email', 'dir="ltr" autofocus value="' + S.esc(mail) + '"') + MSG + '<button class="btn blue big" type="submit">' + L('Send the code', 'ابعت الكود') + '</button></form><p class="fine"><button class="link" type="button" data-b>' + L('Back', 'رجوع') + '</button></p>');
    S.$('[data-b]', v).onclick = signIn;
    form(v, async function (f) {
      mail = S.$('#email', f).value.trim(); await A.resetPassword(mail);
      var w = screen(null, L('Check your email', 'بص على إيميلك'), L('If there is an account for this address, the code is there.', 'لو فيه حساب بالإيميل ده، هتلاقي الكود وصل.'), '<form novalidate>' + codeBox + pass('pw', L('New password, 8 characters or more', 'كلمة السر الجديدة، 8 حروف أو أكتر'), 'autocomplete="new-password"') + MSG + '<button class="btn blue big" type="submit">' + L('Change the password', 'غيّر كلمة السر') + '</button></form><p class="fine"><button class="link" type="button" data-b>' + L('Back', 'رجوع') + '</button></p>');
      S.$('[data-b]', w).onclick = signIn;
      form(w, async function (g) { await A.confirmReset(mail, S.$('#code', g).value, S.$('#pw', g).value); S.toast(L('Password changed. Sign in with it.', 'كلمة السر اتغيرت. ادخل بيها.')); signIn(); });
    });
  }
  function out(html) { return html + '<p class="fine"><button class="link" type="button" data-out>' + L('Sign out', 'سجّل خروج') + '</button> · ' + S.n(A.session().email) + '</p>'; }
  function wireOut(v) { S.$('[data-out]', v).onclick = function () { S.leave(); }; }
  S.leave = function () { A.signOut(true); told = ''; welcome(); };

  /* the emailed code: once to activate the address, and once each time someone signs in */
  async function code(kind) {
    var send = kind === 'verify' ? function () { return A.sendVerification(); } : function () { return A.sendDeviceCode(); };
    var v = screen(1, kind === 'verify' ? L('Check your email', 'بص على إيميلك') : L('Confirm this computer', 'أكّد الجهاز ده'), (kind === 'verify' ? L('We sent a 6-digit code to ', 'بعتنا كود من 6 أرقام على ') : L('A new 6-digit code, for this computer, is on its way to ', 'كود جديد من 6 أرقام علشان الجهاز ده رايح على ')) + S.n(A.session().email), out('<form novalidate>' + codeBox + MSG + '<button class="btn blue big" type="submit">' + L('Confirm', 'تأكيد') + '</button></form><button class="btn sm" type="button" data-more>' + L('Send another code', 'ابعت كود تاني') + '</button>'));
    wireOut(v); again(S.$('[data-more]', v), send);
    form(v, async function (f) { var x = S.$('#code', f).value; if (kind === 'verify') await A.checkVerifyCode(x); else await A.checkDeviceCode(x); told = ''; await start(); });
    if (told !== kind) { told = kind; try { await send(); } catch (e) { var m = S.$('.msg', v); if (m && e.code !== 'rate') m.textContent = S.err(e); } }
  }

  /* ---- the student form ---- */
  var REFUSE = { already_open: ['Your student plan is open.', 'باقة الطلاب مفتوحة عندك.'], waiting: ['Your form is already with the team.', 'النموذج وصل للفريق خلاص.'], wait_a_minute: ['A link went out a moment ago. Wait a minute.', 'لسه باعتين لينك. استنى دقيقة.'], too_many: ['That is the last link for today. Use the newest one in your inbox.', 'ده آخر لينك النهارده. استخدم أحدث واحد في إيميلك.'] };
  function apply(st) {
    var no = st.application.state === 'refused', v = screen(2, no ? L('The form was not accepted', 'النموذج متقبلش') : L('Now the student form', 'دلوقتي نموذج الطلاب'),
      no ? (st.application.reason ? '<span dir="auto">' + S.esc(st.application.reason) + '</span><br>' : '') + L('You can send it again.', 'تقدر تبعته تاني.') : L('We email you a link. Open it on your phone, because the form takes a photo of your student card.', 'هنبعت لك لينك على الإيميل. افتحه من الموبايل، علشان النموذج فيه صورة الكارنيه.'),
      out('<div class="note"><b>' + S.n(st.email) + '</b><br>' + L('The link works for this email only, for three days.', 'اللينك للإيميل ده بس، وشغال 3 أيام.') + '</div><p class="msg" role="alert"></p><button class="btn blue big" type="button" data-send>' + (st.link ? L('Send the link again', 'ابعت اللينك تاني') : L('Email me the link', 'ابعت اللينك على إيميلي')) + '</button><p class="fine" data-state role="status">' + (st.link ? L('We sent a link. This page moves on by itself when the form arrives.', 'بعتنا لينك. الصفحة دي هتكمّل لوحدها أول ما النموذج يوصل.') : '') + '</p>'));
    wireOut(v); var b = S.$('[data-send]', v), m = S.$('.msg', v), s = S.$('[data-state]', v);
    b.onclick = async function () {
      b.disabled = true; m.textContent = ''; var r = await A.student('link', {}); if (!b.isConnected) return; b.disabled = false;
      if (r && r.ok) { s.textContent = L('Sent. Open it on your phone. This page moves on by itself when the form arrives.', 'اتبعت. افتحه من الموبايل. الصفحة دي هتكمّل لوحدها أول ما النموذج يوصل.'); b.textContent = L('Send the link again', 'ابعت اللينك تاني'); }
      else { m.textContent = S.T(REFUSE[r && r.error]) || L('The link was not sent. Check your connection and try again.', 'اللينك متبعتش. اتأكد من النت وجرّب تاني.'); if (r && (r.error === 'already_open' || r.error === 'waiting')) start(); }
    };
    watch(st);
  }
  function waiting(st) {
    var a = st.application, row = function (k, x) { return x ? '<div><dt>' + k + '</dt><dd dir="auto">' + S.esc(x) + '</dd></div>' : ''; };
    var v = screen(3, L('Your form is with the team', 'النموذج مع الفريق'), L('We look at every form ourselves and email you the answer. You can close the app.', 'بنراجع كل نموذج بنفسنا، وهنبعت لك الرد على الإيميل. تقدر تقفل التطبيق.'),
      out('<div class="scan" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><dl class="rows">' + row(L('Name', 'الاسم'), a.name) + row(L('University', 'الجامعة'), a.university) + row(L('Faculty', 'الكلية'), a.faculty) + row(L('Sent', 'اتبعت'), S.date(a.sent)) + '</dl><button class="btn" type="button" data-look>' + L('Check now', 'شوف دلوقتي') + '</button>'));
    wireOut(v); S.$('[data-look]', v).onclick = function (e) { e.target.disabled = true; start(); };
    watch(st);
  }
  /* while someone waits, ask again every half minute and move on when something changed */
  function watch(st) {
    timer = setTimeout(async function () {
      var n = await A.student('status'); if (D.body.dataset.page !== 'gate') return;
      if (n && n.ok && (n.open || n.application.state !== st.application.state)) { if (n.open) { window.tabshark.attention(); try { new Notification('TabShark Students', { body: L('Your student plan is open.', 'باقة الطلاب اتفتحت.') }); } catch (e) { } } return start(n); }
      watch(st);
    }, 30000);
  }
  function stuck(kind) {
    var T = {
      offline: [L('You are offline', 'مفيش نت'), L('Connect to the internet, then try again.', 'اتصل بالنت وجرّب تاني.')],
      nodevice: [L('This device could not be remembered', 'الجهاز ده معرفناش نحفظه'), L('The app cannot save on this computer. Free some disk space, then try again.', 'التطبيق مش عارف يحفظ على الجهاز. فضّي شوية مساحة وجرّب تاني.')],
      other: [L('No answer from TabShark', 'مفيش رد من تابشارك'), L('This is not about your password. Wait a minute and try again.', 'المشكلة مش في كلمة السر. استنى دقيقة وجرّب تاني.')]
    }, x = T[kind] || T.other, v = screen(null, x[0], x[1], out('<button class="btn blue big" type="button" data-again autofocus>' + L('Try again', 'جرّب تاني') + '</button>'));
    wireOut(v); S.$('[data-again]', v).onclick = function (e) { e.target.disabled = true; start(); };
  }

  var running = false;
  async function start(known) {
    if (running) return; running = true; clearTimeout(timer);
    try {
      if (!A.session()) { mode === 'in' ? signIn() : mode === 'up' ? signUp() : welcome(); return; }
      var g = await A.gateState();
      if (g === 'login') { A.signOut(); signIn(); return; }
      if (g === 'activate') return void code('verify');
      if (g === 'device') return void code('device');
      if (g !== 'ok') return void stuck(g);
      var st = known && known.ok ? known : await A.student('status');
      if (!st || !st.ok) return void (st && st.error === 'unauthorized' ? (A.signOut(), signIn()) : stuck(navigator.onLine === false ? 'offline' : 'other'));
      S.status = st;
      if (st.open) return void S.open();
      if (st.application.state === 'waiting') waiting(st); else apply(st);
    } finally { running = false; }
  }
  S.start = function () { try { mode = sessionStorage.getItem('stu.mode') || mode; } catch (e) { } return start(); };
})();
