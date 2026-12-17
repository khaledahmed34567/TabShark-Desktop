'use strict';
/* TabShark device OTP Worker (Cloudflare Workers, free plan). Secrets live ONLY in the Worker:
   BREVO_KEY (Brevo API key), HMAC_SECRET (random string). Variables: FIREBASE_API_KEY (public web key),
   MAIL_FROM (default contact@tabshark.cv), LOGO_URL. KV binding: OTP.
   Routes (POST, JSON, header Authorization: Bearer <Firebase ID token>):
     /device/status {deviceId, deviceToken}  -> {trusted}
     /device/send   {deviceId, lang}         -> {ok, masked, wait}
     /device/check  {deviceId, code}         -> {ok, deviceToken, mailed:[...]}  (also mails a "new device" notice when the user already had a device; optional label)
     Unauthenticated: /login {email,password} (4 wrong passwords lock the account on this site for LOCK_MINUTES, default 180),
     /reset/send {email} and /reset/confirm {email,code,password} (email code, 2 sends per 3 hours per email, 4 wrong codes lock;
       needs the SERVICE_ACCOUNT secret, otherwise answers 501 not_configured and the site falls back to Firebase's link mail).
     SMS is not used: Firebase phone auth needs a billing account. sendSms() is a hook for a free provider (SMS_WEBHOOK_URL).
     /contact {name,email,message,lang,hp} (public) -> {ok,receipt}: mails the team (reply-to the sender) and sends the automatic receipt; honeypot hp, 3/IP/hour, 2/email/day, 80/day
     /admin/reply {kind,id,message} (designed reply mail, stored on the ticket, status answered)
     /admin/users|user|status|revoke|audit|support|contact|ticket|overview|switch (overview = metadata only: counts, AI usage, active shares with masked recipients, blocked list; switch = KV kill switch sw:ai / sw:share) (admin panel API; ADMIN_EMAILS allowlist + verified email, via the service account)
     /verify/send (signed in) -> designed verification mail with a signed link; /verify/confirm {token} (public) marks the email verified (needs SERVICE_ACCOUNT)
     REVIEW_EMAIL (optional variable): that one account skips the device code (Store certification testers), max 300 checks a day, never for an admin address.
     /mail/welcome  {deviceId, deviceToken}  -> {ok} (once per user, only from a verified device)
     /email/send {deviceId, deviceToken, newEmail, password, lang} -> {ok, masked, wait}: change the account email. Trusted device + the current password (checked with Firebase) + a 6-digit code mailed to the NEW address.
     /email/confirm {deviceId, deviceToken, code} -> {ok}: after the code, the account email is changed (verified), the profile is updated, and a notice is mailed to the OLD address. Needs SERVICE_ACCOUNT (501 otherwise).
     /device/revoke {deviceId, deviceToken, target} -> {ok} (a trusted device signs another device out; the target must verify a code again)
   With SERVICE_ACCOUNT set, the Worker also writes audit/{id} (type, time, IP cut to /24 or /48, uid or email hash), sets users/{uid}.status,
   lastLoginAt and emailConfirmedAt, and refuses sign-in when users/{uid}.status is 'blocked'.
     /ai/explain {text,lang} (signed in, verified) -> {ok,text,left}: optional Workers AI explanation of ONE anonymised finding (needs the AI binding; AI_OFF turns it off; 8/user/day, 120/day total)
     /share/create|list|revoke (owner) and /share/otp|open (recipient): private end-to-end encrypted report share, see the block above shareOwner(); the Worker never has the key
   It never receives packet data. */
const TEMPLATES = {"activation":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>Activate your TabShark account | فعّل حسابك في TabShark</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Confirm your email</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Thanks for creating a TabShark account. Press the button to confirm {{email}} and finish setting up.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">أكّد بريدك الإلكتروني</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">شكراً لإنشاء حساب في TabShark. اضغط الزر لتأكيد {{email}} وإكمال إعداد الحساب.</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Activate account &nbsp;|&nbsp; تفعيل الحساب</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">If you did not create this account, you can ignore this email. The link stops working after a while.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">إذا لم تنشئ هذا الحساب يمكنك تجاهل هذه الرسالة. الرابط ينتهي بعد وقت قصير.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","otp":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>Your TabShark code: {{code}} | رمز TabShark الخاص بك: {{code}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\"><div style=\"display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px\">Your TabShark sign-in code is {{code}}. It works for {{minutes}} minutes. | رمز TabShark الخاص بك {{code}}. يعمل لمدة {{minutes}} دقائق.</div>\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Your sign-in code</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Enter this code in TabShark to continue. It works for {{minutes}} minutes and only once.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">رمز تسجيل الدخول</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">اكتب هذا الرمز في TabShark للمتابعة. يعمل لمدة {{minutes}} دقائق ولمرة واحدة فقط.</p></div>\n<div dir=\"ltr\" style=\"margin:22px 0;padding:16px 0;text-align:center;font:700 40px/1.1 Consolas,Menlo,monospace;letter-spacing:8px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px\">{{code}}</div>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">Nobody from TabShark will ever ask you for this code, by email, chat or phone. If you did not try to sign in, ignore this message and do not share the code.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">لن يطلب منك أحد من TabShark هذا الرمز أبداً، لا بالبريد ولا بالمحادثة ولا بالهاتف. إذا لم تحاول تسجيل الدخول فتجاهل هذه الرسالة ولا تشارك الرمز.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","welcome":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>Welcome to TabShark | أهلاً بك في TabShark</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Welcome to TabShark, we are glad you are here</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Thank you for creating your account. TabShark opens packet capture files and shows what is inside: which devices talked, and what each packet is. It runs on your own computer. Here is how to get started:</p><ol style=\"margin:12px 0 0;padding-left:22px;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\"><li style=\"margin:0 0 6px\">Open a packet capture file in the app. It is read on your device.</li><li style=\"margin:0 0 6px\">Use the filters to find what matters, and save the ones you use often.</li><li style=\"margin:0 0 6px\">Sign in on another device to get your saved filters and language there too. Every sign-in asks for a short code we send to this email, so only you get in.</li></ol><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">About your data: your captures never leave your device. We keep only your email, your saved filters and language, and a short list of the devices you verified. You can delete your account and all of it from the Account page at any time.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">أهلاً بك في TabShark، سعداء بوجودك معنا</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">شكراً لإنشاء حسابك. يفتح TabShark ملفات التقاط الحزم ويعرض ما بداخلها: أي الأجهزة تحدثت، وما هي كل حزمة. ويعمل على جهازك أنت. هذه خطوات البداية:</p><ol style=\"margin:12px 0 0;padding-right:22px;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\"><li style=\"margin:0 0 6px\">افتح ملف التقاط حزم في التطبيق. تتم قراءته على جهازك.</li><li style=\"margin:0 0 6px\">استخدم الفلاتر للوصول لما يهمك، واحفظ التي تستخدمها كثيراً.</li><li style=\"margin:0 0 6px\">سجّل الدخول من جهاز آخر لتجد فلاترك المحفوظة ولغتك هناك أيضاً. كل تسجيل دخول يطلب رمزاً قصيراً نرسله إلى هذا البريد، فلا يدخل غيرك.</li></ol><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">بخصوص بياناتك: ملفات الالتقاط لا تغادر جهازك أبداً. نحتفظ فقط ببريدك والفلاتر المحفوظة واللغة وقائمة قصيرة بالأجهزة التي أكدتها. يمكنك حذف حسابك وكل ذلك من صفحة الحساب في أي وقت.</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open TabShark &nbsp;|&nbsp; افتح TabShark</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">Need help, or have a question? Reply to this email, write to <a href=\"mailto:contact@tabshark.qd.je\" style=\"color:#2dd4bf;text-decoration:none\">contact@tabshark.qd.je</a>, or use the Contact page on the TabShark website. The TabShark team</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">تحتاج مساعدة أو عندك سؤال؟ رد على هذه الرسالة، أو اكتب إلى <a href=\"mailto:contact@tabshark.qd.je\" style=\"color:#2dd4bf;text-decoration:none\">contact@tabshark.qd.je</a>، أو استخدم صفحة «تواصل معنا» في موقع TabShark. فريق TabShark</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","signin":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>New sign-in to your TabShark account | تسجيل دخول جديد إلى حسابك في TabShark</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">New sign-in to your account</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Someone just signed in to your TabShark account from: {{device}}, on {{time}} (UTC). The sign-in passed the email code check.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">If this was you, there is nothing to do. If it was not you, change your password now and reply to this email so we can help.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">تسجيل دخول جديد إلى حسابك</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">تم تسجيل الدخول إلى حسابك في TabShark الآن من: {{device}}، بتاريخ {{time}} (UTC). وقد اجتاز التحقق برمز البريد.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">إذا كنت أنت فلا يلزم أي إجراء. إذا لم تكن أنت فغيّر كلمة المرور الآن ورد على هذه الرسالة لنساعدك.</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open TabShark &nbsp;|&nbsp; افتح TabShark</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">We send this notice for every sign-in.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">نرسل هذا الإشعار مع كل تسجيل دخول.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","newdevice":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>New device signed in to TabShark | تسجيل دخول من جهاز جديد في TabShark</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">A new device signed in</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Your TabShark account was just opened on a new device: {{device}}, on {{time}} (UTC). It passed the email code check.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">If this was you, there is nothing to do. If it was not you, change your password now and reply to this email so we can help.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">تم تسجيل الدخول من جهاز جديد</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">تم فتح حسابك في TabShark الآن من جهاز جديد: {{device}}، بتاريخ {{time}} (UTC). وقد اجتاز التحقق برمز البريد.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">إذا كنت أنت فلا يلزم أي إجراء. إذا لم تكن أنت فغيّر كلمة المرور الآن ورد على هذه الرسالة لنساعدك.</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open TabShark &nbsp;|&nbsp; افتح TabShark</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">We send this notice every time a new device is confirmed.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">نرسل هذا الإشعار في كل مرة يتم فيها تأكيد جهاز جديد.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","sharecode":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>Your code to open a TabShark report: {{code}} | رمزك لفتح تقرير TabShark: {{code}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Open the shared report</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Someone shared a private TabShark security report with you. Enter this code on the report page to open it. It works for {{minutes}} minutes and only once. The report is encrypted: TabShark cannot read it.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">افتح التقرير المشارك</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">شاركك شخص تقرير أمان خاصاً من TabShark. اكتب هذا الرمز في صفحة التقرير لفتحه. يعمل لمدة {{minutes}} دقائق ولمرة واحدة. التقرير مشفّر ولا يستطيع TabShark قراءته.</p></div>\n<div dir=\"ltr\" style=\"margin:22px 0;padding:16px 0;text-align:center;font:700 40px/1.1 Consolas,Menlo,monospace;letter-spacing:8px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px\">{{code}}</div>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">If you did not expect this, ignore this email. TabShark never asks for your password.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">إذا لم تكن تتوقع هذه الرسالة فتجاهلها. لا يطلب TabShark كلمة مرورك أبداً.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","shareinvite":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>{{owner}} shared a security report with you | شارك {{owner}} معك تقرير أمان</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">A security report was shared with you</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Hello {{name}}, {{owner}} shared a private TabShark security report with you. It is encrypted, so TabShark cannot read it. To open it you need the full private link from {{owner}} (it holds the decryption key), then confirm this email address with a code. The report expires on {{expires}} (UTC).</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">تمت مشاركة تقرير أمان معك</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">مرحباً {{name}}، شارك {{owner}} معك تقرير أمان خاصاً من TabShark. التقرير مشفّر ولا يستطيع TabShark قراءته. لفتحه تحتاج الرابط الخاص الكامل من {{owner}} (يحمل مفتاح فك التشفير)، ثم تؤكد هذا البريد برمز. ينتهي التقرير في {{expires}} (بالتوقيت العالمي).</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open the report page &nbsp;|&nbsp; افتح صفحة التقرير</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">If you did not expect this, ignore this email. Nothing opens without the private link and the code sent to this address.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">إذا لم تكن تتوقع هذه الرسالة فتجاهلها. لا يُفتح شيء دون الرابط الخاص والرمز المرسل إلى هذا البريد.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","sharelink":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>{{owner}} shared a security report with you | شارك {{owner}} معك تقرير أمان</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">A security report was shared with you</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Hello {{name}}, {{owner}} shared a private TabShark security report with you. It is encrypted, so TabShark cannot read it. The button below opens it. Then confirm this email address with a code. The report expires on {{expires}} (UTC).</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">تمت مشاركة تقرير أمان معك</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">مرحباً {{name}}، شارك {{owner}} معك تقرير أمان خاصاً من TabShark. التقرير مشفّر ولا يستطيع TabShark قراءته. يفتحه الزر أدناه. ثم تؤكد هذا البريد برمز. ينتهي التقرير في {{expires}} (بالتوقيت العالمي).</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open the report page &nbsp;|&nbsp; افتح صفحة التقرير</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">If you did not expect this, ignore this email. Nothing opens without the private link and the code sent to this address.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">إذا لم تكن تتوقع هذه الرسالة فتجاهلها. لا يُفتح شيء دون الرابط الخاص والرمز المرسل إلى هذا البريد.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","emailcode":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>Confirm your new TabShark email: {{code}} | أكّد بريدك الجديد في TabShark: {{code}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Confirm your new email</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Enter this code in TabShark to use this address for your account. It works for {{minutes}} minutes and only once.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">أكّد بريدك الجديد</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">اكتب هذا الرمز في TabShark لاستخدام هذا العنوان لحسابك. يعمل لمدة {{minutes}} دقائق ولمرة واحدة فقط.</p></div>\n<div dir=\"ltr\" style=\"margin:22px 0;padding:16px 0;text-align:center;font:700 40px/1.1 Consolas,Menlo,monospace;letter-spacing:8px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px\">{{code}}</div>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">If you did not ask to change your email, ignore this message and nothing changes. Nobody from TabShark will ever ask you for this code, by email, chat or phone.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">إذا لم تطلب تغيير بريدك فتجاهل هذه الرسالة ولن يتغير شيء. لن يطلب منك أحد من TabShark هذا الرمز أبداً، لا بالبريد ولا بالمحادثة ولا بالهاتف.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","emailchanged":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>The email on your TabShark account was changed | تم تغيير البريد في حسابك على TabShark</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Your account email was changed</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">The email address on your TabShark account was changed to {{newemail}}, on {{time}} (UTC). From now on you sign in with the new address, and codes are sent to it.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">If this was you, there is nothing to do. If it was not you, reply to this email right away so we can help.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">تم تغيير بريد حسابك</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">تم تغيير عنوان البريد في حسابك على TabShark إلى {{newemail}}، بتاريخ {{time}} (UTC). من الآن تسجّل الدخول بالعنوان الجديد، وتصل الرموز إليه.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">إذا كنت أنت فلا يلزم أي إجراء. إذا لم تكن أنت فرد على هذه الرسالة فوراً لنساعدك.</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open TabShark &nbsp;|&nbsp; افتح TabShark</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">We send this notice to the old address every time the email on an account is changed.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">نرسل هذا الإشعار إلى العنوان القديم في كل مرة يتغير فيها بريد حساب.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","resetcode":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>Your TabShark password reset code: {{code}} | رمز إعادة تعيين كلمة مرور TabShark: {{code}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Reset your password</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Enter this code in TabShark to choose a new password. It works for {{minutes}} minutes and only once. You get 2 codes every 3 hours, and 4 wrong tries lock the code.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">إعادة تعيين كلمة المرور</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">اكتب هذا الرمز في TabShark لاختيار كلمة مرور جديدة. يعمل لمدة {{minutes}} دقائق ولمرة واحدة. تحصل على رمزين كل 3 ساعات، وأربع محاولات خاطئة تقفل الرمز.</p></div>\n<div dir=\"ltr\" style=\"margin:22px 0;padding:16px 0;text-align:center;font:700 40px/1.1 Consolas,Menlo,monospace;letter-spacing:8px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px\">{{code}}</div>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">If you did not ask to reset your password, ignore this email. Your password stays the same.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">إذا لم تطلب إعادة تعيين كلمة المرور فتجاهل هذه الرسالة. كلمة مرورك تبقى كما هي.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","autoreply":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>We got your message | TabShark | وصلتنا رسالتك | TabShark</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Thanks, we got your message</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">This is an automatic reply to let you know your email reached TabShark Support. A real person will read it and answer as soon as possible.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">You do not need to reply to this message. If you forgot something, just send another email with the details. For account problems, never send your password. For faster help you can also use the support form on our website.</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">شكراً، وصلتنا رسالتك</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">هذا رد تلقائي ليخبرك أن رسالتك وصلت إلى دعم TabShark. سيقرؤها شخص حقيقي ويرد عليك في أقرب وقت.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">لا حاجة للرد على هذه الرسالة. إذا نسيت شيئاً فأرسل رسالة جديدة بالتفاصيل. في مشاكل الحساب لا ترسل كلمة المرور أبداً. للمساعدة الأسرع يمكنك أيضاً استخدام نموذج الدعم في موقعنا.</p></div>\n<p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Support page &nbsp;|&nbsp; صفحة الدعم</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">This reply is automatic, and we send it once per day to the same sender.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">هذا الرد تلقائي، ونرسله مرة واحدة يومياً لنفس المرسل.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n","support":"<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"color-scheme\" content=\"dark light\"><meta name=\"supported-color-schemes\" content=\"dark light\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>TabShark Support: {{subject}} | دعم TabShark: {{subject}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td style=\"padding:4px 30px 8px\">\n<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">A reply from TabShark Support</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Hi, here is our reply to your message:</p></div>\n<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>\n<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">رد من دعم TabShark</h1>\n<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">مرحباً، هذا ردنا على رسالتك:</p></div>\n<div dir=\"auto\" style=\"margin:20px 0 0;padding:14px 16px;background:#0e1415;border:1px solid #1f2a2c;border-left:3px solid #1fa595;border-radius:8px;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee;white-space:pre-wrap\">{{reply_text}}</div><p style=\"margin:26px 0;text-align:center\"><a href=\"{{action_url}}\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Open TabShark &nbsp;|&nbsp; افتح TabShark</a></p>\n<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">You can reply to this email to keep talking with us.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">يمكنك الرد على هذه الرسالة لمتابعة المحادثة معنا.</p>\n</td></tr>\n<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>\n</table></td></tr></table></body></html>\n"};
const SUBJECTS = {"activation":"Activate your TabShark account | فعّل حسابك في TabShark","otp":"Your TabShark code: {{code}} | رمز TabShark الخاص بك: {{code}}","welcome":"Welcome to TabShark | أهلاً بك في TabShark","signin":"New sign-in to your TabShark account | تسجيل دخول جديد إلى حسابك في TabShark","newdevice":"New device signed in to TabShark | تسجيل دخول من جهاز جديد في TabShark","sharecode":"Your code to open a TabShark report: {{code}} | رمزك لفتح تقرير TabShark: {{code}}","shareinvite":"{{owner}} shared a security report with you | شارك {{owner}} معك تقرير أمان","sharelink":"{{owner}} shared a security report with you | شارك {{owner}} معك تقرير أمان","emailcode":"Confirm your new TabShark email: {{code}} | أكّد بريدك الجديد في TabShark: {{code}}","emailchanged":"The email on your TabShark account was changed | تم تغيير البريد في حسابك على TabShark","resetcode":"Your TabShark password reset code: {{code}} | رمز إعادة تعيين كلمة مرور TabShark: {{code}}","autoreply":"We got your message | TabShark | وصلتنا رسالتك | TabShark","support":"TabShark Support: {{subject}} | دعم TabShark: {{subject}}"};
const CODE_TTL = 600, MAX_TRIES = 4, WAIT = 60, WINDOW = 10800, RESET_SENDS = 2, DEVICE_SENDS = 6, EMAIL_SENDS = 3;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type,x-ts-device-id,x-ts-device-token', 'access-control-allow-methods': 'POST,OPTIONS' };
const json = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'content-type': 'application/json' }, CORS) });
const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)));
}
const same = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function who(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  if (!m) return null;
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(env.FIREBASE_API_KEY), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken: m[1] }) });
  if (!r.ok) return null;
  const u = ((await r.json()).users || [])[0];
  return u && u.localId && u.email ? { uid: u.localId, email: u.email, verified: !!u.emailVerified } : null;
}
const okDevice = d => typeof d === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(d);
const mask = e => { const [n, d] = e.split('@'); return n.slice(0, 2) + '***@' + d; };
function fill(s, v) { return s.replace(/\{\{(\w+)\}\}/g, (_, k) => (v[k] != null ? v[k] : '')); }
async function sendMail(env, to, code, kind, extra) {
  kind = kind || 'otp';
  const v = Object.assign({ device: '', time: '' }, extra || {}, { code, minutes: String(CODE_TTL / 60), logo_url: env.LOGO_URL || 'https://tabshark.cv/logo.png', email: to, action_url: (extra && extra.action_url) || env.SITE_URL || 'https://tabshark.cv/' });
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'content-type': 'application/json' },
    body: JSON.stringify(Object.assign({ sender: { name: 'TabShark', email: env.MAIL_FROM || 'contact@tabshark.cv' }, to: [{ email: to }], subject: fill(SUBJECTS[kind], Object.assign({}, v, extra && extra.subject_raw != null ? { subject: extra.subject_raw } : {})), htmlContent: fill(TEMPLATES[kind], v) }, extra && extra.reply_to ? { replyTo: { email: extra.reply_to, name: 'TabShark Support' } } : {})) });
  return r.ok;
}

const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const b64u = b => btoa(String.fromCharCode.apply(null, new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64us = s => b64u(new TextEncoder().encode(s));
const adminToks = {};
const SCOPE_IDT = 'https://www.googleapis.com/auth/identitytoolkit', SCOPE_FS = 'https://www.googleapis.com/auth/datastore';
async function adminToken(env, scope) {
  scope = scope || SCOPE_IDT;
  const cached = adminToks[scope];
  if (cached && cached.t && Date.now() < cached.exp) return cached.t;
  const sa = JSON.parse(env.SERVICE_ACCOUNT), now = Math.floor(Date.now() / 1000);
  const head = b64us(JSON.stringify({ alg: 'RS256', typ: 'JWT' })), claim = b64us(JSON.stringify({ iss: sa.client_email, scope: scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----[A-Z ]+-----|\s/g, '')), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64u(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(head + '.' + claim)));
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + claim + '.' + sig });
  if (!r.ok) throw new Error('admin_token');
  const d = await r.json(); adminToks[scope] = { t: d.access_token, exp: Date.now() + (Number(d.expires_in) || 3000) * 1000 - 60000 };
  return adminToks[scope].t;
}
async function admin(env, method, body) {
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/projects/' + encodeURIComponent(env.PROJECT_ID || 'tabshark-c535b') + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await adminToken(env) }, body: JSON.stringify(body) });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}
/* hook for a free SMS provider. Off unless SMS_WEBHOOK_URL is set. Firebase phone auth is not used (needs billing). */
async function sendSms(env, to, text) {
  if (!env.SMS_WEBHOOK_URL) return false;
  const r = await fetch(env.SMS_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to, text }) });
  return r.ok;
}
/* Firestore through the service account (server side only). Used for the audit log, profile status and block check. */
const FSV = v => v === true || v === false ? { booleanValue: v } : v instanceof Date ? { timestampValue: v.toISOString() } : { stringValue: String(v) };
async function fsAdmin(env, method, path, body, query) {
  const r = await fetch('https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(env.PROJECT_ID || 'tabshark-c535b') + '/databases/(default)/documents' + path + (query || ''), { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await adminToken(env, SCOPE_FS) }, body: body ? JSON.stringify(body) : undefined });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}
/* keep only the network part of an IP: IPv4 /24, IPv6 /48 */
function truncIp(ip) {
  ip = String(ip || '');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.split('.').slice(0, 3).join('.') + '.0/24';
  if (ip.includes(':')) return ip.split(':').slice(0, 3).join(':') + '::/48';
  return '';
}
/* audit/{auto}: type, time, truncated IP, uid or email hash. Never passwords, codes or packet data. Best effort, off without SERVICE_ACCOUNT. */
async function audit(env, req, type, who) {
  if (!env.SERVICE_ACCOUNT) return;
  try {
    const f = { type: FSV(type), at: FSV(new Date()), ip: FSV(truncIp(req.headers.get('cf-connecting-ip'))) };
    if (who && who.uid) f.uid = FSV(who.uid);
    if (who && who.eh) f.emailHash = FSV(who.eh.slice(0, 16));
    await fsAdmin(env, 'POST', '/audit', { fields: f });
  } catch (e) { /* the audit log never blocks a sign-in */ }
}
async function isBlocked(env, uid) {
  if (!env.SERVICE_ACCOUNT) return false;
  try { const r = await fsAdmin(env, 'GET', '/users/' + uid); return !!(r.ok && r.data.fields && r.data.fields.status && r.data.fields.status.stringValue === 'blocked'); } catch (e) { return false; }
}
/* On sign-in: record last login, set status=active once, and the first time we see the email confirmed. */
async function syncProfile(env, uid, idToken) {
  if (!env.SERVICE_ACCOUNT) return;
  try {
    const cur = await fsAdmin(env, 'GET', '/users/' + uid), have = (cur.ok && cur.data.fields) || {};
    const f = { lastLoginAt: FSV(new Date()) }; const mask = ['lastLoginAt'];
    if (!have.status) { f.status = FSV('active'); mask.push('status'); }
    if (!have.emailConfirmedAt) {
      const l = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(env.FIREBASE_API_KEY), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ idToken }) });
      const u = l.ok && ((await l.json()).users || [])[0];
      if (u && u.emailVerified) { f.emailConfirmedAt = FSV(new Date()); mask.push('emailConfirmedAt'); }
    }
    await fsAdmin(env, 'PATCH', '/users/' + uid, { fields: f }, '?' + mask.map(m => 'updateMask.fieldPaths=' + m).join('&'));
  } catch (e) { /* best effort */ }
}
async function publicRoutes(path, req, env) {
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: 'bad' }, 400);
  const eh = await sha(email), LOCK = (Number(env.LOCK_MINUTES) || 180) * 60;
  if (path === '/login') {
    const k = 'lf:' + eh, n = Number(await env.OTP.get(k)) || 0;
    if (n >= MAX_TRIES) return json({ ok: false, error: 'locked', minutes: Math.ceil(LOCK / 60) }, 429);
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(env.FIREBASE_API_KEY), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: String(b.password || ''), returnSecureToken: true }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      await env.OTP.delete(k);
      if (await isBlocked(env, d.localId)) { await audit(env, req, 'login_blocked', { uid: d.localId }); return json({ ok: false, error: 'blocked' }, 403); }
      await audit(env, req, 'login_ok', { uid: d.localId }); await syncProfile(env, d.localId, d.idToken);
      return json({ ok: true, auth: d });
    }
    const m = String((d.error && d.error.message) || '');
    if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(m)) {
      await env.OTP.put(k, String(n + 1), { expirationTtl: LOCK });
      await audit(env, req, n + 1 >= MAX_TRIES ? 'login_locked' : 'login_fail', { eh });
      return json({ ok: false, error: n + 1 >= MAX_TRIES ? 'locked' : 'cred', left: Math.max(0, MAX_TRIES - n - 1), minutes: Math.ceil(LOCK / 60) }, n + 1 >= MAX_TRIES ? 429 : 400);
    }
    return json({ ok: false, error: 'auth', message: m }, 400);
  }
  if (!env.SERVICE_ACCOUNT) return json({ ok: false, error: 'not_configured' }, 501);
  if (path === '/reset/send') {
    const ip = req.headers.get('cf-connecting-ip') || 'x', ik = 'ri:' + (await sha(ip)), ic = Number(await env.OTP.get(ik)) || 0;
    if (ic >= 10) return json({ ok: false, error: 'rate', wait: 3600 }, 429);
    await env.OTP.put(ik, String(ic + 1), { expirationTtl: 3600 });
    const sk = 'rs:' + eh, sent = Number(await env.OTP.get(sk)) || 0;
    if (sent >= RESET_SENDS) return json({ ok: false, error: 'rate', wait: WINDOW }, 429);
    await env.OTP.put(sk, String(sent + 1), { expirationTtl: WINDOW });
    const u = await admin(env, 'accounts:lookup', { email: [email] });
    const user = u.ok && u.data.users && u.data.users[0];
    if (user) {
      const n = new Uint32Array(1); crypto.getRandomValues(n);
      const code = String(n[0] % 1000000).padStart(6, '0');
      await env.OTP.put('rc:' + eh, JSON.stringify({ h: await hmac(env.HMAC_SECRET, 'reset|' + eh + '|' + code), uid: user.localId, tries: 0 }), { expirationTtl: CODE_TTL });
      await sendMail(env, email, code, 'resetcode');
      await audit(env, req, 'reset_sent', { uid: user.localId });
    }
    return json({ ok: true, left: RESET_SENDS - sent - 1 });
  }
  if (path === '/reset/confirm') {
    const key = 'rc:' + eh, raw = await env.OTP.get(key);
    if (!raw) return json({ ok: false, error: 'expired' }, 410);
    const rec = JSON.parse(raw);
    if (rec.tries >= MAX_TRIES) { await env.OTP.delete(key); return json({ ok: false, error: 'locked' }, 429); }
    const h = await hmac(env.HMAC_SECRET, 'reset|' + eh + '|' + String(b.code || '').replace(/\D/g, ''));
    if (!same(h, rec.h)) { rec.tries++; await env.OTP.put(key, JSON.stringify(rec), { expirationTtl: CODE_TTL }); return json({ ok: false, error: 'wrong', left: MAX_TRIES - rec.tries }, 400); }
    if (String(b.password || '').length < 8) return json({ ok: false, error: 'weak' }, 400);
    const up = await admin(env, 'accounts:update', { localId: rec.uid, password: String(b.password) });
    if (!up.ok) return json({ ok: false, error: 'server' }, 502);
    await env.OTP.delete(key); await env.OTP.delete('lf:' + eh);
    await audit(env, req, 'reset_done', { uid: rec.uid });
    return json({ ok: true });
  }
  return json({ ok: false, error: 'route' }, 404);
}
/* Public contact form: message goes to the team mailbox (reply-to = sender), sender gets the automatic receipt.
   Abuse limits (free Brevo plan): honeypot field, 3 per IP per hour, 2 per email per day, 80 per day in total. Plain text only. */
const CONTACT_IP = 3, CONTACT_EMAIL = 2, CONTACT_DAY = 80;
const clean = (x, n) => String(x == null ? '' : x).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
async function contactRoute(req, env) {
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  if (b.hp) return json({ ok: true, receipt: true });
  const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase(), msg = String(b.message == null ? '' : b.message).replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || msg.length < 5 || msg.length > 3000) return json({ ok: false, error: 'bad' }, 400);
  const ip = req.headers.get('cf-connecting-ip') || 'x', ik = 'ci:' + (await sha(ip)), ek = 'ce:' + (await sha(email)), gk = 'cg:' + new Date().toISOString().slice(0, 10);
  const ic = Number(await env.OTP.get(ik)) || 0, ec = Number(await env.OTP.get(ek)) || 0, gc = Number(await env.OTP.get(gk)) || 0;
  if (ic >= CONTACT_IP || ec >= CONTACT_EMAIL) return json({ ok: false, error: 'rate' }, 429);
  if (gc >= CONTACT_DAY) return json({ ok: false, error: 'busy' }, 429);
  await env.OTP.put(ik, String(ic + 1), { expirationTtl: 3600 }); await env.OTP.put(ek, String(ec + 1), { expirationTtl: 86400 }); await env.OTP.put(gk, String(gc + 1), { expirationTtl: 172800 });
  const from = env.MAIL_FROM || 'contact@tabshark.cv', team = env.TEAM_MAIL || from;
  const text = 'From: ' + name + ' <' + email + '>\nLanguage: ' + (b.lang === 'ar' ? 'ar' : 'en') + '\nTime: ' + new Date().toISOString() + '\nNetwork: ' + (truncIp(ip) || 'unknown') + '\n\n' + msg + '\n';
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'TabShark contact form', email: from }, to: [{ email: team }], replyTo: { email, name }, subject: '[TabShark contact] ' + name, textContent: text }) });
  if (!r.ok) return json({ ok: false, error: 'mail_failed' }, 502);
  if (env.SERVICE_ACCOUNT) { try { await fsAdmin(env, 'POST', '/contact', { fields: { name: FSV(name), email: FSV(email), message: FSV(msg), lang: FSV(b.lang === 'ar' ? 'ar' : 'en'), at: FSV(new Date()), status: FSV('open') } }); } catch (e) { /* the mailbox copy is the main one */ } }
  const receipt = await sendMail(env, email, '', 'autoreply');
  await audit(env, req, 'contact_sent', { eh: await sha(email) });
  return json({ ok: true, receipt });
}
/* ---- Admin API for the separate admin panel. Server-side allowlist: ADMIN_EMAILS (default contact@tabshark.cv) AND a verified email.
   Everything goes through the service account, so the browser never gets broad Firestore access. Needs SERVICE_ACCOUNT. ---- */
const plainField = x => x.stringValue != null ? x.stringValue : x.timestampValue != null ? x.timestampValue : x.integerValue != null ? Number(x.integerValue) : x.booleanValue;
const plainDoc = d => { const o = { id: String(d.name || '').split('/').pop() }; const f = d.fields || {}; Object.keys(f).forEach(k => { o[k] = plainField(f[k]); }); return o; };
const pick = (o, keys) => { const r = {}; keys.forEach(k => { if (o[k] !== undefined) r[k] = o[k]; }); return r; };
const isAdminUser = (env, me) => me.verified && String(env.ADMIN_EMAILS || 'contact@tabshark.cv').toLowerCase().split(',').map(x => x.trim()).includes(me.email.toLowerCase());
async function fsList(env, path, extra) {
  const r = await fsAdmin(env, 'GET', path, null, '?pageSize=100' + (extra || ''));
  return r.ok ? (r.data.documents || []).map(plainDoc) : [];
}
/* Admin reply to a support ticket or contact message: a designed bilingual mail (reply-to contact@), stored on the document, audited, status 'answered'. */
const escHtml = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REPLY_ADMIN_HOUR = 30, REPLY_USER_DAY = 5;
async function adminReply(req, env, me, b) {
  const coll = b.kind === 'contact' ? '/contact/' : '/support/', text = String(b.message == null ? '' : b.message).replace(/\r\n?/g, '\n').trim();
  if (typeof b.id !== 'string' || !/^[A-Za-z0-9]{8,40}$/.test(b.id) || !text || text.length > 3000) return json({ ok: false, error: 'bad' }, 400);
  const hk = 'ar:' + me.uid + ':' + new Date().toISOString().slice(0, 13), hn = Number(await env.OTP.get(hk)) || 0;
  if (hn >= REPLY_ADMIN_HOUR) return json({ ok: false, error: 'rate', wait: 3600 }, 429);
  const g = await fsAdmin(env, 'GET', coll + b.id);
  if (!g.ok) return json({ ok: false, error: 'notfound' }, 404);
  const d = plainDoc(g.data), to = String(d.email || '').trim();
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to) || to.length > 200) return json({ ok: false, error: 'no_email' }, 422);
  const uk = 'au:' + (await sha(to.toLowerCase())) + ':' + new Date().toISOString().slice(0, 10), un = Number(await env.OTP.get(uk)) || 0;
  if (un >= REPLY_USER_DAY) return json({ ok: false, error: 'rate_user', wait: 86400 }, 429);
  await env.OTP.put(hk, String(hn + 1), { expirationTtl: 7200 }); await env.OTP.put(uk, String(un + 1), { expirationTtl: 172800 });
  const subj = String(d.subject || (b.kind === 'contact' ? 'Your message' : 'Your support request')).replace(/[\r\n]+/g, ' ').slice(0, 100);
  const ok = await sendMail(env, to, '', 'support', { reply_text: escHtml(text), subject: escHtml(subj), subject_raw: subj, reply_to: env.MAIL_FROM || 'contact@tabshark.cv' });
  if (!ok) return json({ ok: false, error: 'mail_failed' }, 502);
  const now = new Date();
  await fsAdmin(env, 'PATCH', coll + b.id, { fields: { reply: FSV(text), repliedAt: FSV(now), repliedBy: FSV(me.email), status: FSV('answered') } }, '?updateMask.fieldPaths=reply&updateMask.fieldPaths=repliedAt&updateMask.fieldPaths=repliedBy&updateMask.fieldPaths=status&currentDocument.exists=true');
  await audit(env, req, 'admin_reply', { uid: me.uid });
  return json({ ok: true });
}
async function adminRoutes(path, req, env, me) {
  if (!env.SERVICE_ACCOUNT) return json({ ok: false, error: 'not_configured' }, 501);
  if (!isAdminUser(env, me)) { await audit(env, req, 'admin_denied', { uid: me.uid }); return json({ ok: false, error: 'forbidden' }, 403); }
  let b = {}; try { b = await req.json(); } catch (e) { b = {}; }
  const okUid = u => typeof u === 'string' && /^[A-Za-z0-9]{10,40}$/.test(u);
  if (path === '/admin/users') {
    const list = await fsList(env, '/users');
    return json({ ok: true, users: list.map(u => pick(u, ['id', 'email', 'name', 'phone', 'status', 'createdAt', 'lastLoginAt', 'emailConfirmedAt', 'channelConsent'])).map(u => Object.assign({ status: 'active' }, u)) });
  }
  if (path === '/admin/user') {
    if (!okUid(b.uid)) return json({ ok: false, error: 'bad' }, 400);
    const devices = (await fsList(env, '/users/' + b.uid + '/devices')).map(d => pick(d, ['id', 'label', 'verifiedAt', 'lastSeen']));
    const events = (await fsList(env, '/users/' + b.uid + '/events', '&orderBy=at%20desc')).slice(0, 20).map(d => pick(d, ['id', 'type', 'at']));
    const revoked = [];
    for (const d of devices) if (await env.OTP.get('rev:' + b.uid + ':' + d.id)) revoked.push(d.id);
    return json({ ok: true, devices, events, revoked });
  }
  if (path === '/admin/status') {
    if (!okUid(b.uid) || !['active', 'blocked'].includes(b.status)) return json({ ok: false, error: 'bad' }, 400);
    if (b.uid === me.uid) return json({ ok: false, error: 'self' }, 400);
    const up = await admin(env, 'accounts:update', { localId: b.uid, disableUser: b.status === 'blocked' });
    if (!up.ok) return json({ ok: false, error: 'server' }, 502);
    const r = await fsAdmin(env, 'PATCH', '/users/' + b.uid, { fields: { status: FSV(b.status) } }, '?updateMask.fieldPaths=status');
    if (!r.ok) return json({ ok: false, error: 'server' }, 502);
    await audit(env, req, b.status === 'blocked' ? 'admin_blocked' : 'admin_unblocked', { uid: b.uid });
    return json({ ok: true });
  }
  if (path === '/admin/revoke') {
    if (!okUid(b.uid) || !okDevice(b.target)) return json({ ok: false, error: 'bad' }, 400);
    await env.OTP.put('rev:' + b.uid + ':' + b.target, '1');
    await fsAdmin(env, 'DELETE', '/users/' + b.uid + '/devices/' + b.target);
    await audit(env, req, 'admin_device_revoked', { uid: b.uid });
    return json({ ok: true });
  }
  if (path === '/admin/audit') {
    const list = await fsList(env, '/audit', '&orderBy=at%20desc');
    return json({ ok: true, events: list.map(e => pick(e, ['id', 'type', 'at', 'ip', 'uid', 'emailHash'])) });
  }
  if (path === '/admin/support' || path === '/admin/contact') {
    const coll = path === '/admin/support' ? '/support' : '/contact', ord = path === '/admin/support' ? 'createdAt' : 'at';
    const list = await fsList(env, coll, '&orderBy=' + ord + '%20desc');
    return json({ ok: true, items: list.map(e => pick(e, ['id', 'name', 'email', 'subject', 'message', 'status', 'lang', 'createdAt', 'at', 'reply', 'repliedAt'])) });
  }
  if (path === '/admin/overview') {
    const day = new Date().toISOString().slice(0, 10), kv = env.OTP, num = async k => Number(await kv.get(k)) || 0;
    const users = await fsList(env, '/users'), blocked = users.filter(u => u.status === 'blocked').map(u => pick(u, ['id', 'name', 'email']));
    const byId = {}; users.forEach(u => { byId[u.id] = u.email; });
    const ai = { today: await num('aig:' + day), globalLimit: AI_GLOBAL, userLimit: AI_USER, off: await swOff(env, 'ai'), top: [] };
    const al = await kv.list({ prefix: 'ai:', limit: 200 });
    for (const k of al.keys) { const m = /^ai:([A-Za-z0-9]+):(\d{4}-\d\d-\d\d)$/.exec(k.name); if (m && m[2] === day) ai.top.push({ email: byId[m[1]] || m[1], n: await num(k.name) }); }
    ai.top.sort((a, b) => b.n - a.n); ai.top = ai.top.slice(0, 10);
    const sl = await kv.list({ prefix: 'sh:', limit: 100 }), shares = [];
    for (const k of sl.keys) { if (!/^sh:[A-Za-z0-9_-]{16,32}$/.test(k.name)) continue; let r = null; try { r = JSON.parse(await kv.get(k.name) || 'null'); } catch (e) { r = null; } if (r && r.e > Date.now()) shares.push({ id: k.name.slice(3, 11), owner: r.oe, ownerName: r.on, to: r.rm || [], created: r.c, expires: r.e, opens: r.n || 0 }); }
    shares.sort((a, b) => b.created - a.created);
    return json({ ok: true, users: { total: users.length, blocked }, ai, share: { off: await swOff(env, 'share'), today: await num('shg:' + day), globalLimit: SHARE_GLOBAL_DAY, userLimit: SHARE_USER_DAY, active: shares }, limits: { aiUser: AI_USER, aiGlobal: AI_GLOBAL, shareUser: SHARE_USER_DAY, shareGlobal: SHARE_GLOBAL_DAY, shareOpens: SHARE_OPENS, shareRecipients: SHARE_RCPT } });
  }
  if (path === '/admin/switch') {
    if (!['ai', 'share'].includes(b.name) || typeof b.off !== 'boolean') return json({ ok: false, error: 'bad' }, 400);
    if (b.off) await env.OTP.put('sw:' + b.name, '1'); else await env.OTP.delete('sw:' + b.name);
    await audit(env, req, b.off ? 'admin_switch_off_' + b.name : 'admin_switch_on_' + b.name, { uid: me.uid });
    return json({ ok: true });
  }
  if (path === '/admin/reply') return adminReply(req, env, me, b);
  if (path === '/admin/ticket') {
    const coll = b.kind === 'contact' ? '/contact/' : '/support/';
    if (typeof b.id !== 'string' || !/^[A-Za-z0-9]{8,40}$/.test(b.id) || !['open', 'closed'].includes(b.status)) return json({ ok: false, error: 'bad' }, 400);
    const r = await fsAdmin(env, 'PATCH', coll + b.id, { fields: { status: FSV(b.status) } }, '?updateMask.fieldPaths=status&currentDocument.exists=true');
    return r.ok ? json({ ok: true }) : json({ ok: false, error: 'server' }, 502);
  }
  return json({ ok: false, error: 'route' }, 404);
}

/* Designed verification mail. The link carries a signed token (uid, email hash, expiry); /verify/confirm checks it and marks the Firebase
   account verified through the service account. Firebase's own plain verification mail is not used. */
const VERIFY_TTL = 86400, VERIFY_SENDS = 3;
async function verifyToken(env, uid, email) {
  const payload = b64us(JSON.stringify({ u: uid, h: (await sha(String(email).toLowerCase())).slice(0, 16), x: Math.floor(Date.now() / 1000) + VERIFY_TTL }));
  return payload + '.' + (await hmac(env.HMAC_SECRET, 'verify|' + payload));
}
async function verifyConfirm(req, env) {
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  const parts = String(b.token || '').split('.');
  if (parts.length !== 2 || !/^[\w-]+$/.test(parts[0]) || !same(parts[1], await hmac(env.HMAC_SECRET, 'verify|' + parts[0]))) return json({ ok: false, error: 'bad' }, 400);
  let p; try { p = JSON.parse(atob(parts[0].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  if (!p || typeof p.u !== 'string' || !(p.x > Math.floor(Date.now() / 1000))) return json({ ok: false, error: 'expired' }, 410);
  if (!env.SERVICE_ACCOUNT) return json({ ok: false, error: 'not_configured' }, 501);
  const u = await admin(env, 'accounts:lookup', { localId: [p.u] }), user = u.ok && u.data.users && u.data.users[0];
  if (!user || (await sha(String(user.email || '').toLowerCase())).slice(0, 16) !== p.h) return json({ ok: false, error: 'bad' }, 400);
  if (!user.emailVerified) await admin(env, 'accounts:update', { localId: p.u, emailVerified: true });
  await audit(env, req, 'email_verified', { uid: p.u });
  return json({ ok: true });
}
async function verifySend(req, env, me) {
  if (me.verified) return json({ ok: true, already: true });
  const k = 'vs:' + me.uid, n = Number(await env.OTP.get(k)) || 0;
  if (n >= VERIFY_SENDS) return json({ ok: false, error: 'rate', wait: WINDOW }, 429);
  await env.OTP.put(k, String(n + 1), { expirationTtl: WINDOW });
  const link = (env.SITE_URL || 'https://tabshark.qd.je/').replace(/#.*$/, '').replace(/\/?$/, '/') + '#/verify?t=' + await verifyToken(env, me.uid, me.email);
  if (!(await sendMail(env, me.email, '', 'activation', { action_url: link }))) return json({ ok: false, error: 'mail_failed' }, 502);
  return json({ ok: true, mailed: ['activation'] });
}
const REVIEW_DAILY = 300;
const isReviewUser = (env, me) => { const r = String(env.REVIEW_EMAIL || '').trim().toLowerCase(), e = me.email.toLowerCase(); return !!r && e === r && !String(env.ADMIN_EMAILS || 'contact@tabshark.cv').toLowerCase().split(',').map(x => x.trim()).includes(e); };
/* ---- AI "Explain" (optional, free plan). Needs the Workers AI binding named AI. Off when AI_OFF is set.
   Receives ONE short anonymised finding (Host A / Host B, never an IP, MAC or domain) and returns a short explanation. Nothing is stored or logged:
   only counters (per user per day, and one global per day) are kept in KV. No AI Gateway, so no response caching. ---- */
const AI_USER = 8, AI_GLOBAL = 120, AI_MODEL = '@cf/ibm-granite/granite-4.0-h-micro';
const AI_BAD = /\b(?:\d{1,3}\.){3}\d{1,3}\b|\b[0-9a-f]{2}(?:[:-][0-9a-f]{2}){5}\b|(?<![\w:])(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}(?![\w:])|@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i;
const swOff = async (env, k) => !!env.OTP && (await env.OTP.get('sw:' + k)) === '1';
async function aiExplain(req, env, me) {
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  if (env.AI_OFF || !env.AI) return json({ ok: false, error: 'not_configured' }, 501);
  if (await swOff(env, 'ai')) return json({ ok: false, error: 'off' }, 503);
  if (!me.verified) return json({ ok: false, error: 'verify' }, 403);
  const text = String(b.text == null ? '' : b.text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim(), lg = b.lang === 'ar' ? 'ar' : 'en';
  if (text.length < 10 || text.length > 800 || AI_BAD.test(text)) return json({ ok: false, error: 'bad' }, 400);
  if (await isBlocked(env, me.uid)) return json({ ok: false, error: 'blocked' }, 403);
  const day = new Date().toISOString().slice(0, 10), uk = 'ai:' + me.uid + ':' + day, gk = 'aig:' + day;
  const uc = Number(await env.OTP.get(uk)) || 0, gc = Number(await env.OTP.get(gk)) || 0;
  if (uc >= AI_USER) return json({ ok: false, error: 'rate' }, 429);
  if (gc >= AI_GLOBAL) return json({ ok: false, error: 'busy' }, 429);
  await env.OTP.put(uk, String(uc + 1), { expirationTtl: 172800 }); await env.OTP.put(gk, String(gc + 1), { expirationTtl: 172800 });
  const sys = 'You help people understand network problems found in a packet capture. You get one short finding. Hosts are anonymised as Host A, Host B and so on. Explain in plain words what it most likely means, how serious it is, and give 2 to 4 concrete next steps. Say clearly when you are unsure. Do not invent facts, names or addresses. Do not ask for private data. Keep it under 150 words. Write the whole answer in ' + (lg === 'ar' ? 'Arabic' : 'English') + '.';
  let out = '';
  try { const r = await env.AI.run(AI_MODEL, { messages: [{ role: 'system', content: sys }, { role: 'user', content: text }], max_tokens: 700 }); out = String(r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content)) || '').trim().slice(0, 2000); } catch (e) { return json({ ok: false, error: 'ai_failed' }, 502); }
  if (!out) return json({ ok: false, error: 'ai_failed' }, 502);
  await audit(env, req, 'ai_explain', { uid: me.uid });
  return json({ ok: true, text: out, left: Math.max(0, AI_USER - uc - 1) });
}
/* ---- Private shared security report. END-TO-END ENCRYPTED: the app encrypts the report with AES-GCM on the device; the key lives only in the link fragment (#...), which browsers never send.
   This Worker stores ONLY the encrypted blob, the owner uid, the expiry and an HMAC of the recipient email (not the email). KV expiry deletes it; the owner can revoke it.
   Owner routes (signed in, verified): /share/create {ct,iv,rcpts[1-3]:[{email,name}],ownerName,days,lang} (mails each allowed recipient a designed invite WITHOUT the key) -> {id,exp}; /share/list -> {items}; /share/revoke {id}.
   Recipient routes (public, no account): /share/otp {id,email,lang} (always answers ok, mails a 6-digit code only when the email is the allowed one); /share/open {id,email,code} -> {ct,iv,created,exp}. ---- */
const SHARE_MAX_B64 = 2400000, SHARE_DAYS = [1, 3, 7], SHARE_USER_DAY = 5, SHARE_GLOBAL_DAY = 30, SHARE_OPENS = 20, SHARE_OTP_GLOBAL = 120, SHARE_RCPT = 3;
const b64ok = (v, min) => typeof v === 'string' && v.length >= (min || 20) && v.length <= SHARE_MAX_B64 && /^[A-Za-z0-9_-]+={0,2}$/.test(v);
const shareId = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return b64u(a); };
const emailOk = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 120;
const maskMail = e => { const [n, d] = e.split('@'); return n.slice(0, 1) + '***@' + d; };
const shareHash = (env, email) => hmac(env.HMAC_SECRET, 'share|' + email);
async function shareOwner(path, req, env, me, b) {
  if (!env.OTP) return json({ ok: false, error: 'server' }, 500);
  if (!me.verified) return json({ ok: false, error: 'verify' }, 403);
  if (await isBlocked(env, me.uid)) return json({ ok: false, error: 'blocked' }, 403);
  if (path === '/share/create' && await swOff(env, 'share')) return json({ ok: false, error: 'off' }, 503);
  const ik = 'shu:' + me.uid, now = Date.now();
  let items = []; try { items = JSON.parse(await env.OTP.get(ik) || '[]'); } catch (e) { items = []; }
  items = items.filter(x => x.e > now);
  if (path === '/share/list') return json({ ok: true, items });
  if (path === '/share/revoke') {
    const id = String(b.id || ''); if (!/^[A-Za-z0-9_-]{16,32}$/.test(id)) return json({ ok: false, error: 'bad' }, 400);
    if (!items.some(x => x.id === id)) return json({ ok: false, error: 'none' }, 404);
    const rec = JSON.parse(await env.OTP.get('sh:' + id) || '{}');
    await env.OTP.delete('sh:' + id); for (const h of rec.rh || []) await env.OTP.delete('shc:' + id + ':' + h.slice(0, 16));
    await env.OTP.put(ik, JSON.stringify(items.filter(x => x.id !== id)), { expirationTtl: 700000 });
    await audit(env, req, 'share_revoked', { uid: me.uid });
    return json({ ok: true });
  }
  const nm = v => String(v == null ? '' : v).replace(/[<>&"'`\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60), seenE = {}, rc = [], days = Number(b.days);
  (Array.isArray(b.rcpts) ? b.rcpts : []).forEach(x => { const e = String(x && x.email || '').trim().toLowerCase(), n = nm(x && x.name); if (!seenE[e]) { seenE[e] = 1; rc.push({ e, n }); } });
  const ownerName = nm(b.ownerName), emails = rc.map(x => x.e);
  if (!rc.length || rc.length > SHARE_RCPT || !rc.every(x => emailOk(x.e) && x.n) || !SHARE_DAYS.includes(days) || !b64ok(b.ct) || !b64ok(b.iv, 12) || b.iv.length > 40) return json({ ok: false, error: 'bad' }, 400);
  if (items.length >= 20) return json({ ok: false, error: 'many' }, 429);
  const day = new Date().toISOString().slice(0, 10), uk = 'shn:' + me.uid + ':' + day, gk = 'shg:' + day;
  const uc = Number(await env.OTP.get(uk)) || 0, gc = Number(await env.OTP.get(gk)) || 0;
  if (uc >= SHARE_USER_DAY) return json({ ok: false, error: 'rate' }, 429);
  if (gc >= SHARE_GLOBAL_DAY) return json({ ok: false, error: 'busy' }, 429);
  await env.OTP.put(uk, String(uc + 1), { expirationTtl: 172800 }); await env.OTP.put(gk, String(gc + 1), { expirationTtl: 172800 });
  const id = shareId(), exp = now + days * 86400000, rh = [];
  for (const e of emails) rh.push(await shareHash(env, e));
  await env.OTP.put('sh:' + id, JSON.stringify({ o: me.uid, oe: me.email, on: ownerName, rh, rm: emails.map(maskMail), ct: b.ct, iv: b.iv, c: now, e: exp, n: 0 }), { expirationTtl: days * 86400 + 3600 });
  items.push({ id, c: now, e: exp, r: emails.map(maskMail) });
  await env.OTP.put(ik, JSON.stringify(items), { expirationTtl: 700000 });
  /* designed invite to each allowed recipient: who shared it, the report page (NO key in it) and when it expires. The private link with the key is sent by the owner. */
  const site = (env.SITE_URL || 'https://tabshark.qd.je/').replace(/\/?$/, '/'), when = new Date(exp).toISOString().replace('T', ' ').slice(0, 16);
  let invited = 0;
  /* optional (owner ticked the box): the invite carries the full link WITH the key. The key is only passed to the mail provider, never stored or logged. */
  const withKey = b.withKey === true && typeof b.key === 'string' && /^[A-Za-z0-9_-]{40,50}$/.test(b.key);
  const who = (ownerName ? ownerName + ' (' + me.email + ')' : me.email);
  for (const x of rc) { if (await sendMail(env, x.e, '', withKey ? 'sharelink' : 'shareinvite', { owner: who, name: x.n, expires: when, action_url: site + '#/r/' + id + (withKey ? '~' + b.key : '') })) invited++; }
  await audit(env, req, 'share_created', { uid: me.uid });
  return json({ ok: true, id, exp, invited });
}
async function shareOpen(path, req, env) {
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  const id = String(b.id || ''), email = String(b.email || '').trim().toLowerCase();
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(id) || !env.OTP) return json({ ok: false, error: 'bad' }, 400);
  if (path !== '/share/meta' && await swOff(env, 'share')) return json({ ok: false, error: 'off' }, 503);
  const raw = await env.OTP.get('sh:' + id); let rec = null; try { rec = raw ? JSON.parse(raw) : null; } catch (e) { rec = null; }
  const live = !!(rec && rec.e > Date.now());
  if (path === '/share/meta') return live ? json({ ok: true, exp: rec.e, now: Date.now() }) : json({ ok: false, error: 'gone' }, 404);
  if (!emailOk(email)) return json({ ok: false, error: 'bad' }, 400);
  const eh = live ? await shareHash(env, email) : '', mine = live && (rec.rh || []).some(h => same(h, eh)), ck = 'shc:' + id + ':' + eh.slice(0, 16);
  if (path === '/share/otp') {
    const ip = req.headers.get('cf-connecting-ip') || 'x', ik = 'shi:' + (await sha(ip)), ic = Number(await env.OTP.get(ik)) || 0;
    const dk = 'shd:' + new Date().toISOString().slice(0, 10), dc = Number(await env.OTP.get(dk)) || 0;
    if (ic >= 6) return json({ ok: false, error: 'rate' }, 429);
    if (dc >= SHARE_OTP_GLOBAL) return json({ ok: false, error: 'busy' }, 429);
    await env.OTP.put(ik, String(ic + 1), { expirationTtl: 3600 });
    if (mine) {
      const sk = 'shs:' + id + ':' + eh.slice(0, 16), sent = Number(await env.OTP.get(sk)) || 0;
      if (sent >= 5) return json({ ok: false, error: 'rate' }, 429);
      await env.OTP.put(sk, String(sent + 1), { expirationTtl: 3600 }); await env.OTP.put(dk, String(dc + 1), { expirationTtl: 172800 });
      const n = new Uint32Array(1); crypto.getRandomValues(n); const code = String(n[0] % 1000000).padStart(6, '0');
      await env.OTP.put(ck, JSON.stringify({ h: await hmac(env.HMAC_SECRET, 'sharecode|' + id + '|' + eh + '|' + code), tries: 0 }), { expirationTtl: CODE_TTL });
      await sendMail(env, email, code, 'sharecode');
    }
    return json({ ok: true });
  }
  const craw = await env.OTP.get(ck);
  if (!craw || !mine) return json({ ok: false, error: craw ? 'wrong' : 'expired' }, craw ? 400 : 410);
  const c = JSON.parse(craw);
  if (c.tries >= MAX_TRIES) { await env.OTP.delete(ck); return json({ ok: false, error: 'locked' }, 429); }
  if (!same(await hmac(env.HMAC_SECRET, 'sharecode|' + id + '|' + eh + '|' + String(b.code || '').replace(/\D/g, '')), c.h)) { c.tries++; await env.OTP.put(ck, JSON.stringify(c), { expirationTtl: CODE_TTL }); return json({ ok: false, error: 'wrong', left: MAX_TRIES - c.tries }, 400); }
  await env.OTP.delete(ck);
  if (rec.n >= SHARE_OPENS) return json({ ok: false, error: 'limit' }, 429);
  rec.n++; await env.OTP.put('sh:' + id, JSON.stringify(rec), { expirationTtl: Math.max(60, Math.ceil((rec.e - Date.now()) / 1000) + 3600) });
  await audit(env, req, 'share_opened', { eh: await sha(email) });
  return json({ ok: true, ct: rec.ct, iv: rec.iv, created: rec.c, exp: rec.e, now: Date.now(), owner: rec.oe || '', ownerName: rec.on || '' });
}
async function handle(req, env) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  const path = new URL(req.url).pathname;
  if (path === '/contact') return contactRoute(req, env);
  if (path === '/share/otp' || path === '/share/open' || path === '/share/meta') return shareOpen(path, req, env);
  if (path === '/verify/confirm') return verifyConfirm(req, env);
  if (path === '/login' || path === '/reset/send' || path === '/reset/confirm') return publicRoutes(path, req, env);
  const me = await who(req, env);
  if (!me) return json({ ok: false, error: 'auth' }, 401);
  if (path.startsWith('/admin/')) return adminRoutes(path, req, env, me);
  if (path === '/verify/send') return verifySend(req, env, me);
  if (path === '/ai/explain') return aiExplain(req, env, me);
  if (path === '/share/create' || path === '/share/list' || path === '/share/revoke') { let sb = {}; try { sb = await req.json(); } catch (e) { sb = {}; } return shareOwner(path, req, env, me, sb); }
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  if (!okDevice(b.deviceId)) return json({ ok: false, error: 'bad' }, 400);
  const trust = await hmac(env.HMAC_SECRET, 'dev|' + me.uid + '|' + b.deviceId);
  if (await isBlocked(env, me.uid)) { await audit(env, req, 'blocked_call', { uid: me.uid }); return json({ ok: false, error: 'blocked' }, 403); }
  const revoked = !!(await env.OTP.get('rev:' + me.uid + ':' + b.deviceId));
  /* Store reviewer account: ONE email in REVIEW_EMAIL skips the emailed device code so certification testers can sign in. It never applies to an admin
     address, is capped per day, is audited, and is switched off by deleting REVIEW_EMAIL. */
  const review = isReviewUser(env, me);
  if (review && (path === '/device/status' || path === '/device/send')) {
    const dk = 'rv:' + new Date().toISOString().slice(0, 10), dn = Number(await env.OTP.get(dk)) || 0;
    if (dn < REVIEW_DAILY) { await env.OTP.put(dk, String(dn + 1), { expirationTtl: 172800 }); if (dn === 0) await audit(env, req, 'review_signin', { uid: me.uid }); if (path === '/device/status') return json({ ok: true, trusted: true, review: true }); }
  }
  if (path === '/device/status') return json({ ok: true, trusted: !revoked && same(String(b.deviceToken || ''), trust) });
  if (path === '/device/revoke') {
    if (revoked || !same(String(b.deviceToken || ''), trust)) return json({ ok: false, error: 'device' }, 403);
    if (!okDevice(b.target) || b.target === b.deviceId) return json({ ok: false, error: 'bad' }, 400);
    await env.OTP.put('rev:' + me.uid + ':' + b.target, '1');
    await audit(env, req, 'device_revoked', { uid: me.uid });
    return json({ ok: true });
  }
  if (path === '/email/send' || path === '/email/confirm') {
    if (revoked || !same(String(b.deviceToken || ''), trust)) return json({ ok: false, error: 'device' }, 403);
    if (!env.SERVICE_ACCOUNT) return json({ ok: false, error: 'not_configured' }, 501);
    const ek = 'em:' + me.uid;
    if (path === '/email/send') {
      const ne = String(b.newEmail || '').trim().toLowerCase();
      if (!emailOk(ne)) return json({ ok: false, error: 'bad' }, 400);
      if (ne === me.email.toLowerCase()) return json({ ok: false, error: 'same' }, 400);
      /* the current password is checked here, with Firebase, so a stolen open session alone cannot move the account to another address */
      const fk = 'ef:' + me.uid, fails = Number(await env.OTP.get(fk)) || 0;
      if (fails >= 5) return json({ ok: false, error: 'locked' }, 429);
      const pr = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + encodeURIComponent(env.FIREBASE_API_KEY), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: me.email, password: String(b.password || ''), returnSecureToken: false }) });
      if (!pr.ok) { await env.OTP.put(fk, String(fails + 1), { expirationTtl: WINDOW }); await audit(env, req, 'email_change_badpw', { uid: me.uid }); return json({ ok: false, error: 'cred' }, 403); }
      await env.OTP.delete(fk);
      if (await env.OTP.get('el:' + me.uid)) return json({ ok: false, error: 'rate', wait: WAIT }, 429);
      const ec = Number(await env.OTP.get('ec:' + me.uid)) || 0;
      if (ec >= EMAIL_SENDS) return json({ ok: false, error: 'rate', wait: WINDOW }, 429);
      const tk = await admin(env, 'accounts:lookup', { email: [ne] });
      if (!tk.ok) return json({ ok: false, error: 'server' }, 502);
      if ((tk.data.users || []).length) return json({ ok: false, error: 'taken' }, 409);
      await env.OTP.put('ec:' + me.uid, String(ec + 1), { expirationTtl: WINDOW }); await env.OTP.put('el:' + me.uid, '1', { expirationTtl: WAIT });
      const n = new Uint32Array(1); crypto.getRandomValues(n);
      const code = String(n[0] % 1000000).padStart(6, '0');
      await env.OTP.put(ek, JSON.stringify({ h: await hmac(env.HMAC_SECRET, 'email|' + me.uid + '|' + ne + '|' + code), ne, tries: 0 }), { expirationTtl: CODE_TTL });
      if (!(await sendMail(env, ne, code, 'emailcode'))) { await env.OTP.delete(ek); return json({ ok: false, error: 'mail_failed' }, 502); }
      await audit(env, req, 'email_change_sent', { uid: me.uid });
      return json({ ok: true, masked: mask(ne), wait: WAIT, mailed: ['emailcode'] });
    }
    const raw = await env.OTP.get(ek);
    if (!raw) return json({ ok: false, error: 'expired' }, 410);
    const rec = JSON.parse(raw);
    if (rec.tries >= MAX_TRIES) { await env.OTP.delete(ek); return json({ ok: false, error: 'locked' }, 429); }
    const h = await hmac(env.HMAC_SECRET, 'email|' + me.uid + '|' + rec.ne + '|' + String(b.code || '').replace(/\D/g, ''));
    if (!same(h, rec.h)) { rec.tries++; await env.OTP.put(ek, JSON.stringify(rec), { expirationTtl: CODE_TTL }); return json({ ok: false, error: 'wrong', left: MAX_TRIES - rec.tries }, 400); }
    const tk = await admin(env, 'accounts:lookup', { email: [rec.ne] });
    if (!tk.ok) return json({ ok: false, error: 'server' }, 502);
    if ((tk.data.users || []).length) { await env.OTP.delete(ek); return json({ ok: false, error: 'taken' }, 409); }
    const up = await admin(env, 'accounts:update', { localId: me.uid, email: rec.ne, emailVerified: true });
    if (!up.ok) return json({ ok: false, error: 'server' }, 502);
    await env.OTP.delete(ek);
    await fsAdmin(env, 'PATCH', '/users/' + me.uid, { fields: { email: FSV(rec.ne), emailConfirmedAt: FSV(new Date()) } }, '?updateMask.fieldPaths=email&updateMask.fieldPaths=emailConfirmedAt');
    const when = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const told = await sendMail(env, me.email, '', 'emailchanged', { newemail: mask(rec.ne), time: when });
    await audit(env, req, 'email_changed', { uid: me.uid });
    return json({ ok: true, noticed: told });
  }
  if (path === '/mail/welcome') {
    if (revoked || !same(String(b.deviceToken || ''), trust)) return json({ ok: false, error: 'device' }, 403);
    if (await env.OTP.get('welcome:' + me.uid)) return json({ ok: true, already: true });
    await env.OTP.put('welcome:' + me.uid, '1');
    if (!(await sendMail(env, me.email, '', 'welcome'))) { await env.OTP.delete('welcome:' + me.uid); return json({ ok: false, error: 'mail_failed' }, 502); }
    return json({ ok: true, mailed: ['welcome'] });
  }
  if (path === '/device/send') {
    const rl = await env.OTP.get('rl:' + me.uid);
    if (rl) return json({ ok: false, error: 'rate', wait: WAIT }, 429);
    const dc = Number(await env.OTP.get('dc:' + me.uid)) || 0;
    if (dc >= DEVICE_SENDS) return json({ ok: false, error: 'rate', wait: WINDOW }, 429);
    await env.OTP.put('dc:' + me.uid, String(dc + 1), { expirationTtl: WINDOW });
    await env.OTP.put('rl:' + me.uid, '1', { expirationTtl: WAIT });
    const n = new Uint32Array(1); crypto.getRandomValues(n);
    const code = String(n[0] % 1000000).padStart(6, '0');
    await env.OTP.put('otp:' + me.uid + ':' + b.deviceId, JSON.stringify({ h: await hmac(env.HMAC_SECRET, 'otp|' + me.uid + '|' + b.deviceId + '|' + code), tries: 0 }), { expirationTtl: CODE_TTL });
    if (!(await sendMail(env, me.email, code))) return json({ ok: false, error: 'mail_failed' }, 502);
    await audit(env, req, 'otp_sent', { uid: me.uid });
    return json({ ok: true, masked: mask(me.email), wait: WAIT, mailed: ['otp'] });
  }
  if (path === '/device/check') {
    const key = 'otp:' + me.uid + ':' + b.deviceId, raw = await env.OTP.get(key);
    if (!raw) return json({ ok: false, error: 'expired' }, 410);
    const rec = JSON.parse(raw);
    if (rec.tries >= MAX_TRIES) { await env.OTP.delete(key); return json({ ok: false, error: 'locked' }, 429); }
    const h = await hmac(env.HMAC_SECRET, 'otp|' + me.uid + '|' + b.deviceId + '|' + String(b.code || ''));
    if (!same(h, rec.h)) { rec.tries++; await env.OTP.put(key, JSON.stringify(rec), { expirationTtl: CODE_TTL }); await audit(env, req, 'otp_fail', { uid: me.uid }); return json({ ok: false, error: 'wrong', left: MAX_TRIES - rec.tries }, 400); }
    await env.OTP.delete(key); await env.OTP.delete('rev:' + me.uid + ':' + b.deviceId);
    await audit(env, req, 'device_verified', { uid: me.uid });
    const mailed = ['otp'];
    /* every verified sign-in sends a notice (the first one too); a failed mail never blocks the sign-in */
    { const label = String(b.label || 'Unknown device').replace(/[<>&"'\r\n]/g, ' ').slice(0, 60);
      if (await sendMail(env, me.email, '', 'signin', { device: label, time: new Date().toISOString().slice(0, 16).replace('T', ' ') })) mailed.push('signin'); }
    await env.OTP.put('hasdev:' + me.uid, '1');
    return json({ ok: true, deviceToken: trust, mailed });
  }
  return json({ ok: false, error: 'route' }, 404);
}
const worker = { fetch: (req, env) => handle(req, env).catch(() => json({ ok: false, error: 'server' }, 500)) };
if (typeof module !== 'undefined') module.exports = { worker, handle };
export default worker;
