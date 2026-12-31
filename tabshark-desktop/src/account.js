function tgHref(v){v=String(v||'').trim();if(!v)return '';if(/^https?:\/\/(t|telegram)\.me\//i.test(v))return v;v=v.split('?')[0].split('#')[0].replace(/\/+$/,'');return 'https://t.me/'+v.replace(/^.*[\/@]/,'');}
'use strict';
/* Optional TabShark account: email + password sign-up, email verification, password reset, and sync of
   saved filters and language. Talks to Firebase over its REST API, so no SDK and no secrets are shipped.
   The analyzer never needs this: offline use is unchanged. Packet data is never sent anywhere. */
(function () {
  var cfg = window.TABSHARK_CLOUD || {};
  var SKEY = 'ts.session', SKEY_OLD = 'tabshark.session', FKEY = 'tabshark.filters', LKEY = 'tabshark.lang';
  var AUTH = String(cfg.otpUrl || '').replace(/\/$/, '');
  var IDT = AUTH + '/v1/accounts:';
  var STS = AUTH + '/v1/token';
  var FS = AUTH + '/v1/projects/';
  /* ---- Real Firebase identity for the API ------------------------------------------------------
     The API verifies Firebase ID tokens, and the account service here is the account's own store, so it
     mints a custom token for the signed-in account and the app trades it at Firebase for an ID token.
     uid is unchanged, so plans still match. Set fbIdentity:false in the cloud config and the app goes
     back to the account service's own token exactly as before; nothing else changes with the flag. */
  var FB_API = 'https://identitytoolkit.googleapis.com/v1/accounts:';
  var FB_STS = 'https://securetoken.googleapis.com/v1/token';
  var fbTok = '', fbExp = 0;
  function fbOn() { return !(cfg && cfg.fbIdentity === false); }

  /* The desktop app is a native client: it loads its page over file://, where Turnstile has nothing to
     render into. The service accepts a client header instead of a token on the paths it lists. */
  function desktopClient() { return !!(cfg && cfg.clientHeader && cfg.clientHeader.name); }
  /* One wrapper for every call to the account service. It does two things:
     1. a native client sends the client header on the paths the service lists, in place of a captcha;
     2. a token the service rejects is refreshed once through /v1/token and the call retried, because the
        service's tokens last exactly one hour and an older one answers 401 auth. Without this the person
        sees "sign in again" on a screen that could have kept working. */
  /* A page that has no fetch at all must still load: the wrapper falls back to a call that reports no connection
     instead of throwing while the script is being evaluated. */
  var nativeFetch = typeof window.fetch === 'function' ? window.fetch.bind(window)
    : function () { return Promise.reject(Object.assign(new Error('no fetch'), { code: 'offline' })); };
  var apiBase = AUTH, refreshing = null;
  function forceRefresh() {
    if (!refreshing) {
      refreshing = (async function () {
        idToken = ''; idExp = 0;
        try { await token(); } catch (e) { /* the refresh token is gone too: the caller reports it */ }
        refreshing = null;
      })();
    }
    return refreshing;
  }
  function withClientHeader(h) {
    if (!desktopClient()) return h;
    var out = {};
    try { Object.keys(h || {}).forEach(function (k) { out[k] = h[k]; }); } catch (e) { out = {}; }
    out[cfg.clientHeader.name] = cfg.clientHeader.value || 'desktop';
    return out;
  }
  window.fetch = async function (url, opts) {
    var u = String(url || '');
    var ours = u.indexOf(apiBase) === 0;
    var isTokenCall = u.indexOf(apiBase + '/v1/token') === 0;
    if (ours && desktopClient()) {
      var pth = u.slice(apiBase.length).split('?')[0];
      if (cfg.clientPaths && cfg.clientPaths[pth]) { opts = opts || {}; opts.headers = withClientHeader(opts.headers); }
    }
    var res = await nativeFetch(url, opts);
    if (ours && !isTokenCall && res.status === 401 && !(opts && opts.__retried)) {
      await forceRefresh();
      if (idToken) {
        var o2 = {}; try { Object.keys(opts || {}).forEach(function (k) { o2[k] = opts[k]; }); } catch (e) { o2 = {}; }
        var h2 = {}; try { Object.keys((opts && opts.headers) || {}).forEach(function (k) { h2[k] = opts.headers[k]; }); } catch (e) { h2 = {}; }
        if (h2.Authorization) h2.Authorization = 'Bearer ' + idToken;
        if (desktopClient()) h2 = withClientHeader(h2);
        o2.headers = h2; o2.__retried = true;
        /* the first attempt spent its captcha token; the retry carries a fresh one, or none and lets the service say so */
        if (typeof o2.body === 'string' && o2.body.indexOf('"turnstile"') >= 0) {
          var tk2 = '';
          try { tk2 = await tsToken(); } catch (e) { tk2 = ''; }
          o2.body = o2.body.replace(/"turnstile"\s*:\s*"[^"]*"/, '"turnstile":' + JSON.stringify(tk2));
        }
        return nativeFetch(url, o2);
      }
    }
    return res;
  };
  var $ = function (id) { return document.getElementById(id); };
  var lang = function () { try { return localStorage.getItem(LKEY) === 'ar' ? 'ar' : 'en'; } catch (e) { return 'en'; } };
  var AR = {
    'Caps Lock is on.': 'مفتاح Caps Lock مفعّل.',
    'Just now': 'الآن',
    'Contact the team': 'تواصل مع الفريق',
    'Switch to Arabic': 'التبديل إلى العربية',
    'Your session ended. Sign in again to keep your filters synced.': 'انتهت جلستك. سجّل الدخول مرة أخرى لمتابعة مزامنة الفلاتر.',
    'Not you? Use another email': 'ليس حسابك؟ استخدم بريداً آخر',
    'Send again in': 'إعادة الإرسال خلال',
    'Hide password': 'إخفاء كلمة المرور',
    'Copy': 'نسخ', 'Copied.': 'تم النسخ.', 'Copy the code': 'نسخ الرمز', 'Could not copy. Select the address and copy it yourself.': 'تعذّر النسخ. حدّد العنوان وانسخه بنفسك.',
    'The code works for 10 minutes.': 'الرمز صالح لمدة \u206810\u2069 دقائق.',
    'Strength:': 'القوة:',
    'Weak': 'ضعيفة', 'Fair': 'مقبولة', 'Good': 'جيدة', 'Strong': 'قوية',
    'Profile': 'الملف الشخصي',
    'Account': 'الحساب', 'Sign in': 'تسجيل الدخول', 'Create account': 'إنشاء حساب', 'Sign out': 'تسجيل الخروج',
    'Email': 'البريد الإلكتروني', 'Password': 'كلمة المرور', 'At least 8 characters': '8 أحرف على الأقل',
    'Forgot password?': 'نسيت كلمة المرور؟', 'Reset email sent. Check your inbox.': 'تم إرسال رمز إعادة التعيين. افحص بريدك.',
    'Enter your email first.': 'اكتب بريدك الإلكتروني أولاً.', 'Enter your password.': 'اكتب كلمة المرور.', 'This account is turned off. Contact support.': 'هذا الحساب موقوف. تواصل مع الدعم.', 'If this email has an account, we emailed a 6-digit code to': 'إذا كان لهذا البريد حساب، أرسلنا رمزاً من 6 أرقام إلى',
    'Signed in as': 'مسجّل الدخول باسم', 'Email verified': 'البريد مفعّل', 'Email not verified yet': 'البريد غير مفعّل بعد', 'Checking email...': 'جارٍ التحقق من البريد...',
    'Send activation code': 'إرسال رمز التفعيل', 'Confirm': 'تأكيد',
    'Code sent. Enter the six digits from the email.': 'تم إرسال الرمز. اكتب الأرقام الستة من الرسالة.',
    'Sync saved filters and language': 'مزامنة الفلاتر المحفوظة واللغة', 'Upload now': 'رفع الآن', 'Download now': 'تنزيل الآن',
    'Synced.': 'تمت المزامنة.', 'Synced. The cloud has no filters saved.': 'تمت المزامنة. لا توجد فلاتر محفوظة في السحابة.', 'Synced. 1 filter is now on this device.': 'تمت المزامنة. فلتر واحد الآن على هذا الجهاز.', 'Synced. {n} filters are now on this device.': 'تمت المزامنة. {n} فلاتر الآن على هذا الجهاز.', 'Nothing saved in the cloud yet.': 'لا يوجد شيء محفوظ في السحابة بعد.',
    'Current password': 'كلمة المرور الحالية', 'Confirm new password': 'تأكيد كلمة المرور الجديدة', 'The two passwords do not match.': 'كلمتا المرور غير متطابقتين.', 'Send me a code': 'أرسل لي رمزاً', 'Enter your current password first.': 'اكتب كلمة المرور الحالية أولاً.',
    'Choose a different password from the current one.': 'اختر كلمة مرور مختلفة عن الحالية.',
    'Password changed. Sign in again with the new password. On your other devices you may be asked to sign in again too.': 'تم تغيير كلمة المرور. سجّل الدخول مجدداً بكلمة المرور الجديدة. وقد يُطلب منك تسجيل الدخول مجدداً على أجهزتك الأخرى أيضاً.',
    'Changing your password signs you out on this device. You will sign in again with the new password and a code we email you.': 'تغيير كلمة المرور يسجل خروجك على هذا الجهاز. ستسجل الدخول مجدداً بكلمة المرور الجديدة ورمز نرسله إلى بريدك.',
    'Last synced': 'آخر مزامنة', 'Not synced yet.': 'لم تتم المزامنة بعد.',
    'The cloud copy is different. Press Download now, then choose Merge.': 'النسخة السحابية مختلفة. اضغط تنزيل الآن ثم اختر دمج.',
    'The cloud copy is different. Open Account and press Download now, then choose Merge.': 'النسخة السحابية مختلفة. افتح الحساب واضغط تنزيل الآن ثم اختر دمج.',
    'This device has filters the cloud does not have. What should happen?': 'على هذا الجهاز فلاتر ليست في السحابة. ماذا تريد؟',
    'Account page': 'صفحة الحساب', 'Copied': 'تم النسخ',
    'Replace the filters on this device with the cloud copy? Anything saved only on this device is lost.': 'استبدال الفلاتر على هذا الجهاز بالنسخة السحابية؟ سيضيع كل ما هو محفوظ على هذا الجهاز فقط.',
    'Replace the cloud copy with the filters on this device? The cloud copy is lost.': 'استبدال النسخة السحابية بفلاتر هذا الجهاز؟ ستضيع النسخة السحابية.', 'Merge (recommended)': 'دمج (موصى به)', 'Use cloud copy': 'استخدام النسخة السحابية', 'Keep this device\'s copy': 'الإبقاء على نسخة هذا الجهاز',
    'Merged. {n} filters were left out because only 30 can be saved.': 'تم الدمج. تم استبعاد {n} فلتر لأن الحد الأقصى المحفوظ 30.',
    'Merged. {n} filter was left out because only 30 can be saved.': 'تم الدمج. تم استبعاد فلتر واحد لأن الحد الأقصى المحفوظ 30.',
    'Merged.': 'تم الدمج.',
    'Your devices': 'أجهزتك', 'Removing a device signs it out. It will need a new code the next time it signs in.': 'إزالة الجهاز تسجل خروجه. سيحتاج إلى رمز جديد في المرة القادمة التي يسجل فيها الدخول.',
    'Signed in from': 'تم تسجيل الدخول من', 'Last seen': 'آخر ظهور', 'This device': 'هذا الجهاز', 'Remove': 'إزالة', 'Remove this device?': 'إزالة هذا الجهاز؟',
    'Unknown device': 'جهاز غير معروف', 'Never signed in': 'لم يسجل الدخول بعد', 'Remove {device}': 'إزالة {device}', 'this device': 'هذا الجهاز',
    'Remove {device}? It will need a new code the next time it signs in.': 'إزالة {device}؟ سيحتاج إلى رمز جديد في المرة القادمة التي يسجل فيها الدخول.',
    'You cannot remove the device you are using. Sign out instead.': 'لا يمكنك إزالة الجهاز الذي تستخدمه. سجّل الخروج بدلاً من ذلك.',
    'Device removed.': 'تمت إزالة الجهاز.', 'Device removed. This is the only device signed in now.': 'تمت إزالة الجهاز. هذا هو الجهاز الوحيد المسجل للدخول الآن.', 'No devices to show yet.': 'لا توجد أجهزة لعرضها بعد.', 'Could not load the devices. Try again.': 'تعذر تحميل الأجهزة. حاول مرة أخرى.',
    'Download my data': 'تنزيل بياناتي', 'Preparing your data...': 'جارٍ تجهيز بياناتك...', 'My data': 'بياناتي', 'Created': 'تاريخ الإنشاء', 'Nothing saved.': 'لا يوجد شيء محفوظ.', 'Could not be read.': 'تعذرت القراءة.',
    'Sign-in record': 'سجل تسجيل الدخول', 'Devices': 'الأجهزة', 'Account events': 'أحداث الحساب', 'Support messages': 'رسائل الدعم', 'Shared reports': 'التقارير المشاركة', 'Not in this file': 'غير موجود في هذا الملف',
    'Saved filters': 'الفلاتر المحفوظة', 'Language': 'اللغة', 'created': 'أُنشئ', 'expires': 'ينتهي', 'recipients': 'المستلمون',
    'This file lists what the service holds for this account. Packet captures are never sent to the service, so none are in it.': 'يعرض هذا الملف ما تحتفظ به الخدمة لهذا الحساب. ملفات التقاط الحزم لا تُرسل إلى الخدمة أبداً، لذلك لا يوجد منها شيء هنا.',
    'A shared report is stored on the service, not on this device: anyone who has its link can open it until it expires or you delete your account, which revokes every link.': 'التقرير المشارك محفوظ على الخدمة وليس على هذا الجهاز: أي شخص يملك رابطه يستطيع فتحه حتى ينتهي أجله أو تحذف حسابك، وحذف الحساب يلغي كل الروابط.',
    'The service also keeps a security log (type of event, time, shortened network address) and copies of contact-form messages for the team. Only the service can read those, so they are not in this file.': 'تحتفظ الخدمة أيضاً بسجل أمان (نوع الحدث والوقت وعنوان شبكة مختصر) ونسخ من رسائل نموذج التواصل للفريق. الخدمة فقط تستطيع قراءتها، لذلك ليست في هذا الملف.',
    'Copy email address': 'نسخ عنوان البريد الإلكتروني', 'Email address copied': 'تم نسخ عنوان البريد الإلكتروني',
    'Data downloaded: {file}': 'تم تنزيل البيانات: {file}', 'Could not read: {list}. Those parts are marked in the file.': 'تعذّرت قراءة: {list}. الأجزاء غير المقروءة محدَّدة في الملف.',
    'Your shared report links could not be revoked, so the account was not deleted. Try again in a few minutes.': 'تعذّر إلغاء روابط التقارير المشاركة، لذلك لم يُحذف الحساب. حاول مرة أخرى بعد بضع دقائق.',
    'Arabic': 'العربية', 'English': 'الإنجليزية',
    'The cloud copy is in {lang}. This device stays as it is until you switch.': 'النسخة السحابية باللغة {lang}. يبقى هذا الجهاز كما هو حتى تبدّل.',
    'Switch to {lang}': 'التبديل إلى {lang}',
    'Delete my account': 'حذف حسابي', 'Delete account and cloud data?': 'حذف الحساب والبيانات السحابية؟',
    'Account deleted.': 'تم حذف الحساب.', 'For security, sign in again, then delete your account.': 'لأسباب أمنية، سجّل الدخول مرة أخرى ثم احذف حسابك.',
    'Only your email, and the saved filters and language you choose to sync, are stored. Packet captures and their contents never leave your device.': 'نخزّن بريدك فقط، والفلاتر المحفوظة واللغة التي تختار مزامنتها. ملفات الالتقاط ومحتواها لا تغادر جهازك أبداً.',
    'No internet connection. The app still works offline.': 'لا يوجد اتصال بالإنترنت. التطبيق يعمل بدون إنترنت.',
    'This browser is not the device that asked for the code, so that code cannot be used here. Send a new code.': 'هذا المتصفح ليس الجهاز الذي طلب الكود، لذلك لا يمكن استخدام هذا الكود هنا. اطلب كودًا جديدًا.',
    'Something went wrong. Try again.': 'حدث خطأ. حاول مرة أخرى.',
    'The account service is not available right now. Try again in a few minutes; your captures stay on this device.': 'خدمة الحساب غير متاحة الآن. حاول مرة أخرى بعد دقائق، وملفات الالتقاط تبقى على جهازك.',
    'Wrong email or password.': 'البريد أو كلمة المرور غير صحيحة.',
    'This email already has an account. Sign in instead.': 'هذا البريد لديه حساب بالفعل. سجّل الدخول.',
    'Enter a valid email address.': 'اكتب بريداً إلكترونياً صحيحاً.',
    'Password must be at least 8 characters.': 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.',
    'If the code does not arrive, write to contact@tabshark.cv from this address and we will help.': 'إذا لم يصل الرمز، اكتب إلى contact@tabshark.cv من نفس العنوان وهنساعدك.',
    'Telegram': 'تيليجرام', 'Checking Telegram...': 'جارٍ التحقق من تيليجرام...', 'Get sign-in codes and news in Telegram.': 'احصل على رموز الدخول والأخبار في تيليجرام.',
    'Get a link code': 'احصل على رمز الربط', 'Open the bot': 'افتح البوت', 'Unlink Telegram': 'افصل تيليجرام', 'Codes by Telegram': 'الرموز عبر تيليجرام', 'News': 'الأخبار',
    'Telegram is connected.': 'تيليجرام متصل.', 'Telegram is not available yet. Sign in with your email and password as usual.': 'تيليجرام غير متاح بعد. سجّل الدخول ببريدك وكلمة المرور كالمعتاد.', 'Telegram is not set up for this account.': 'تيليجرام غير مهيأ لهذا الحساب.',
    'Confirm this device again.': 'أكّد هذا الجهاز مرة أخرى.', 'Wait a minute and try again.': 'انتظر دقيقة ثم حاول مرة أخرى.', 'Try again in a moment.': 'حاول بعد لحظات.',
    'Confirm your email first.': 'أكّد بريدك أولاً.', 'Sign in again.': 'سجّل الدخول مرة أخرى.', 'Enter this code in the bot within ten minutes.': 'اكتب هذا الرمز في البوت خلال عشر دقائق.', 'Telegram is unlinked.': 'تم فصل تيليجرام.', 'Saved.': 'تم الحفظ.',
    'Too many tries. Wait a few minutes.': 'محاولات كثيرة. انتظر بضع دقائق.',
    'Email sign-in is turned off for now. Try again later or contact the team.': 'تسجيل الدخول بالبريد متوقف حالياً. حاول لاحقاً أو تواصل مع الفريق.',
    'This account no longer exists. Create a new one or contact the team.': 'هذا الحساب لم يعد موجوداً. أنشئ حساباً جديداً أو تواصل مع الفريق.',
    'Confirm your sign-in': 'تأكيد تسجيل الدخول', 'To sign in, we email you a 6-digit code to confirm it is you.': 'لتسجيل الدخول سنرسل رمزاً من 6 أرقام على بريدك للتأكد أنه أنت.',
    'Send code': 'إرسال الرمز', 'Resend code': 'إعادة إرسال الرمز', 'Verify': 'تأكيد', '6-digit code': 'الرمز (6 أرقام)',
    'Code sent to': 'تم إرسال الرمز إلى', 'Verify this device first.': 'أكّد هذا الجهاز أولاً.',
    'Wrong code.': 'الرمز غير صحيح.', 'Code expired. Send a new one.': 'انتهت صلاحية الرمز. أرسل رمزاً جديداً.',
    'Too many wrong codes. Send a new one.': 'محاولات خاطئة كثيرة. أرسل رمزاً جديداً.', 'Wait a minute before sending another code.': 'انتظر دقيقة قبل إرسال رمز آخر.',
    'Could not send the email. Try again later.': 'تعذر إرسال الرسالة. حاول لاحقاً.', 'Device verified.': 'تم تأكيد الجهاز.',
    'Sign in to use TabShark': 'سجّل الدخول لاستخدام TabShark', 'An account is required to use the app. Packet captures still stay on your device.': 'الحساب مطلوب لاستخدام التطبيق. ملفات الالتقاط تبقى على جهازك.',
    'Name': 'الاسم', 'Phone number (optional)': 'رقم الهاتف (اختياري)', 'I agree to join the TabShark app channel (news and updates). You can change this later.': 'أوافق على الانضمام إلى قناة تطبيق TabShark (أخبار وتحديثات). يمكنك تغيير ذلك لاحقاً.',
    'Enter your name.': 'اكتب اسمك.', 'Enter a valid phone number or leave it empty.': 'اكتب رقم هاتف صحيحاً أو اتركه فارغاً.',
    'Connect to the internet to sign in the first time.': 'اتصل بالإنترنت لتسجيل الدخول أول مرة.', 'We could not reach the account service. Check your connection, then try again.': 'لم نتمكن من الوصول إلى خدمة الحساب. تحقق من اتصالك ثم حاول مرة أخرى.',
    'Could not reach the account service. Check your connection and try again.': 'تعذّر الوصول إلى خدمة الحساب. تحقّق من اتصالك وحاول مرة أخرى.', 'This account is blocked. Contact the team.': 'هذا الحساب محظور. تواصل مع الفريق.',
    'Continue': 'متابعة', 'Reset password': 'إعادة تعيين كلمة المرور', 'We emailed a 6-digit code to': 'أرسلنا رمزاً من 6 أرقام إلى', 'New password': 'كلمة المرور الجديدة', 'Change password': 'تغيير كلمة المرور', 'Back': 'رجوع', 'Password changed. Sign in with the new password.': 'تم تغيير كلمة المرور. سجّل الدخول بكلمة المرور الجديدة.',
    'Welcome back': 'أهلاً بعودتك', 'Sign in to your TabShark account.': 'سجّل الدخول إلى حسابك في TabShark.', 'Create your free account': 'أنشئ حسابك المجاني', 'It takes a minute. Then open any capture.': 'تأخذ دقيقة. بعدها افتح أي ملف التقاط.',
    'Enter the code and choose a new password.': 'اكتب الرمز واختر كلمة مرور جديدة.', 'Show': 'إظهار', 'Hide': 'إخفاء', 'Show password': 'إظهار كلمة المرور',
    'Your captures never leave your device': 'ملفات الالتقاط لا تغادر جهازك أبداً', 'Packets are analysed on your computer. Only your account details are stored.': 'تُحلَّل الحزم على جهازك. نخزّن بيانات حسابك فقط.',
    'Try again': 'حاول مرة أخرى', "We can't check this device right now. This is not a problem with your code or password. Wait a minute and try again.": 'لا يمكننا التحقق من هذا الجهاز الآن. المشكلة ليست في الرمز أو كلمة المرور. انتظر دقيقة وحاول مرة أخرى.', 'This device cannot keep its identity because storage is blocked. Allow site storage for TabShark, then try again.': 'هذا الجهاز لا يستطيع حفظ هويته لأن التخزين محظور. اسمح بتخزين الموقع لـ TabShark ثم حاول مرة أخرى.', 'This device cannot be verified because site storage is blocked. Allow storage for TabShark, then try again.': 'لا يمكن التحقق من هذا الجهاز لأن تخزين الموقع محظور. اسمح بالتخزين لـ TabShark ثم حاول مرة أخرى.',
    'Safe on every sign-in': 'آمن مع كل تسجيل دخول', 'A short emailed code confirms every sign-in.': 'رمز قصير بالبريد يؤكد كل تسجيل دخول.',
    'Arabic and English': 'عربي وإنجليزي', 'A full interface in both languages, including right-to-left.': 'واجهة كاملة باللغتين، بما فيها من اليمين لليسار.',
    'Activate your email': 'فعّل بريدك الإلكتروني', 'To activate your account, we email a 6-digit code to': 'لتفعيل حسابك نرسل رمزاً من 6 أرقام إلى', 'Confirm code': 'تأكيد الرمز', 'We sent an activation email to': 'أرسلنا رسالة التفعيل إلى', 'Open the link in it, then press Continue.': 'افتح الرابط فيها ثم اضغط متابعة.',
    'Not confirmed yet. Enter the six-digit code from the email, then press Confirm.': 'لم يتم التأكيد بعد. اكتب الرمز المكوّن من ستة أرقام من الرسالة، ثم اضغط تأكيد.', 'Send again': 'إرسال مرة أخرى', 'Activation code sent.': 'تم إرسال رسالة التفعيل.',
    'Resend in': 'إعادة الإرسال بعد', 's': 'ث', 'Code is 6 digits.': 'الرمز 6 أرقام.', 'Enter the 6-digit code from the email.': 'اكتب الرمز المكوّن من 6 أرقام من الرسالة.',
    'Change email': 'تغيير البريد الإلكتروني', 'New email': 'البريد الإلكتروني الجديد',
    'Your account': 'حسابك', 'Some parts could not be read': 'بعض الأجزاء تعذرت قراءتها', 'Try again with a connection.': 'حاول مرة أخرى مع وجود اتصال.',
    'No internet connection. Your account is still here; press Delete my account again when you are online.': 'لا يوجد اتصال بالإنترنت. حسابك ما زال موجوداً، اضغط حذف حسابي مرة أخرى عند الاتصال.',
    'Your account is still here, but some data could not be deleted. Press Delete my account again to finish.': 'حسابك ما زال موجوداً، لكن بعض البيانات لم تُحذف. اضغط حذف حسابي مرة أخرى لإكمال الحذف.',
    'Your data is deleted. For security, sign in again, then press Delete my account to finish.': 'تم حذف بياناتك. لأسباب أمنية سجّل الدخول مرة أخرى ثم اضغط حذف حسابي لإكمال الحذف.',
    'Your data is deleted, but the account itself was not. Sign in again and press Delete my account to finish.': 'تم حذف بياناتك، لكن الحساب نفسه لم يُحذف. سجّل الدخول مرة أخرى واضغط حذف حسابي لإكمال الحذف.', 'Loading your devices...': 'جارٍ تحميل أجهزتك...', 'Could not check right now.': 'تعذر التحقق الآن.',
    'Press Upload now to save your filters and language to the cloud.': 'اضغط رفع الآن لحفظ فلاترك ولغتك في السحابة.',
    'Delete your account? This removes the account and the copy in the cloud. Captures on this device stay. This cannot be undone.': 'حذف حسابك؟ سيُحذف الحساب والنسخة السحابية. ملفات الالتقاط على هذا الجهاز تبقى. لا يمكن التراجع عن هذا.', 'Account deleted. Your captures are still on this device.': 'تم حذف الحساب. ملفات الالتقاط ما زالت على هذا الجهاز.', 'You are signed out. Your captures stay on this device.': 'تم تسجيل خروجك. ملفات الالتقاط تبقى على هذا الجهاز.',
    'We send a code to the new address. The change happens only after you enter that code. We also email the old address to tell it the email was changed.': 'نرسل رمزاً إلى العنوان الجديد. لا يتم التغيير إلا بعد كتابة ذلك الرمز. ونرسل أيضاً إلى العنوان القديم لنخبره بأن البريد تغيّر.',
    'That is already the email on your account.': 'هذا هو بريد حسابك بالفعل.', 'That address already has an account. Use another one.': 'هذا العنوان لديه حساب بالفعل. استخدم عنواناً آخر.',
    'The current password is not right.': 'كلمة المرور الحالية غير صحيحة.', 'Too many wrong tries. Try again later.': 'محاولات خاطئة كثيرة. حاول لاحقاً.',
    'Wait a minute before asking for another code.': 'انتظر دقيقة قبل طلب رمز آخر.', 'This is not available right now. Try again later.': 'هذا غير متاح الآن. حاول لاحقاً.',
    'Email changed. Sign in again with the new address. We also told the old address about the change.': 'تم تغيير البريد. سجّل الدخول مجدداً بالعنوان الجديد. وأخبرنا العنوان القديم بالتغيير أيضاً.',
    'Enter the 6-digit code.': 'اكتب الرمز المكوّن من 6 أرقام.',
    'Please wait...': 'يرجى الانتظار...', 'Close': 'إغلاق', 'Cancel': 'إلغاء', 'Yes, delete': 'نعم، احذف', 'Continue with GitHub': 'المتابعة باستخدام GitHub', 'Open GitHub and enter this code:': 'افتح GitHub واكتب هذا الرمز:', 'Open GitHub': 'افتح GitHub', 'Code expired, start again': 'انتهت صلاحية الرمز، ابدأ من جديد', 'Could not start GitHub sign-in. Try again.': 'تعذر بدء تسجيل الدخول بـ GitHub. حاول مرة أخرى.',
  };
  var t = function (s) { return lang() === 'ar' && AR[s] ? AR[s] : s; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var idToken = '', idExp = 0;
  function enabled() { return !!cfg.apiKey; }
  function session() { try { var s = JSON.parse(localStorage.getItem(SKEY) || localStorage.getItem(SKEY_OLD) || 'null'); return s && s.refreshToken && s.uid ? s : null; } catch (e) { return null; } }
  function setSession(s) { try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else { localStorage.removeItem(SKEY); localStorage.removeItem(SKEY_OLD); } } catch (e) { /* session only */ } }

  var ERR = {
    EMAIL_EXISTS: 'This email already has an account. Sign in instead.',
    INVALID_LOGIN_CREDENTIALS: 'Wrong email or password.', INVALID_PASSWORD: 'Wrong email or password.', EMAIL_NOT_FOUND: 'Wrong email or password.',
    INVALID_EMAIL: 'Enter a valid email address.', MISSING_EMAIL: 'Enter a valid email address.',
    WEAK_PASSWORD: 'Password must be at least 8 characters.', MISSING_PASSWORD: 'Password must be at least 8 characters.',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes.', USER_DISABLED: 'This account is turned off. Contact support.',
    /* States a person can understand and act on. Without these the app said "Something went wrong. Try again.",
       which invites retrying something that cannot work until the account side changes. */
    OPERATION_NOT_ALLOWED: 'Email sign-in is turned off for now. Try again later or contact the team.',
    PASSWORD_LOGIN_DISABLED: 'Email sign-in is turned off for now. Try again later or contact the team.',
    TOKEN_EXPIRED: 'Your session ended. Sign in again to keep your filters synced.',
    INVALID_ID_TOKEN: 'Your session ended. Sign in again to keep your filters synced.',
    USER_NOT_FOUND: 'This account no longer exists. Create a new one or contact the team.'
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
  /* The account's own document routes (synced filters, profile) are behind the same device gate the Worker's
     routes use, and the gate reads the pair from these headers. Identity Toolkit calls never carry it: the
     device pair is ours and does not belong at Google. */
  /* The device pair travels in the request body and nowhere else. As a header it would need a CORS preflight, and a
     preflight the service does not answer for those names fails before the request is sent, which is
     indistinguishable from no connection. The body form needs no preflight and cannot be blocked by a config
     mistake, so it is the only form the client uses. */
  function devBody() {
    var id = deviceId(), tok = devTok();
    return id && tok ? { deviceId: id, deviceToken: tok } : {};
  }
  /* The browser reports a blocked request, a CORS refusal, a dropped connection and a dead host with the same
     TypeError, so the only honest thing to say is whether the device itself thinks it is online. Telling a connected
     person to connect to the internet is how tonight's bug stayed hidden for hours. */
  function netFail(msg, alt) {
    var on = true;
    try { on = (typeof navigator === 'undefined') || navigator.onLine !== false; } catch (e) { on = true; }
    if (!on) return fail(msg, 'offline');
    return fail(alt || 'Could not reach the account service. Check your connection and try again.', 'unreachable');
  }
  async function call(url, opts) {
    var res;
    try { res = await window.fetch(url, opts); } catch (e) { throw netFail('No internet connection. The app still works offline.'); }
    var data = {};
    try { data = await res.json(); } catch (e) { /* empty body */ }
    if (!res.ok) {
      /* the device gate answering 'device' means this device has to confirm again; that is a screen, not a failure */
      var de = data && data.error;
      var dcode = typeof de === 'string' ? de : (de && (de.message || de.status)) || '';
      if (res.status === 403 && dcode === 'device') throw fail('Confirm this device again.', 'device');
      var code = dcode; if (res.status >= 500 || /suspended/i.test(code)) throw fail('The account service is not available right now. Try again in a few minutes; your captures stay on this device.', 'down'); throw fail(mapError(code), String(code));
    }
    return data;
  }
  function post(method, body) {
    return call(IDT + method + '?key=' + encodeURIComponent(cfg.apiKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
  function adopt(d, email) {
    idToken = d.idToken || ''; idExp = Date.now() + (Number(d.expiresIn) || 3600) * 1000 - 60000;
    setSession({ uid: d.localId, email: d.email || email, refreshToken: d.refreshToken });
    /* Remember the address, never the password, so the next sign-in on this device only asks for the password. */
    try { var em = String(d.email || email || '').trim(); if (em) localStorage.setItem('tabshark.email', em); } catch (e) { /* none */ }
    /* Signed in: get the Firebase identity for the API in the background; a failure only leaves the old path. */
    if (fbOn()) { fbExchange().catch(function () { /* keep the account-service token */ }); }
    /* The plan is read at boot, before anyone is signed in, so it is read again here once the account
       and its Firebase identity are in place - otherwise the gate keeps saying it could not check. */
    try { if (window.TabSharkPlan && window.TabSharkPlan.refresh) setTimeout(function () { window.TabSharkPlan.refresh(true); }, 1500); } catch (e) { /* none */ }
  }
  function lastEmail() { try { return localStorage.getItem('tabshark.email') || ''; } catch (e) { return ''; } }

  /* ---- GitHub sign-in (desktop) ------------------------------------------------------------------
     The desktop app uses GitHub's device flow: the app asks the worker for a code, the person types it
     on GitHub in their own browser, and the app polls until the worker says it is done. Nothing secret
     ships inside the bundle, there is no redirect URI to register and no local listener to leave open.
     The worker returns the same auth body the password login returns, so everything after this point
     (refresh, device status, the document calls) works without knowing which door was used. ---- */
  function ghHdr() {
    var hdr = { 'Content-Type': 'application/json' };
    try { if (desktopClient() && cfg.clientHeader && cfg.clientHeader.name) hdr[cfg.clientHeader.name] = cfg.clientHeader.value; } catch (e) { /* none */ }
    return hdr;
  }
  async function ghPost(path, body) {
    if (!cfg.otpUrl) throw fail('Could not start GitHub sign-in. Try again.', 'nomail');
    var res, data = {};
    try { res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: ghHdr(), body: JSON.stringify(body || {}) }); }
    catch (e) { throw netFail('No internet connection. The app still works offline.'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status >= 500) throw fail('The account service is not available right now. Try again in a few minutes.', 'down');
    return { status: res.status, data: data || {} };
  }
  async function githubStart() {
    var r = await ghPost('/auth/github/device/start', { deviceId: deviceId(), label: deviceLabel() });
    var d = r.data;
    if (r.status >= 400 || !d.ok || !d.poll || !d.user_code) throw fail('Could not start GitHub sign-in. Try again.', d.error || 'http');
    return d;
  }
  async function githubPoll(poll, devId) {
    var r = await ghPost('/auth/github/device/poll', { poll: poll, deviceId: devId });
    var d = r.data;
    if (d.ok && d.auth && d.auth.localId) {
      adopt(d.auth, d.auth.email);
      try { if (d.auth.deviceToken) localStorage.setItem(devTokKey(d.auth.localId), d.auth.deviceToken); } catch (e) { /* session only */ }
      devOk = true; needCode(false);
      return { done: true };
    }
    return { done: false, status: String(d.status || 'pending'), interval: Number(d.interval) || 0 };
  }
  /* ---- a phone that is signed in lets this computer in (applink.js draws it). The secret stays in this app: the server and
     the phone see its hash, and the ticket that comes back opens nothing without it. ---- */
  var url64 = function (u) { return btoa(String.fromCharCode.apply(null, new Uint8Array(u))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  async function doorPost(path, body) {
    var r; try { r = await window.fetch(PLAN_API + '/v1/link/door' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }); return await r.json(); }
    catch (e) { throw netFail('No internet connection. The app still works offline.'); }
  }
  async function doorStart() {
    var v = url64(crypto.getRandomValues(new Uint8Array(32))), c = url64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))), j = await doorPost('', { c: c });
    if (!j || !j.ok || !j.id || !/^https:\/\/tabshark\.cv\/android\/link#/.test(j.url)) throw fail('Something went wrong. Try again.', j && j.error === 'slow_down' ? 'slow' : 'http');
    return { id: j.id, n: j.n, url: j.url, life: Number(j.life) || 120, v: v };
  }
  async function doorPoll(d) {
    var j = await doorPost('/poll', { id: d.id, v: d.v }); if (!j || !j.ok) return { state: j && j.error === 'denied' ? 'denied' : 'gone' }; if (j.state !== 'go') return { state: j.state };
    var r = await ghPost('/auth/github/ticket', { ticket: j.ticket, deviceId: deviceId(), label: deviceLabel(), verifier: d.v }), a = r.data && r.data.auth;
    if (!a || !a.localId) return { state: 'shut' };
    adopt(a, a.email); try { if (a.deviceToken) localStorage.setItem(devTokKey(a.localId), a.deviceToken); } catch (e) { /* session only */ }
    devOk = true; needCode(false); return { state: 'in' };
  }
  function ghOpen(url) {
    url = String(url || '');
    if (!/^https:\/\//i.test(url)) return;
    try { if (window.tabshark && window.tabshark.openExternal) { window.tabshark.openExternal(url); return; } } catch (e) { /* fall through */ }
    try { window.open(url, '_blank', 'noopener'); } catch (e) { /* none */ }
  }
  /* The sign-in code has to be typed into GitHub, and selection is blocked on purpose, so this
     button is the only way to move it. Same contract as the copy-email button on the account page. */
  function copyText(text, btn) {
    var v = String(text == null ? '' : text);
    if (!v) return;
    var done = function () {
      if (!btn) return;
      var label = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', label);
      btn.textContent = t('Copied.');
      btn.classList.add('ok');
      setTimeout(function () {
        if (!btn.isConnected) return;
        btn.textContent = label;
        btn.classList.remove('ok');
      }, 1400);
    };
    var fb = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = v;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;opacity:0;user-select:text';
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        ta.remove();
        if (ok) done();
      } catch (e) { /* nothing else to try */ }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(v).then(done, fb);
        return;
      }
    } catch (e) { /* fall through to the textarea */ }
    fb();
  }

  async function githubFlow(el, btn) {
    var box = el.querySelector('#xg-gh-box'), stop = false, timer = null;
    btn.disabled = true;
    try {
      var st = await githubStart();
      box.hidden = false;
      box.innerHTML = '<p class="xnote">' + esc(t('Open GitHub and enter this code:')) + '</p>' +
        '<p class="xg-code" dir="ltr"><b>' + esc(st.user_code) + '</b>' +
        '<button class="btn ghost sm xcopy" id="xg-gh-copy" type="button" aria-label="' + esc(t('Copy the code')) + '">' + esc(t('Copy')) + '</button></p>' +
        '<div class="xrow"><button class="btn primary" id="xg-gh-open" type="button">' + esc(t('Open GitHub')) + '</button>' +
        '<button class="btn ghost" id="xg-gh-stop" type="button">' + esc(t('Cancel')) + '</button></div>';
      box.querySelector('#xg-gh-copy').addEventListener('click', function (ev) { copyText(st.user_code, ev.currentTarget); });
      box.querySelector('#xg-gh-open').addEventListener('click', function () { ghOpen(st.verification_uri); });
      box.querySelector('#xg-gh-stop').addEventListener('click', function () { stop = true; box.hidden = true; btn.disabled = false; });
      ghOpen(st.verification_uri);
      var interval = Math.max(5, Number(st.interval) || 5);
      var deadline = Date.now() + (Number(st.expires_in) || 900) * 1000;
      while (!stop && Date.now() < deadline) {
        await new Promise(function (r) { timer = setTimeout(r, interval * 1000); });
        if (stop) return;
        var r2 = await githubPoll(st.poll, deviceId());
        if (r2.done) { box.hidden = true; gate(); return; }
        if (r2.status === 'slow_down') interval += 5;
        else if (r2.status === 'expired') { msg(el, t('Code expired, start again'), false); break; }
        else if (r2.status === 'denied') { msg(el, t('Cancelled'), false); break; }
      }
      if (!stop) { box.hidden = true; btn.disabled = false; }
    } catch (e) {
      box.hidden = true; btn.disabled = false;
      msg(el, (e && e.message) ? e.message : t('Could not start GitHub sign-in. Try again.'), false);
    } finally { if (timer) clearTimeout(timer); }
  }
  /* An expired session used to look like a first visit: the gate said "Welcome back" and nothing
     explained why syncing stopped. Note that the session ended, say so once on the gate, then forget it. */
  var EXKEY = 'ts.expired';
  function expiredTake() { try { var v = localStorage.getItem(EXKEY) || ''; if (v) localStorage.removeItem(EXKEY); return v; } catch (e) { return ''; } }
  function expiredNote() {
    if (!expiredTake()) return '';
    return '<p class="xnote xexpired" role="status">' + esc(t('Your session ended. Sign in again to keep your filters synced.')) + '</p>';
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
    if (!pw) throw fail('Enter your password.', 'MISSING_PASSWORD');
    var d = await post('signInWithPassword', { email: email, password: pw, returnSecureToken: true });
    adopt(d, email);
    /* Every explicit sign-in needs the emailed code, even on a remembered browser. Forget this browser's trust token so the check cannot be skipped
       if sessionStorage is blocked (some in-app browsers), then set the flag. */
    try { var u = session(); if (u) { localStorage.removeItem(devTokKey(u.uid)); localStorage.removeItem(devTokOld(u.uid)); } } catch (e) { /* none */ }
    devOk = false; needCode(true); return session();
  }
  var memNeed = false;
  function needCode(on) { if (on) memNeed = true; else if (on === false) memNeed = false; else if (memNeed) return true; try { if (on) sessionStorage.setItem('ts.needcode', '1'); else if (on === false) sessionStorage.removeItem('ts.needcode'); else return sessionStorage.getItem('ts.needcode') === '1'; } catch (e) { /* none */ } return false; }
  function deviceLabel() { var u = navigator.userAgent || '', b = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser', o = /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad|iOS/.test(u) ? 'iOS' : /Mac OS/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : ''; return b + (o ? ' on ' + o : ''); }
  /* `forget` is the person pressing Sign out, not a session that died: it also drops this device's
     trust token from storage, so nothing that identified the session stays behind on the machine. */
  function signOut(forget) { try { var s0 = session(), a0 = idToken; if (s0 && a0 && Date.now() < idExp && cfg.otpUrl) { window.fetch(cfg.otpUrl.replace(/\/$/, '') + '/auth/signout', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + a0 }, body: JSON.stringify({ deviceId: deviceId(), deviceToken: devTok(), label: deviceLabel() }) }).catch(function () {}); } } catch (e) { /* notice is best effort */ } idToken = ''; idExp = 0; devOk = false; if (forget) { try { if (s0 && s0.uid) { localStorage.removeItem(devTokKey(s0.uid)); localStorage.removeItem(devTokOld(s0.uid)); } } catch (e) { /* none */ } } setSession(null); try { localStorage.removeItem(EXKEY); } catch (e) { /* none */ } }
  async function resetPassword(email) {
    email = String(email || '').trim(); validate(email, '', false);
    await publicCall('/reset/send', { email: email });
  }
  async function confirmReset(email, code, pw) {
    email = String(email || '').trim(); validate(email, pw, true);
    await publicCall('/reset/confirm', { email: email, code: String(code || '').replace(/\D/g, '').slice(0, 6), password: pw });
  }
  /* Verification and reset mails are sent by the TabShark Worker in the TabShark design (never Firebase's plain default mail). */
  /* Activation is a 6-digit code by email, never a link: POST /verify/send mails it, POST /verify/code
     confirms it. Both carry the desktop client header when the app is the caller. */
  /* STOPGAP, not a control. The account service owns the real limit: one code per address every three
     minutes, plus the cap and lock behind it. This only stops one copy of the app from asking twice
     inside three minutes; anyone calling the endpoint directly is not covered by it, which is why it
     says a code just went out rather than claiming to be a limit. */
  var CODE_WAIT_MS = 180 * 1000;
  function codeWaitLeft(kind) {
    try { var last = Number(localStorage.getItem('ts.codewait.' + kind) || 0); if (last && Date.now() - last < CODE_WAIT_MS) return Math.ceil((CODE_WAIT_MS - (Date.now() - last)) / 1000); } catch (e) { /* none */ }
    return 0;
  }
  function codeStamp(kind) { try { localStorage.setItem('ts.codewait.' + kind, String(Date.now())); } catch (e) { /* none */ } }
  function codeTooSoon(kind) {
    var w = codeWaitLeft(kind);
    if (!w) return null;
    return fail('A code went out a moment ago. Wait ' + w + ' seconds before asking for another.', 'rate');
  }
  function sendVerifyCode() {
    var soon = codeTooSoon('verify');
    if (soon) return Promise.reject(soon);
    return deviceCall('/verify/send', { lang: lang() }).then(function (r) { codeStamp('verify'); return r; });
  }
  async function checkVerifyCode(code) {
    var c = cleanCode(code);
    if (c.length !== 6) throw fail('Enter the 6-digit code from the email.', 'wrong');
    await deviceCall('/verify/code', { code: c });
    /* The signed-in token carries the verified flag it was minted with, and the Worker reads that flag on the
       routes that need a verified email (community, shares, AI). Activation changes the account, not the token
       already in hand, so the old one is dropped here: the next call mints a token that says verified. */
    idToken = ''; idExp = 0;
    if (!(await isVerified())) throw fail('Email not activated yet. Enter the code from the email.', 'unverified');
    return true;
  }
  async function sendVerification() {
    if (!cfg.otpUrl) throw fail('Could not send the email. Try again later.', 'nomail');
    await deviceCall('/verify/send', {});
  }
  function devTok() { var s = session(); if (!s) return ''; try { return localStorage.getItem(devTokKey(s.uid)) || localStorage.getItem(devTokOld(s.uid)) || ''; } catch (e) { return ''; } }
  /* Telegram: every call carries the trusted device pair (deviceId + deviceToken), as the Worker requires.
     The Worker is not deployed yet, so a 501 is reported quietly and the card stays out of the way. */
  async function tgCall(path, body) {
    var s = session(); if (!s) throw fail('Sign in again.', 'nosession');
    var id = deviceId(), tok = devTok();
    if (!id || !tok) throw fail('Confirm this device again.', 'device');
    var res, data = {}, auth = await token();
    try {
      res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth }), body: JSON.stringify(Object.assign({ deviceId: id, deviceToken: tok }, body || {})) });
    } catch (e) { throw netFail('No internet connection. The app still works offline.'); }
    /* The Worker is not deployed yet: 501, and a 404 because unknown routes answer 404. Both are the quiet state. */
    if (res.status === 501 || res.status === 404) throw fail('Telegram is not available yet.', 'notdeployed');
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok || !data.ok) {
      var m = { device: 'Confirm this device again.', bad: 'Confirm this device again.', rate: 'Wait a minute and try again.', verify: 'Confirm your email first.', auth: 'Sign in again.', busy: 'Try again in a moment.' };
      throw fail(m[data.error] || 'Something went wrong. Try again.', data.error || 'http');
    }
    return data;
  }

  function addCopy(box) {
    if (!document.getElementById('xa-tg-style')) {
      var st = document.createElement('style'); st.id = 'xa-tg-style';
      st.textContent = '.xtgcode{margin:10px 0;padding:14px 12px;text-align:center;font:700 26px/1.2 TSMono,Consolas,RB,monospace;letter-spacing:.22em;color:var(--text,#fff);background:rgba(255,255,255,.06);border:1px dashed var(--accent,#3ddc97);border-radius:12px;-webkit-user-select:text!important;user-select:text!important}.xtgcode[hidden]{display:none}#xa-tg-copy{font-weight:700}';
      document.head.appendChild(st);
    }
    var b = document.getElementById('xa-tg-copy');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'xa-tg-copy'; b.className = 'btn ghost sm';
      box.parentNode.insertBefore(b, box.nextSibling);
    }
    var rtl = document.documentElement.dir === 'rtl' || /^ar/.test(document.documentElement.lang || '');
    var lab = rtl ? '\u0646\u0633\u062e \u0627\u0644\u0643\u0648\u062f' : t('Copy code'), done = rtl ? '\u062a\u0645 \u0627\u0644\u0646\u0633\u062e' : t('Copied');
    b.textContent = lab; b.hidden = false;
    b.onclick = function () {
      var v = box.textContent || '';
      var ok = function () { b.textContent = done; setTimeout(function () { b.textContent = lab; }, 1800); };
      var fb = function () { try { var ta = document.createElement('textarea'); ta.value = v; ta.style.cssText = 'position:fixed;opacity:0;user-select:text'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); ok(); } catch (e) {} };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok, fb); else fb();
    };
  }
  function wireTg(el) {
    var note = el.querySelector('#xa-tg-note'), bc = el.querySelector('#xa-tg-code'), bo = el.querySelector('#xa-tg-open'),
        bu = el.querySelector('#xa-tg-unlink'), box = el.querySelector('#xa-tg-codebox'),
        pc = el.querySelector('#xa-tg-codes'), pn = el.querySelector('#xa-tg-news'),
        wc = el.querySelector('#xa-tg-prefs'), wn = el.querySelector('#xa-tg-news-wrap');
    if (!note) return;
    var link = '', busy = false;
    function off(text) { [bc, bo, bu, wc, wn].forEach(function (n) { if (n) n.hidden = true; }); if (box) box.hidden = true; note.textContent = text; }
    /* The Worker that carries Telegram is not deployed yet: say what still works instead of leaving a dead card. */
    function offNotYet() { off(t('Telegram is not available yet. Sign in with your email and password as usual.')); }
    function paint(st) {
      var linked = !!(st && st.linked);
      note.textContent = linked ? t('Telegram is connected.') : t('Get sign-in codes and news in Telegram.');
      if (bc) bc.hidden = linked;
      if (bu) bu.hidden = !linked;
      if (wc) wc.hidden = !linked;
      if (wn) wn.hidden = !linked;
      if (bo) { bo.hidden = !link; if (link) bo.setAttribute('href', tgHref(link)); }
      if (pc) pc.checked = !!(st && st.codes);
      if (pn) pn.checked = !!(st && st.news);
    }
    function quiet(e) {
      if (e && e.code === 'notdeployed') return offNotYet();
      if (e && (e.code === 'device' || e.code === 'nosession')) return off(t('Confirm this device again.'));
      off(t('Telegram is not set up for this account.'));
    }
    tgCall('/tg/status', {}).then(function (st) { link = st.link || st.bot || st.botUrl || ''; paint(st); }, quiet);
    if (bc) bc.addEventListener('click', function () {
      run(el, bc, function () { return tgCall('/tg/code', {}); }).then(function (r) {
        link = r.link || r.bot || r.botUrl || link;
        if (box) { box.hidden = false; box.textContent = String(r.code || ''); addCopy(box); }
        if (bo) { bo.hidden = !link; if (link) bo.setAttribute('href', tgHref(link)); }
        msg(el, t('Enter this code in the bot within ten minutes.'), true);
      }, function (e) { if (e && e.code === 'notdeployed') offNotYet(); else msg(el, t(e.message), false); });
    });
    var save = function () {
      if (busy) return;
      busy = true;
      tgCall('/tg/prefs', { codes: !!(pc && pc.checked), news: !!(pn && pn.checked) }).then(function () { msg(el, t('Saved.'), true); busy = false; }, function (e) { busy = false; if (e && e.code === 'notdeployed') offNotYet(); else msg(el, t(e.message), false); });
    };
    if (pc) pc.addEventListener('change', save);
    if (pn) pn.addEventListener('change', save);
    if (bu) bu.addEventListener('click', function () {
      run(el, bu, function () { return tgCall('/tg/unlink', {}); }).then(function () { link = ''; paint({ linked: false }); msg(el, t('Telegram is unlinked.'), true); }, function (e) { if (e && e.code === 'notdeployed') offNotYet(); else msg(el, t(e.message), false); });
    });
  }
  var TS_PATHS = { '/contact': 1, '/email/send': 1, '/reset/send': 1, '/reset/confirm': 1, '/device/send': 1 };
  function TS_SITEKEY() { return (cfg && cfg.turnstileKey) || '0x4AAAAAAG0kfkaKZOjBLIl2'; }
  function tsTarget(path) { return (!desktopClient() && TS_PATHS[path]) ? '/api/ts' + path : cfg.otpUrl.replace(/\/$/, '') + path; }
  /* The widget has to sit in the panel the person is looking at. A widget inside a hidden container measures
     zero, so Turnstile never draws, never answers, and the send button waits forever: the panel that asked for
     the check is therefore chosen by what is on screen, never by the first matching class in the document. */
  function tsVisible(el) {
    if (!el) return false;
    try {
      if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
      var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (r && (r.width || r.height)) return true;
      var cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      return !cs || (cs.display !== 'none' && cs.visibility !== 'hidden');
    } catch (e) { return true; }
  }
  function tsHost() {
    var panels = ['xgate', 'xaccount'];
    for (var i = 0; i < panels.length; i++) {
      var p = document.getElementById(panels[i]);
      if (tsVisible(p)) return p;
    }
    var open = document.querySelectorAll('.xdialog, .xpage, .auth-card, #auth, .card, form');
    for (var j = 0; j < open.length; j++) { if (tsVisible(open[j])) return open[j]; }
    return document.body;
  }
  function tsBoxNew() {
    var el = document.createElement('div');
    el.id = 'x-ts'; el.className = 'cf-turnstile';
    el.setAttribute('data-sitekey', TS_SITEKEY());
    el.setAttribute('data-action', 'auth');
    /* A widget dropped into a container that measures zero never draws, so the box is given height before it is
       attached: the widget itself and the element it sits in. */
    try { el.style.minHeight = '65px'; el.style.width = '100%'; } catch (e) { /* none */ }
    var host = tsHost();
    try { host.style.minHeight = '65px'; } catch (e) { /* none */ }
    host.appendChild(el);
    return el;
  }
  function tsBox() {
    var el = document.getElementById('x-ts');
    return el || tsBoxNew();
  }
  /* Turnstile cannot render into a container that already holds a widget: the second render silently kills the
     first, and from then on the widget never produces a token. So a redraw takes the old container out of the DOM
     and renders into a brand-new one instead. */
  function tsBoxReplace() {
    var old = document.getElementById('x-ts');
    if (old && old.parentNode) { try { old.parentNode.removeChild(old); } catch (e) { /* none */ } }
    return tsBoxNew();
  }
  /* A widget that is slow to solve used to be written off after one 20-second wait, which threw the human-check
     error and dropped the token that arrived a moment later. Two windows instead: if the first runs out the
     widget is reset and redrawn and a second wait begins, so the whole wait is about 40 seconds and the
     human-check message is only what someone sees after both. */
  function tsWaitMs() { return (cfg && cfg.tsWaitMs) || 20000; }
  /* A widget that drew leaves an iframe behind. While that iframe is there the widget is solving, and resetting it
     throws the answer away: both real tokens arrived well after three seconds. Only a widget that never drew may be
     reset and replaced. */
  function tsDrawn(el) { try { return !!(el && el.querySelector && el.querySelector('iframe')); } catch (e) { return false; } }
  function tsToken() {
    return new Promise(function (resolve) {
      var waitMs = tsWaitMs();
      var el = tsBox(), started = Date.now(), done = false, resets = 0;
      var fin = function (v) { if (!done) { done = true; resolve(v || ''); } };
      /* A Turnstile token is single-use: the service records a second send of the same one as "already redeemed".
         So a token is spent the moment it is read, and the container is replaced so the next request has to wait for
         a fresh solve instead of reading the same string again. Replacing rather than resetting keeps reset for the
         one case it is for, a widget that never drew. */
      var consume = function () {
        try { var fresh = tsBoxReplace(); if (fresh) el = fresh; draw(true); } catch (e) { /* the next call draws its own */ }
      };
      var tick = function () {
        var v = '';
        try { v = window.turnstile && el ? (window.turnstile.getResponse(el) || '') : ''; } catch (e) { v = ''; }
        if (v) { consume(); return fin(v); }
        if (Date.now() - started > waitMs) {
          if (resets < 1) {
            resets += 1;
            /* a drawn widget keeps solving: the second window only waits, it never touches the widget */
            if (!tsDrawn(el)) {
              try { if (window.turnstile && el) window.turnstile.reset(el); } catch (e) { /* replaced below */ }
              var fresh = tsBoxReplace(); if (fresh) el = fresh;
              draw(true);
            }
            started = Date.now();
            return setTimeout(tick, 300);
          }
          return fin('');
        }
        setTimeout(tick, 300);
      };
      var draw = function (force) {
        try {
          if (!window.turnstile || !el) return;
          if (el.querySelector('iframe') && !force) return;
          window.turnstile.render(el, { sitekey: el.getAttribute('data-sitekey') || TS_SITEKEY(), action: el.getAttribute('data-action') || 'auth' });
          el.setAttribute('data-rendered', '1');
        } catch (e) { /* rendered */ }
      };
      draw(false);
      /* no Turnstile in this build means no redraw to schedule, and a panel that closed in the meantime has no document left to read */
      setTimeout(function () {
        if (!window.turnstile || typeof document === 'undefined' || !document || !document.getElementById('x-ts')) return;
        /* This kick exists for one case only: a widget that never drew. If an iframe is there it is solving, and
           both tokens tonight arrived well after three seconds, so nothing here may reset it. */
        if (tsDrawn(el)) return;
        var v = ''; try { v = window.turnstile.getResponse(el) || ''; } catch (e) { v = ''; }
        if (v) return;
        try { window.turnstile.reset(el); } catch (e2) { /* replaced below */ }
        var fresh = tsBoxReplace(); if (fresh) el = fresh;
        draw(true);
      }, 3000);
      tick();
    });
  }
  async function tsBody(path, body) {
    if (desktopClient() || !TS_PATHS[path]) return body;
    var tk = await tsToken();
    if (!tk) throw fail('Could not verify you are human. Reload the page and try again.', 'captcha_required');
    return Object.assign({}, body || {}, { turnstile: tk });
  }
  async function publicCall(path, body) {
    if (!cfg.otpUrl) throw fail('Could not send the email. Try again later.', 'nomail');
    var res, data = {};
    body = await tsBody(path, body);
    try { res = await window.fetch(tsTarget(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { if (e && e.code) throw e; throw netFail('No internet connection. The app still works offline.'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok || !data.ok) {
      if (res.status >= 500) throw fail('The account service is not available right now. Try again in a few minutes; your captures stay on this device.', 'down');
      if (data.error === 'captcha_failed' || data.error === 'captcha_required') throw fail('Could not verify you are human. Reload the page and try again.', data.error);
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
  var DKEY = 'ts.device', DKEY_OLD = 'tabshark.device';
  function deviceId() {
    try { var d = localStorage.getItem(DKEY) || localStorage.getItem(DKEY_OLD); if (d && /^[A-Za-z0-9_-]{16,64}$/.test(d)) { localStorage.setItem(DKEY, d); return d; }
      var a = new Uint8Array(18); window.crypto.getRandomValues(a); d = 'd' + Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      localStorage.setItem(DKEY, d); return d; } catch (e) { return ''; }
  }
  var devOk = false;   /* true only after the Worker confirmed this device in this session */
  function verified() { return devOk; }
  function devIdOrFail() { var id = deviceId(); if (!id) throw fail('This device cannot be verified because site storage is blocked. Allow storage for TabShark, then try again.', 'nodevice'); return id; }
  function devTokKey(uid) { return 'ts.devtok.' + uid; }
  function devTokOld(uid) { return 'tabshark.devtok.' + uid; }

  /* Telegram bot: the same Worker routes the web account page uses (tabshark.cv/app/account).
     Every call carries the trusted device pair (deviceId + deviceToken) the Worker requires. */
  /* The worker puts the real wait in the 429 body: 30 s between sends, 8 an hour per address, and six sends per
     three hours before the cap. The app used to throw all of that away and say "wait a minute", so a capped
     person waited a minute, tried again, was told the same thing and concluded the site was broken. */
  function rateWait(w) {
    var s = Number(w); if (!isFinite(s) || s <= 0) s = 60;
    var mins = Math.ceil(s / 60);
    if (lang() === 'ar') {
      /* Arabic counts agree with the noun: one, two, three to ten, and eleven and up each take a different form. */
      var sec = function (n) { return n === 1 ? 'ثانية واحدة' : n === 2 ? 'ثانيتين' : (n >= 3 && n <= 10) ? n + ' ثوانٍ' : n + ' ثانية'; };
      var min = function (n) { return n === 1 ? 'دقيقة واحدة' : n === 2 ? 'دقيقتين' : (n >= 3 && n <= 10) ? n + ' دقائق' : n + ' دقيقة'; };
      if (s <= 90) return 'انتظر ' + sec(Math.max(1, Math.round(s))) + ' قبل إرسال رمز آخر.';
      if (s <= 3600) return 'انتظر ' + min(mins) + ' قبل إرسال رمز آخر.';
      var a = new Date(Date.now() + s * 1000);
      return 'وصلت إلى الحد الأقصى للرموز. يمكنك المحاولة مرة أخرى بعد ' + ('0' + a.getHours()).slice(-2) + ':' + ('0' + a.getMinutes()).slice(-2) + '.';
    }
    if (s <= 90) return 'Wait ' + Math.max(1, Math.round(s)) + ' seconds before sending another code.';
    if (s <= 3600) return 'Wait ' + mins + ' minutes before sending another code.';
    var b = new Date(Date.now() + s * 1000);
    return 'You have hit the code limit. You can try again after ' + ('0' + b.getHours()).slice(-2) + ':' + ('0' + b.getMinutes()).slice(-2) + '.';
  }
  async function deviceCall(path, body) {
    var res, data = {};
    body = Object.assign({}, devBody(), await tsBody(path, body) || {});
    /* Every route the device gate can be switched on for carries the pair: headers for the native client, body
       for the browser, because only the native client can send a custom header without a preflight. */
    try { res = await window.fetch(tsTarget(path), { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }), body: JSON.stringify(body) }); }
    catch (e) { if (e.code) throw e; throw netFail('No internet connection. The app still works offline.'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok || !data.ok) {
      if (res.status >= 500) throw fail('The account service is not available right now. Try again in a few minutes; your captures stay on this device.', 'down');
      if (data.error === 'rate' && data.wait) throw fail(rateWait(data.wait), 'rate');
      if (data.error === 'wrong') throw fail(wrongCode(data.left), 'wrong');
      /* the device gate: this device has to confirm again, which is a screen, not a failure */
      if (res.status === 403 && data.error === 'device') throw fail('Confirm this device again.', 'device');
      var m = { rate: 'Wait a minute before sending another code.', wrong: 'Wrong code.', expired: 'Code expired. Send a new one.', locked: 'Too many wrong codes. Send a new one.', mail_failed: 'Could not send the email. Try again later.', busy: 'Busy. Try again tomorrow.', verify: 'Verify your email first.', auth: 'Sign in again.', device: 'Confirm this device again.' };
      throw fail(m[data.error] || 'Something went wrong. Try again.', data.error || 'http');
    }
    return data;
  }
  var reviewAcct = false;
  async function deviceTrusted() {
    if (!cfg.otpUrl) return true;
    var s = session(); if (!s) return false;
    var tok = ''; try { tok = localStorage.getItem(devTokKey(s.uid)) || localStorage.getItem(devTokOld(s.uid)) || ''; } catch (e) { /* none */ }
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
  /* The code is stored by the service against the device id that asked for it. Keeping that id here lets the check
     tell "this code is old" apart from "this browser is no longer the device that asked", which are different
     things to say and different things for the person to do. */
  var sentDevice = '';
  function sendDeviceCode() {
    var soon = codeTooSoon('device');
    if (soon) return Promise.reject(soon);
    var id = devIdOrFail();
    return deviceCall('/device/send', { deviceId: id, lang: lang() }).then(function (r) { sentDevice = id; codeStamp('device'); return r; });
  }
  /* Arabic and Persian keyboards send their own digits (٠-٩ and ۰-۹). A code typed on one of those is still
     the same six numbers, so they are read as numbers instead of being thrown away. */
  function asciiDigits(v) {
    return String(v || '').replace(/[\u0660-\u0669\u06F0-\u06F9]/g, function (c) {
      var base = c.charCodeAt(0) >= 0x06F0 ? 0x06F0 : 0x0660;
      return String.fromCharCode(48 + (c.charCodeAt(0) - base));
    });
  }
  function cleanCode(v) { return asciiDigits(v).replace(/\D/g, '').slice(0, 6); }
  /* Pasting a whole code email into a 6-digit box: keep the six digits, drop the rest. One delegated
     listener for every one-time-code box (device check, change password, gate reset), so a screen
     added later gets it with no extra code. A short paste is left to the box's own clean-up. */
  document.addEventListener('paste', function (e) {
    var el = e.target;
    if (!el || el.tagName !== 'INPUT' || !el.getAttribute || el.getAttribute('autocomplete') !== 'one-time-code') return;
    var d = e.clipboardData || window.clipboardData; if (!d || !d.getData) return;
    var dig = asciiDigits(d.getData('text') || '').replace(/\D/g, '');
    if (dig.length < 6) return;
    e.preventDefault();
    el.value = dig.slice(0, 6);
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (x) { /* none */ }
  }, true);
  function resetIssue(code, pw) {
    if (cleanCode(code).length !== 6) return 'Enter the 6-digit code from the email.';
    if (String(pw || '').length < 8) return 'Password must be at least 8 characters.';
    return '';
  }
  function cdText(sec) { return sec > 0 ? t('Resend in') + ' ' + isoNum(sec) + ' ' + t('s') : t('Resend code'); }
  /* One welcome mail per account. The account service owns it - /mail/welcome is idempotent and remembers
     that it sent one - so this is only a nudge, never a second mail. It goes out the moment the device is
     trusted, which is the first point at which the account is really in use. */
  function welcomeOnce() {
    try {
      var s0 = session(); if (!s0 || !s0.uid) return;
      var k = 'ts.welcomed.' + s0.uid;
      if (localStorage.getItem(k)) return;
      deviceCall('/mail/welcome', { deviceId: deviceId(), deviceToken: devTok() }).then(function () {
        try { localStorage.setItem(k, '1'); } catch (e) { /* session only */ }
      }, function () { /* best effort: the next trusted open tries again */ });
    } catch (e) { /* none */ }
  }

  async function checkDeviceCode(code) {
    var s = session(); if (!s) throw fail('Sign in', 'nosession');
    var id = devIdOrFail(), d;
    try { d = await deviceCall('/device/check', { deviceId: id, code: cleanCode(code), label: deviceLabel() }); }
    catch (e) {
      /* the service says "expired" when it has no code for this device, which is also what a changed device id
         looks like. Saying "the code expired" there sends the person to the wrong fix. */
      if (e && e.code === 'expired' && sentDevice && sentDevice !== id) throw fail('This browser is not the device that asked for the code, so that code cannot be used here. Send a new code.', 'devicechanged');
      throw e;
    }
    needCode(false);
    try { localStorage.setItem(devTokKey(s.uid), d.deviceToken); } catch (e) { /* session only */ }
    try { await touchDevice(true); } catch (e) { /* the list is a convenience; a failure never blocks sign-in */ }
    welcomeOnce();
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
    try { res = await window.fetch(docUrl(s.uid) + '/' + sub + '?pageSize=100', { headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { if (e.code) throw e; throw netFail('No internet connection. The app still works offline.'); }
    if (res.status === 404) return [];
    var d = await res.json().catch(function () { return {}; });
    if (!res.ok) throw fail(mapError(d && d.error && d.error.status), '');
    return (d.documents || []).map(plainDoc);
  }
  /* A removal that the Worker accepted is final: that device can no longer sign in, even when its list record
     could not be deleted (a dropped connection, or a record the rules will not let the page delete). The ids
     removed here are kept locally so a device that is already signed out is never shown again as if it were
     still signed in, and the leftover record is retried quietly the next time the list is read. */
  var REMKEY = 'tabshark.devrem.';
  function removedIds() {
    var s = session(); if (!s) return [];
    try { var v = JSON.parse(localStorage.getItem(REMKEY + s.uid) || '[]'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }).slice(-50) : []; } catch (e) { return []; }
  }
  function markRemoved(id) {
    var s = session(); if (!s || !id) return;
    var l = removedIds(), x = String(id); if (l.indexOf(x) < 0) l.push(x);
    try { localStorage.setItem(REMKEY + s.uid, JSON.stringify(l.slice(-50))); } catch (e) { /* this session only */ }
  }
  function unmarkRemoved(id) {
    var s = session(); if (!s) return;
    try { localStorage.setItem(REMKEY + s.uid, JSON.stringify(removedIds().filter(function (x) { return x !== String(id); }))); } catch (e) { /* none */ }
  }
  /* drop records of devices this device already removed; used by the list and by the export, so both agree */
  function dropRemoved(devs) {
    var gone = removedIds(); if (!gone.length) return devs;
    return devs.filter(function (d) { return gone.indexOf(String(d.id)) < 0; });
  }
  /* try once more to delete a record that outlived its removal; silent either way */
  function retryDeleteRecord(id) {
    var s = session(); if (!s) return;
    Promise.resolve().then(function () { return token(); }).then(function (tk) {
      return call(devDoc(s.uid, id), { method: 'DELETE', headers: { Authorization: 'Bearer ' + tk } });
    }).then(function () { unmarkRemoved(id); }, function () { /* stays filtered, tried again next time */ });
  }
  async function listDevices() {
    await requireDevice();
    var cur = deviceId(), list = await listSub('devices');
    var gone = removedIds();
    if (gone.length) {
      var leftover = list.filter(function (d) { return gone.indexOf(String(d.id)) >= 0; });
      list = list.filter(function (d) { return gone.indexOf(String(d.id)) < 0; });
      leftover.forEach(function (d) { retryDeleteRecord(d.id); });
      if (!leftover.length) gone.forEach(unmarkRemoved);
    }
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
    var tok = devTok();
    await deviceCall('/device/revoke', { deviceId: id, deviceToken: tok, target: String(target) });
    /* the revoke worked, so the device is signed out from here on; remember that even if the record delete fails */
    markRemoved(target);
    try { await call(devDoc(s.uid, target), { method: 'DELETE', headers: { Authorization: 'Bearer ' + await token() } }); unmarkRemoved(target); } catch (e) { /* the record outlives it; the list keeps it out and retries the delete */ }
  }
  /* Writing to support from inside the app: the same Worker route the website's contact form uses, which
     stores the message for the team and mails the person a receipt. The account email travels with it, so a
     reply can find them. A message is never thrown away by a failed send: the page keeps the text. */
  async function sendSupport(text) {
    var s = session(); if (!s) throw fail('Sign in again, then write to us.', 'nosession');
    var msg = String(text || '').trim();
    if (msg.length < 10) throw fail('Write a little more so we can help: at least 10 characters.', 'short');
    if (msg.length > 3000) throw fail('That is longer than 3000 characters. Please shorten it, or send it in two parts.', 'long');
    if (!cfg.otpUrl) throw fail('Could not send your message.', 'nomail');
    var res, data = {};
    /* /contact only takes mail from a signed-in caller now, so the person's own token travels with the message.
       A session that has ended is a session problem and is reported as one: telling someone to try again in a
       moment on a request that will fail every time sends them round a loop that never ends. */
    var hdr = { 'Content-Type': 'application/json' };
    try { hdr.Authorization = 'Bearer ' + await token(); } catch (e0) { throw fail('Your session ended. Sign in again, then send your message.', 'auth'); }
    try { res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + '/contact', { method: 'POST', headers: hdr, body: JSON.stringify({ name: s.email, email: s.email, message: msg, lang: lang() }) }); }
    catch (e) { throw netFail('No internet connection. Your message is still here; send it when you are online.'); }
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 429) throw fail('Too many messages today. Try again tomorrow.', 'rate');
    if (res.status === 401 || res.status === 403) throw fail('Your session ended. Sign in again, then send your message.', 'auth');
    if (!res.ok || !data.ok) throw fail(res.status >= 500 ? 'The support service is not available right now. Try again in a few minutes.' : 'Could not send your message.', 'http');
    return { ok: true, email: s.email, receipt: !!data.receipt };
  }
  /* ---- Download my data: a plain text file of what the service holds for this account, read with the person's own sign-in. ---- */
  function fmtWhen(v) {
    var d = typeof v === 'number' ? new Date(v) : new Date(String(v)); if (isNaN(d.getTime())) return String(v || '');
    return d.toLocaleString(lang() === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  }
  /* "2 hours ago" for anything from the last week, the full date and time for anything older. The exact
     time stays in the title, so nothing is lost. Arabic has its own one/two/few/many forms, and the
     digits are isolated so a number inside an Arabic sentence cannot flip the direction. */
  function isoNum(n) { return '\u2068' + n + '\u2069'; }
  function arCount(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return few.replace('{n}', isoNum(n));
    return many.replace('{n}', isoNum(n));
  }
  /* What a download did, in a sentence that says how much arrived. Arabic has its own one/two/few/many forms
     and the number is isolated, like the rest of the Arabic counts in this file. */
  function downCount(n) {
    if (!n) return t('Synced. The cloud has no filters saved.');
    if (lang() === 'ar') return t('Synced.') + ' ' + arCount(n, 'فلتر واحد الآن على هذا الجهاز.', 'فلتران الآن على هذا الجهاز.', '{n} فلاتر الآن على هذا الجهاز.', '{n} فلتراً الآن على هذا الجهاز.');
    return n === 1 ? t('Synced. 1 filter is now on this device.') : t('Synced. {n} filters are now on this device.').replace('{n}', n);
  }
  function agoText(n, unit) {
    if (lang() === 'ar') {
      if (unit === 'm') return arCount(n, 'منذ دقيقة', 'منذ دقيقتين', 'منذ {n} دقائق', 'منذ {n} دقيقة');
      if (unit === 'h') return arCount(n, 'منذ ساعة', 'منذ ساعتين', 'منذ {n} ساعات', 'منذ {n} ساعة');
      return arCount(n, 'منذ يوم', 'منذ يومين', 'منذ {n} أيام', 'منذ {n} يوماً');
    }
    var u = unit === 'm' ? (n === 1 ? 'minute' : 'minutes') : unit === 'h' ? (n === 1 ? 'hour' : 'hours') : (n === 1 ? 'day' : 'days');
    return n + ' ' + u + ' ago';
  }
  function fmtAgo(v) {
    var d = typeof v === 'number' ? new Date(v) : new Date(String(v));
    if (isNaN(d.getTime())) return String(v || '');
    var ms = Date.now() - d.getTime(); if (ms < 0) ms = 0;
    var min = Math.floor(ms / 60000);
    if (min < 1) return t('Just now');
    if (min < 60) return agoText(min, 'm');
    var h = Math.floor(min / 60); if (h < 24) return agoText(h, 'h');
    var day = Math.floor(h / 24); if (day < 7) return agoText(day, 'd');
    return fmtWhen(v);
  }
  function kv(o, skip) { return Object.keys(o).filter(function (k) { return k !== 'id' && !(skip || []).includes(k); }).sort().map(function (k) {
    var v = o[k]; if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) v = v + '  (' + fmtWhen(v) + ')'; else if (v && typeof v === 'object') v = JSON.stringify(v);
    return '  ' + k + ': ' + v; }); }
  async function supportMessages() {
    var s = session(), res;
    var q = { structuredQuery: { from: [{ collectionId: 'support' }], where: { fieldFilter: { field: { fieldPath: 'uid' }, op: 'EQUAL', value: { stringValue: s.uid } } }, limit: 100 } };
    try { res = await window.fetch(FS + encodeURIComponent(cfg.projectId) + '/databases/(default)/documents:runQuery', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: JSON.stringify(q) }); } catch (e) { if (e.code) throw e; throw netFail('No internet connection. The app still works offline.'); }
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
      try { resp = await window.fetch(docUrl(s.uid), { headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { throw netFail('No internet connection. The app still works offline.'); }
      if (resp.status === 404) { out.push('  ' + t('Nothing saved.')); return; }
      var d = await resp.json().catch(function () { return {}; }); if (!resp.ok) throw fail(mapError(d && d.error && d.error.status), '');
      var pd = plainDoc(d), pr = null; try { pr = JSON.parse(pd.prefs || 'null'); } catch (e) { pr = null; }
      kv(pd, ['prefs']).forEach(function (l) { out.push(l); });
      if (pr) { out.push('  ' + t('Saved filters') + ' (' + (pr.filters || []).length + '):'); (pr.filters || []).forEach(function (f) { out.push('    ' + f); }); out.push('  ' + t('Language') + ': ' + pr.lang); }
    });
    await part('Devices', async function () {
      var devs = dropRemoved(await listSub('devices')); if (!devs.length) { out.push('  ' + t('Nothing saved.')); return; }
      devs.forEach(function (x) { out.push('  - ' + (showLabel(x.label) || t('Unknown device')) + (x.id === deviceId() ? ' (' + t('This device') + ')' : '')); kv(x, ['label']).forEach(function (l) { out.push('  ' + l); }); });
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
      /* Without the share service there is no way to ask, so the file must not claim there are no shared
         links: the section is marked unreadable and counted, the same way the other sections do it. */
      if (!cfg.otpUrl) throw fail('Could not be read.', 'noservice');
      var sh = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + '/share/list', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }, body: '{}' });
      var sj = await sh.json(); if (!sh.ok || !sj.ok) throw new Error('x');
      if (!(sj.items || []).length) { out.push('  ' + t('Nothing saved.')); return; }
      (sj.items || []).forEach(function (x) { out.push('  - id ' + x.id + ', ' + t('created') + ' ' + fmtWhen(x.c) + ', ' + t('expires') + ' ' + fmtWhen(x.e) + ', ' + t('recipients') + ': ' + (x.r || []).join(', ')); });
    });
    hr('Not in this file');
    out.push('  ' + t('The service also keeps a security log (type of event, time, shortened network address) and copies of contact-form messages for the team. Only the service can read those, so they are not in this file.'));
    out.push('  ' + t('A shared report is stored on the service, not on this device: anyone who has its link can open it until it expires or you delete your account, which revokes every link.'));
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
    try { res = await window.fetch(docUrl(s.uid), { headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { if (e.code) throw e; throw netFail('No internet connection. The app still works offline.'); }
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
      if (r && r.updatedAt !== lget(SEEN)) throw fail('The cloud copy is different. Press Download now, then choose Merge.', 'conflict');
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
  /* One cloud copy, one operation at a time. An auto-upload fired by a filter change and a press on
     Upload or Download queue behind each other instead of interleaving on the same document. */
  var syncChain = Promise.resolve();
  function serial(fn) { var p = syncChain.then(fn); syncChain = p.then(function () {}, function () {}); return p; }
  var syncBusy = false;   /* a sync operation is running or queued, so the two buttons wait */
  function autoUpload() {
    if (!enabled() || !session() || (cfg.otpUrl && !devOk)) return;
    if (autoTimer) window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(async function () {
      autoTimer = null; autoState = '';
      try { await serial(function () { return upload(); }); } catch (e) {
        if (e && e.code === 'conflict') { autoState = 'conflict'; try { if (window.TabSharkInternals && window.TabSharkInternals.toast) window.TabSharkInternals.toast(t('The cloud copy is different. Open Account and press Download now, then choose Merge.'), true); } catch (x) { /* none */ } }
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
    var id = deviceId(), tok = devTok();
    if (!id || !tok) throw fail('Confirm this device again.', 'device');
    var res, data = {};
    try {
      res = await window.fetch(cfg.otpUrl.replace(/\/$/, '') + path, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + await token() }), body: JSON.stringify(Object.assign({ deviceId: id, deviceToken: tok }, body || {})) });
    } catch (e) { if (e.code) throw e; throw netFail('No internet connection. The app still works offline.'); }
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
    /* Shared report links live on the Worker, not in the account documents, so deleting the account never
       touched them: a person who deleted everything still had working links out there. Revoke them first,
       and if that cannot be done, stop before anything is deleted so the account can still be cleaned up. */
    if (cfg.otpUrl) {
      var base = cfg.otpUrl.replace(/\/$/, ''), shRes, shJson = {};
      try { shRes = await window.fetch(base + '/share/list', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: '{}' }); }
      catch (e) { throw netFail('No internet connection. Your account is still here; press Delete my account again when you are online.'); }
      /* 404 and 501 are the Worker without the share routes: there is nothing to revoke. */
      if (shRes.status !== 404 && shRes.status !== 501) {
        try { shJson = await shRes.json(); } catch (e) { shJson = {}; }
        var items = (shRes.ok && shJson && shJson.ok && shJson.items) ? shJson.items : [];
        for (var si = 0; si < items.length; si++) {
          var rv, rj = {};
          try { rv = await window.fetch(base + '/share/revoke', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ id: items[si].id }) }); }
          catch (e) { throw netFail('No internet connection. Your account is still here; press Delete my account again when you are online.'); }
          try { rj = await rv.json(); } catch (e) { rj = {}; }
          /* 404 and 501 mean the route is not deployed. A bare 5xx means it is not answering at all: neither
             is a refusal, so the deletion goes on. A refusal that says so (403, or ok:false) means the link
             may still be live, and that stops the deletion before anything is deleted. */
          if (rv.status === 404 || rv.status === 501) continue;
          if (rv.status >= 500 && !(rj && rj.ok === false)) continue;
          if (!rv.ok || (rj && rj.ok === false)) throw fail('Your shared report links could not be revoked, so the account was not deleted. Try again in a few minutes.', 'shares');
        }
      }
    }
    var del = async function (p) {
      var res;
      try { res = await window.fetch(p, { method: 'DELETE', headers: { Authorization: 'Bearer ' + tk } }); }
      catch (e) { throw netFail('No internet connection. Your account is still here; press Delete my account again when you are online.'); }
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
  /* Keyboard: Escape closes the account dialog, Tab stays inside it, and focus goes back to the button that opened it. */
  var xOpener = null, xKeys = false, xWatch = null;
  function xClose() { var d = $('xaccount'); if (d) d.remove(); }
  /* While the dialog is open the rest of the page is inert: Tab cannot reach it, a click cannot reach it, and a
     screen reader cannot wander into it. aria-modal is only a claim in the markup; inert is what makes it true,
     and it holds even in a browser that never runs the keydown handler below. */
  function xInert(on) {
    var kids = document.body ? document.body.children : [];
    for (var i = 0; i < kids.length; i++) {
      var n = kids[i]; if (!n || n.id === 'xaccount') continue;
      if (on) {
        if (n.hasAttribute('data-xinert')) continue;
        n.setAttribute('data-xinert', '1');
        try { n.inert = true; } catch (e) { n.setAttribute('inert', ''); }
        if (!n.hasAttribute('inert')) n.setAttribute('inert', '');
      } else if (n.hasAttribute('data-xinert')) {
        n.removeAttribute('data-xinert'); n.removeAttribute('inert');
        try { n.inert = false; } catch (e) { /* none */ }
      }
    }
  }
  /* Which controls Tab can reach. A real page answers this from its layout; a DOM with no layout at all answers
     every layout question with "nothing", so fall back to the hidden/display checks rather than deciding the
     dialog has no controls and parking focus on its frame. */
  function xHasLayout(d) { try { return !!(d.body && d.body.getClientRects && d.body.getClientRects().length); } catch (e) { return false; } }
  function xFocusable(d) {
    var laid = xHasLayout(d);
    return [].slice.call(d.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')).filter(function (n) {
      if (n.disabled || n.getAttribute('tabindex') === '-1') return false;
      if (n.type === 'hidden' || n.hidden || (n.closest && n.closest('[hidden]'))) return false;
      var cs = null; try { cs = window.getComputedStyle(n); } catch (e) { cs = null; }
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false;
      if (!laid) return true;
      /* A real page answers the rest with boxes: a control inside a display:none subtree has no rects.
         offsetParent is NOT usable here. The dialog sits in a position:fixed container, and Chrome reports
         offsetParent null for every statically placed child of one, which left the whole dialog with a single
         Tab stop (the absolutely positioned Close button) and Tab going nowhere. */
      return !!(n.getClientRects && n.getClientRects().length);
    });
  }
  function xOnKey(e) {
    var d = $('xaccount'); if (!d) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); xClose(); return; }
    if (e.key !== 'Tab') return;
    e.stopImmediatePropagation();
    var f = xFocusable(d);
    var box = d.querySelector('.xdialog');
    if (!f.length) { e.preventDefault(); if (box) box.focus(); return; }
    var first = f[0], last = f[f.length - 1], a = document.activeElement;
    if (!d.contains(a) || a === box) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
  }
  function xRestore() {
    /* a restore can be queued by a timer and land after the window is gone: no document, nothing to restore */
    if (typeof document === 'undefined' || !document || $('xaccount')) return;
    xInert(false);
    var o = xOpener; xOpener = null;
    if (xKeys) { window.removeEventListener('keydown', xOnKey, true); xKeys = false; }
    if (xWatch) { xWatch.disconnect(); xWatch = null; }
    if (o && o.isConnected && o.focus) { try { o.focus(); } catch (e) { /* none */ } }
  }
  /* Show/Hide on every password box in this dialog, the same control the full-page gate already has.
     One pass over the dialog's fields, so a screen added later gets it with no extra code. */
  /* Show/Hide changes the box, so a screen reader has to hear the state change too, not just a new word. */
  function eyeState(btn, on) {
    if (!btn) return;
    try { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.setAttribute('aria-label', t(on ? 'Hide password' : 'Show password')); } catch (e) { /* none */ }
  }
  function pwEye(inp) {
    if (!inp || !inp.parentNode || (inp.parentNode.classList && inp.parentNode.classList.contains('xg-pw'))) return;
    var wrap = document.createElement('span'); wrap.className = 'xg-pw';
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
    var b = document.createElement('button'); b.type = 'button'; b.className = 'xg-eye';
    b.textContent = t('Show'); b.setAttribute('aria-label', t('Show password'));
    b.addEventListener('click', function () {
      var on = inp.type === 'password';
      inp.type = on ? 'text' : 'password';
      b.textContent = t(on ? 'Hide' : 'Show'); eyeState(b, on);
    });
    wrap.appendChild(b);
  }
  function pwEyes(el) {
    var list = el.querySelectorAll('input[type="password"]');
    for (var i = 0; i < list.length; i++) pwEye(list[i]);
  }
  /* In the dialog the input is dir=ltr while the box is RTL, so the gate's padding rule
     (which is scoped to .xgate) does not keep the dots clear of the toggle. */
  (function () {
    var st = document.createElement('style'); st.id = 'xeye-style';
    st.textContent = 'html.ar .xg-pw input,html[dir="rtl"] .xg-pw input{padding-inline-start:64px;padding-inline-end:10px}';
    (document.head || document.documentElement).appendChild(st);
  })();
  function dlg(body, name) {
    var old = $('xaccount'); if (old) old.remove();
    else { var ae = document.activeElement; xOpener = (ae && ae !== document.body) ? ae : null; }
    var el = document.createElement('div');
    el.id = 'xaccount'; el.className = 'xdlg';
    el.innerHTML = '<div class="scrim" data-xclose></div><div class="dialog xdialog xaccount" role="dialog" aria-modal="true" aria-label="' + esc(t(name || 'Account')) + '">' +
      '<button class="x close" type="button" data-xclose aria-label="' + esc(t('Close')) + '"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<img class="xlogo" src="wordmark.png" alt="TabShark" height="28">' +
      '<h2 class="xtitle">' + esc(t('Account')) + '</h2>' + body + '</div>';
    el.addEventListener('click', function (e) { if (e.target.closest('[data-xclose]')) el.remove(); });
    document.body.appendChild(el);
    xInert(true);
    pwEyes(el);
    var bx = el.querySelector('.xdialog'); if (bx) { bx.setAttribute('tabindex', '-1'); bx.style.outline = 'none'; }
    if (!xKeys) { window.addEventListener('keydown', xOnKey, true); xKeys = true; }
    if (!xWatch && window.MutationObserver) { xWatch = new MutationObserver(function () { Promise.resolve().then(xRestore); }); xWatch.observe(document.body, { childList: true }); }
    if (bx && !el.contains(document.activeElement)) { try { bx.focus(); } catch (e) { /* none */ } }
    setTimeout(function () { if ($('xaccount') !== el || el.contains(document.activeElement) && document.activeElement !== bx) return; var g = el.querySelector('input:not([type=hidden])') || el.querySelector('.x.close'); if (g) { try { g.focus(); } catch (e) { /* none */ } } }, 80);
    return el;
  }
  var NOTE = function () { return '<p class="xnote">' + esc(t('Only your email, and the saved filters and language you choose to sync, are stored. Packet captures and their contents never leave your device.')) + (required() ? '' : '<br>' + esc(t('The app works fully without an account.'))) + '</p>'; };
  function msg(el, text, ok) { var m = el.querySelector('.xmsg'); if (m) { m.textContent = text; m.className = 'xmsg ' + (ok ? 'ok' : 'err'); m.setAttribute('role', ok ? 'status' : 'alert'); } }
  /* The service can tell us the sign-in itself is dead (expired, revoked, account gone). Retrying cannot
     fix that, so the dead account view must not stay up: sign out and land on the sign-in form with the
     reason, where the remembered email makes coming back one password and one code. */
  var DEADSESS = { auth: 1, nosession: 1, TOKEN_EXPIRED: 1, INVALID_ID_TOKEN: 1, INVALID_REFRESH_TOKEN: 1, USER_NOT_FOUND: 1, USER_DISABLED: 1 };
  async function run(el, btn, fn, okText) {
    btn.disabled = true; msg(el, t('Please wait...'), true);
    try { var r = await fn(); msg(el, okText ? t(okText) : '', true); return r; }
    catch (e) {
      if (e && DEADSESS[String(e.code || '').split(' ')[0]] && el.querySelector('#xa-up2')) {
        signOut(); showForm(); msg($('xaccount'), t(e.message), false);
        throw e;
      }
      msg(el, t(e.message), false); throw e;
    }
    finally { btn.disabled = false; }
  }
  function show() {
    if (!enabled()) { dlg('<p>' + esc(t('The account service is not set up in this copy of the app.')) + '</p>' + NOTE()); return; }
    if (session()) showAccount(); else showForm();
  }
  function showForm() {
    var el = dlg(expiredNote() + '<form class="xform" novalidate>' +
      '<label>' + esc(t('Email')) + '<input id="xa-email" type="email" autocomplete="email" dir="ltr"></label>' +'<button type="button" class="xg-notyou" id="xa-notyou" hidden>' + esc(t('Not you? Use another email')) + '</button>' +
      '<label>' + esc(t('Password')) + '<input id="xa-pass" type="password" autocomplete="current-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"></label>' +
      '<div class="xrow"><button class="btn" id="xa-in" type="submit">' + esc(t('Sign in')) + '</button><button class="btn ghost" id="xa-up" type="button">' + esc(t('Create account')) + '</button></div>' +
      '<button class="mini" id="xa-forgot" type="button">' + esc(t('Forgot password?')) + '</button>' +
      '<div class="xmsg" role="status"></div></form>' + NOTE());
    var email = el.querySelector('#xa-email'), pass = el.querySelector('#xa-pass');
    var last = lastEmail(); if (last) email.value = last;
    /* The dialog focuses the first box; when the address is already there the cursor belongs in the password,
       the same rule the full-page gate follows. */
    if (last) setTimeout(function () { try { if (el.isConnected && document.activeElement === email) pass.focus({ preventScroll: true }); } catch (e) { /* none */ } }, 130);
    /* Same escape as the gate: a remembered address on someone else's machine is one press from gone. */
    var nu2 = el.querySelector('#xa-notyou');
    if (last) nu2.hidden = false;
    nu2.addEventListener('click', function () {
      try { localStorage.removeItem('tabshark.email'); } catch (e) { /* none */ }
      email.value = ''; nu2.hidden = true; try { email.focus(); } catch (e2) { /* none */ }
    });
    el.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      run(el, el.querySelector('#xa-in'), function () { return signIn(email.value, pass.value); }).then(showAccount, function (e) {
        /* Put the cursor back where the fix has to happen, the same way the gate does. */
        var m = { INVALID_EMAIL: email, MISSING_EMAIL: email, MISSING_PASSWORD: pass }, f = m[String(e && e.code || '').split(' ')[0]] || pass;
        try { f.focus(); } catch (x) { /* none */ }
      });
    });
    el.querySelector('#xa-up').addEventListener('click', function () {
      run(el, el.querySelector('#xa-up'), function () { return signUp(email.value, pass.value); }).then(function () { showAccount(true); }, function () {});
    });
    el.querySelector('#xa-forgot').addEventListener('click', function () {
      if (!email.value.trim()) { msg(el, t('Enter your email first.'), false); return; }
      run(el, el.querySelector('#xa-forgot'), function () { return resetPassword(email.value); }, 'Reset email sent. Check your inbox.').catch(function () {});
    });
  }
  /* One one-time-code flow, used by both device screens (the in-app dialog and the full-page gate),
     so digits-only, auto-verify, Enter, focus and the 60 s / 30 s countdown cannot drift apart. */
  /* A wait belongs to the tab, not to the screen: reloading inside a countdown must not hand it back, and
     the code screen sends a code when it opens, so a reload that forgot the wait would mail one every time. */
  function coolKey(k) { return 'ts.cool.' + k; }
  function coolLeft(k) { try { var d = Number(sessionStorage.getItem(coolKey(k)) || 0) - Date.now(); return d > 0 ? Math.ceil(d / 1000) : 0; } catch (e) { return 0; } }
  function coolMark(k, sec) { try { sessionStorage.setItem(coolKey(k), String(Date.now() + sec * 1000)); } catch (e) { /* session only */ } }
  function coolClear(k) { try { sessionStorage.removeItem(coolKey(k)); } catch (e) { /* none */ } }
  function otpFlow(el, o) {
    var timer = 0, left = 0, busy = false, K = o.key || 'code';
    function stopTimer() { if (timer) { clearInterval(timer); timer = 0; } }
    function tick() {
      if (left <= 0) { stopTimer(); o.send.disabled = false; o.send.textContent = t('Resend code'); coolClear(K); return; }
      left--; o.send.textContent = cdText(left);
    }
    function cool(sec) {
      stopTimer();
      if (!(sec > 0)) { o.send.disabled = false; o.send.textContent = t('Resend code'); coolClear(K); return; }
      left = sec; o.send.disabled = true; o.send.textContent = cdText(left); coolMark(K, sec);
      timer = setInterval(tick, 1000);
    }
    function verify() {
      if (busy) return;
      var v = cleanCode(o.code.value); o.code.value = v;
      if (v.length !== 6) { msg(el, t('Code is 6 digits.'), false); try { o.code.focus(); } catch (e) { /* none */ } return; }
      busy = true;
      run(el, o.ok, function () { return o.checkFn(v); }).then(function () { busy = false; stopTimer(); o.onDone(); }, function () { busy = false; });
    }
    function ask() {
      if (o.send.disabled) return;
      run(el, o.send, o.sendFn).then(function (r) { msg(el, t('Code sent to') + ' ' + r.masked, true); cool(30); }, function (e) {
        if (e && e.code === 'rate') cool(30);
        else if (e && e.code === 'offline') { o.send.disabled = false; o.send.textContent = t('Send code'); }
        else cool(30);
      });
    }
    o.send.addEventListener('click', ask);
    o.ok.addEventListener('click', verify);
    o.code.addEventListener('input', function () { var v = cleanCode(o.code.value); if (v !== o.code.value) o.code.value = v; if (v.length === 6) verify(); });
    o.code.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); verify(); } });
    try { o.code.focus(); } catch (e) { /* none */ }
    var held = coolLeft(K); if (held > 0) cool(held);
    return { ask: ask, verify: verify, cool: cool, stop: stopTimer };
  }
  function showDevice(justCreated) {
    var el = dlg('<div class="xform"><h3>' + esc(t('Confirm your sign-in')) + '</h3><p>' + esc(t('To sign in, we email you a 6-digit code to confirm it is you.')) + '</p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-dsend" type="button">' + esc(t('Send code')) + '</button></div>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xa-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" dir="ltr" aria-label="' + esc(t('6-digit code')) + '"></label>' +
      '<p class="xnote">' + esc(t('Enter the 6-digit code from the email.')) + ' ' + esc(t('The code works for 10 minutes.')) + '</p>' +
      '<div class="xrow"><button class="btn" id="xa-dok" type="button">' + esc(t('Verify')) + '</button><button class="btn ghost sm" id="xa-out" type="button">' + esc(t('Sign out')) + '</button></div>' +
      '<div class="xmsg" role="status"></div></div>', 'Confirm your sign-in');
    var send = el.querySelector('#xa-dsend'), code = el.querySelector('#xa-code'), ok = el.querySelector('#xa-dok');
    var flow = otpFlow(el, { send: send, code: code, ok: ok, key: 'device', sendFn: sendDeviceCode, checkFn: checkDeviceCode, onDone: function () { showAccount(); msg($('xaccount'), t('Device verified.'), true); } });
    setTimeout(function () { if (send.isConnected && !el.querySelector('.xmsg.ok')) flow.ask(); }, 150);
    el.querySelector('#xa-out').addEventListener('click', function () { flow.stop(); signOut(true); showForm(); });
  }
  var PWDONE = 'Password changed. Sign in again with the new password. On your other devices you may be asked to sign in again too.';
  var PWNOTE = 'Changing your password signs you out on this device. You will sign in again with the new password and a code we email you.';
  function showChangePassword() {
    var s = session(); if (!s) { showForm(); return; }
    var el = dlg('<div class="xform"><h3>' + esc(t('Change password')) + '</h3>' +
      '<p class="xnote">' + esc(t(PWNOTE)) + '</p>' +
      '<label>' + esc(t('Current password')) + '<input id="xa-cur" type="password" autocomplete="current-password" dir="ltr"></label>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-pwsend" type="button">' + esc(t('Send me a code')) + '</button></div>' +
      '<div id="xa-pwstep" hidden><p>' + esc(t('We emailed a 6-digit code to')) + ' <b dir="ltr">' + esc(s.email) + '</b></p>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xa-pwcode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<label>' + esc(t('New password')) + '<input id="xa-pwnew" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"></label>' +
      '<label>' + esc(t('Confirm new password')) + '<input id="xa-pwnew2" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"></label>' +
      '<div class="xrow"><button class="btn" id="xa-pwok" type="button">' + esc(t('Change password')) + '</button></div></div>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-pwback" type="button">' + esc(t('Back')) + '</button></div><div class="xmsg" role="status"></div></div>', 'Change password');
    var cur = el.querySelector('#xa-cur');
    /* One code at a time: the send button waits a minute after a send, and the wait lives in the tab so a reload
       does not hand it back. Same key scheme as the code screens, so the words match. */
    var sendBtn = el.querySelector('#xa-pwsend'), pwTimer = 0, pwLeft = 0;
    var pwCool = function (sec) {
      if (pwTimer) { clearInterval(pwTimer); pwTimer = 0; }
      if (!(sec > 0)) { sendBtn.disabled = false; sendBtn.textContent = t('Send me a code'); coolClear('pw'); return; }
      pwLeft = sec; sendBtn.disabled = true; sendBtn.textContent = cdText(pwLeft); coolMark('pw', sec);
      pwTimer = setInterval(function () {
        if (pwLeft <= 0) { clearInterval(pwTimer); pwTimer = 0; sendBtn.disabled = false; sendBtn.textContent = t('Send me a code'); coolClear('pw'); return; }
        pwLeft--; sendBtn.textContent = cdText(pwLeft);
      }, 1000);
    };
    pwCool(coolLeft('pw'));
    el.querySelector('#xa-pwback').addEventListener('click', function () { showAccount(); });
    el.querySelector('#xa-pwsend').addEventListener('click', function () {
      if (sendBtn.disabled) return;
      run(el, sendBtn, function () { return changePasswordStart(cur.value); }).then(function () { el.querySelector('#xa-pwstep').hidden = false; msg(el, t('Reset email sent. Check your inbox.'), true); pwCool(60); }, function () {});
    });
    el.querySelector('#xa-pwok').addEventListener('click', function () {
      if (el.querySelector('#xa-pwnew2').value !== el.querySelector('#xa-pwnew').value) { msg(el, t('The two passwords do not match.'), false); return; }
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
      '<div class="xrow"><button class="btn ghost sm" id="xa-eback" type="button">' + esc(t('Back')) + '</button></div><div class="xmsg" role="status"></div></div>', 'Change email');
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
    var el = dlg('<h3>' + esc(t('Email')) + '</h3><p>' + esc(t('Signed in as')) + ' <b dir="ltr">' + esc(s.email) + '</b> '
      + '<button class="btn ghost sm" id="xa-copy" type="button" aria-label="' + esc(t('Copy email address')) + '">' + esc(t('Copy')) + '</button></p>' +
      '<p id="xa-ver" class="xver"></p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-send" type="button">' + esc(t('Send activation code')) + '</button><button class="btn ghost sm" id="xa-check" type="button">' + esc(t('Confirm')) + '</button></div>' +
      '<h3>' + esc(t('Sync saved filters and language')) + '</h3><p id="xa-last" class="xver"></p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-up2" type="button">' + esc(t('Upload now')) + '</button><button class="btn ghost sm" id="xa-down" type="button">' + esc(t('Download now')) + '</button></div>' +
      '<h3>' + esc(t('Your devices')) + '</h3><p class="xnote" id="xa-devnote">' + esc(t('Removing a device signs it out. It will need a new code the next time it signs in.')) + '</p><div id="xa-devs" class="xdevs"></div>' +
      '<h3>' + esc(t('Your account')) + '</h3><div class="xrow"><button class="btn ghost sm" id="xa-pw" type="button">' + esc(t('Change password')) + '</button><button class="btn ghost sm" id="xa-em" type="button">' + esc(t('Change email')) + '</button><button class="btn ghost sm" id="xa-data" type="button">' + esc(t('Download my data')) + '</button></div>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-out" type="button">' + esc(t('Sign out')) + '</button><button class="btn ghost sm xdanger" id="xa-del" type="button">' + esc(t('Delete my account')) + '</button></div>' +
      '<h3>' + esc(t('Telegram')) + '</h3>' +
      '<div id="xa-tg" class="xtg"><p class="xnote" id="xa-tg-note">' + esc(t('Checking Telegram...')) + '</p>' +
      '<p id="xa-tg-codebox" class="xtgcode" dir="ltr" hidden></p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xa-tg-code" type="button" hidden>' + esc(t('Get a link code')) + '</button>' +
      '<a class="btn ghost sm" id="xa-tg-page" href="/app/account" target="_blank" rel="noopener">' + esc(t('Account page')) + '</a>' +
      '<a class="btn ghost sm" id="xa-tg-open" target="_blank" rel="noopener" hidden>' + esc(t('Open the bot')) + '</a>' +
      '<button class="btn ghost sm xdanger" id="xa-tg-unlink" type="button" hidden>' + esc(t('Unlink Telegram')) + '</button></div>' +
      '<label class="xcheck" id="xa-tg-prefs" hidden><input id="xa-tg-codes" type="checkbox"> <span>' + esc(t('Codes by Telegram')) + '</span></label>' +
      '<label class="xcheck" id="xa-tg-news-wrap" hidden><input id="xa-tg-news" type="checkbox"> <span>' + esc(t('News')) + '</span></label></div>' +
      '<div class="xmsg" role="status"></div>' + NOTE());
    /* Copying your own address is the one thing people need from this panel most often. */
    var cp = el.querySelector('#xa-copy');
    if (cp) cp.addEventListener('click', function () {
      /* The address and the button sit at the top of a long panel; a message at the bottom is off-screen on a
         phone, so the button itself says it worked and goes back after a moment. */
      var done = function () { cp.textContent = t('Copied'); cp.setAttribute('aria-label', t('Email address copied')); setTimeout(function () { if (cp.isConnected) { cp.textContent = t('Copy'); cp.setAttribute('aria-label', t('Copy email address')); } }, 1800); };
      var bad = function () { msg(el, t('Could not copy. Select the address and copy it yourself.'), false); };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s.email).then(done, bad);
        else bad();
      } catch (e) { bad(); }
    });
    var ver = el.querySelector('#xa-ver');
    var setVer = function (v) { ver.textContent = v ? t('Email verified') : t('Email not verified yet'); ver.className = 'xver ' + (v ? 'ok' : 'warn'); el.querySelector('#xa-send').hidden = v; el.querySelector('#xa-check').hidden = v; };
    /* Until the first answer comes back the panel must not claim the address is unverified: a slow check
       would flash a warning at someone whose address is fine. */
    var setVerChecking = function () { ver.textContent = t('Checking email...'); ver.className = 'xver'; el.querySelector('#xa-send').hidden = true; el.querySelector('#xa-check').hidden = true; };
    setVerChecking();
    /* a check that cannot reach the service is not the person's fault and does not mean the email is unverified: say so, keep the buttons */
    /* A check that fails says so and hands the buttons back, whatever the reason: leaving the panel on
       "Checking email..." with nothing to press would strand the person on a screen that never finishes. */
    var check = function () {
      var btn = el.querySelector('#xa-check');
      return run(el, btn, isVerified).then(setVer, function (e) {
        ver.textContent = t('Could not check right now.'); ver.className = 'xver warn';
        el.querySelector('#xa-send').hidden = false; el.querySelector('#xa-check').hidden = false;
        var off = false; try { off = navigator.onLine === false; } catch (x) { off = false; }
        if (off) msg(el, t('No internet connection. The app still works offline.'), false);
      });
    };
    el.querySelector('#xa-check').addEventListener('click', check);
    /* One verification mail at a time: pressing again inside the minute would only stack mails in the inbox. */
    var sendBtn = el.querySelector('#xa-send'), sendTimer = null, sendLeft = 0;
    function sendTick() {
      if (!sendBtn.isConnected) { if (sendTimer) { clearInterval(sendTimer); sendTimer = null; } return; }
      if (sendLeft <= 0) { if (sendTimer) { clearInterval(sendTimer); sendTimer = null; } sendBtn.disabled = false; sendBtn.textContent = t('Send activation code'); coolClear('verif'); return; }
      sendBtn.textContent = cdText(sendLeft); sendLeft -= 1;
    }
    function sendCool(sec) { sendLeft = sec; sendBtn.disabled = true; coolMark('verif', sec); if (sendTimer) clearInterval(sendTimer); sendTimer = setInterval(sendTick, 1000); sendTick(); }
    var heldVerif = coolLeft('verif'); if (heldVerif > 0) sendCool(heldVerif);
    sendBtn.addEventListener('click', function () { run(el, sendBtn, sendVerification, 'Code sent. Enter the six digits from the email.').then(function () { sendCool(60); }, function () {}); });
    var lastEl = el.querySelector('#xa-last');
    var showLast = function () {
      var v = lastSynced(), when = v ? fmtAgo(v) : '';
      lastEl.innerHTML = v ? esc(t('Last synced')) + ': <bdi title="' + esc(fmtWhen(v)) + '">' + esc(when) + '</bdi>' : esc(t('Not synced yet.')) + '<br>' + esc(t('Press Upload now to save your filters and language to the cloud.'));
      lastEl.className = 'xver ' + (v && autoState !== 'conflict' ? 'ok' : 'warn');
      if (autoState === 'conflict') lastEl.innerHTML += '<br>' + esc(t('The cloud copy is different. Press Download now, then choose Merge.'));
    };
    showLast();
    var onSynced = function () { if (document.body.contains(el)) showLast(); else document.removeEventListener('tabshark:synced', onSynced); };
    document.addEventListener('tabshark:synced', onSynced);
    /* Upload and download share the one cloud copy, so only one runs at a time: while either is in flight
       the other button, and any answer to the merge question, waits instead of racing it. */
    var syncOp = function (btn, fn, okText) {
      if (syncBusy) { msg(el, t('Please wait...'), true); return Promise.reject(fail('Please wait...', 'busy')); }
      syncBusy = true;
      var upB = el.querySelector('#xa-up2'), dnB = el.querySelector('#xa-down');
      if (upB) upB.disabled = true; if (dnB) dnB.disabled = true;
      var free = function () { syncBusy = false; if (upB && upB.isConnected) upB.disabled = false; if (dnB && dnB.isConnected) dnB.disabled = false; };
      return serial(function () { return run(el, btn, fn, okText); }).then(function (r) { free(); return r; }, function (e) { free(); throw e; });
    };
    el.querySelector('#xa-up2').addEventListener('click', function () { syncOp(el.querySelector('#xa-up2'), upload, 'Synced.').then(showLast, function () {}); });
    /* The section promises to sync the language as well as the filters, but a download only ever wrote the
       filters: the cloud language was fetched and dropped. Switching someone's interface mid-action is not
       ours to do, so the panel says which language the cloud copy is in and offers the switch. */
    var langName = function (v) { return v === 'ar' ? t('Arabic') : t('English'); };
    var clearLangNote = function () { var o = el.querySelector('#xa-langnote'); if (o) o.remove(); };
    var noteLang = function (want) {
      clearLangNote();
      if (!want || want === lang()) return;
      var row = document.createElement('div'); row.className = 'xrow'; row.id = 'xa-langnote';
      var note = document.createElement('p'); note.className = 'xnote';
      note.textContent = t('The cloud copy is in {lang}. This device stays as it is until you switch.').replace('{lang}', langName(want));
      var sw = document.createElement('button'); sw.type = 'button'; sw.className = 'btn ghost sm'; sw.id = 'xa-langswitch';
      sw.textContent = t('Switch to {lang}').replace('{lang}', langName(want));
      sw.addEventListener('click', function () { switchLanguage(want); });
      row.appendChild(note); row.appendChild(sw);
      el.querySelector('.xmsg').before(row);
    };
    var finishDown = function (r) {
      if (r) noteLang(r.lang); else clearLangNote();
      if (!r) { msg(el, t('Nothing saved in the cloud yet.'), false); return; }
      var n = (r.filters || []).length;
      if (r.merged) {
        var txt = r.dropped ? (r.dropped === 1 ? t('Merged. {n} filter was left out because only 30 can be saved.') : t('Merged. {n} filters were left out because only 30 can be saved.')).replace('{n}', r.dropped) : t('Merged.');
        msg(el, txt, !r.dropped);
      } else msg(el, downCount(n), true);
      showLast();
    };
    var askRow = function () { var o = el.querySelector('#xa-ask'); if (o) o.remove(); };
    el.querySelector('#xa-down').addEventListener('click', function () {
      askRow();
      syncOp(el.querySelector('#xa-down'), syncState).then(function (st) {
        if (!st.remote) { msg(el, t('Nothing saved in the cloud yet.'), false); return; }
        if (!st.canAsk) { syncOp(el.querySelector('#xa-down'), function () { return download(); }).then(finishDown, function () {}); return; }
        msg(el, t('This device has filters the cloud does not have. What should happen?'), false);
        var row = document.createElement('div'); row.className = 'xrow'; row.id = 'xa-ask';
        /* The labels are long in Arabic and buttons do not wrap their text by default, so the row overflowed the
           panel. Each choice shares the width, wraps its own label, and the row stays inside the dialog. */
        row.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px;min-width:0';
        var askBtn = 'white-space:normal;text-align:center;justify-content:center;height:auto;min-height:32px;padding:6px 10px;min-width:0';
        row.innerHTML = '<button class="btn sm" id="xa-merge" type="button" style="' + askBtn + '">' + esc(t('Merge (recommended)')) + '</button><button class="btn ghost sm" id="xa-cloud" type="button" style="' + askBtn + '">' + esc(t('Use cloud copy')) + '</button><button class="btn ghost sm" id="xa-local" type="button" style="' + askBtn + '">' + esc(t('Keep this device\'s copy')) + '</button>';
        el.querySelector('.xmsg').before(row);
        var go = function (fn, done) { askRow(); syncOp(el.querySelector('#xa-down'), fn).then(done, function () {}); };
        row.querySelector('#xa-merge').addEventListener('click', function () { go(function () { return download('merge'); }, finishDown); });
        /* Both of these throw one copy away, and the person may be reading the labels on a phone in a hurry.
           Merge is the safe one and stays a single press. */
        row.querySelector('#xa-cloud').addEventListener('click', function () {
          if (!window.confirm(t('Replace the filters on this device with the cloud copy? Anything saved only on this device is lost.'))) return;
          go(function () { return download('cloud'); }, finishDown);
        });
        row.querySelector('#xa-local').addEventListener('click', function () {
          if (!window.confirm(t('Replace the cloud copy with the filters on this device? The cloud copy is lost.'))) return;
          go(function () { return upload({ force: true }); }, function () { msg(el, t('Synced.'), true); showLast(); });
        });
      }, function () {});
    });
    el.querySelector('#xa-pw').addEventListener('click', function () { showChangePassword(); });
    var emBtn = el.querySelector('#xa-em');
    /* the change-email routes are written but not deployed yet: the button stays hidden until the Worker is live (cfg.emailChange) */
    if (emBtn) { if (cfg.otpUrl && cfg.emailChange === true) emBtn.addEventListener('click', function () { showChangeEmail(); }); else emBtn.remove(); }
    el.querySelector('#xa-data').addEventListener('click', function () {
      var dataBtn = el.querySelector('#xa-data');
      dataBtn.textContent = t('Preparing your data...');
      dataBtn.setAttribute('aria-busy', 'true');
      run(el, dataBtn, downloadData).then(function (r) {
        /* Name the file, and name the parts that could not be read: "some parts" leaves a person guessing
           whether the thing they came for is in there. */
        var head = t('Data downloaded: {file}').replace('{file}', r && r.name ? isoNum(r.name) : '');
        if (r && r.missing && r.missing.length) {
          var sep = lang() === 'ar' ? '\u060c ' : ', ';
          msg(el, head + '. ' + t('Could not read: {list}. Those parts are marked in the file.').replace('{list}', r.missing.join(sep)), false);
        } else msg(el, head, true);
      }, function () {}).then(function () {
        dataBtn.textContent = t('Download my data');
        dataBtn.removeAttribute('aria-busy');
      });
    });
    var devBox = el.querySelector('#xa-devs');
    var drawDevices = function () {
      devBox.textContent = t('Loading your devices...');
      return listDevices().then(function (list) {
        devBox.innerHTML = '';
        /* The note explains what Remove does, so it only earns its place when there is something to remove. */
        var dn = el.querySelector('#xa-devnote');
        if (dn) dn.style.display = list.some(function (d) { return !d.current; }) ? '' : 'none';
        if (!list.length) { devBox.textContent = t('No devices to show yet.'); return list; }
        list.forEach(function (d) {
          var row = document.createElement('div'); row.className = 'xdev';
          row.innerHTML = '<div><b>' + esc(t('Signed in from')) + ': <bdi>' + esc(showLabel(d.label) || t('Unknown device')) + '</bdi></b>' + (d.current ? ' <span class="xver ok">' + esc(t('This device')) + '</span>' : '') + '</div>' +
            '<div class="xlast">' + esc(t('Last seen')) + ': <bdi title="' + esc(d.lastSeen ? fmtWhen(d.lastSeen) : '') + '">' + esc(d.lastSeen ? fmtAgo(d.lastSeen) : t('Never signed in')) + '</bdi></div>' +
            (d.current ? '' : '<div class="xrow"><button class="btn ghost sm xdanger" type="button" data-rm="1">' + esc(t('Remove')) + '</button></div>');
          var b = row.querySelector('[data-rm]');
          var nm = showLabel(d.label) || '';
          /* the button says Remove for every row, so it names its own device for anyone using a screen reader */
          if (b) b.setAttribute('aria-label', t('Remove {device}').replace('{device}', nm || t('this device')));
          if (b) b.addEventListener('click', function () {
            /* name the device the person is about to remove; the label is isolated so a Latin name cannot flip an Arabic sentence */
            var q = nm ? t('Remove {device}? It will need a new code the next time it signs in.').replace('{device}', '\u2068' + nm + '\u2069') : t('Remove this device?');
            if (!window.confirm(q)) return;
            run(el, b, function () { return removeDevice(d.id); }, 'Device removed.').then(function () {
              /* after the redraw, say so plainly when that was the last other device, so the person knows the list is now complete */
              return drawDevices().then(function (list) {
                if (list && !list.some(function (x) { return !x.current; })) msg(el, t('Device removed. This is the only device signed in now.'), true);
              });
            }, function () {});
          });
          devBox.appendChild(row);
        });
        return list;
      }, function () {
        devBox.innerHTML = '<div class="xlast">' + esc(t('Could not load the devices. Try again.')) + '</div>';
        var dn2 = el.querySelector('#xa-devnote'); if (dn2) dn2.style.display = 'none';
        var again = document.createElement('button');
        again.type = 'button'; again.className = 'btn ghost sm'; again.textContent = t('Try again');
        again.addEventListener('click', function () { drawDevices(); });
        devBox.appendChild(again);
      });
    };
    drawDevices();
    el.querySelector('#xa-out').addEventListener('click', function () { signOut(true); if (required()) { var d = $('xaccount'); if (d) d.remove(); Promise.resolve(gate()).then(function () { if ($('xgate')) msg($('xgate'), t('You are signed out. Your captures stay on this device.'), true); }); } else showForm(); });
    el.querySelector('#xa-del').addEventListener('click', function () {
      if (!window.confirm(t('Delete your account? This removes the account and the copy in the cloud. Captures on this device stay. This cannot be undone.'))) return;
      run(el, el.querySelector('#xa-del'), deleteAccount).then(function () { if (required()) { var d = $('xaccount'); if (d) d.remove(); Promise.resolve(gate()).then(function () { if ($('xgate')) msg($('xgate'), t('Account deleted. Your captures are still on this device.'), true); }); } else { showForm(); msg($('xaccount'), t('Account deleted.'), true); } }, function (e) { if (e && e.code === 'reauth') { signOut(); showForm(); msg($('xaccount'), t(e.message), false); } });
    });
    wireTg(el);
    /* A brand-new account is unverified by definition, and the message below tells the person to press Check again:
       leaving the line on "Checking email..." would hide that button and promise a check that never runs. */
    if (justCreated) { setVer(false); msg(el, t('Code sent. Enter the six digits from the email.'), true); } else check();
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
    validate(String(email || '').trim(), pw, true); var pr = cleanProfile(profile);
    var r = await signUp(email, pw);
    try { await saveProfile(pr); } catch (e) { /* the account exists; the profile can be completed later */ }
    return r;
  }
  /* 'ok' | 'login' | 'device' | 'offline' */
  async function gateState() {
    var s = session(); if (!s) return 'login';
    try { await token(); } catch (e) { if (e.code === 'offline' || e.code === 'down' || e.code === 'unreachable') return withinGrace() ? 'ok' : (e.code === 'down' ? 'down' : e.code === 'offline' ? 'offline' : 'unchecked'); var ex0 = ''; try { var sx = session(); ex0 = (sx && sx.email) || ''; } catch (e2) { /* none */ } signOut(); try { if (ex0) localStorage.setItem(EXKEY, ex0); } catch (e3) { /* none */ } return 'login'; }
    try { if (!(await deviceTrusted())) return 'device'; } catch (e) { if (e.code === 'offline') return withinGrace() ? 'ok' : 'offline';
      if (e.code === 'unreachable') return withinGrace() ? 'ok' : 'unchecked'; if (e.code === 'nodevice') return 'nodevice'; if (e.code === 'device' || e.code === 'auth') return 'device'; return 'unchecked'; }
    if (!reviewAcct) { try { if (!(await isVerified())) return 'activate'; } catch (e) { if (e.code === 'offline' || e.code === 'down' || e.code === 'unreachable') return withinGrace() ? 'ok' : (e.code === 'down' ? 'down' : e.code === 'offline' ? 'offline' : 'unchecked'); return 'activate'; } }
    markOk(); return 'ok';
  }
  function lock(on) { var a = $('app'); if (a) { if (on) a.setAttribute('inert', ''); else a.removeAttribute('inert'); } }
  var BRAND = function () {
    var pt = function (h, p) { return '<li><b>' + esc(t(h)) + '</b><span>' + esc(t(p)) + '</span></li>'; };
    return '<aside class="xg-brand"><img class="xlogo" src="wordmark.png" alt="TabShark" height="38">' +
      '<svg class="xg-radar" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="30"/><circle cx="120" cy="120" r="60"/><circle cx="120" cy="120" r="90"/><circle cx="120" cy="120" r="118"/><path d="M120 120 L120 2 A118 118 0 0 1 203 37 Z" class="xg-sweep"/><circle cx="120" cy="120" r="5" class="xg-dot"/><circle cx="165" cy="72" r="5" class="xg-blip"/><circle cx="82" cy="52" r="4" class="xg-blip b2"/></svg>' +
      '<ul class="xg-points">' + pt('Your captures never leave your device', 'Packets are analysed on your computer. Only your account details are stored.') + pt('Safe on every sign-in', 'A short emailed code confirms every sign-in.') + pt('Arabic and English', 'A full interface in both languages, including right-to-left.') + '</ul></aside>';
  };

  /* Keyboard on the sign-in gate: focus goes into the card when it opens or changes, Tab stays on the gate (plus the language button), and a field that fails validation gets focus. */
  function gateFocus(el, force) {
    var go = function () {
      if (!el.isConnected || (el.contains(document.activeElement) && document.activeElement !== document.body)) return;
      var tg = el.querySelector('input:not([type=hidden]):not([type=checkbox])') || el.querySelector('.btn.primary') || el.querySelector('h2');
      if (!tg) return; if (tg.tagName === 'H2') tg.setAttribute('tabindex', '-1');
      try { tg.focus({ preventScroll: true }); } catch (e) { /* none */ }
    };
    if (document.getElementById('xtheme')) return; /* the theme chooser hands focus to the gate when it closes */
    var fine = false; try { fine = window.matchMedia('(pointer: fine)').matches; } catch (e) { /* none */ }
    if (!force && !fine) { var h = el.querySelector('h2'); if (h) { h.setAttribute('tabindex', '-1'); try { h.focus({ preventScroll: true }); } catch (e) { /* none */ } } return; }
    if (document.querySelector('.xth-card')) { var n = 0, iv = setInterval(function () { n += 1; if (!el.isConnected || n > 400) { clearInterval(iv); return; } if (!document.querySelector('.xth-card')) { clearInterval(iv); setTimeout(go, 150); } }, 300); return; }
    go();
  }
  function gateOnKey(e) {
    if (e.key !== 'Tab') return;
    var g = $('xgate'); if (!g || $('xtheme')) return;
    var f = [].slice.call(g.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')).filter(function (n) { return !n.disabled && n.getAttribute('tabindex') !== '-1' && n.getClientRects().length; });
    var lg = $('ts79-lang'); if (lg && lg.getClientRects().length) f.push(lg);
    if (!f.length) return;
    e.stopImmediatePropagation();
    var i = f.indexOf(document.activeElement), n = i < 0 ? (e.shiftKey ? f.length - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + f.length) % f.length;
    e.preventDefault(); f[n].focus();
  }
  window.addEventListener('keydown', gateOnKey, true);
  function badField(el, e) {
    var m = { INVALID_EMAIL: 'xg-email', MISSING_EMAIL: 'xg-email', WEAK_PASSWORD: 'xg-pass', MISSING_PASSWORD: 'xg-pass', NAME: 'xg-name', PHONE: 'xg-phone' };
    var id = m[String(e && e.code || '').split(' ')[0]]; var f = id && el.querySelector('#' + id); if (f) { try { f.focus(); } catch (x) { /* none */ } }
  }
  (function () { var st = document.createElement('style'); st.textContent = '@media (max-width:560px){.xgate{padding-top:64px}}.xgate .xg-eye{min-height:36px;min-width:44px}.xgate #xg-forgot{min-height:40px}.xgate .xg-tab{min-height:40px}.xgate .xg-help{display:block;margin:12px 0 0;text-align:center;font-size:12.5px;line-height:1.4;color:var(--text-2);text-decoration:underline;text-underline-offset:3px}.xgate .xg-help:hover{color:var(--text)}.xdlg .dialog .close{right:auto;inset-inline-end:12px}.xgate .xg-card{position:relative;max-height:calc(100vh - 40px);overflow-y:auto;overscroll-behavior:contain}.xgate .xg-lang{position:absolute;top:10px;inset-inline-end:12px;padding:4px 9px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:transparent;color:var(--text-2);font:inherit;font-size:12px;line-height:1.25;cursor:pointer}.xgate .xg-lang:hover{color:var(--text);border-color:rgba(255,255,255,.34)}.xg-notyou{display:block;margin:-4px 0 12px;padding:2px 0;background:none;border:0;color:var(--text-2);font:inherit;font-size:12px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}.xg-notyou:hover{color:var(--text)}.xexpired{margin:0 0 12px;padding:9px 11px;border-inline-start:3px solid #e0a63c;background:rgba(224,166,60,.12);border-radius:6px;font-size:12.5px;line-height:1.45;color:var(--text)}'; (document.head || document.documentElement).appendChild(st); })();
  /* A language switch on the gate. The gate is the first thing a locked-out visitor sees and it
     covers the top bar, so without this an Arabic reader stuck on the English gate has no way over.
     English to Arabic re-renders the card at once; back to English reloads the page, which is how
     the top bar's own button does it. A typed email survives either way. */
  function gateLangSwitch() {
    var g = $('xgate'), box = g ? g.querySelector('#xg-email') : null, typed = box ? String(box.value || '').trim() : '';
    if (typed) { try { localStorage.setItem('tabshark.email', typed); } catch (e) { /* none */ } }
    var to = lang() === 'ar' ? 'en' : 'ar';
    try { localStorage.setItem(LKEY, to); } catch (e) { /* none */ }
    if (window.TabSharkI18n && window.TabSharkI18n.pick) { try { window.TabSharkI18n.pick(to); } catch (e) { /* none */ } }
    if (to === 'ar' && box) { gateLogin(!!g.querySelector('#xg-extra:not([hidden])'), typed || undefined); return; }
    location.reload();
  }
  function gateShell(body, title, sub) {
    var old = $('xgate'), had = !!(old && old.contains(document.activeElement)); if (old) old.remove();
    var isAr = lang() === 'ar', lsw = t(isAr ? 'Switch to English' : 'Switch to Arabic');
    var lswitch = '<button type="button" class="xg-lang" id="xg-lang" lang="' + (isAr ? 'en' : 'ar') + '" aria-label="' + esc(lsw) + '" title="' + esc(lsw) + '">' + (isAr ? 'English' : 'العربية') + '</button>';
    var el = document.createElement('div'); el.id = 'xgate'; el.className = 'xgate'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t(title || 'Sign in to use TabShark'));
    el.innerHTML = '<div class="xg-wrap">' + BRAND() + '<section class="dialog xdialog xaccount xg-card"><img class="xlogo xg-minilogo" src="wordmark.png" alt="TabShark" height="26">' + lswitch + '<h2 class="xtitle">' + esc(t(title || 'Sign in to use TabShark')) + '</h2>' +
      '<p class="xg-sub">' + esc(t(sub || 'An account is required to use the app. Packet captures still stay on your device.')) + '</p>' + (body.indexOf('<form') < 0 ? '<div class="xform">' + body + '</div>' : body) + '<a class="xg-help" href="/#/contact" target="_blank" rel="noopener">' + esc(t('Contact the team')) + '</a>' + '</section></div>';
    document.body.appendChild(el); lock(true); gateFocus(el, had);
    var lswBtn = el.querySelector('#xg-lang'); if (lswBtn) lswBtn.addEventListener('click', gateLangSwitch);
    return el;
  }
  function gateDone() { var g = $('xgate'); if (g) g.remove(); lock(false); var ev; try { ev = new window.CustomEvent('tabshark:unlocked'); document.dispatchEvent(ev); } catch (e) { /* ok */ } }
  var tabKeep = null;
  function gateLogin(up, pre) {
    var tab = function (isUp) { var cur = isUp === up; return '<button type="button" class="xg-tab' + (cur ? ' on' : '') + '" id="' + (cur ? 'xg-tab-cur' : 'xg-toggle') + '"' + (cur ? ' aria-current="true"' : '') + '>' + esc(t(isUp ? 'Create account' : 'Sign in')) + '</button>'; };
    var el = gateShell(expiredNote() + '<div class="xg-tabs" role="group">' + tab(false) + tab(true) + '</div><form class="xform" novalidate>' +
      '<label>' + esc(t('Email')) + '<input id="xg-email" type="email" autocomplete="email" dir="ltr"></label>' +'<button type="button" class="xg-notyou" id="xg-notyou" hidden>' + esc(t('Not you? Use another email')) + '</button>' +
      '<label>' + esc(t('Password')) + '<span class="xg-pw"><input id="xg-pass" type="password" autocomplete="' + (up ? 'new-password' : 'current-password') + '" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"><button type="button" class="xg-eye" id="xg-eye" aria-pressed="false" aria-label="' + esc(t('Show password')) + '">' + esc(t('Show')) + '</button></span></label>' +
      '<div id="xg-extra"' + (up ? '' : ' hidden') + '>' +
      '<label>' + esc(t('Name')) + '<input id="xg-name" maxlength="80" autocomplete="name"></label>' +
      '<label>' + esc(t('Phone number (optional)')) + '<input id="xg-phone" type="tel" maxlength="20" autocomplete="tel" dir="ltr"></label>' +
      '<label class="xcheck"><input id="xg-consent" type="checkbox"> <span>' + esc(t('I agree to join the TabShark app channel (news and updates). You can change this later.')) + '</span></label></div>' +
      '<button class="btn primary xg-go" id="xg-in" type="submit">' + esc(t(up ? 'Create account' : 'Sign in')) + '</button>' +
      (up ? '' : '<button class="mini" id="xg-forgot" type="button">' + esc(t('Forgot password?')) + '</button>') + '<div class="xmsg" role="status"></div></form>' + (desktopClient() ? '<div class="xg-alt"><button class="btn ghost xg-gh" id="xg-gh" type="button">' + esc(t('Continue with GitHub')) + '</button></div><div class="xg-alt"><button class="btn ghost xg-gh lkd-b" id="xg-ph" type="button"></button></div><div class="xg-gh-box" id="xg-gh-box" hidden></div>' : '') + NOTE(),
      up ? 'Create your free account' : 'Welcome back', up ? 'It takes a minute. Then open any capture.' : 'Sign in to your TabShark account.');
    var email = el.querySelector('#xg-email'), pass = el.querySelector('#xg-pass'), go = el.querySelector('#xg-in');
    var ghBtn = el.querySelector('#xg-gh');
    if (ghBtn) ghBtn.addEventListener('click', function () { githubFlow(el, ghBtn); });
    var phBtn = el.querySelector('#xg-ph'), LK = window.TabSharkAppLink;
    if (phBtn && !LK) phBtn.parentNode.remove();
    else if (phBtn) { phBtn.innerHTML = LK.icon + '<span>' + esc(LK.label()) + '</span>'; phBtn.addEventListener('click', function () { var box = el.querySelector('#xg-gh-box'); box.hidden = false; phBtn.disabled = true; LK.door(box, function () { box.hidden = true; gate(); }, function () { box.hidden = true; phBtn.disabled = false; }); setTimeout(function () { box.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 900); }); }
    if (up && tabKeep) {
      var kn = el.querySelector('#xg-name'), kp = el.querySelector('#xg-phone');
      if (kn && tabKeep.name) kn.value = tabKeep.name;
      if (kp && tabKeep.phone) kp.value = tabKeep.phone;
    }
    if (pre) email.value = pre; else { var last = lastEmail(); if (last) email.value = last; }
    /* On a returning browser the address is already there, so the cursor belongs in the password box.
       Touch screens keep the heading, so no keyboard opens on its own. */
    if (email.value) { try { if (document.activeElement === email || document.activeElement === document.body) pass.focus({ preventScroll: true }); } catch (e) { /* none */ } }
    /* A remembered address is a convenience on your own machine and a nuisance on someone else's. The line
       belongs only to the address this device kept: an address the person typed themselves gets no such line. */
    var notyou = el.querySelector('#xg-notyou'), savedEm = lastEmail().trim().toLowerCase();
    if (savedEm && String(email.value || '').trim().toLowerCase() === savedEm) notyou.hidden = false;
    notyou.addEventListener('click', function () {
      try { localStorage.removeItem('tabshark.email'); } catch (e) { /* none */ }
      email.value = ''; notyou.hidden = true; try { email.focus(); } catch (e2) { /* none */ }
    });
    /* Switching between the two tabs keeps the address you already typed: it is the same person either way.
       The password is never carried across. */
    el.querySelector('#xg-toggle').addEventListener('click', function () {
      /* Nothing you typed is thrown away when you change your mind about which tab you need. The name and
         phone stay in memory for this visit only; they are never written to storage. */
      if (up) {
        var n0 = el.querySelector('#xg-name'), p0 = el.querySelector('#xg-phone');
        tabKeep = { name: n0 ? String(n0.value || '') : '', phone: p0 ? String(p0.value || '') : '' };
      }
      gateLogin(!up, String(email.value || '').trim() || undefined);
    });
    el.querySelector('#xg-eye').addEventListener('click', function (e) { var on = pass.type === 'password'; pass.type = on ? 'text' : 'password'; e.currentTarget.textContent = t(on ? 'Hide' : 'Show'); eyeState(e.currentTarget, on); });
    el.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var job = up ? function () { return signUpFull(email.value, pass.value, { name: el.querySelector('#xg-name').value, phone: el.querySelector('#xg-phone').value, consent: el.querySelector('#xg-consent').checked }); } : function () { return signIn(email.value, pass.value); };
      run(el, go, job).then(function () { gate(); }, function (e) { badField(el, e); });
    });
    var fg = el.querySelector('#xg-forgot');
    if (fg) fg.addEventListener('click', function () {
      if (!email.value.trim()) { msg(el, t('Enter your email first.'), false); email.focus(); return; }
      run(el, fg, function () { return resetPassword(email.value); }).then(function () { gateReset(email.value.trim()); }, function (e) { badField(el, e); });
    });
  }
  function gateReset(email) {
    var el = gateShell('<p>' + esc(t('If this email has an account, we emailed a 6-digit code to')) + ' <b dir="ltr">' + esc(email) + '</b></p>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xg-rcode" inputmode="numeric" maxlength="6" autocomplete="one-time-code" dir="ltr"></label>' +
      '<p class="xnote">' + esc(t('The code works for 10 minutes.')) + '</p>' +
      '<label>' + esc(t('New password')) + '<span class="xg-pw"><input id="xg-rpass" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"><button type="button" class="xg-eye" id="xg-reye" aria-pressed="false" aria-label="' + esc(t('Show password')) + '">' + esc(t('Show')) + '</button></span></label>' +
      '<label>' + esc(t('Confirm new password')) + '<span class="xg-pw"><input id="xg-rpass2" type="password" autocomplete="new-password" dir="ltr" placeholder="' + esc(t('At least 8 characters')) + '"><button type="button" class="xg-eye" id="xg-reye2" aria-pressed="false" aria-label="' + esc(t('Show password')) + '">' + esc(t('Show')) + '</button></span></label>' +
      '<div class="xrow"><button class="btn primary" id="xg-rok" type="button">' + esc(t('Change password')) + '</button><button class="btn ghost sm" id="xg-rsend" type="button">' + esc(t('Resend code')) + '</button><button class="btn ghost sm" id="xg-rback" type="button">' + esc(t('Back')) + '</button></div><div class="xmsg" role="status"></div>', 'Reset password', 'Enter the code and choose a new password.');
    var code = el.querySelector('#xg-rcode'), pw = el.querySelector('#xg-rpass'), pw2 = el.querySelector('#xg-rpass2'), ok = el.querySelector('#xg-rok'), send = el.querySelector('#xg-rsend');
    code.addEventListener('input', function () { var c = cleanCode(code.value); if (c !== code.value) code.value = c; });
    el.querySelector('#xg-reye').addEventListener('click', function (e) { var on = pw.type === 'password'; pw.type = on ? 'text' : 'password'; e.currentTarget.textContent = t(on ? 'Hide' : 'Show'); eyeState(e.currentTarget, on); });
    el.querySelector('#xg-reye2').addEventListener('click', function (e) { var on = pw2.type === 'password'; pw2.type = on ? 'text' : 'password'; e.currentTarget.textContent = t(on ? 'Hide' : 'Show'); eyeState(e.currentTarget, on); });
    el.querySelector('#xg-rback').addEventListener('click', function () { gateLogin(false, email); });
    var left = 0, timer = null;
    function tick() { if (left <= 0) { if (timer) { clearInterval(timer); timer = null; } send.disabled = false; send.textContent = t('Resend code'); return; } send.textContent = cdText(left); left -= 1; }
    function startCd(sec) { left = sec; send.disabled = true; if (timer) clearInterval(timer); timer = setInterval(tick, 1000); tick(); }
    startCd(60);
    send.addEventListener('click', function () {
      run(el, send, function () { return resetPassword(email); }, 'Reset email sent. Check your inbox.').then(function () { startCd(60); }, function () { startCd(30); });
    });
    function submit() {
      var iss = resetIssue(code.value, pw.value);
      if (iss) { msg(el, t(iss), false); return; }
      if (pw2.value !== pw.value) { msg(el, t('The two passwords do not match.'), false); try { pw2.focus(); } catch (e) { /* none */ } return; }
      run(el, ok, function () { return confirmReset(email, code.value, pw.value); }).then(function () {
        gateLogin(false, email);
        var g = $('xgate'); if (g) { msg(g, t('Password changed. Sign in with the new password.'), true); var f = g.querySelector('#xg-pass'); if (f) f.focus(); }
      }, function () {});
    }
    ok.addEventListener('click', submit);
    [code, pw, pw2].forEach(function (i) { i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } }); });
  }
  function gateDevice() {
    var el = gateShell(
      '<div class="xform"><label>' + esc(t('6-digit code')) + '<input id="xg-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" dir="ltr" aria-label="' + esc(t('6-digit code')) + '"></label>' +
      '<p class="xnote">' + esc(t('Enter the 6-digit code from the email.')) + ' ' + esc(t('The code works for 10 minutes.')) + '</p>' +
      '<div class="xrow"><button class="btn primary" id="xg-dok" type="button">' + esc(t('Verify')) + '</button><button class="btn ghost sm" id="xg-dsend" type="button">' + esc(t('Send code')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div>' +
      '<p class="xnote">' + esc(t('If the code does not arrive, write to contact@tabshark.cv from this address and we will help.')) + '</p>' +
      '<div class="xmsg" role="status"></div></div>',
      'Confirm your sign-in', 'To sign in, we email you a 6-digit code to confirm it is you.');
    var send = el.querySelector('#xg-dsend'), code = el.querySelector('#xg-code'), ok = el.querySelector('#xg-dok');
    var flow = otpFlow(el, { send: send, code: code, ok: ok, key: 'gatecode', sendFn: sendDeviceCode, checkFn: checkDeviceCode, onDone: function () { gate(); } });
    el.querySelector('#xg-out').addEventListener('click', function () { flow.stop(); signOut(true); gate(); });
    setTimeout(function () { if (send.isConnected && !el.querySelector('.xmsg.ok')) flow.ask(); }, 150);
  }
  function gateActivate() {
    var s0 = session(), em = s0 ? s0.email : '';
    var el = gateShell('<p>' + esc(t('To activate your account, we email a 6-digit code to')) + ' <b dir="ltr">' + esc(em) + '</b>.</p>' +
      '<label>' + esc(t('6-digit code')) + '<input id="xg-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" dir="ltr" aria-label="' + esc(t('6-digit code')) + '"></label>' +
      '<p class="xnote">' + esc(t('Enter the 6-digit code from the email.')) + ' ' + esc(t('The code works for 10 minutes.')) + '</p>' +
      '<div class="xrow"><button class="btn ghost sm" id="xg-send" type="button">' + esc(t('Send code')) + '</button><button class="btn primary" id="xg-ok" type="button">' + esc(t('Confirm code')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div><div class="xmsg" role="status"></div>',
      'Activate your email', 'An account is required to use the app. Packet captures still stay on your device.');
    var flow = otpFlow(el, { send: el.querySelector('#xg-send'), code: el.querySelector('#xg-code'), ok: el.querySelector('#xg-ok'), key: 'verify', sendFn: sendVerifyCode, checkFn: checkVerifyCode, onDone: function () { gate(); } });
    el.querySelector('#xg-out').addEventListener('click', function () { flow.stop(); signOut(true); gate(); });
    setTimeout(function () { var b = el.querySelector('#xg-send'); if (b && b.isConnected && !el.querySelector('.xmsg.ok')) flow.ask(); }, 150);
  }
  function gateOffline() {
    /* the first check can fail because the device is offline OR because the service could not be reached.
       Only the first one is the person's connection; the second is ours, and saying so is the difference
       between them checking their wifi and them trying again in a minute. */
    var off = false; try { off = navigator.onLine === false; } catch (e0) { off = false; }
    var el = gateShell('<p class="xmsg err">' + esc(t(off ? 'Connect to the internet to sign in the first time.' : 'We could not reach the account service. Check your connection, then try again.')) + '</p><div class="xrow"><button class="btn primary" id="xg-retry" type="button">' + esc(t('Continue')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div>');
    el.querySelector('#xg-retry').addEventListener('click', function () { gate(); });
    el.querySelector('#xg-out').addEventListener('click', function () { signOut(true); gate(); });
  }
  function gateNote(msgText) {
    var el = gateShell('<p class="xmsg err">' + esc(t(msgText)) + '</p><div class="xrow"><button class="btn primary" id="xg-retry" type="button">' + esc(t('Try again')) + '</button><button class="btn ghost sm" id="xg-out" type="button">' + esc(t('Sign out')) + '</button></div>');
    el.querySelector('#xg-retry').addEventListener('click', function () { gate(); });
    el.querySelector('#xg-out').addEventListener('click', function () { signOut(true); gate(); });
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
  /* Caps Lock warning under any password box. One listener for every password field (the sign-in
     dialog, the gate, reset and change screens), so a screen added later gets it with no extra code.
     It reads the key event's own CapsLock state, never guesses, and clears when the box loses focus. */
  function capsNote(input, on) {
    var host = input.closest ? (input.closest('label') || input.parentNode) : input.parentNode; if (!host) return;
    var n = host.querySelector('.xcaps');
    if (!on) { if (n) n.remove(); return; }
    if (n) { n.textContent = t('Caps Lock is on.'); return; }
    n = document.createElement('small'); n.className = 'xcaps'; n.setAttribute('role', 'status');
    n.style.cssText = 'display:block;margin-top:4px;font-size:12px;font-weight:600;color:#b45309';
    n.textContent = t('Caps Lock is on.'); host.appendChild(n);
  }
  function capsKey(e) {
    var el = e.target; if (!el || el.tagName !== 'INPUT' || el.type !== 'password' || !e.getModifierState) return;
    capsNote(el, !!e.getModifierState('CapsLock'));
  }
  document.addEventListener('keydown', capsKey, true);
  document.addEventListener('keyup', capsKey, true);
  document.addEventListener('focusout', function (e) { var el = e.target; if (el && el.tagName === 'INPUT') capsNote(el, false); }, true);
  /* Password strength hint under any new-password box (create account, reset, change password).
     It keys off autocomplete="new-password" only, so a current password typed to sign in is never
     scored. One delegated listener, so a screen added later gets the hint with no extra code. */
  function pwScore(v) {
    var s = String(v || ''); if (!s) return 0;
    var n = s.length, kinds = 0;
    if (/[a-z]/.test(s)) kinds++;
    if (/[A-Z]/.test(s)) kinds++;
    if (/[0-9]/.test(s)) kinds++;
    if (/[^A-Za-z0-9]/.test(s)) kinds++;
    var rep = /(.)\1\1/.test(s);
    var seq = /(0123|1234|2345|3456|4567|6789|abcd|qwer|asdf|passw|letme|admin)/i.test(s);
    var score = n < 8 ? 1 : (n < 12 ? 2 : 3);
    if (kinds >= 3 && n >= 8) score++;
    if (kinds <= 1) score = Math.min(score, n >= 16 ? 2 : 1);
    if (rep || seq) score--;
    if (score < 1) score = 1;
    if (score > 4) score = 4;
    return score;
  }
  var PWL = { 1: 'Weak', 2: 'Fair', 3: 'Good', 4: 'Strong' };
  function pwHost(input) { return input.closest ? (input.closest('label') || input.parentNode) : input.parentNode; }
  function pwIsNew(el) {
    return !!(el && el.tagName === 'INPUT' && el.getAttribute && el.getAttribute('autocomplete') === 'new-password' && (el.type === 'password' || el.type === 'text'));
  }
  function pwDrop(input) { var h = pwHost(input), n = h && h.querySelector('.xpw'); if (n) n.remove(); }
  function pwShow(input) {
    var host = pwHost(input); if (!host) return;
    if (!input.value) { pwDrop(input); return; }
    var s = pwScore(input.value), n = host.querySelector('.xpw');
    if (!n) {
      n = document.createElement('div'); n.className = 'xpw'; n.setAttribute('role', 'status');
      n.innerHTML = '<span class="xpw-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><small class="xpw-t"></small>';
      host.appendChild(n);
    }
    n.setAttribute('data-s', String(s));
    n.querySelector('.xpw-t').textContent = t('Strength:') + ' ' + t(PWL[s]);
  }
  document.addEventListener('input', function (e) { var el = e.target; if (pwIsNew(el)) pwShow(el); }, true);
  document.addEventListener('focusin', function (e) { var el = e.target; if (pwIsNew(el) && el.value) pwShow(el); }, true);
  document.addEventListener('focusout', function (e) { var el = e.target; if (pwIsNew(el)) pwDrop(el); }, true);
  (function () {
    var st = document.createElement('style'); st.id = 'xpw-style';
    st.textContent = '.xpw{display:flex;align-items:center;gap:8px;margin-top:6px}' +
      '.xpw-bars{display:flex;gap:3px;flex:0 0 auto}' +
      '.xpw-bars i{display:block;width:22px;height:4px;border-radius:2px;background:var(--border,#d1d5db)}' +
      '.xpw-t{font-size:12px;font-weight:600;color:var(--text-2,#6b7280)}' +
      '.xpw[data-s="1"] .xpw-bars i:nth-child(1){background:#e5484d}' +
      '.xpw[data-s="2"] .xpw-bars i:nth-child(-n+2){background:#f59e0b}' +
      '.xpw[data-s="3"] .xpw-bars i:nth-child(-n+3){background:#14b8a6}' +
      '.xpw[data-s="4"] .xpw-bars i{background:#22c55e}';
    (document.head || document.documentElement).appendChild(st);
  })();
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
  /* One way to switch language from inside the app: pick it, tell anyone listening, keep the capture, reload.
     Picking alone leaves what is already on screen in the old language, which is how a half-translated panel
     would happen; the app's own toggle reloads for the same reason. */
  function switchLanguage(want) {
    var apply = function () {
      try { if (window.TabSharkI18n && window.TabSharkI18n.pick) window.TabSharkI18n.pick(want); } catch (e) { /* none */ }
      try { document.dispatchEvent(new window.CustomEvent('tabshark:lang-switch', { detail: { lang: want } })); } catch (e) { /* none */ }
    };
    /* one guarded path for every language switch: it keeps the open capture, and refuses to drop it quietly */
    if (window.TabSharkI18n && window.TabSharkI18n.switchNow) { window.TabSharkI18n.switchNow(want, apply); return; }
    apply(); try { location.reload(); } catch (e) { /* none */ }
  }
  /* The Firebase ID token, refreshed from the stored Firebase refresh token. Empty when there is none
     yet, when the flag is off, or when Firebase refuses - the caller then falls back to the old token. */
  function fbRemember(rt) { try { var s0 = session(); if (s0 && rt) { s0.fb = rt; setSession(s0); } } catch (e) { /* none */ } }
  async function fbIdToken() {
    if (!fbOn()) return '';
    var s0 = session(); if (!s0 || !s0.fb) return '';
    if (fbTok && Date.now() < fbExp) return fbTok;
    try {
      var res = await window.fetch(FB_STS + '?key=' + encodeURIComponent(cfg.apiKey), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(s0.fb) });
      if (!res.ok) return '';
      var d = await res.json();
      if (!d || !d.id_token) return '';
      fbTok = d.id_token; fbExp = Date.now() + (Number(d.expires_in) || 3600) * 1000 - 60000;
      if (d.refresh_token) fbRemember(d.refresh_token);
      return fbTok;
    } catch (e) { return ''; }
  }
  /* Ask the account service for a custom token, trade it at Firebase, keep the Firebase refresh token. */
  async function fbExchange() {
    if (!fbOn()) return '';
    var s0 = session(); if (!s0) return '';
    try {
      var t0 = await token();
      if (!t0) return '';
      var r = await window.fetch(AUTH + '/fb/token', { method: 'POST', headers: withClientHeader({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + t0 }), body: JSON.stringify({ deviceId: deviceId(), lang: lang() }) });
      if (!r.ok) return '';
      var d = await r.json();
      if (!d || !d.token) return '';
      var x = await window.fetch(FB_API + 'signInWithCustomToken?key=' + encodeURIComponent(cfg.apiKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: d.token, returnSecureToken: true }) });
      if (!x.ok) return '';
      var xd = await x.json();
      if (!xd || !xd.idToken) return '';
      fbTok = xd.idToken; fbExp = Date.now() + (Number(xd.expiresIn) || 3600) * 1000 - 60000;
      fbRemember(xd.refreshToken);
      return fbTok;
    } catch (e) { return ''; }
  }
  /* The app's plan comes from the API, and the token never leaves this closure: the page asks for the
     answer, not for the credential, so no other script on the page can read it or replay it. */
  var PLAN_API = 'https://api-v1.tabshark.cv';
  async function planToken() { return (await fbIdToken()) || (await fbExchange()) || (await token()); }
  /* proof that the emailed code was typed on this device for this account; the site's page sends the same */
  function devicePair(h) {
    try { var id = deviceId(), k = devTok(); if (id && k) { h['x-ts-device-id'] = id; h['x-ts-device-token'] = k; } } catch (e) { /* the token speaks for itself */ }
    return h;
  }
  /* The app's other calls to the plans service. The answer comes back whatever it says; null means nobody
     answered (offline, a slow network, or a token that could not be renewed). */
  async function planCall(path, body, wait) {
    try {
      var tk = await planToken(); if (!tk) return null;
      var o = { headers: devicePair({ Authorization: 'Bearer ' + tk }), cache: 'no-store' }, stop = window.AbortController ? new window.AbortController() : null;
      if (body) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
      if (stop) { o.signal = stop.signal; setTimeout(function () { stop.abort(); }, wait || 8000); }
      var r = await window.fetch(PLAN_API + path, o), j = await r.json();
      if (!wait && (r.status === 401 || r.status >= 500)) return null;
      return j;
    } catch (e) { return null; }
  }
  /* counts one capture off today: it is told the size of the file and nothing else about it */
  function countCapture(size) { return planCall('/v1/app/capture', { size: size }); }
  /* signs the hash of a report's numbers; the numbers and the capture stay here */
  function sealDigest(d) { return planCall('/v1/app/seal', { digest: d }); }
  /* the account page's view of the site: plan, today's captures, the invite link */
  function appHome() { return planCall('/v1/app/home'); }
  /* one question to the assistant; assistant.js builds the text, with stand-ins for every address and name */
  /* the training library: the shelf, a file's guide, notes, and an attempt */
  function training(p, b) { return planToken().then(function (t) { return t ? planCall('/v1/training' + p, b, 45000) : { ok: false, error: 'unauthorized' }; }, function () { return null; }); }
  /* GitHub: an answer, or the bytes of a file that was asked for */
  /* what the window that opens the site's pages needs to sign in as this account (site-window.js) */
  async function hosted() {
    var s = session(); if (!s) return null;
    try { return { uid: s.uid, token: await token(), deviceId: deviceId() || '', deviceToken: devTok() || '' }; } catch (e) { return null; }
  }
  async function github(act, b) {
    try {
      var tk = await planToken(); if (!tk) return { ok: false, error: 'unauthorized' };
      var r = await window.fetch(PLAN_API + '/v1/github/' + act, { method: 'POST', headers: devicePair({ Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }), body: JSON.stringify(b), cache: 'no-store' });
      return /octet-stream/.test(r.headers.get('content-type') || '') ? await r.arrayBuffer() : await r.json();
    } catch (e) { return null; }
  }
  function askAssistant(b) { return planCall('/v1/app/ai', b, 45000); }
  /* the students' app: where the application stands, and the personal link to its form */
  function student(p, b) { return planCall('/v1/student/' + p, b, 20000); }
  /* the exams and certificates of the courses, and the ambassadors programme, for the pages of the students' app */
  /* what this person's devices share: applink.js */
  function link(b) { return planCall('/v1/link', b, 12000); }
  /* the box between the devices: box.js seals what it sends, so these are bytes nobody else reads */
  async function boxCall(p, b, raw, app) {
    try { var tk = await planToken(); if (!tk) return null; var h = devicePair({ Authorization: 'Bearer ' + tk, 'Content-Type': raw ? 'application/octet-stream' : 'application/json' }); return await window.fetch(PLAN_API + '/v1/link/box' + p + (p.indexOf('?') < 0 ? '?' : '&') + 'app=' + app, { method: 'POST', headers: h, body: raw ? b : JSON.stringify(b), cache: 'no-store' }); } catch (e) { return null; }
  }
  function day() { return planCall('/v1/link/day', {}, 12000); }
  function speedTicket() { return planCall('/v1/mobile/speed', {}, 12000); }
  function program(p, b) { return /^(?:learn|club(?:\/(?:going|here|vote|rate))?)$/.test(p) ? planCall('/v1/' + p, b, 20000) : Promise.resolve(null); }
  /* one page of a booklet, as an address the page can show; the site checks the plan for each account */
  async function libraryPage(p) {
    var tk = await planToken(); if (!tk) throw fail('Sign in', 'nosession');
    var r = await window.fetch('https://tabshark.cv/library/page/' + p, { headers: devicePair({ Authorization: 'Bearer ' + tk }), cache: 'no-store' });
    if (!r.ok) throw fail('library', String(r.status));
    return URL.createObjectURL(await r.blob());
  }
  async function entitlements() {
    var tk;
    try { tk = await planToken(); } catch (e) { return null; } /* signed out: no plan to read */
    if (!tk) return null;
    var res;
    try { res = await window.fetch(PLAN_API + '/v1/entitlements', { headers: devicePair({ Authorization: 'Bearer ' + tk }), cache: 'no-store' }); }
    catch (e) { throw fail('Could not read your plan right now. Check your connection.', 'unreachable'); }
    if (res.status === 401) { idToken = ''; idExp = 0; throw fail('Sign in again to see your plan.', 'unauthorized'); }
    if (!res.ok) throw fail('Could not read your plan right now.', String(res.status));
    return res.json();
  }
  window.TabSharkAccount = { speedTicket: speedTicket, speedBase: PLAN_API + '/v1/mobile/speed', entitlements: entitlements, words: t, student: student, program: program, libraryPage: libraryPage, askAssistant: askAssistant, training: training, countCapture: countCapture, sealDigest: sealDigest, appHome: appHome, switchLanguage: switchLanguage, enabled: enabled, session: session, signUp: signUp, signIn: signIn, signOut: signOut, resetPassword: resetPassword, confirmReset: confirmReset, sendVerification: sendVerification, checkVerifyCode: checkVerifyCode, isVerified: isVerified, github: Object.assign(github, { start: githubStart, poll: githubPoll }), door: { start: doorStart, poll: doorPoll }, link: link, box: boxCall, day: day, hosted: hosted, copy: copyText, upload: upload, download: download, deleteAccount: deleteAccount, syncState: syncState, listDevices: listDevices, removeDevice: removeDevice, buildExport: buildExport, downloadData: downloadData, sendSupport: sendSupport, touchDevice: touchDevice, changePasswordStart: changePasswordStart, changePasswordFinish: changePasswordFinish, deviceTrusted: deviceTrusted, verified: verified, sendDeviceCode: sendDeviceCode, checkDeviceCode: checkDeviceCode, deviceId: deviceId, when: { ago: fmtAgo, at: fmtWhen }, workerCall: function (path, body) { return deviceCall(path, body); }, tg: { call: tgCall, devTok: devTok }, otp: { cleanCode: cleanCode, cdText: cdText, resetIssue: resetIssue }, show: show, localPrefs: localPrefs, cfg: cfg, gate: gate, gateState: gateState, fbToken: function () { return fbIdToken(); }, signUpFull: signUpFull, required: required };
  if (required()) gate().catch(function () { gateLogin(false); }); /* runs at startup */
})();

