'use strict';
/* Optional TabShark account: email + password sign-up, email verification, password reset, and sync of
   saved filters and language. Talks to Firebase over its REST API, so no SDK and no secrets are shipped.
   The analyzer never needs this: offline use is unchanged. Packet data is never sent anywhere. */
(function () {
  var cfg = window.TABSHARK_CLOUD || {};
  var SKEY = 'tabshark.session', FKEY = 'tabshark.filters', LKEY = 'tabshark.lang';
  var IDT = 'https://identitytoolkit.googleapis.com/v1/accounts:';
  var STS = 'https://securetoken.googleapis.com/v1/token';
  var FS = 'https://firestore.googleapis.com/v1/projects/';
  var $ = function (id) { return document.getElementById(id); };
  var lang = function () { try { return localStorage.getItem(LKEY) === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var AR = {
    'Profile': 'الملف الشخصي',
    'Account': 'الحساب', 'Sign in': 'تسجيل الدخول', 'Create account': 'إنشاء حساب', 'Sign out': 'تسجيل الخروج',
    'Email': 'البريد الإلكتروني', 'Password': 'كلمة المرور', 'At least 8 characters': '8 أحرف على الأقل',
    'Forgot password?': 'نسيت كلمة المرور؟', 'Reset email sent. Check your inbox.': 'تم إرسال رمز إعادة التعيين. افحص بريدك.',
    'Enter your email first.': 'اكتب بريدك الإلكتروني أولاً.',
    'Signed in as': 'مسجّل الدخول باسم', 'Email verified': 'البريد مفعّل', 'Email not verified yet': 'البريد غير مفعّل بعد',
    'Send verification email': 'إرسال رسالة التفعيل', 'Check again': 'تحقق مرة أخرى',
    'Verification email sent. Open the link in it, then press Check again.': 'تم إرسال رسالة التفعيل. افتح الرابط فيها ثم اضغط تحقق مرة أخرى.',
    'Sync saved filters and language': 'مزامنة الفلاتر المحفوظة واللغة', 'Upload now': 'رفع الآن', 'Download now': 'تنزيل الآن',
    'Synced.': 'تمت المزامنة.', 'Nothing saved in the cloud yet.': 'لا يوجد شيء محفوظ في السحابة بعد.',
    'Current password': 'كلمة المرور الحالية', 'Send me a code': 'أرسل لي رمزاً', 'Enter your current password first.': 'اكتب كلمة المرور الحالية أولاً.',
    'Choose a different password from the current one.': 'اختر كلمة مرور مختلفة عن الحالية.',
    'Password changed. Sign in again with the new password. On your other devices you may be asked to sign in again too.': 'تم تغيير كلمة المرور. سجّل الدخول مجدداً بكلمة المرور الجديدة. وقد يُطلب منك تسجيل الدخول مجدداً على أجهزتك الأخرى أيضاً.',
    'Last synced': 'آخر مزامنة', 'Not synced yet.': 'لم تتم المزامنة بعد.',
    'The cloud copy is different. Press Download or Merge first.': 'النسخة السحابية مختلفة. اضغط تنزيل أو دمج أولاً.',
    'The cloud copy is different. Open Account and press Download or Merge first.': 'النسخة السحابية مختلفة. افتح الحساب واضغط تنزيل أو دمج أولاً.',
    'This device has filters the cloud does not have. What should happen?': 'على هذا الجهاز فلاتر ليست في السحابة. ماذا تريد؟',
    'Merge (recommended)': 'دمج (موصى به)', 'Use cloud copy': 'استخدام النسخة السحابية', 'Keep this device\'s copy': 'الإبقاء على نسخة هذا الجهاز',
    'Merged. {n} filters were left out because only 30 can be saved.': 'تم الدمج. تم استبعاد {n} فلتر لأن الحد الأقصى المحفوظ 30.',
    'Merged. {n} filter was left out because only 30 can be saved.': 'تم الدمج. تم استبعاد فلتر واحد لأن الحد الأقصى المحفوظ 30.',
    'Merged.': 'تم الدمج.',
    'Your devices': 'أجهزتك', 'Removing a device signs it out. It will need a new code the next time it signs in.': 'إزالة الجهاز تسجل خروجه. سيحتاج إلى رمز جديد في المرة القادمة التي يسجل فيها الدخول.',
    'Signed in from': 'تم تسجيل الدخول من', 'Last seen': 'آخر ظهور', 'This device': 'هذا الجهاز', 'Remove': 'إزالة', 'Remove this device?': 'إزالة هذا الجهاز؟',
    'You cannot remove the device you are using. Sign out instead.': 'لا يمكنك إزالة الجهاز الذي تستخدمه. سجّل الخروج بدلاً من ذلك.',
    'Device removed.': 'تمت إزالة الجهاز.', 'No devices to show yet.': 'لا توجد أجهزة لعرضها بعد.', 'Could not load the devices. Try again.': 'تعذر تحميل الأجهزة. حاول مرة أخرى.',
    'Download my data': 'تنزيل بياناتي', 'My data': 'بياناتي', 'Created': 'تاريخ الإنشاء', 'Nothing saved.': 'لا يوجد شيء محفوظ.', 'Could not be read.': 'تعذرت القراءة.',
    'Sign-in record': 'سجل تسجيل الدخول', 'Devices': 'الأجهزة', 'Account events': 'أحداث الحساب', 'Support messages': 'رسائل الدعم', 'Shared reports': 'التقارير المشاركة', 'Not in this file': 'غير موجود في هذا الملف',
    'Saved filters': 'الفلاتر المحفوظة', 'Language': 'اللغة', 'created': 'أُنشئ', 'expires': 'ينتهي', 'recipients': 'المستلمون',
    'This file lists what the service holds for this account. Packet captures are never sent to the service, so none are in it.': 'يعرض هذا الملف ما تحتفظ به الخدمة لهذا الحساب. ملفات التقاط الحزم لا تُرسل إلى الخدمة أبداً، لذلك لا يوجد منها شيء هنا.',
    'The service also keeps a security log (type of event, time, shortened network address) and copies of contact-form messages for the team. Only the service can read those, so they are not in this file.': 'تحتفظ الخدمة أيضاً بسجل أمان (نوع الحدث والوقت وعنوان شبكة مختصر) ونسخ من رسائل نموذج التواصل للفريق. الخدمة فقط تستطيع قراءتها، لذلك ليست في هذا الملف.',
    'Data downloaded.': 'تم تنزيل البيانات.',
    'Delete my account': 'حذف حسابي', 'Delete account and cloud data?': 'حذف الحساب والبيانات السحابية؟',
    'Account deleted.': 'تم حذف الحساب.', 'For security, sign in again, then delete your account.': 'لأسباب أمنية، سجّل الدخول مرة أخرى ثم احذف حسابك.',
    'Only your email, and the saved filters and language you choose to sync, are stored. Packet captures and their contents never leave your device.': 'نخزّن بريدك فقط، والفلاتر المحفوظة واللغة التي تختار مزامنتها. ملفات الالتقاط ومحتواها لا تغادر جهازك أبداً.',
    'The app works fully without an account.': 'التطبيق يعمل كاملاً بدون حساب.',
    'Accounts are not turned on in this build yet.': 'الحسابات غير مفعّلة في هذه النسخة بعد.',
    'No internet connection. The app still works offline.': 'لا يوجد اتصال بالإنترنت. التطبيق يعمل بدون إنترنت.',
    'Something went wrong. Try again.': 'حدث خطأ. حاول مرة أخرى.',
    'The account service is not available right now. Try again in a few minutes; your captures stay on this device.': 'خدمة الحساب غير متاحة الآن. حاول مرة أخرى بعد دقائق، وملفات الالتقاط تبقى على جهازك.',
    'Wrong email or password.': 'البريد أو كلمة المرور غير صحيحة.',
    'This email already has an account. Sign in instead.': 'هذا البريد لديه حساب بالفعل. سجّل الدخول.',
    'Enter a valid email address.': 'اكتب بريداً إلكترونياً صحيحاً.',
    'Password must be at least 8 characters.': 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.',
    'Too many tries. Wait a few minutes.': 'محاولات كثيرة. انتظر بضع دقائق.',
    'Confirm your sign-in': 'تأكيد تسجيل الدخول', 'To sign in, we email you a 6-digit code to confirm it is you.': 'لتسجيل الدخول سنرسل رمزاً من 6 أرقام على بريدك للتأكد أنه أنت.',
    'Send code': 'إرسال الرمز', 'Resend code': 'إعادة إرسال الرمز', 'Verify': 'تأكيد', '6-digit code': 'الرمز (6 أرقام)',
    'Code sent to': 'تم إرسال الرمز إلى', 'Verify this device first.': 'أكّد هذا الجهاز أولاً.',
    'Wrong code.': 'الرمز غير صحيح.', 'Code expired. Send a new one.': 'انتهت صلاحية الرمز. أرسل رمزاً جديداً.',
    'Too many wrong codes. Send a new one.': 'محاولات خاطئة كثيرة. أرسل رمزاً جديداً.', 'Wait a minute before sending another code.': 'انتظر دقيقة قبل إرسال رمز آخر.',
    'Could not send the email. Try again later.': 'تعذر إرسال الرسالة. حاول لاحقاً.', 'Device verified.': 'تم تأكيد الجهاز.',
    'Sign in to use TabShark': 'سجّل الدخول لاستخدام TabShark', 'An account is required to use the app. Packet captures still stay on your device.': 'الحساب مطلوب لاستخدام التطبيق. ملفات الالتقاط تبقى على جهازك.',
    'Name': 'الاسم', 'Phone number (optional)': 'رقم الهاتف (اختياري)', 'I agree to join the TabShark app channel (news and updates). You can change this later.': 'أوافق على الانضمام إلى قناة تطبيق TabShark (أخبار وتحديثات). يمكنك تغيير ذلك لاحقاً.',
    'Enter your name.': 'اكتب اسمك.', 'Enter a valid phone number or leave it empty.': 'اكتب رقم هاتف صحيحاً أو اتركه فارغاً.',
    'Connect to the internet to sign in the first time.': 'اتصل بالإنترنت لتسجيل الدخول أول مرة.', 'This account is blocked. Contact the team.': 'هذا الحساب محظور. تواصل مع الفريق.',
    'Continue': 'متابعة', 'Reset password': 'إعادة تعيين كلمة المرور', 'We emailed a 6-digit code to': 'أرسلنا رمزاً من 6 أرقام إلى', 'New password': 'كلمة المرور الجديدة', 'Change password': 'تغيير كلمة المرور', 'Back': 'رجوع', 'Password changed. Sign in with the new password.': 'تم تغيير كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.',
    'Welcome back': 'أهلاً بعودتك', 'Sign in to your TabShark account.': 'سجّل الدخول إلى حسابك في TabShark.', 'Create your free account': 'أنشئ حسابك المجاني', 'It takes a minute. Then open any capture.': 'تأخذ دقيقة. بعدها افتح أي ملف التقاط.',
    'Enter the code and choose a new password.': 'اكتب الرمز واختر كلمة مرور جديدة.', 'Show': 'إظهار', 'Hide': 'إخفاء', 'Show password': 'إظهار كلمة المرور',
    'Your captures never leave your device': 'ملفات الالتقاط لا تغادر جهازك أبداً', 'Packets are analysed on your computer. Only your account details are stored.': 'تُحلَّل الحزم على جهازك. نخزّن بيانات حسابك فقط.',
    'Try again': 'حاول مرة أخرى', "We can't check this device right now. This is not a problem with your code or password. Wait a minute and try again.": 'لا يمكننا التحقق من هذا الجهاز الآن. المشكلة ليست في الرمز أو كلمة المرور. انتظر دقيقة وحاول مرة أخرى.', 'This device cannot keep its identity because storage is blocked. Allow site storage for TabShark, then try again.': 'هذا الجهاز لا يستطيع حفظ هويته لأن التخزين محظور. اسمح بتخزين الموقع لـ TabShark ثم حاول مرة أخرى.', 'This device cannot be verified because site storage is blocked. Allow storage for TabShark, then try again.': 'لا يمكن التحقق من هذا الجهاز لأن تخزين الموقع محظور. اسمح بالتخزين لـ TabShark ثم حاول مرة أخرى.',
    'Safe on every sign-in': 'آمن مع كل تسجيل دخول', 'A short emailed code confirms every sign-in.': 'رمز قصير بالبريد يؤكد كل تسجيل دخول.',
    'Arabic and English': 'عربي وإنجليزي', 'A full interface in both languages, including right-to-left.': 'واجهة كاملة باللغتين، بما فيها من اليمين لليسار.',
    'Activate your email': 'فعّل بريدك الإلكتروني', 'We sent an activation email to': 'أرسلنا رسالة التفعيل إلى', 'Open the link in it, then press Continue.': 'افتح الرابط فيها ثم اضغط متابعة.',
    'Email not activated yet. Open the link in the email.': 'لم يتم تفعيل البريد بعد. افتح الرابط في الرسالة.', 'Send again': 'إرسال مرة أخرى', 'Activation email sent.': 'تم إرسال رسالة التفعيل.',
    'Change email': 'تغيير البريد الإلكتروني', 'New email': 'البريد الإلكتروني الجديد',
    'Your account': 'حسابك', 'Some parts could not be read': 'بعض الأجزاء تعذرت قراءتها', 'Try again with a connection.': 'حاول مرة أخرى مع وجود اتصال.',
    'Data downloaded. Some parts could not be read; they are marked in the file.': 'تم تنزيل البيانات. بعض الأجزاء تعذرت قراءتها، وهي معلَّمة في الملف.',
    'No internet connection. Your account is still here; press Delete my account again when you are online.': 'لا يوجد اتصال بالإنترنت. حسابك ما زال موجوداً، اضغط حذف حسابي مرة أخرى عند الاتصال.',
    'Your account is still here, but some data could not be deleted. Press Delete my account again to finish.': 'حسابك ما زال موجوداً، لكن بعض البيانات لم تُحذف. اضغط حذف حسابي مرة أخرى لإكمال الحذف.',
    'Your data is deleted. For security, sign in again, then press Delete my account to finish.': 'تم حذف بياناتك. لأسباب أمنية سجّل الدخول مرة أخرى ثم اضغط حذف حسابي لإكمال الحذف.',
    'Your data is deleted, but the account itself was not. Sign in again and press Delete my account to finish.': 'تم حذف بياناتك، لكن الحساب نفسه لم يُحذف. سجّل الدخول مرة أخرى واضغط حذف حسابي لإكمال الحذف.', 'Loading your devices...': 'جارٍ تحميل أجهزتك...', 'Could not check right now.': 'تعذر التحقق الآن.',
    'Press Upload now to save your filters and language to the cloud.': 'اضغط رفع الآن لحفظ فلاترك ولغتك في السحابة.',
    'Delete your account? This removes the account and the copy in the cloud. Captures on this device stay.': 'حذف حسابك؟ سيُحذف الحساب والنسخة السحابية. ملفات الالتقاط على هذا الجهاز تبقى.',
    'We send a code to the new address. The change happens only after you enter that code. We also email the old address to tell it the email was changed.': 'نرسل رمزاً إلى العنوان الجديد. لا يتم التغيير إلا بعد كتابة ذلك الرمز. ونرسل أيضاً إلى العنوان القديم لنخبره بأن البريد تغيّر.',
    'That is already the email on your account.': 'هذا هو بريد حسابك بالفعل.', 'That address already has an account. Use another one.': 'هذا العنوان لديه حساب بالفعل. استخدم عنواناً آخر.',
    'The current password is not right.': 'كلمة المرور الحالية غير صحيحة.', 'Too many wrong tries. Try again later.': 'محاولات خاطئة كثيرة. حاول لاحقاً.',
    'Wait a minute before asking for another code.': 'انتظر دقيقة قبل طلب رمز آخر.', 'This is not available right now. Try again later.': 'هذا غير متاح الآن. حاول لاحقاً.',
    'Email changed. Sign in again with the new address. We also told the old address about the change.': 'تم تغيير البريد. سجّل الدخول مجدداً بالعنوان الجديد. وأخبرنا العنوان القديم بالتغيير أيضاً.',
    'Enter the 6-digit code.': 'اكتب الرمز المكوّن من 6 أرقام.',
    'Confirm this device again.': 'أكّد هذا الجهاز مرة أخرى.', 'Sign in again.': 'سجّل الدخول مرة أخرى.',
    'Please wait...': 'يرجى الانتظار...', 'Close': 'إغلاق', 'Cancel': 'إلغاء', 'Yes, delete': 'نعم، احذف'
  };
  var t = function (s) { return lang() === 'ar' && AR[s] ? AR[s] : s; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var idToken = '', idExp = 0;
  function enabled() { return !!cfg.apiKey; }
  function session() { try { var s = JSON.parse(localStorage.getItem(SKEY) || 'null'); return s && s.refreshToken && s.uid ? s : null; } catch (e) { return null; } }
  function setSession(s) { try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) { /* session only */ } }

  var ERR = {
    EMAIL_EXISTS: 'This email already has an account. Sign in instead.',
    INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.', INVALID_PASSWORD: 'Wrong email or password.', EMAIL_NOT_FOUND: 'Wrong email or password.',
    INVALID_EMAIL: 'Enter a valid email address.', MISSING_EMAIL: 'Enter a valid email address.',
    WEAK_PASSWORD: 'Password must be at least 8 characters.', MISSING_PASSWORD: 'Password must be at least 8 characters.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes.'
  };
  function fail(msg, code) { var e = new Error(msg); e.code = code || ''; return e; }
  /* How many tries are left on a code. The Worker counts down to 0, so the sentence has to read
     correctly at 1, 2, 3 and none, in both languages. */
  function wrongCode(left) {
    var n = Number(left); if (!isFinite(n) || n < 0) n = 0; n = Math.floor(n);
    if (lang() === 'ar') {
      if (n === 0) return 'الرمز غير صحيح. لم تبقَ أي محاولة، اطلب رمزاً جديداً.';
      if (n === 1) return 'الرمز غير صحيح. بقيت محاولة واحدة.';
      if (n === 2) return 'الرمز غير صحيح. بقيت محاولتان.';
      if (n <= 10) return 'الرمز غير صحيح. بقيت ' + n + ' محاولات.';
      return 'الرمز غير صحيح. بقيت ' + n + ' محاولة.';
    }
    if (n === 0) return 'Wrong code. No tries left, send a new code.';
    return 'Wrong code. ' + n + (n === 1 ? ' try left.' : ' tries left.');
  }
  function mapError(code) {
    code = String(code || '').split(' ')[0].split(':')[0];
    return ERR[code] || 'Something went wrong. Try again.';
  }
  async function call(url, opts) {
    var res;
    try { res = await window.fetch(url, opts); } catch (e) { throw fail('No internet connection. The app still works offline.', 'offline'); }
    var data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) { var code = data && data.error && (data.error.message || data.error.status) || ''; if (res.status >= 500 || /suspended/i.test(code)) throw fail('The account service is not available right now. Try again in a few minutes; your captures stay on this device.', 'down'); throw fail(mapError(code), String(code)); }
    return data;
  }
  function post(method, body) {
    return call(IDT + method + '?key=' + encodeURIComponent(cfg.apiKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
  function adopt(d, email) {
    idToken = d.idToken || ''; idExp = Date.now() + (Number(d.expiresIn) || 3600) * 1000 - 60000;
    setSession({ uid: d.localId, email: d.email || email, refreshToken: d.refreshToken });
  }
  async function token() {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    if (idToken && Date.now() < idExp) return idToken;
    var d = await call(STS + '?key=' + encodeURIComponent(cfg.apiKey), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s.refreshToken) });
    idToken = d.id_token; idExp = Date.now() + (Number(d.expires_in) || 3600) * 1000 - 60000;
    setSession({ uid: d.user_id || s.uid, email: s.email, refreshToken: d.refresh_token || s.refreshToken });
    return idToken;
  }
  function validate(email, pw, needLen) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) throw fail('Enter a valid email address.', 'INVALID_EMAIL');
    if (needLen && (pw || '').length < 8) throw fail('Password must be at least 8 characters.', 'WEAK_PASSWORD');
  }
  async function signUp(email, pw) {
    email = String(email || '').trim(); validate(email, pw, true);
    var d = await post('signUp', { email: email, password: pw, returnSecureToken: true });
    adopt(d, email);
    try { await sendVerification(); } catch (e) { /* the user can resend */ }
    return session();
  }
  async function signIn(email, pw) {
    email = String(email || '').trim(); validate(email, pw, false);
    var d = await post('signInWithPassword', { email: email, password: pw, returnSecureToken: true });
    adopt(d, email);
    /* Every explicit sign-in needs the emailed code, even on a remembered browser. Forget this browser's trust token so the check cannot be skipped
       if sessionStorage is blocked, then set the flag. */
    try { var u = session(); if (u) localStorage.removeItem(devTokKey(u.uid)); } catch (e) { /* none */ }
    devOk = false; needCode(true); return session();
  }
  var memNeed = false;
  function needCode(on) { if (on) memNeed = true; else if (on === false) memNeed = false; else if (memNeed) return true; try { if (on) sessionStorage.setItem('ts.needcode', '1'); else if (on === false) sessionStorage.removeItem('ts.needcode'); else return sessionStorage.getItem('ts.needcode') === '1'; } catch (e) { /* none */ } return false; }
  function deviceLabel() { var u = navigator.userAgent || '', b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser', o = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad|iOS/.test(u) ? 'iOS' : /Mac OS/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : ''; return b + (o ? ' on ' + o : ''); }
  function signOut() { idToken = ''; idExp = 0; devOk = false; setSession(null); }
  async function resetPassword(email) {
    email = String(email || '').trim(); validate(email, '', false);
    await publicCall('/reset/send', { email: email });
  }
  async function confirmReset(email, code, pw) {
    email = String(email || '').trim(); validate(email, pw, true);
    await publicCall('/reset/confirm', { email: email, code: String(code || '').replace(/\D/g, '').slice(0, 6), password: pw });
  }
  /* Verification and reset mails are sent by the TabShark Worker in the TabShark design (never Firebase's plain default mail). */
  async function sendVerification() {
    if (!cfg.otpUrl) throw fail('Could not send the email. Try again later.', 'nomail');
    await deviceCall('/verify/send', {});
  }
  async function publicCall(path, body) {
    if (!cfg.otpUrl) throw fail('Could not send the email. Try again later.', 'nomail');
    var res, data = {};
    try { res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw fail('No internet connection. The app still works offline.', 'offline'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok || !data.ok) {
      if (res.status >= 500) throw fail('The account service is not available right now. Try again in a few minutes; your captures stay on this device.', 'down');
      if (data.error === 'wrong') throw fail(wrongCode(data.left), 'wrong');
      var m = { rate: 'Wait a minute before sending another code.', wrong: 'Wrong code.', expired: 'Code expired. Send a new one.', locked: 'Too many wrong codes. Send a new one.', weak: 'Password must be at least 8 characters.', not_configured: 'Could not send the email. Try again later.' };
      throw fail(m[data.error] || 'Something went wrong. Try again.', data.error || 'http');
    }
    return data;
  }
  async function isVerified() {
    var d = await post('lookup', { idToken: await token() });
    return !!(d.users && d.users[0] && d.users[0].emailVerified);
  }

  /* New-device check: an emailed 6-digit code, handled by the TabShark Worker (cfg.otpUrl). The Worker holds
     the mail secret; the app only keeps a per-device proof. Without cfg.otpUrl the check is skipped. */
  var DKEY = 'tabshark.device';
  function deviceId() {
    try { var d = localStorage.getItem(DKEY); if (d && /^[A-Za-z0-9_-]{16,64}$/.test(d)) return d;
      var a = new Uint8Array(18); window.crypto.getRandomValues(a); d = 'd' + Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      localStorage.setItem(DKEY, d); return d; } catch (e) { return ''; }
  }
  var devOk = false;   /* true only after the Worker confirmed this device in this session */
  function verified() { return devOk; }
  function devIdOrFail() { var id = deviceId(); if (!id) throw fail('This device cannot be verified because site storage is blocked. Allow storage for TabShark, then try again.', 'nodevice'); return id; }
  function devTokKey(uid) { return 'tabshark.devtok.' + uid; }

  /* Telegram bot: the same Worker routes the web account page uses (tabshark.qd.je/app/account).
     Every call carries the trusted device pair (deviceId + deviceToken) the Worker requires. */
  async function tgCall(path, body) {
    var s = session(); if (!s) throw fail('Sign in again.', 'nosession');
    var id = deviceId(), tok = '';
    try { tok = localStorage.getItem(devTokKey(s.uid)) || ''; } catch (e) { /* none */ }
    if (!id || !tok) throw fail('Confirm this device again.', 'device');
    var res, data = {}, auth = await token();
    try {
      res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth }, body: JSON.stringify(Object.assign({ deviceId: id, deviceToken: tok }, body || {})) });
    } catch (e) { throw fail('No internet connection.', 'net'); }
    /* not deployed answers 501, unknown routes answer 404: both are the quiet "not available" state */
    if (res.status === 501 || res.status === 404) throw fail('The bot is not available right now. Try later.', 'off');
    if (res.status === 401) throw fail('Sign in again.', 'auth');
    if (res.status === 403) throw fail('Confirm this device again.', 'device');
    if (res.status === 429) throw fail('Too many tries today. Try later.', 'rate');
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok || !data.ok) throw fail('Something went wrong. Try again.', 'gen');
    return data;
  }
  async function deviceCall(path, body) {
    var res, data = {};
    try { res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(body) }); }
    catch (e) { if (e.code) throw e; throw fail('No internet connection. The app still works offline.', 'offline'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok || !data.ok) {
      if (res.status >= 500) throw fail('The account service is not available right now. Try again in a few minutes; your captures stay on this device.', 'down');
      if (data.error === 'wrong') throw fail(wrongCode(data.left), 'wrong');
      var m = { rate: 'Wait a minute before sending another code.', wrong: 'Wrong code.', expired: 'Code expired. Send a new one.', locked: 'Too many wrong codes. Send a new one.', mail_failed: 'Could not send the email. Try again later.', busy: 'Busy. Try again tomorrow.', verify: 'Verify your email first.', auth: 'Sign in again.' };
      throw fail(m[data.error] || 'Something went wrong. Try again.', data.error || 'http');
    }
    return data;
  }
  var reviewAcct = false;
  async function deviceTrusted() {
    if (!cfg.otpUrl) return true;
    var s = session(); if (!s) return false;
    var tok = ''; try { tok = localStorage.getItem(devTokKey(s.uid)) || ''; } catch (e) { /* none */ }
    /* always ask the Worker, even without a saved token: the store-review account is trusted without a code */
    var r = await deviceCall('/device/status', { deviceId: devIdOrFail(), deviceToken: tok });
    reviewAcct = !!r.review;
    devOk = false;
    /* every fresh sign-in needs the emailed code, even on a remembered browser (store-review account excepted) */
    if (needCode() && !r.review) return false;
    devOk = !!r.trusted || !!r.review;
    if (devOk && !r.review) touchDevice(false);
    return !!r.trusted;
  }
  async function requireDevice() { if (!(await deviceTrusted())) throw fail('Verify this device first.', 'device'); }
  function sendDeviceCode() { return deviceCall('/device/send', { deviceId: devIdOrFail(), lang: lang() }); }
  async function checkDeviceCode(code) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    var d = await deviceCall('/device/check', { deviceId: devIdOrFail(), code: String(code || '').replace(/\D/g, '').slice(0, 6), label: deviceLabel() });
    needCode(false);
    try { localStorage.setItem(devTokKey(s.uid), d.deviceToken); } catch (e) { /* session only */ }
    try { await touchDevice(true); } catch (e) { /* the list is a convenience; a failure never blocks sign-in */ }
    return true;
  }
  function docUrl(uid) { return FS + encodeURIComponent(cfg.projectId) + '/databases/(default)/documents/users/' + encodeURIComponent(uid); }
  /* only these two things are ever synced */
  function localPrefs() {
    var f = []; try { var v = JSON.parse(localStorage.getItem(FKEY) || '[]'); if (Array.isArray(v)) f = v.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 30); } catch (e) { /* none */ }
    return { filters: f, lang: lang() };
  }
  /* ---- devices: the list a person sees on the Account page. The record is users/{uid}/devices/{deviceId} {label, verifiedAt, lastSeen} in Firestore
     (the rules already let the owner read and write only their own); the admin panel reads the same fields. A record is written when this device verifies
     a code and its lastSeen is refreshed at most every 6 hours. Removing a device asks the Worker (/device/revoke) FIRST, and only deletes the record when
     that worked, so the list never says "removed" for a device that can still get in. ---- */
  /* The stored label is always English ("Chrome on Windows"). It is only translated for display, so the record stays the same for the admin panel. */
  var AR_BROWSER = { Edge: 'إيدج', Opera: 'أوبرا', Firefox: 'فايرفوكس', Chrome: 'كروم', Safari: 'سفاري', Browser: 'متصفح' };
  var AR_OS = { Windows: 'ويندوز', Android: 'أندرويد', iOS: 'آي أو إس', macOS: 'ماك', Linux: 'لينكس' };
  function showLabel(l) {
    l = String(l || ''); if (lang() !== 'ar') return l;
    var m = /^(Edge|Opera|Firefox|Chrome|Safari|Browser)(?: on (Windows|Android|iOS|macOS|Linux))?$/.exec(l);
    return m ? AR_BROWSER[m[1]] + (m[2] ? ' على ' + AR_OS[m[2]] : '') : l;
  }
  var SEEN_EVERY = 6 * 3600 * 1000;
  function devDoc(uid, id) { return docUrl(uid) + '/devices/' + encodeURIComponent(id); }
  async function touchDevice(verified) {
    var s = session(), id = deviceId(); if (!s || !id) return;
    var k = 'tabshark.devseen.' + s.uid + '.' + id, last = Number(lget(k)) || 0, now = Date.now();
    if (!verified && last && now - last < SEEN_EVERY && now >= last) return;
    lset(k, now);
    var iso = new Date(now).toISOString(), f = { label: { stringValue: deviceLabel() }, lastSeen: { stringValue: iso } }, mask = ['label', 'lastSeen'];
    if (verified) { f.verifiedAt = { stringValue: iso }; mask.push('verifiedAt'); }
    try { await call(devDoc(s.uid, id) + '?' + mask.map(function (m) { return 'updateMask.fieldPaths=' + m; }).join('&'), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify({ fields: f }) }); }
    catch (e) { lset(k, last); /* try again next time */ if (verified) throw e; }
  }
  function plainF(x) {
    if (!x || typeof x !== 'object') return '';
    if (x.stringValue != null) return x.stringValue; if (x.timestampValue != null) return x.timestampValue; if (x.integerValue != null) return Number(x.integerValue);
    if (x.doubleValue != null) return x.doubleValue; if (x.booleanValue != null) return x.booleanValue; if (x.nullValue !== undefined) return null;
    if (x.arrayValue) return (x.arrayValue.values || []).map(plainF);
    if (x.mapValue) { var o = {}; Object.keys(x.mapValue.fields || {}).forEach(function (k) { o[k] = plainF(x.mapValue.fields[k]); }); return o; }
    return '';
  }
  function plainDoc(d) { var o = { id: String(d.name || '').split('/').pop() }, f = d.fields || {}; Object.keys(f).forEach(function (k) { o[k] = plainF(f[k]); }); return o; }
  async function listSub(sub) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    var res;
    try { res = await window.fetch(docUrl(s.uid) + '/' + sub + '?pageSize=100', { headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { if (e.code) throw e; throw fail('No internet connection. The app still works offline.', 'offline'); }
    if (res.status === 404) return [];
    var d = await res.json().catch(function () { return {}; });
    if (!res.ok) throw fail(mapError(d && d.error && d.error.status), '');
    return (d.documents || []).map(plainDoc);
  }
  async function listDevices() {
    await requireDevice();
    var cur = deviceId(), list = await listSub('devices');
    list.forEach(function (d) { d.current = d.id === cur; });
    if (cur && !list.some(function (d) { return d.current; })) list.unshift({ id: cur, label: deviceLabel(), verifiedAt: '', lastSeen: new Date().toISOString(), current: true });
    list.sort(function (a, b) { return (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')); });
    return list;
  }
  async function removeDevice(target) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    await requireDevice();
    var id = devIdOrFail();
    if (!target || target === id) throw fail('You cannot remove the device you are using. Sign out instead.', 'self');
    var tok = ''; try { tok = localStorage.getItem(devTokKey(s.uid)) || ''; } catch (e) { /* none */ }
    await deviceCall('/device/revoke', { deviceId: id, deviceToken: tok, target: String(target) });
    try { await call(devDoc(s.uid, target), { method: 'DELETE', headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { /* the device is already signed out; the list record can be gone or stale */ }
  }
  /* Writing to support from inside the app: the same Worker route the website's contact form uses, which
     stores the message for the team and mails the person a receipt. The account email travels with it, so a
     reply can find them. A message is never thrown away by a failed send: the page keeps the text. */
  async function sendSupport(text) {
    var s = session(); if (!s) throw fail('Sign in again, then write to us.', 'nosession');
    var msg = String(text || '').trim();
    if (msg.length < 10) throw fail('Write a little more so we can help: at least 10 characters.', 'short');
    if (msg.length > 3000) throw fail('That is longer than 3000 characters. Please shorten it, or send it in two parts.', 'long');
    if (!cfg.otpUrl) throw fail('Could not send your message. Try again in a moment.', 'nomail');
    var res, data = {};
    try { res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + '/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: s.email, email: s.email, message: msg, lang: lang() }) }); }
    catch (e) { throw fail('No internet connection. Your message is still here; send it when you are online.', 'offline'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 429) throw fail('Too many messages today. Try again tomorrow.', 'rate');
    if (!res.ok || !data.ok) throw fail('Could not send your message. Try again in a moment.', 'http');
    return { ok: true, email: s.email, receipt: !!data.receipt };
  }
  /* ---- Download my data: a plain text file of what the service holds for this account, read with the person's own sign-in. ---- */
  function fmtWhen(v) {
    var d = typeof v === 'number' ? new Date(v) : new Date(String(v)); if (isNaN(d.getTime())) return String(v || '');
    return d.toLocaleString(lang() === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  }
  function kv(o, skip) { return Object.keys(o).filter(function (k) { return k !== 'id' && !(skip || []).includes(k); }).sort().map(function (k) {
    var v = o[k]; if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) v = v + '  (' + fmtWhen(v) + ')'; else if (v && typeof v === 'object') v = JSON.stringify(v);
    return '  ' + k + ': ' + v; }); }
  async function supportMessages() {
    var s = session(), res;
    var q = { structuredQuery: { from: [{ collectionId: 'support' }], where: { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: s.uid } } }, limit: 100 } };
    try { res = await window.fetch(FS + encodeURIComponent(cfg.projectId) + '/databases/(default)/documents:runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(q) }); } catch (e) { if (e.code) throw e; throw fail('No internet connection. The app still works offline.', 'offline'); }
    var d = await res.json().catch(function () { return []; });
    if (!res.ok || !Array.isArray(d)) throw fail('Something went wrong. Try again.', 'gen');
    return d.filter(function (r) { return r && r.document; }).map(function (r) { return plainDoc(r.document); });
  }
  /* The export is built section by section. A section that cannot be read is marked in the file and
     counted, so the person always gets a file and knows exactly what is missing from it. */
  async function buildExport(res) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    await requireDevice();
    res = res || {}; res.missing = [];
    var out = [], hr = function (x) { out.push(''); out.push(t(x)); out.push(new Array(t(x).length + 1).join('-')); };
    var part = async function (title, fn) { hr(title); try { await fn(); } catch (e) { if (e && (e.code === 'nosession' || e.code === 'device')) throw e; res.missing.push(t(title)); out.push('  ' + t('Could not be read.')); } };
    out.push('TabShark - ' + t('My data')); out.push(t('Created') + ': ' + fmtWhen(Date.now())); out.push(t('Account') + ': ' + s.email);
    out.push(t('This file lists what the service holds for this account. Packet captures are never sent to the service, so none are in it.'));
    await part('Sign-in record', async function () {
      var lk = await post('lookup', { idToken: await token() }), u = lk && lk.users && lk.users[0];
      if (!u) { res.missing.push(t('Sign-in record')); out.push('  ' + t('Could not be read.')); return; }
      out.push('  email: ' + u.email); out.push('  emailVerified: ' + !!u.emailVerified); if (u.createdAt) out.push('  createdAt: ' + fmtWhen(Number(u.createdAt))); if (u.lastLoginAt) out.push('  lastLoginAt: ' + fmtWhen(Number(u.lastLoginAt)));
    });
    await part('Profile', async function () {
      var resp;
      try { resp = await window.fetch(docUrl(s.uid), { headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { throw fail('No internet connection. The app still works offline.', 'offline'); }
      if (resp.status === 404) { out.push('  ' + t('Nothing saved.')); return; }
      var d = await resp.json().catch(function () { return {}; }); if (!resp.ok) throw fail(mapError(d && d.error && d.error.status), '');
      var pd = plainDoc(d), pr = null; try { pr = JSON.parse(pd.prefs || 'null'); } catch (e) { pr = null; }
      kv(pd, ['prefs']).forEach(function (l) { out.push(l); });
      if (pr) { out.push('  ' + t('Saved filters') + ' (' + (pr.filters || []).length + '):'); (pr.filters || []).forEach(function (f) { out.push('    ' + f); }); out.push('  ' + t('Language') + ': ' + pr.lang); }
    });
    await part('Devices', async function () {
      var devs = await listSub('devices'); if (!devs.length) { out.push('  ' + t('Nothing saved.')); return; }
      devs.forEach(function (x) { out.push('  - ' + showLabel(x.label) + (x.id === deviceId() ? ' (' + t('This device') + ')' : '')); kv(x, ['label']).forEach(function (l) { out.push('  ' + l); }); });
    });
    await part('Account events', async function () {
      var evs = await listSub('events'); if (!evs.length) { out.push('  ' + t('Nothing saved.')); return; }
      evs.forEach(function (x) { out.push('  -'); kv(x).forEach(function (l) { out.push('  ' + l); }); });
    });
    await part('Support messages', async function () {
      var sup = await supportMessages(); if (!sup.length) { out.push('  ' + t('Nothing saved.')); return; }
      sup.forEach(function (x) { out.push('  -'); kv(x).forEach(function (l) { out.push('  ' + l); }); });
    });
    await part('Shared reports', async function () {
      if (!cfg.otpUrl) { out.push('  ' + t('Nothing saved.')); return; }
      var sh = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + '/share/list', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: '{}' });
      var sj = await sh.json(); if (!sh.ok || !sj.ok) throw new Error('x');
      if (!(sj.items || []).length) { out.push('  ' + t('Nothing saved.')); return; }
      (sj.items || []).forEach(function (x) { out.push('  - id ' + x.id + ', ' + t('created') + ' ' + fmtWhen(x.c) + ', ' + t('expires') + ' ' + fmtWhen(x.e) + ', ' + t('recipients') + ': ' + (x.r || []).join(', ')); });
    });
    hr('Not in this file');
    out.push('  ' + t('The service also keeps a security log (type of event, time, shortened network address) and copies of contact-form messages for the team. Only the service can read those, so they are not in this file.'));
    if (res.missing.length) out.splice(4, 0, '', t('Some parts could not be read') + ': ' + res.missing.join(', ') + '. ' + t('Try again with a connection.'));
    return out.join('\n') + '\n';
  }
  async function downloadData() {
    var res = {}, txt = await buildExport(res), name = 'tabshark-my-data-' + new Date().toISOString().slice(0, 10) + '.txt';
    var blob = new window.Blob(['\ufeff' + txt], { type: 'text/plain;charset=utf-8' }), url = window.URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { try { window.URL.revokeObjectURL(url); } catch (e) { /* none */ } }, 1000);
    return { name: name, missing: res.missing };
  }
  /* ---- sync state. Filters have no timestamps of their own, so three small local marks decide what is safe:
     FAT  = when the filters last changed on THIS device (set by the saved-filters list),
     SYT  = when this device last synced successfully,
     SEEN = the cloud copy's updatedAt as of that sync. ---- */
  var FAT = 'tabshark.filters.at', SYT = 'tabshark.sync.at', SEEN = 'tabshark.sync.seen', FMAX = 30;
  function lget(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lset(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* session only */ } }
  function localList() { return localPrefs().filters; }
  /* true when this device has filter changes the cloud has not seen (or a first sync with filters already here) */
  function dirty() { var sy = Number(lget(SYT)) || 0, at = Number(lget(FAT)) || 0; return sy ? at > sy : localList().length > 0; }
  function lastSynced() { var v = Number(lget(SYT)) || 0; return v || 0; }
  function markSynced(seen) { lset(SYT, Math.max(Date.now(), Number(lget(FAT)) || 0)); lset(SEEN, seen || ''); try { document.dispatchEvent(new window.CustomEvent('tabshark:synced')); } catch (e) { /* none */ } }
  async function fetchRemote() {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    var res;
    try { res = await window.fetch(docUrl(s.uid), { headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { if (e.code) throw e; throw fail('No internet connection. The app still works offline.', 'offline'); }
    if (res.status === 404) return null;
    var d = await res.json();
    if (!res.ok) throw fail(mapError(d && d.error && d.error.status), '');
    var upd = d && d.fields && d.fields.updatedAt && d.fields.updatedAt.stringValue || '';
    /* a first sync: the document can exist (profile fields only) without saved prefs, or hold damaged text. That is "nothing saved", not an error. */
    var p = null; try { var raw = d && d.fields && d.fields.prefs && d.fields.prefs.stringValue; p = raw ? JSON.parse(raw) : null; } catch (e) { p = null; }
    if (!p || typeof p !== 'object') return null;
    var f = Array.isArray(p.filters) ? p.filters.filter(function (x) { return typeof x === 'string' && x; }).slice(0, FMAX) : [];
    return { filters: f, lang: p.lang === 'ar' ? 'ar' : 'en', updatedAt: upd };
  }
  /* Merge never reorders what the person has: local order first, then cloud-only items. Anything past the cap is counted, never dropped silently. */
  function mergeLists(local, cloud) {
    var seen = {}, out = [];
    local.concat(cloud).forEach(function (x) { if (!seen[x]) { seen[x] = 1; out.push(x); } });
    return { filters: out.slice(0, FMAX), dropped: Math.max(0, out.length - FMAX) };
  }
  /* upload: writes only when the cloud copy is the one this device last saw (or none). opts.force overwrites on purpose ("keep this device's copy"). */
  async function upload(opts) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    await requireDevice();
    if (!(opts && opts.force)) {
      var r = await fetchRemote();
      if (r && r.updatedAt !== lget(SEEN)) throw fail('The cloud copy is different. Press Download or Merge first.', 'conflict');
    }
    var now = new Date().toISOString();
    var body = { fields: { prefs: { stringValue: JSON.stringify(localPrefs()) }, updatedAt: { stringValue: now } } };
    await call(docUrl(s.uid) + '?updateMask.fieldPaths=prefs&updateMask.fieldPaths=updatedAt', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(body) });
    markSynced(now);
  }
  /* What would a download do? The Account page asks the person first when this device has changes the cloud does not have. */
  async function syncState() {
    await requireDevice();
    var r = await fetchRemote(), local = localList();
    return { remote: r, dirty: dirty(), differs: !!r && JSON.stringify(r.filters) !== JSON.stringify(local), canAsk: !!r && dirty() && JSON.stringify(r.filters) !== JSON.stringify(local) };
  }
  /* mode: 'merge' (default when this device has unsynced changes), 'cloud' (replace on purpose), or omitted = merge if dirty, else take the cloud copy.
     A device with unsynced filters is never silently replaced. */
  async function download(mode) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    await requireDevice();
    var r = await fetchRemote(); if (!r) return null;
    var local = localList(), out = { filters: r.filters, lang: r.lang };
    if (mode !== 'cloud' && dirty() && local.length) {
      var m = mergeLists(local, r.filters);
      try { localStorage.setItem(FKEY, JSON.stringify(m.filters)); } catch (e) { /* session only */ }
      lset(SEEN, r.updatedAt); lset(SYT, Date.now());
      lset(FAT, Date.now() + 1);   /* the merged list is a local change the cloud has not seen yet */
      await upload();
      out = { filters: m.filters, lang: r.lang, merged: true, dropped: m.dropped };
      return out;
    }
    try { localStorage.setItem(FKEY, JSON.stringify(r.filters)); } catch (e) { /* session only */ }
    markSynced(r.updatedAt);
    return out;
  }
  /* Saving a filter uploads it by itself (upload only, never a download). If the cloud moved, nothing is written and the person is told once. */
  var autoTimer = null, autoState = '';
  function autoUpload() {
    if (!enabled() || !session() || (cfg.otpUrl && !devOk)) return;
    if (autoTimer) window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(async function () {
      autoTimer = null; autoState = '';
      try { await upload(); } catch (e) {
        if (e && e.code === 'conflict') { autoState = 'conflict'; try { if (window.TabSharkInternals && window.TabSharkInternals.toast) window.TabSharkInternals.toast(t('The cloud copy is different. Open Account and press Download or Merge first.'), true); } catch (x) { /* none */ } }
      }
      try { document.dispatchEvent(new window.CustomEvent('tabshark:synced')); } catch (e) { /* none */ }
    }, 1500);
  }
  document.addEventListener('tabshark:filters-changed', autoUpload);
  /* Change password while signed in: (1) the current password is checked with Firebase WITHOUT touching this device's session or trust,
     (2) a 6-digit code is emailed to the account address, (3) the code and the new password go through the same Worker route the reset uses.
     This device is then signed out, so the next sign-in uses the new password and the emailed code like every sign-in. */
  async function changePasswordStart(current) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    if (!current) throw fail('Enter your current password first.', 'nocurrent');
    await requireDevice();
    await post('signInWithPassword', { email: s.email, password: String(current), returnSecureToken: false });
    await resetPassword(s.email);
  }
  async function changePasswordFinish(current, code, pw) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    if (String(pw || '').length < 8) throw fail('Password must be at least 8 characters.', 'WEAK_PASSWORD');
    if (pw === current) throw fail('Choose a different password from the current one.', 'same');
    await confirmReset(s.email, code, pw);
    signOut();
  }
  /* Changing the email. The Worker (/email/send, /email/confirm) checks the current password, mails a 6-digit code to the
     NEW address, and only moves the account when that code comes back. The old address is mailed a notice afterwards.
     Both calls carry the trusted device pair, like every other account route. */
  async function mailCall(path, body) {
    var s = session(); if (!s) throw fail('Sign in again.', 'nosession');
    var id = deviceId(), tok = '';
    try { tok = localStorage.getItem(devTokKey(s.uid)) || ''; } catch (e) { /* none */ }
    if (!id || !tok) throw fail('Confirm this device again.', 'device');
    var res, data = {};
    try {
      res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(Object.assign({ deviceId: id, deviceToken: tok }, body || {})) });
    } catch (e) { if (e.code) throw e; throw fail('No internet connection. The app still works offline.', 'offline'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 501 || res.status === 404) throw fail('This is not available right now. Try again later.', 'off');
    if (res.status === 401) throw fail('Sign in again.', 'auth');
    if (data.error === 'wrong') throw fail(wrongCode(data.left), 'wrong');
    var m = {
      bad: 'Enter a valid email address.', same: 'That is already the email on your account.', taken: 'That address already has an account. Use another one.',
      cred: 'The current password is not right.', locked: 'Too many wrong tries. Try again later.', rate: 'Wait a minute before asking for another code.',
      wrong: 'Wrong code.', expired: 'Code expired. Send a new one.', mail_failed: 'Could not send the email. Try again later.',
      not_configured: 'This is not available right now. Try again later.', device: 'Confirm this device again.', server: 'Something went wrong. Try again.'
    };
    if (!res.ok || !data.ok) throw fail(m[data.error] || 'Something went wrong. Try again.', data.error || 'http');
    return data;
  }
  async function changeEmailStart(ne, current) {
    var s = session(); if (!s) throw fail('Sign in again.', 'nosession');
    ne = String(ne || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ne)) throw fail('Enter a valid email address.', 'bad');
    if (ne === String(s.email || '').toLowerCase()) throw fail('That is already the email on your account.', 'same');
    if (!current) throw fail('Enter your current password first.', 'nocurrent');
    await requireDevice();
    return mailCall('/email/send', { newEmail: ne, password: String(current) });
  }
  async function changeEmailFinish(code) {
    var s = session(); if (!s) throw fail('Sign in again.', 'nosession');
    var c = String(code || '').replace(/\D/g, '').slice(0, 6);
    if (c.length !== 6) throw fail('Enter the 6-digit code.', 'bad');
    var r = await mailCall('/email/confirm', { code: c });
    signOut();
    return r;
  }
  /* Deleting: the data goes first and the sign-in last.
     Firestore does not delete a document's subcollections with it, so the devices and events are deleted
     one by one first, then the profile. Doing it in this order means a dropped connection leaves an account
     that still exists and can be finished by pressing again, instead of a profile nobody can ever reach. */
  async function deleteAccount() {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    var tk = await token();
    var del = async function (p) {
      var res;
      try { res = await window.fetch(p, { method: 'DELETE', headers: { Authorization: 'Bearer ' + tk } }); }
      catch (e) { throw fail('No internet connection. Your account is still here; press Delete my account again when you are online.', 'offline'); }
      if (res.status === 404) return;   /* already gone */
      if (!res.ok) throw fail('Your account is still here, but some data could not be deleted. Press Delete my account again to finish.', 'partial');
    };
    var subs = ['devices', 'events'];
    for (var i = 0; i < subs.length; i++) {
      var list = await listSub(subs[i]);
      for (var j = 0; j < list.length; j++) await del(docUrl(s.uid) + '/' + subs[i] + '/' + encodeURIComponent(list[j].id));
    }
    await del(docUrl(s.uid));
    try { await post('delete', { idToken: tk }); }
    catch (e) {
      if (/CREDENTIAL_TOO_OLD/.test(e.code || '')) throw fail('Your data is deleted. For security, sign in again, then press Delete my account to finish.', 'reauth');
      throw fail('Your data is deleted, but the account itself was not. Sign in again and press Delete my account to finish.', 'partial');
    }
    signOut();
  }

  /* ------------------------------ UI -------------------------------- */
  function dlg(body) {
    var old = $('xaccount'); if (old) old.remove();
    var el = document.createElement('div');
    el.id = 'xaccount'; el.className = 'xdlg';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog xaccount" role="dialog" aria-modal="true" aria-label="' + esc(t('Account')) + '">' +
      '<button class="x close" type="button" data-xclose aria-label="' + esc(t('Close')) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<img class="xlogo" src="wordmark.png" alt="TabShark" height="28">' +
      '<h2 class="xtitle">' + esc(t('Account')) + '</h2>' + body + '</div>';
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) el.remove(); });
    document.body.appendChild(el);
    return el;
  }
  var NOTE = function () { return '<p class="xnote">' + esc(t('Only your email, and the saved filters and language you choose to sync, are stored. Packet captures and their contents never leave your device.')) + (required() ? '' : '<br>' + esc(t('The app works fully without an account.'))) + '</p>'; };
  function msg(el, text, ok) { var m = el.querySelector('.xmsg'); if (m) { m.textContent = text; m.className = 'xmsg ' + (ok ? 'ok' : 'err'); } }
  async function run(el, btn, fn, okText) {
    btn.disabled = true; msg(el, t('Please wait...'), true);
    try { var r = await fn(); msg(el, okText ? t(okText) : '', true); return r; }
    catch (e) { msg(el, t(e.message), false); throw e; }
    finally { btn.disabled = false; }
  }
  function show() {
    if (!enabled()) { dlg('<p>' + esc(t('Accounts are not turned on in this build yet.')) + '</p>' + NOTE()); return; }
    if (session()) showAccount(); else showForm();
  }
  function showForm() {
    var el = dlg('<form class="xform" novalidate>' +
      '<label>' + esc(t('Email')) + '<input id="xa-email" type="email" autocomplete="email" dir="ltr"></label>' +
      '<label>' + esc(t('Password')) + '<input id="xa-pass" type="password" autocomplete="current-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"></label>' +
      '<div class="xrow"><button class="btn" id="xa-in" type="submit">' + esc(t('Sign in')) + '</button><button class="btn ghost" id="xa-up" type="button">' + esc(t('Create account')) + '</button></div>' +
      '<button class="mini" id="xa-forgot" type="button">' + esc(t('Forgot password?')) + '</button>' +
      '<div class="xmsg" role="status"></div></form>' + NOTE());
    var email = el.querySelector('#xa-email'), pass = el.querySelector('#xa-pass');
    el.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      run(el, el.querySelector('#xa-in'), function () { return signIn(email.value, pass.value); }).then(showAccount, function () {});
    });
    el.querySelector('#xa-up').addEventListener('click', function () {
      run(el, el.querySelector('#xa-up'), function () { return signUp(email.value, pass.value); }).then(function () { showAccount(true); }, function () {});
    });
    el.querySelector('#xa-forgot').addEventListener('click', function () {
      if (!email.value.trim()) { msg(el, t('Enter your email first.'), false); return; }
      run(el, el.querySelector('#xa-forgot'), function () { return resetPassword(email.value); }, 'Reset email sent. Check your inbox.').catch(function () {});
    });
  }
  function showDevice(justCreated) {
    var el = dlg('<div class="xform"><h3>' + esc(t('Confirm your sign-in')) + '</h3><p>' + esc(t('To sign in, we email you a 6-digit code to confirm it is you.')) + '</p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-dsend" type="button">' + esc(t('Send code')) + '</button></div>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xa-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<div class="xrow"><button class="btn" id="xa-dok" type="button">' + esc(t('Verify')) + '</button><button class="btn ghost sm" id="xa-out" type="button">' + esc(t('Sign out')) + '</button></div>' +
      '<div class="xmsg" role="status"></div></div>');
    var send = el.querySelector('#xa-dsend');
    send.addEventListener('click', function () {
      run(el, send, sendDeviceCode).then(function (r) { send.textContent = t('Resend code'); msg(el, t('Code sent to') + ' ' + r.masked, true); }, function () {});
    });
    el.querySelector('#xa-dok').addEventListener('click', function () {
      run(el, el.querySelector('#xa-dok'), function () { return checkDeviceCode(el.querySelector('#xa-code').value); }).then(function () { showAccount(); msg($('xaccount'), t('Device verified.'), true); }, function () {});
    });
    el.querySelector('#xa-out').addEventListener('click', function () { signOut(); showForm(); });
  }
  var PWDONE = 'Password changed. Sign in again with the new password. On your other devices you may be asked to sign in again too.';
  function showChangePassword() {
    var s = session(); if (!s) { showForm(); return; }
    var el = dlg('<div class="xform"><h3>' + esc(t('Change password')) + '</h3>' +
      '<label>' + esc(t('Current password')) + '<input id="xa-cur" type="password" autocomplete="current-password" dir="ltr"></label>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-pwsend" type="button">' + esc(t('Send me a code')) + '</button></div>' +
      '<div id="xa-pwstep" hidden><p>' + esc(t('We emailed a 6-digit code to')) + ' <b dir="ltr">' + esc(s.email) + '</b></p>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xa-pwcode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<label>' + esc(t('New password')) + '<input id="xa-pwnew" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"></label>' +
      '<div class="xrow"><button class="btn" id="xa-pwok" type="button">' + esc(t('Change password')) + '</button></div></div>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-pwback" type="button">' + esc(t('Back')) + '</button></div><div class="xmsg" role="status"></div></div>');
    var cur = el.querySelector('#xa-cur');
    el.querySelector('#xa-pwback').addEventListener('click', function () { showAccount(); });
    el.querySelector('#xa-pwsend').addEventListener('click', function () {
      run(el, el.querySelector('#xa-pwsend'), function () { return changePasswordStart(cur.value); }).then(function () { el.querySelector('#xa-pwstep').hidden = false; msg(el, t('Reset email sent. Check your inbox.'), true); }, function () {});
    });
    el.querySelector('#xa-pwok').addEventListener('click', function () {
      run(el, el.querySelector('#xa-pwok'), function () { return changePasswordFinish(cur.value, el.querySelector('#xa-pwcode').value, el.querySelector('#xa-pwnew').value); })
        .then(function () { var d = $('xaccount'); if (d) d.remove(); if (required()) { Promise.resolve(gate()).then(function () { if ($('xgate')) msg($('xgate'), t(PWDONE), true); }); } else { showForm(); msg($('xaccount'), t(PWDONE), true); } }, function () {});
    });
  }
  var EMAILDONE = 'Email changed. Sign in again with the new address. We also told the old address about the change.';
  function showChangeEmail() {
    var s = session(); if (!s) { showForm(); return; }
    var el = dlg('<div class="xform"><h3>' + esc(t('Change email')) + '</h3>' +
      '<p class="xnote">' + esc(t('We send a code to the new address. The change happens only after you enter that code. We also email the old address to tell it the email was changed.')) + '</p>' +
      '<p class="xnote">' + esc(t('Signed in as')) + ' <b dir="ltr">' + esc(s.email) + '</b></p>' +
      '<label>' + esc(t('New email')) + '<input id="xa-ne" type="email" autocomplete="email" dir="ltr"></label>' +
      '<label>' + esc(t('Current password')) + '<input id="xa-ecur" type="password" autocomplete="current-password" dir="ltr"></label>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-esend" type="button">' + esc(t('Send me a code')) + '</button></div>' +
      '<div id="xa-estep" hidden><p>' + esc(t('We emailed a 6-digit code to')) + ' <b dir="ltr" id="xa-emask"></b></p>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xa-ecode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<div class="xrow"><button class="btn" id="xa-eok" type="button">' + esc(t('Change email')) + '</button></div></div>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-eback" type="button">' + esc(t('Back')) + '</button></div><div class="xmsg" role="status"></div></div>');
    var ne = el.querySelector('#xa-ne'), cur = el.querySelector('#xa-ecur');
    el.querySelector('#xa-eback').addEventListener('click', function () { showAccount(); });
    el.querySelector('#xa-esend').addEventListener('click', function () {
      run(el, el.querySelector('#xa-esend'), function () { return changeEmailStart(ne.value, cur.value); }).then(function (r) {
        el.querySelector('#xa-emask').textContent = r.masked || '';
        el.querySelector('#xa-estep').hidden = false;
        ne.readOnly = true; cur.readOnly = true;
        msg(el, t('Code sent to') + ' ' + (r.masked || ''), true);
        var c = el.querySelector('#xa-ecode'); if (c) c.focus();
      }, function () {});
    });
    el.querySelector('#xa-eok').addEventListener('click', function () {
      run(el, el.querySelector('#xa-eok'), function () { return changeEmailFinish(el.querySelector('#xa-ecode').value); })
        .then(function () { var d = $('xaccount'); if (d) d.remove(); if (required()) { Promise.resolve(gate()).then(function () { if ($('xgate')) msg($('xgate'), t(EMAILDONE), true); }); } else { showForm(); msg($('xaccount'), t(EMAILDONE), true); } }, function () {});
    });
  }
  async function showAccount(justCreated) {
    var s = session(); if (!s) { showForm(); return; }
    if (cfg.otpUrl) { var ok = true; try { ok = await deviceTrusted(); } catch (e) { ok = !needCode() && e && e.code === 'offline'; } if (!ok) { showDevice(justCreated); return; } }
    var el = dlg('<h3>' + esc(t('Email')) + '</h3><p>' + esc(t('Signed in as')) + ' <b dir="ltr">' + esc(s.email) + '</b></p>' +
      '<p id="xa-ver" class="xver"></p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-send" type="button">' + esc(t('Send verification email')) + '</button><button class="btn ghost sm" id="xa-check" type="button">' + esc(t('Check again')) + '</button></div>' +
      '<h3>' + esc(t('Sync saved filters and language')) + '</h3><p id="xa-last" class="xver"></p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-up2" type="button">' + esc(t('Upload now')) + '</button><button class="btn ghost sm" id="xa-down" type="button">' + esc(t('Download now')) + '</button></div>' +
      '<h3>' + esc(t('Your devices')) + '</h3><p class="xnote">' + esc(t('Removing a device signs it out. It will need a new code the next time it signs in.')) + '</p><div id="xa-devs" class="xdevs"></div>' +
      '<h3>' + esc(t('Your account')) + '</h3><div class="xrow"><button class="btn ghost sm" id="xa-pw" type="button">' + esc(t('Change password')) + '</button><button class="btn ghost sm" id="xa-em" type="button">' + esc(t('Change email')) + '</button><button class="btn ghost sm" id="xa-data" type="button">' + esc(t('Download my data')) + '</button></div>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-out" type="button">' + esc(t('Sign out')) + '</button><button class="btn ghost sm xdanger" id="xa-del" type="button">' + esc(t('Delete my account')) + '</button></div>' +
      '<div class="xmsg" role="status"></div>' + NOTE());
    var ver = el.querySelector('#xa-ver');
    var setVer = function (v) { ver.textContent = v ? t('Email verified') : t('Email not verified yet'); ver.className = 'xver ' + (v ? 'ok' : 'warn'); el.querySelector('#xa-send').hidden = v; el.querySelector('#xa-check').hidden = v; };
    setVer(false);
    /* a check that cannot reach the service is not the person's fault and does not mean the email is unverified: say so, keep the buttons */
    var check = function () {
      var btn = el.querySelector('#xa-check');
      return run(el, btn, isVerified).then(setVer, function (e) {
        if (!e || e.code === 'offline' || e.code === 'net') { ver.textContent = t('Could not check right now.'); ver.className = 'xver warn'; msg(el, t('No internet connection. The app still works offline.'), false); }
      });
    };
    el.querySelector('#xa-check').addEventListener('click', check);
    el.querySelector('#xa-send').addEventListener('click', function () { run(el, el.querySelector('#xa-send'), sendVerification, 'Verification email sent. Open the link in it, then press Check again.').catch(function () {}); });
    var lastEl = el.querySelector('#xa-last');
    var showLast = function () {
      var v = lastSynced(), when = v ? new Date(v).toLocaleString(lang() === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
      lastEl.innerHTML = v ? esc(t('Last synced')) + ': <bdi>' + esc(when) + '</bdi>' : esc(t('Not synced yet.')) + '<br>' + esc(t('Press Upload now to save your filters and language to the cloud.'));
      lastEl.className = 'xver ' + (v && autoState !== 'conflict' ? 'ok' : 'warn');
      if (autoState === 'conflict') lastEl.innerHTML += '<br>' + esc(t('The cloud copy is different. Press Download or Merge first.'));
    };
    showLast();
    var onSynced = function () { if (document.body.contains(el)) showLast(); else document.removeEventListener('tabshark:synced', onSynced); };
    document.addEventListener('tabshark:synced', onSynced);
    el.querySelector('#xa-up2').addEventListener('click', function () { run(el, el.querySelector('#xa-up2'), upload, 'Synced.').then(showLast, function () {}); });
    var finishDown = function (r) {
      if (!r) { msg(el, t('Nothing saved in the cloud yet.'), false); return; }
      if (r.merged) {
        var txt = r.dropped ? (r.dropped === 1 ? t('Merged. {n} filter was left out because only 30 can be saved.') : t('Merged. {n} filters were left out because only 30 can be saved.')).replace('{n}', String(r.dropped)) : t('Merged.');
        msg(el, txt, !r.dropped);
      } else msg(el, t('Synced.'), true);
      showLast();
    };
    var askRow = function () { var o = el.querySelector('#xa-ask'); if (o) o.remove(); };
    el.querySelector('#xa-down').addEventListener('click', function () {
      askRow();
      run(el, el.querySelector('#xa-down'), syncState).then(function (st) {
        if (!st.remote) { msg(el, t('Nothing saved in the cloud yet.'), false); return; }
        if (!st.canAsk) { run(el, el.querySelector('#xa-down'), function () { return download(); }).then(finishDown, function () {}); return; }
        msg(el, t('This device has filters the cloud does not have. What should happen?'), false);
        var row = document.createElement('div'); row.className = 'xrow'; row.id = 'xa-ask';
        row.innerHTML = '<button class="btn sm" id="xa-merge" type="button">' + esc(t('Merge (recommended)')) + '</button><button class="btn ghost sm" id="xa-cloud" type="button">' + esc(t('Use cloud copy')) + '</button><button class="btn ghost sm" id="xa-local" type="button">' + esc(t('Keep this device\'s copy')) + '</button>';
        el.querySelector('.xmsg').before(row);
        var go = function (fn, done) { askRow(); run(el, el.querySelector('#xa-down'), fn).then(done, function () {}); };
        row.querySelector('#xa-merge').addEventListener('click', function () { go(function () { return download('merge'); }, finishDown); });
        row.querySelector('#xa-cloud').addEventListener('click', function () { go(function () { return download('cloud'); }, finishDown); });
        row.querySelector('#xa-local').addEventListener('click', function () { go(function () { return upload({ force: true }); }, function () { msg(el, t('Synced.'), true); showLast(); }); });
      }, function () {});
    });
    el.querySelector('#xa-pw').addEventListener('click', function () { showChangePassword(); });
    var emBtn = el.querySelector('#xa-em');
    /* the change-email routes are written but not deployed yet: the button stays hidden until the Worker is live (cfg.emailChange) */
    if (emBtn) { if (cfg.otpUrl && cfg.emailChange === true) emBtn.addEventListener('click', function () { showChangeEmail(); }); else emBtn.remove(); }
    el.querySelector('#xa-data').addEventListener('click', function () {
      run(el, el.querySelector('#xa-data'), downloadData).then(function (r) {
        if (r && r.missing && r.missing.length) msg(el, t('Data downloaded. Some parts could not be read; they are marked in the file.'), false);
        else msg(el, t('Data downloaded.'), true);
      }, function () {});
    });
    var devBox = el.querySelector('#xa-devs');
    var drawDevices = function () {
      devBox.textContent = t('Loading your devices...');
      listDevices().then(function (list) {
        devBox.innerHTML = '';
        if (!list.length) { devBox.textContent = t('No devices to show yet.'); return; }
        list.forEach(function (d) {
          var row = document.createElement('div'); row.className = 'xdev';
          row.innerHTML = '<div><b>' + esc(t('Signed in from')) + ': <bdi>' + esc(showLabel(d.label) || '?') + '</bdi></b>' + (d.current ? ' <span class="xver ok">' + esc(t('This device')) + '</span>' : '') + '</div>' +
            '<div class="xlast">' + esc(t('Last seen')) + ': <bdi>' + esc(d.lastSeen ? fmtWhen(d.lastSeen) : '-') + '</bdi></div>' +
            (d.current ? '' : '<div class="xrow"><button class="btn ghost sm xdanger" type="button" data-rm="1">' + esc(t('Remove')) + '</button></div>');
          var b = row.querySelector('[data-rm]');
          if (b) b.addEventListener('click', function () {
            if (!window.confirm(t('Remove this device?'))) return;
            run(el, b, function () { return removeDevice(d.id); }, 'Device removed.').then(drawDevices, function () {});
          });
          devBox.appendChild(row);
        });
      }, function () {
        devBox.innerHTML = '<div class="xlast">' + esc(t('Could not load the devices. Try again.')) + '</div>';
        var again = document.createElement('button');
        again.type = 'button'; again.className = 'btn ghost sm'; again.textContent = t('Try again');
        again.addEventListener('click', function () { drawDevices(); });
        devBox.appendChild(again);
      });
    };
    drawDevices();
    el.querySelector('#xa-out').addEventListener('click', function () { signOut(); if (required()) { var d = $('xaccount'); if (d) d.remove(); gate(); } else showForm(); });
    el.querySelector('#xa-del').addEventListener('click', function () {
      if (!window.confirm(t('Delete your account? This removes the account and the copy in the cloud. Captures on this device stay.'))) return;
      run(el, el.querySelector('#xa-del'), deleteAccount).then(function () { if (required()) { var d = $('xaccount'); if (d) d.remove(); gate(); } else { showForm(); msg($('xaccount'), t('Account deleted.'), true); } }, function (e) { if (e && e.code === 'reauth') { signOut(); showForm(); msg($('xaccount'), t(e.message), false); } });
    });
    if (justCreated) msg(el, t('Verification email sent. Open the link in it, then press Check again.'), true); else check();
  }

  /* ---------------- required account (the sign-in gate) ----------------
     The app is locked behind this screen until the user is signed in AND this device passed the emailed code.
     Offline: a device that was verified in the last GRACE_DAYS days keeps working; a first launch needs internet once. */
  var OKEY = 'tabshark.lastok', GRACE_DAYS = 7;
  function markOk() { try { localStorage.setItem(OKEY, String(Date.now())); } catch (e) { /* ok */ } }
  function withinGrace() { try { var v = Number(localStorage.getItem(OKEY) || 0); return v > 0 && Date.now() - v < GRACE_DAYS * 86400000 && Date.now() >= v; } catch (e) { return false; } }
  function required() { return enabled() && cfg.requireAccount !== false; }
  function cleanProfile(p) {
    p = p || {}; var name = String(p.name || '').trim().slice(0, 80), phone = String(p.phone || '').replace(/[\s()-]/g, '');
    if (!name) throw fail('Enter your name.', 'NAME');
    if (phone && !/^\+?\d{6,15}$/.test(phone)) throw fail('Enter a valid phone number or leave it empty.', 'PHONE');
    return { name: name, phone: phone, consent: !!p.consent };
  }
  async function saveProfile(pr) {
    var s = session(), now = new Date().toISOString();
    var f = { email: { stringValue: s.email }, lang: { stringValue: lang() }, name: { stringValue: pr.name }, phone: { stringValue: pr.phone }, channelConsent: { booleanValue: pr.consent }, createdAt: { timestampValue: now }, updatedAt: { timestampValue: now } };
    if (pr.consent) f.channelConsentAt = { timestampValue: now };
    await call(docUrl(s.uid) + '?' + Object.keys(f).map(function (k) { return 'updateMask.fieldPaths=' + k; }).join('&'), { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify({ fields: f }) });
  }
  async function signUpFull(email, pw, profile) {
    var pr = cleanProfile(profile); validate(String(email || '').trim(), pw, true);
    var r = await signUp(email, pw);
    try { await saveProfile(pr); } catch (e) { /* the account exists; the profile can be completed later */ }
    return r;
  }
  /* 'ok' | 'login' | 'device' | 'offline' */
  async function gateState() {
    var s = session(); if (!s) return 'login';
    try { await token(); } catch (e) { if (e.code === 'offline' || e.code === 'down') return withinGrace() ? 'ok' : (e.code === 'down' ? 'down' : 'offline'); signOut(); return 'login'; }
    try { if (!(await deviceTrusted())) return 'device'; } catch (e) { if (e.code === 'offline') return withinGrace() ? 'ok' : 'offline'; if (e.code === 'nodevice') return 'nodevice'; if (e.code === 'device' || e.code === 'auth') return 'device'; return 'unchecked'; }
    if (!reviewAcct) { try { if (!(await isVerified())) return 'activate'; } catch (e) { if (e.code === 'offline' || e.code === 'down') return withinGrace() ? 'ok' : (e.code === 'down' ? 'down' : 'offline'); return 'activate'; } }
    markOk(); return 'ok';
  }
  function lock(on) { var a = $('app'); if (a) { if (on) a.setAttribute('inert', ''); else a.removeAttribute('inert'); } }
  var BRAND = function () {
    var pt = function (h, p) { return '<li><b>' + esc(t(h)) + '</b><span>' + esc(t(p)) + '</span></li>'; };
    return '<aside class="xg-brand"><img class="xlogo" src="wordmark.png" alt="TabShark" height="38">' +
      '<svg class="xg-radar" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="30"/><circle cx="120" cy="120" r="60"/><circle cx="120" cy="120" r="90"/><circle cx="120" cy="120" r="118"/><path d="M120 120 L120 2 A118 118 0 0 1 203 37 Z" class="xg-sweep"/><circle cx="120" cy="120" r="5" class="xg-dot"/><circle cx="165" cy="72" r="5" class="xg-blip"/><circle cx="82" cy="52" r="4" class="xg-blip b2"/></svg>' +
      '<ul class="xg-points">' + pt('Your captures never leave your device', 'Packets are analysed on your computer. Only your account details are stored.') + pt('Safe on every sign-in', 'A short emailed code confirms every sign-in.') + pt('Arabic and English', 'A full interface in both languages, including right-to-left.') + '</ul></aside>';
  };
  function gateShell(body, title, sub) {
    var old = $('xgate'); if (old) old.remove();
    var el = document.createElement('div'); el.id = 'xgate'; el.className = 'xgate'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('Sign in to use TabShark'));
    el.innerHTML = '<div class="xg-wrap">' + BRAND() + '<section class="dialog xdialog xaccount xg-card"><img class="xlogo xg-minilogo" src="wordmark.png" alt="TabShark" height="26"><h2 class="xtitle">' + esc(t(title || 'Sign in to use TabShark')) + '</h2>' +
      '<p class="xg-sub">' + esc(t(sub || 'An account is required to use the app. Packet captures still stay on your device.')) + '</p>' + (body.indexOf('<form') < 0 ? '<div class="xform">' + body + '</div>' : body) + '</section></div>';
    document.body.appendChild(el); lock(true); return el;
  }
  function gateDone() { var g = $('xgate'); if (g) g.remove(); lock(false); var ev; try { ev = new window.CustomEvent('tabshark:unlocked'); document.dispatchEvent(ev); } catch (e) { /* ok */ } }
  function gateLogin(up) {
    var tab = function (isUp) { var cur = isUp === up; return '<button type="button" class="xg-tab' + (cur ? ' on' : '') + '" id="' + (cur ? 'xg-tab-cur' : 'xg-toggle') + '"' + (cur ? ' aria-current="true"' : '') + '>' + esc(t(isUp ? 'Create account' : 'Sign in')) + '</button>'; };
    var el = gateShell('<div class="xg-tabs" role="group">' + tab(false) + tab(true) + '</div><form class="xform" novalidate>' +
      '<label>' + esc(t('Email')) + '<input id="xg-email" type="email" autocomplete="email" dir="ltr"></label>' +
      '<label>' + esc(t('Password')) + '<span class="xg-pw"><input id="xg-pass" type="password" autocomplete="' + (up ? 'new-password' : 'current-password') + '" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"><button type="button" class="xg-eye" id="xg-eye" aria-label="' + esc(t('Show password')) + '">' + esc(t('Show')) + '</button></span></label>' +
      '<div id="xg-extra"' + (up ? '' : ' hidden') + '>' +
      '<label>' + esc(t('Name')) + '<input id="xg-name" maxlength="80" autocomplete="name"></label>' +
      '<label>' + esc(t('Phone number (optional)')) + '<input id="xg-phone" type="tel" maxlength="20" autocomplete="tel" dir="ltr"></label>' +
      '<label class="xcheck"><input id="xg-consent" type="checkbox"> <span>' + esc(t('I agree to join the TabShark app channel (news and updates). You can change this later.')) + '</span></label></div>' +
      '<button class="btn primary xg-go" id="xg-in" type="submit">' + esc(t(up ? 'Create account' : 'Sign in')) + '</button>' +
      (up ? '' : '<button class="mini" id="xg-forgot" type="button">' + esc(t('Forgot password?')) + '</button>') + '<div class="xmsg" role="status"></div></form>' + NOTE(),
      up ? 'Create your free account' : 'Welcome back', up ? 'It takes a minute. Then open any capture.' : 'Sign in to your TabShark account.');
    var email = el.querySelector('#xg-email'), pass = el.querySelector('#xg-pass'), go = el.querySelector('#xg-in');
    el.querySelector('#xg-toggle').addEventListener('click', function () { gateLogin(!up); });
    el.querySelector('#xg-eye').addEventListener('click', function (e) { var on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; e.currentTarget.textContent = t(on ? 'Hide' : 'Show'); });
    el.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var job = up ? function () { return signUpFull(email.value, pass.value, { name: el.querySelector('#xg-name').value, phone: el.querySelector('#xg-phone').value, consent: el.querySelector('#xg-consent').checked }); } : function () { return signIn(email.value, pass.value); };
      run(el, go, job).then(function () { gate(); }, function () {});
    });
    var fg = el.querySelector('#xg-forgot');
    if (fg) fg.addEventListener('click', function () {
      if (!email.value.trim()) { msg(el, t('Enter your email first.'), false); return; }
      run(el, fg, function () { return resetPassword(email.value); }).then(function () { gateReset(email.value.trim()); }, function () {});
    });
  }
  function gateReset(email) {
    var el = gateShell('<p>' + esc(t('We emailed a 6-digit code to')) + ' <b dir="ltr">' + esc(email) + '</b></p>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xg-rcode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<label>' + esc(t('New password')) + '<input id="xg-rpass" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"></label>' +
      '<div class="xrow"><button class="btn primary" id="xg-rok" type="button">' + esc(t('Change password')) + '</button><button class="btn ghost sm" id="xg-rback" type="button">' + esc(t('Back')) + '</button></div><div class="xmsg" role="status"></div>', 'Reset password', 'Enter the code and choose a new password.');
    el.querySelector('#xg-rback').addEventListener('click', function () { gateLogin(false); });
    el.querySelector('#xg-rok').addEventListener('click', function () { run(el, el.querySelector('#xg-rok'), function () { return confirmReset(email, el.querySelector('#xg-rcode').value, el.querySelector('#xg-rpass').value); }).then(function () { gateLogin(false); msg($('xgate'), t('Password changed. Sign in with the new password.'), true); }, function () {}); });
  }
  function gateDevice() {
    var el = gateShell(
      '<div class="xform"><div class="xrow"><button class="btn ghost sm" id="xg-dsend" type="button">' + esc(t('Send code')) + '</button></div>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xg-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<div class="xrow"><button class="btn primary" id="xg-dok" type="button">' + esc(t('Verify')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div><div class="xmsg" role="status"></div></div>', 'Confirm your sign-in', 'To sign in, we email you a 6-digit code to confirm it is you.');
    var send = el.querySelector('#xg-dsend');
    if (needCode()) setTimeout(function () { if (send.isConnected && !el.querySelector('.xmsg.ok')) send.click(); }, 150);
    send.addEventListener('click', function () { run(el, send, sendDeviceCode).then(function (r) { send.textContent = t('Resend code'); msg(el, t('Code sent to') + ' ' + r.masked, true); }, function () {}); });
    el.querySelector('#xg-dok').addEventListener('click', function () { run(el, el.querySelector('#xg-dok'), function () { return checkDeviceCode(el.querySelector('#xg-code').value); }).then(function () { gate(); }, function () {}); });
    el.querySelector('#xg-out').addEventListener('click', function () { signOut(); gate(); });
  }
  function gateActivate() {
    var s0 = session(), em = s0 ? s0.email : '';
    var el = gateShell('<p>' + esc(t('We sent an activation email to')) + ' <b dir="ltr">' + esc(em) + '</b>. ' + esc(t('Open the link in it, then press Continue.')) + '</p>' +
      '<div class="xrow"><button class="btn primary" id="xg-act" type="button">' + esc(t('Continue')) + '</button><button class="btn ghost sm" id="xg-resend" type="button">' + esc(t('Send again')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div><div class="xmsg" role="status"></div>', 'Activate your email', 'An account is required to use the app. Packet captures still stay on your device.');
    el.querySelector('#xg-act').addEventListener('click', function () {
      run(el, el.querySelector('#xg-act'), async function () { if (!(await isVerified())) throw fail('Email not activated yet. Open the link in the email.', 'unverified'); }).then(function () { gate(); }, function () {});
    });
    el.querySelector('#xg-resend').addEventListener('click', function () { run(el, el.querySelector('#xg-resend'), sendVerification, 'Activation email sent.').catch(function () {}); });
    el.querySelector('#xg-out').addEventListener('click', function () { signOut(); gate(); });
  }
  function gateOffline() {
    var el = gateShell('<p class="xmsg err">' + esc(t('Connect to the internet to sign in the first time.')) + '</p><div class="xrow"><button class="btn primary" id="xg-retry" type="button">' + esc(t('Continue')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div>');
    el.querySelector('#xg-retry').addEventListener('click', function () { gate(); });
    el.querySelector('#xg-out').addEventListener('click', function () { signOut(); gate(); });
  }
  function gateNote(msgText) {
    var el = gateShell('<p class="xmsg err">' + esc(t(msgText)) + '</p><div class="xrow"><button class="btn primary" id="xg-retry" type="button">' + esc(t('Try again')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div>');
    el.querySelector('#xg-retry').addEventListener('click', function () { gate(); });
    el.querySelector('#xg-out').addEventListener('click', function () { signOut(); gate(); });
  }
  async function gate() {
    if (!required()) { gateDone(); return 'ok'; }
    var st = await gateState();
    if (st === 'ok') gateDone(); else if (st === 'activate') gateActivate(); else if (st === 'device') gateDevice(); else if (st === 'offline') gateOffline(); else if (st === 'down') gateNote('The account service is not available right now. Try again in a few minutes; your captures stay on this device.'); else if (st === 'unchecked') gateNote("We can't check this device right now. This is not a problem with your code or password. Wait a minute and try again."); else if (st === 'nodevice') gateNote('This device cannot keep its identity because storage is blocked. Allow site storage for TabShark, then try again.'); else { var seen = lget('tabshark.seen'); lset('tabshark.seen', '1'); gateLogin(!seen); }
    return st;
  }
  function addButton() {
    var wrap = $('xbtns'); if (!wrap || $('xb-account')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost sm'; b.type = 'button'; b.id = 'xb-account'; b.textContent = t('Account');
    b.addEventListener('click', show);
    wrap.appendChild(b);
  }
  addButton();
  /* Profile button in the top bar: always visible, shows the first letter of the signed-in email. */
  function profileButton() {
    var help = $('btn-help'); if (!help || !help.parentNode) return;
    var b = $('xb-profile');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'xb-profile'; b.className = 'xprofile';
      b.addEventListener('click', show); help.parentNode.insertBefore(b, help);
    }
    var s = session(), name = s && s.email ? s.email : '';
    if (name) b.textContent = name.charAt(0).toUpperCase();
    else b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>';
    var lbl = t('Profile') + (name ? ': ' + name : '');
    b.title = lbl; b.setAttribute('aria-label', lbl); b.className = 'xprofile' + (name ? ' in' : '');
  }
  profileButton();
  document.addEventListener('tabshark:unlocked', profileButton);
  setInterval(profileButton, 2000);
  if (enabled() && cfg.requireAccount !== false) { lock(true); }
  window.TabSharkAccount = { enabled: enabled, session: session, signUp: signUp, signIn: signIn, signOut: signOut, resetPassword: resetPassword, confirmReset: confirmReset, sendVerification: sendVerification, isVerified: isVerified, upload: upload, download: download, deleteAccount: deleteAccount, syncState: syncState, listDevices: listDevices, removeDevice: removeDevice, buildExport: buildExport, downloadData: downloadData, sendSupport: sendSupport, touchDevice: touchDevice, changePasswordStart: changePasswordStart, changePasswordFinish: changePasswordFinish, deviceTrusted: deviceTrusted, verified: verified, sendDeviceCode: sendDeviceCode, checkDeviceCode: checkDeviceCode, deviceId: deviceId, workerCall: function (path, body) { return deviceCall(path, body); }, tg: tgCall, show: show, localPrefs: localPrefs, cfg: cfg, gate: gate, gateState: gateState, signUpFull: signUpFull, required: required };
  if (required()) gate().catch(function () { gateLogin(false); }); /* runs at startup */
})();
