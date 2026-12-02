'use strict';
/* Builds the TabShark email templates (activation, sign-in code, welcome, password reset) in Arabic and
   English into emails/<kind>.html (one bilingual email each) and emails/subjects.json. Plain table layout with inline styles so mail apps
   render it. Placeholders: {{reply_text}} {{subject}} {{logo_url}} {{action_url}} {{code}} {{email}} {{minutes}} */
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'emails');
const T = {
  activation: {
    en: { subject: 'Activate your TabShark account', title: 'Confirm your email', body: 'Thanks for creating a TabShark account. Press the button to confirm {{email}} and finish setting up.', button: 'Activate account', note: 'If you did not create this account, you can ignore this email. The link stops working after a while.' },
    ar: { subject: 'فعّل حسابك في TabShark', title: 'أكّد بريدك الإلكتروني', body: 'شكراً لإنشاء حساب في TabShark. اضغط الزر لتأكيد {{email}} وإكمال إعداد الحساب.', button: 'تفعيل الحساب', note: 'إذا لم تنشئ هذا الحساب يمكنك تجاهل هذه الرسالة. الرابط ينتهي بعد وقت قصير.' }
  },
  otp: {
    en: { subject: 'Your TabShark code: {{code}}', title: 'Your sign-in code', body: 'Enter this code in TabShark to continue. It works for {{minutes}} minutes and only once.', code: true, note: 'Nobody from TabShark will ever ask you for this code, by email, chat or phone. If you did not try to sign in, ignore this message and do not share the code.' },
    ar: { subject: 'رمز TabShark الخاص بك: {{code}}', title: 'رمز تسجيل الدخول', body: 'اكتب هذا الرمز في TabShark للمتابعة. يعمل لمدة {{minutes}} دقائق ولمرة واحدة فقط.', code: true, note: 'لن يطلب منك أحد من TabShark هذا الرمز أبداً، لا بالبريد ولا بالمحادثة ولا بالهاتف. إذا لم تحاول تسجيل الدخول فتجاهل هذه الرسالة ولا تشارك الرمز.' }
  },
  welcome: {
    en: { subject: 'Welcome to TabShark', title: 'Welcome to TabShark, we are glad you are here', body: 'Thank you for creating your account. TabShark opens packet capture files and shows what is inside: which devices talked, and what each packet is. It runs on your own computer. Here is how to get started:', steps: ['Open a packet capture file in the app. It is read on your device.', 'Use the filters to find what matters, and save the ones you use often.', 'Sign in on another device to get your saved filters and language there too. Every sign-in asks for a short code we send to this email, so only you get in.'], after: 'About your data: your captures never leave your device. We keep only your email, your saved filters and language, and a short list of the devices you verified. You can delete your account and all of it from the Account page at any time.', button: 'Open TabShark', note: 'Need help, or have a question? Reply to this email or write to contact@tabshark.qd.je. The TabShark team' },
    ar: { subject: 'أهلاً بك في TabShark', title: 'أهلاً بك في TabShark، سعداء بوجودك معنا', body: 'شكراً لإنشاء حسابك. يفتح TabShark ملفات التقاط الحزم ويعرض ما بداخلها: أي الأجهزة تحدثت، وما هي كل حزمة. ويعمل على جهازك أنت. هذه خطوات البداية:', steps: ['افتح ملف التقاط حزم في التطبيق. تتم قراءته على جهازك.', 'استخدم الفلاتر للوصول لما يهمك، واحفظ التي تستخدمها كثيراً.', 'سجّل الدخول من جهاز آخر لتجد فلاترك المحفوظة ولغتك هناك أيضاً. كل تسجيل دخول يطلب رمزاً قصيراً نرسله إلى هذا البريد، فلا يدخل غيرك.'], after: 'بخصوص بياناتك: ملفات الالتقاط لا تغادر جهازك أبداً. نحتفظ فقط ببريدك والفلاتر المحفوظة واللغة وقائمة قصيرة بالأجهزة التي أكدتها. يمكنك حذف حسابك وكل ذلك من صفحة الحساب في أي وقت.', button: 'افتح TabShark', note: 'تحتاج مساعدة أو عندك سؤال؟ رد على هذه الرسالة أو اكتب إلى contact@tabshark.qd.je. فريق TabShark' }
  },
  signin: {
    en: { subject: 'New sign-in to your TabShark account', title: 'New sign-in to your account', body: 'Someone just signed in to your TabShark account from: {{device}}, on {{time}} (UTC). The sign-in passed the email code check.', after: 'If this was you, there is nothing to do. If it was not you, change your password now and reply to this email so we can help.', button: 'Open TabShark', note: 'We send this notice for every sign-in.' },
    ar: { subject: 'تسجيل دخول جديد إلى حسابك في TabShark', title: 'تسجيل دخول جديد إلى حسابك', body: 'تم تسجيل الدخول إلى حسابك في TabShark الآن من: {{device}}، بتاريخ {{time}} (UTC). وقد اجتاز التحقق برمز البريد.', after: 'إذا كنت أنت فلا يلزم أي إجراء. إذا لم تكن أنت فغيّر كلمة المرور الآن ورد على هذه الرسالة لنساعدك.', button: 'افتح TabShark', note: 'نرسل هذا الإشعار مع كل تسجيل دخول.' }
  },
  newdevice: {
    en: { subject: 'New device signed in to TabShark', title: 'A new device signed in', body: 'Your TabShark account was just opened on a new device: {{device}}, on {{time}} (UTC). It passed the email code check.', after: 'If this was you, there is nothing to do. If it was not you, change your password now and reply to this email so we can help.', button: 'Open TabShark', note: 'We send this notice every time a new device is confirmed.' },
    ar: { subject: 'تسجيل دخول من جهاز جديد في TabShark', title: 'تم تسجيل الدخول من جهاز جديد', body: 'تم فتح حسابك في TabShark الآن من جهاز جديد: {{device}}، بتاريخ {{time}} (UTC). وقد اجتاز التحقق برمز البريد.', after: 'إذا كنت أنت فلا يلزم أي إجراء. إذا لم تكن أنت فغيّر كلمة المرور الآن ورد على هذه الرسالة لنساعدك.', button: 'افتح TabShark', note: 'نرسل هذا الإشعار في كل مرة يتم فيها تأكيد جهاز جديد.' }
  },
  sharecode: {
    en: { subject: 'Your code to open a TabShark report: {{code}}', title: 'Open the shared report', body: 'Someone shared a private TabShark security report with you. Enter this code on the report page to open it. It works for {{minutes}} minutes and only once. The report is encrypted: TabShark cannot read it.', code: true, note: 'If you did not expect this, ignore this email. TabShark never asks for your password.' },
    ar: { subject: 'رمزك لفتح تقرير TabShark: {{code}}', title: 'افتح التقرير المشارك', body: 'شاركك شخص تقرير أمان خاصاً من TabShark. اكتب هذا الرمز في صفحة التقرير لفتحه. يعمل لمدة {{minutes}} دقائق ولمرة واحدة. التقرير مشفّر ولا يستطيع TabShark قراءته.', code: true, note: 'إذا لم تكن تتوقع هذه الرسالة فتجاهلها. لا يطلب TabShark كلمة مرورك أبداً.' }
  },
  shareinvite: {
    en: { subject: '{{owner}} shared a security report with you', title: 'A security report was shared with you', body: 'Hello {{name}}, {{owner}} shared a private TabShark security report with you. It is encrypted, so TabShark cannot read it. To open it you need the full private link from {{owner}} (it holds the decryption key), then confirm this email address with a code. The report expires on {{expires}} (UTC).', button: 'Open the report page', note: 'If you did not expect this, ignore this email. Nothing opens without the private link and the code sent to this address.' },
    ar: { subject: 'شارك {{owner}} معك تقرير أمان', title: 'تمت مشاركة تقرير أمان معك', body: 'مرحباً {{name}}، شارك {{owner}} معك تقرير أمان خاصاً من TabShark. التقرير مشفّر ولا يستطيع TabShark قراءته. لفتحه تحتاج الرابط الخاص الكامل من {{owner}} (يحمل مفتاح فك التشفير)، ثم تؤكد هذا البريد برمز. ينتهي التقرير في {{expires}} (بالتوقيت العالمي).', button: 'افتح صفحة التقرير', note: 'إذا لم تكن تتوقع هذه الرسالة فتجاهلها. لا يُفتح شيء دون الرابط الخاص والرمز المرسل إلى هذا البريد.' }
  },
  sharelink: {
    en: { subject: '{{owner}} shared a security report with you', title: 'A security report was shared with you', body: 'Hello {{name}}, {{owner}} shared a private TabShark security report with you. It is encrypted, so TabShark cannot read it. The button below opens it. Then confirm this email address with a code. The report expires on {{expires}} (UTC).', button: 'Open the report page', note: 'If you did not expect this, ignore this email. Nothing opens without the private link and the code sent to this address.' },
    ar: { subject: 'شارك {{owner}} معك تقرير أمان', title: 'تمت مشاركة تقرير أمان معك', body: 'مرحباً {{name}}، شارك {{owner}} معك تقرير أمان خاصاً من TabShark. التقرير مشفّر ولا يستطيع TabShark قراءته. يفتحه الزر أدناه. ثم تؤكد هذا البريد برمز. ينتهي التقرير في {{expires}} (بالتوقيت العالمي).', button: 'افتح صفحة التقرير', note: 'إذا لم تكن تتوقع هذه الرسالة فتجاهلها. لا يُفتح شيء دون الرابط الخاص والرمز المرسل إلى هذا البريد.' }
  },
  resetcode: {
    en: { subject: 'Your TabShark password reset code: {{code}}', title: 'Reset your password', body: 'Enter this code in TabShark to choose a new password. It works for {{minutes}} minutes and only once. You get 2 codes every 3 hours, and 4 wrong tries lock the code.', code: true, note: 'If you did not ask to reset your password, ignore this email. Your password stays the same.' },
    ar: { subject: 'رمز إعادة تعيين كلمة مرور TabShark: {{code}}', title: 'إعادة تعيين كلمة المرور', body: 'اكتب هذا الرمز في TabShark لاختيار كلمة مرور جديدة. يعمل لمدة {{minutes}} دقائق ولمرة واحدة. تحصل على رمزين كل 3 ساعات، وأربع محاولات خاطئة تقفل الرمز.', code: true, note: 'إذا لم تطلب إعادة تعيين كلمة المرور فتجاهل هذه الرسالة. كلمة مرورك تبقى كما هي.' }
  },
  autoreply: {
    en: { subject: 'We got your message | TabShark', title: 'Thanks, we got your message', body: 'This is an automatic reply to let you know your email reached TabShark Support. A real person will read it and answer as soon as possible.', after: 'You do not need to reply to this message. If you forgot something, just send another email with the details. For account problems, never send your password. For faster help you can also use the support form on our website.', button: 'Support page', note: 'This reply is automatic, and we send it once per day to the same sender.' },
    ar: { subject: 'وصلتنا رسالتك | TabShark', title: 'شكراً، وصلتنا رسالتك', body: 'هذا رد تلقائي ليخبرك أن رسالتك وصلت إلى دعم TabShark. سيقرؤها شخص حقيقي ويرد عليك في أقرب وقت.', after: 'لا حاجة للرد على هذه الرسالة. إذا نسيت شيئاً فأرسل رسالة جديدة بالتفاصيل. في مشاكل الحساب لا ترسل كلمة المرور أبداً. للمساعدة الأسرع يمكنك أيضاً استخدام نموذج الدعم في موقعنا.', button: 'صفحة الدعم', note: 'هذا الرد تلقائي، ونرسله مرة واحدة يومياً لنفس المرسل.' }
  },
  autoreply_raqeem: {
    en: { subject: 'We got your message | Raqeem', title: 'Thanks, we got your message', body: 'This is an automatic reply to let you know your email reached Raqeem Store support. A real person will read it and answer as soon as possible.', after: 'You do not need to reply to this message. If you forgot something, send another email with the details, and include your order number if it is about an order. Never send your password or payment card details by email.', button: 'Visit Raqeem Store', note: 'This reply is automatic, and we send it once per day to the same sender.' },
    ar: { subject: 'وصلتنا رسالتك | رقيم', title: 'شكراً، وصلتنا رسالتك', body: 'هذا رد تلقائي ليخبرك أن رسالتك وصلت إلى دعم متجر رقيم. سيقرؤها شخص حقيقي ويرد عليك في أقرب وقت.', after: 'لا حاجة للرد على هذه الرسالة. إذا نسيت شيئاً فأرسل رسالة جديدة بالتفاصيل، واذكر رقم الطلب إذا كانت عن طلب. لا ترسل كلمة المرور أو بيانات بطاقة الدفع بالبريد أبداً.', button: 'زيارة متجر رقيم', note: 'هذا الرد تلقائي، ونرسله مرة واحدة يومياً لنفس المرسل.' }
  },
  support: {
    en: { subject: 'TabShark Support: {{subject}}', title: 'A reply from TabShark Support', body: 'Hi, here is our reply to your message:', quote: true, button: 'Open TabShark', note: 'You can reply to this email to keep talking with us.' },
    ar: { subject: 'دعم TabShark: {{subject}}', title: 'رد من دعم TabShark', body: 'مرحباً، هذا ردنا على رسالتك:', quote: true, button: 'افتح TabShark', note: 'يمكنك الرد على هذه الرسالة لمتابعة المحادثة معنا.' }
  },
  reset: {
    en: { subject: 'Reset your TabShark password', title: 'Reset your password', body: 'We got a request to reset the password for {{email}}. Press the button to choose a new one.', button: 'Choose a new password', note: 'If you did not ask for this, ignore this email. Your password stays the same.' },
    ar: { subject: 'إعادة تعيين كلمة مرور TabShark', title: 'إعادة تعيين كلمة المرور', body: 'وصلنا طلب لإعادة تعيين كلمة المرور للحساب {{email}}. اضغط الزر لاختيار كلمة مرور جديدة.', button: 'اختيار كلمة مرور جديدة', note: 'إذا لم تطلب ذلك فتجاهل هذه الرسالة. كلمة مرورك تبقى كما هي.' }
  }
};
const FOOT = { en: 'TabShark, a packet analyzer that runs on your device.', ar: 'TabShark، محلل حزم يعمل على جهازك.' };
/* One email per kind, English then Arabic in the same message. Font: Alexandria through a Google Fonts <link>.
   Gmail and some other mail apps ignore web fonts and use the next font in the stack, so the fallback is kept close
   (Segoe UI/Tahoma both cover Arabic). Apple Mail, iOS Mail and many others do load Alexandria. */
const FONT = "'Alexandria','Segoe UI',Tahoma,Arial,sans-serif";
const FONT_LINK = 'https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap';
const section = (c, lang) => {
  const rtl = lang === 'ar', dir = rtl ? 'rtl' : 'ltr', align = rtl ? 'right' : 'left';
  return `<div dir="${dir}" lang="${lang}" style="text-align:${align};font-family:${FONT};color:#e7eeee">
<h1 style="margin:14px 0 8px;font:700 21px/1.4 ${FONT};color:#ffffff">${c.title}</h1>
<p style="margin:0;font:400 15px/1.8 ${FONT};color:#b9c6c6">${c.body}</p>${c.steps ? `<ol style="margin:12px 0 0;padding-${rtl ? 'right' : 'left'}:22px;font:400 15px/1.8 ${FONT};color:#e7eeee">${c.steps.map(x => `<li style="margin:0 0 6px">${x}</li>`).join('')}</ol>` : ''}${c.after ? `<p style="margin:14px 0 0;font:400 14px/1.8 ${FONT};color:#b9c6c6">${c.after}</p>` : ''}</div>`;
};
const note = (c, lang) => `<p dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}" style="margin:0 0 6px;text-align:${lang === 'ar' ? 'right' : 'left'};font:400 12.5px/1.7 ${FONT};color:#8a9a9a">${c.note.replace(/contact@tabshark\.qd\.je/g, '<a href="mailto:contact@tabshark.qd.je" style="color:#2dd4bf;text-decoration:none">contact@tabshark.qd.je</a>')}</p>`;
function render(kind) { return /_raqeem$/.test(kind) ? renderLegacy(kind) : renderPlain(kind); }
const SYS = "'Segoe UI',Tahoma,Arial,sans-serif";
const PRE = { en: 'Your TabShark sign-in code is {{code}}. It works for {{minutes}} minutes.', ar: 'رمز TabShark الخاص بك {{code}}. يعمل لمدة {{minutes}} دقائق.' };
function renderPlain(kind) {
  const en = T[kind].en, ar = T[kind].ar;
  const sec = (c, lang) => {
    const rtl = lang === 'ar', dir = rtl ? 'rtl' : 'ltr', align = rtl ? 'right' : 'left';
    return `<div dir="${dir}" lang="${lang}" style="text-align:${align};font-family:${SYS}">
<h1 class="h" style="margin:14px 0 8px;font:700 21px/1.4 ${SYS};color:#0f1a1a">${c.title}</h1>
<p class="t" style="margin:0;font:400 16px/1.8 ${SYS};color:#2b3a3a">${c.body}</p>${c.steps ? `<ol class="t" style="margin:12px 0 0;padding-${rtl ? 'right' : 'left'}:22px;font:400 16px/1.8 ${SYS};color:#2b3a3a">${c.steps.map(x => `<li style="margin:0 0 6px">${x}</li>`).join('')}</ol>` : ''}${c.after ? `<p class="t" style="margin:14px 0 0;font:400 15px/1.8 ${SYS};color:#2b3a3a">${c.after}</p>` : ''}</div>`;
  };
  const nt = (c, lang) => `<p class="m" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}" style="margin:0 0 6px;text-align:${lang === 'ar' ? 'right' : 'left'};font:400 13px/1.7 ${SYS};color:#5a6b6b">${c.note.replace(/contact@tabshark\.qd\.je/g, '<a href="mailto:contact@tabshark.qd.je" style="color:#0b6b5c;text-decoration:underline">contact@tabshark.qd.je</a>')}</p>`;
  const quote = en.quote ? `<div dir="auto" class="code" style="margin:20px 0 0;padding:14px 16px;background:#eef7f5;border:1px solid #bfe0d9;border-radius:8px;font:400 15px/1.8 ${SYS};color:#0f1a1a;white-space:pre-wrap">{{reply_text}}</div>` : '';
  const action = en.code
    ? `<div dir="ltr" class="code" style="margin:22px 0;padding:18px 0;text-align:center;font:700 40px/1.1 Consolas,Menlo,'Courier New',monospace;letter-spacing:8px;color:#0b6b5c;background:#eef7f5;border:1px solid #bfe0d9;border-radius:10px">{{code}}</div>`
    : `<p style="margin:26px 0;text-align:center"><a href="{{action_url}}" style="display:inline-block;padding:14px 28px;background:#0f8a79;color:#ffffff;text-decoration:none;font:600 16px ${SYS};border-radius:8px">${en.button} &nbsp;|&nbsp; ${ar.button}</a></p>`;
  const pre = en.code && /otp/.test(kind) ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px">${PRE.en} | ${PRE.ar}</div>` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${en.subject} | ${ar.subject}</title>
<style>:root{color-scheme:light dark;supported-color-schemes:light dark}@media (prefers-color-scheme:dark){.bg{background:#0b0f10!important}.card{background:#151b1c!important;border-color:#232d2f!important}.h{color:#ffffff!important}.t{color:#d5dede!important}.m{color:#9aa9a9!important}.m a{color:#2dd4bf!important}.code{background:#0e1415!important;color:#3ecf9c!important;border-color:#2a3638!important}.hr{background:#232d2f!important}.ft{border-top-color:#232d2f!important}}</style></head>
<body class="bg" style="margin:0;padding:0;background:#f3f6f6;font-family:${SYS}">${pre}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" style="background:#f3f6f6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" class="card" style="max-width:560px;width:100%;background:#ffffff;border:1px solid #dde5e5;border-radius:14px">
<tr><td style="padding:24px 26px 4px;text-align:left"><img src="{{logo_url}}" alt="TabShark" height="28" style="display:block;height:28px;border:0;font:700 18px ${SYS};color:#0f1a1a"></td></tr>
<tr><td style="padding:4px 26px 8px">
${sec(en, 'en')}
<div class="hr" style="height:1px;background:#dde5e5;margin:18px 0 6px"></div>
${sec(ar, 'ar')}
${quote}${action}
${nt(en, 'en')}${nt(ar, 'ar')}
</td></tr>
<tr><td class="ft" style="padding:16px 26px 22px;border-top:1px solid #dde5e5;font:400 12px/1.7 ${SYS};color:#5a6b6b"><div class="m" dir="ltr" lang="en" style="text-align:left">${FOOT.en}</div><div class="m" dir="rtl" lang="ar" style="text-align:right">${FOOT.ar}</div></td></tr>
</table></td></tr></table></body></html>
`;
}
function renderLegacy(kind) {
  const en = T[kind].en, ar = T[kind].ar;
  const raq = /_raqeem$/.test(kind);
  const quote = en.quote ? `<div dir="auto" style="margin:20px 0 0;padding:14px 16px;background:#0e1415;border:1px solid #1f2a2c;border-left:3px solid #1fa595;border-radius:8px;font:400 15px/1.8 ${FONT};color:#e7eeee;white-space:pre-wrap">{{reply_text}}</div>` : '';
  const action = en.code
    ? `<div dir="ltr" style="margin:22px 0;padding:16px 0;text-align:center;font:700 34px/1 Consolas,Menlo,monospace;letter-spacing:10px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px">{{code}}</div>`
    : `<p style="margin:26px 0;text-align:center"><a href="{{action_url}}" style="display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px ${FONT};border-radius:8px">${en.button} &nbsp;|&nbsp; ${ar.button}</a></p>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${FONT_LINK}"><title>${en.subject} | ${ar.subject}</title></head>
<body style="margin:0;padding:0;background:#0b0f10;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0f10"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px">
<tr><td style="padding:26px 30px 6px;text-align:left"><img src="{{logo_url}}" alt="TabShark" height="30" style="display:block;height:30px;border:0"></td></tr>
<tr><td style="padding:4px 30px 8px">
${section(en, 'en')}
<div style="height:1px;background:#232d2f;margin:18px 0 6px"></div>
${section(ar, 'ar')}
${quote}${action}
${note(en, 'en')}${note(ar, 'ar')}
</td></tr>
<tr><td style="padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 ${FONT};color:#6f7f7f"><div dir="ltr" lang="en" style="text-align:left">${FOOT.en}</div><div dir="rtl" lang="ar" style="text-align:right">${FOOT.ar}</div></td></tr>
</table></td></tr></table></body></html>
`;
  return theme(html);
}
const RAQEEM_FONT = "'Tajawal','Segoe UI',Tahoma,Arial,sans-serif";
/* Raqeem Store look: warm dark palette, orange accent, Tajawal, bigger square logo */
const theme = h => h.split(FONT).join(RAQEEM_FONT).split(FONT_LINK).join('https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&display=swap')
  .replace(/#0b0f10/g, '#0d0a09').replace(/#151b1c/g, '#1a1512').replace(/#232d2f/g, '#2c221d').replace(/#0e1415/g, '#241a15').replace(/#1f2a2c/g, '#2c221d')
  .replace(/#1fa595/g, '#e8530e').replace(/#3ecf9c/g, '#e8530e').replace(/#b9c6c6/g, '#d9cfc8').replace(/#8a9a9a/g, '#a8998f').replace(/#6f7f7f/g, '#8a7b71')
  .replace(/height="30" style="display:block;height:30px;border:0"/, 'height="96" style="display:block;height:96px;border:0"').replace(/alt="TabShark"/, 'alt="Raqeem"')
  .split(FOOT.en).join('Raqeem Store, laptop accessories delivered in Egypt.').split(FOOT.ar).join('متجر رقيم، إكسسوارات اللابتوب مع التوصيل داخل مصر.');
const subjectOf = kind => `${T[kind].en.subject} | ${T[kind].ar.subject}`;
function build() {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/\.(html|json)$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const subjects = {};
  for (const kind of Object.keys(T)) { fs.writeFileSync(path.join(OUT, `${kind}.html`), render(kind)); subjects[kind] = subjectOf(kind); }
  fs.writeFileSync(path.join(OUT, 'subjects.json'), JSON.stringify(subjects, null, 2) + '\n');
  return subjects;
}
if (require.main === module) build();
module.exports = { render, build, T, subjectOf };
