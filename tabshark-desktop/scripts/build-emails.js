'use strict';
/* Builds the TabShark email templates (activation, sign-in code, welcome, password reset) in Arabic and
   English into emails/*.html and emails/subjects.json. Plain table layout with inline styles so mail apps
   render it. Placeholders: {{reply_text}} {{subject}} {{logo_url}} {{action_url}} {{code}} {{email}} {{minutes}} */
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '..', 'emails');
const T = {
  activation: {
    en: { subject: 'Activate your TabShark account', title: 'Confirm your email', body: 'Thanks for creating a TabShark account. Press the button to confirm {{email}} and finish setting up.', button: 'Activate account', note: 'If you did not create this account, you can ignore this email. The link stops working after a while.' },
    ar: { subject: 'فعّل حسابك في TabShark', title: 'أكّد بريدك الإلكتروني', body: 'شكراً لإنشاء حساب في TabShark. اضغط الزر لتأكيد {{email}} وإكمال إعداد الحساب.', button: 'تفعيل الحساب', note: 'إذا لم تنشئ هذا الحساب يمكنك تجاهل هذه الرسالة. الرابط ينتهي بعد وقت قصير.' }
  },
  otp: {
    en: { subject: 'Your TabShark code: {{code}}', title: 'Your sign-in code', body: 'Enter this code in TabShark to continue. It works for {{minutes}} minutes and only once.', code: true, note: 'TabShark will never ask you for this code by email or chat. If you did not try to sign in, ignore this message.' },
    ar: { subject: 'رمز TabShark الخاص بك: {{code}}', title: 'رمز تسجيل الدخول', body: 'اكتب هذا الرمز في TabShark للمتابعة. يعمل لمدة {{minutes}} دقائق ولمرة واحدة فقط.', code: true, note: 'لن يطلب منك TabShark هذا الرمز عبر البريد أو المحادثة. إذا لم تحاول تسجيل الدخول فتجاهل هذه الرسالة.' }
  },
  welcome: {
    en: { subject: 'Welcome to TabShark', title: 'Welcome aboard', body: 'Your account is ready. TabShark reads packet captures on your own device. Nothing from your captures is ever uploaded. Your account only keeps your email and the saved filters and language you choose to sync.', button: 'Open TabShark', note: 'Need help? Just reply to this email.' },
    ar: { subject: 'أهلاً بك في TabShark', title: 'أهلاً بك', body: 'حسابك جاهز. يقرأ TabShark ملفات الالتقاط على جهازك أنت، ولا يُرفع أي شيء منها أبداً. حسابك يحتفظ فقط ببريدك والفلاتر المحفوظة واللغة التي تختار مزامنتها.', button: 'افتح TabShark', note: 'تحتاج مساعدة؟ فقط رد على هذه الرسالة.' }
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
function render(kind, lang) {
  const c = T[kind][lang], rtl = lang === 'ar', dir = rtl ? 'rtl' : 'ltr', align = rtl ? 'right' : 'left';
  const font = "'Segoe UI',Tahoma,Arial,sans-serif";
  const quote = c.quote ? `<div style="margin:18px 0 0;padding:14px 16px;background:#0e1415;border:1px solid #1f2a2c;border-${rtl ? 'right' : 'left'}:3px solid #1fa595;border-radius:8px;font:400 15px/1.7 ${font};color:#e7eeee;white-space:pre-wrap">{{reply_text}}</div>` : '';
  const action = c.code
    ? `<div dir="ltr" style="margin:22px 0;padding:16px 0;text-align:center;font:700 34px/1 Consolas,Menlo,monospace;letter-spacing:10px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px">{{code}}</div>`
    : `<p style="margin:26px 0;text-align:center"><a href="{{action_url}}" style="display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px ${font};border-radius:8px">${c.button}</a></p>`;
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${c.subject}</title></head>
<body style="margin:0;padding:0;background:#0b0f10">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0b0f10"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px">
<tr><td style="padding:26px 30px 8px;text-align:${align}"><img src="{{logo_url}}" alt="TabShark" height="30" style="display:block;height:30px;border:0"></td></tr>
<tr><td dir="${dir}" style="padding:10px 30px 8px;text-align:${align};font-family:${font};color:#e7eeee">
<h1 style="margin:10px 0 12px;font:700 22px/1.3 ${font};color:#ffffff">${c.title}</h1>
<p style="margin:0;font:400 15px/1.7 ${font};color:#b9c6c6">${c.body}</p>
${quote}${action}
<p style="margin:0 0 6px;font:400 12.5px/1.6 ${font};color:#8a9a9a">${c.note}</p>
</td></tr>
<tr><td dir="${dir}" style="padding:16px 30px 24px;text-align:${align};border-top:1px solid #232d2f;font:400 12px ${font};color:#6f7f7f">${FOOT[lang]}</td></tr>
</table></td></tr></table></body></html>
`;
}
function build() {
  fs.mkdirSync(OUT, { recursive: true });
  const subjects = {};
  for (const kind of Object.keys(T)) for (const lang of ['en', 'ar']) {
    fs.writeFileSync(path.join(OUT, `${kind}.${lang}.html`), render(kind, lang));
    (subjects[kind] = subjects[kind] || {})[lang] = T[kind][lang].subject;
  }
  fs.writeFileSync(path.join(OUT, 'subjects.json'), JSON.stringify(subjects, null, 2) + '\n');
  return subjects;
}
if (require.main === module) build();
module.exports = { render, build, T };
