/* TabShark auto-reply (Google Apps Script, free, runs inside the tabsharkapp Gmail account). NOT TESTED, NOT DEPLOYED.
   Sends the designed bilingual reply to people who email contact@tabshark.qd.je (and optionally contact@raqeem.qd.je).
   Setup: script.google.com while signed in as tabsharkapp@gmail.com > New project > paste this > paste the HTML of
   emails/autoreply.html into AUTOREPLY_HTML below (logo_url and action_url already filled) > Triggers > time-driven every 5 minutes.
   Loop and abuse protection: skips bulk/auto mail, no-reply and system senders, our own addresses, replies at most once per
   sender per 24 hours and at most DAILY_CAP replies per day, and marks every mail it answered. */
var ADDRESSES = ['contact@tabshark.qd.je', 'contact@raqeem.qd.je'];          // add 'contact@raqeem.qd.je' with its own reply design
var DAILY_CAP = 40;                                   // Gmail consumer limit is about 100 recipients per day
var REPLIES = {"contact@tabshark.qd.je": {"name": "TabShark", "subject": "We got your message | وصلتنا رسالتك | TabShark", "html": "<!doctype html>
<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Alexandria:wght@400;600;700&display=swap\"><title>We got your message | TabShark | وصلتنا رسالتك | TabShark</title></head>
<body style=\"margin:0;padding:0;background:#0b0f10;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif\">
<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">
<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">
<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"https://tabshark.qd.je/logo.png\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>
<tr><td style=\"padding:4px 30px 8px\">
<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">
<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Thanks, we got your message</h1>
<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">This is an automatic reply to let you know your email reached TabShark Support. A real person will read it and answer as soon as possible.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">You do not need to reply to this message. If you forgot something, just send another email with the details. For account problems, never send your password. For faster help you can also use the support form on our website.</p></div>
<div style=\"height:1px;background:#232d2f;margin:18px 0 6px\"></div>
<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">
<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">شكراً، وصلتنا رسالتك</h1>
<p style=\"margin:0;font:400 15px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">هذا رد تلقائي ليخبرك أن رسالتك وصلت إلى دعم TabShark. سيقرؤها شخص حقيقي ويرد عليك في أقرب وقت.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">لا حاجة للرد على هذه الرسالة. إذا نسيت شيئاً فأرسل رسالة جديدة بالتفاصيل. في مشاكل الحساب لا ترسل كلمة المرور أبداً. للمساعدة الأسرع يمكنك أيضاً استخدام نموذج الدعم في موقعنا.</p></div>
<p style=\"margin:26px 0;text-align:center\"><a href=\"https://tabshark.qd.je/\" style=\"display:inline-block;padding:13px 28px;background:#1fa595;color:#ffffff;text-decoration:none;font:600 15px 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Support page &nbsp;|&nbsp; صفحة الدعم</a></p>
<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">This reply is automatic, and we send it once per day to the same sender.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">هذا الرد تلقائي، ونرسله مرة واحدة يومياً لنفس المرسل.</p>
</td></tr>
<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #232d2f;font:400 12px/1.7 'Alexandria','Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">TabShark, a packet analyzer that runs on your device.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">TabShark، محلل حزم يعمل على جهازك.</div></td></tr>
</table></td></tr></table></body></html>
"}, "contact@raqeem.qd.je": {"name": "Raqeem", "subject": "We got your message | وصلتنا رسالتك | Raqeem", "html": "<!doctype html>
<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&display=swap\"><title>We got your message | Raqeem | وصلتنا رسالتك | رقيم</title></head>
<body style=\"margin:0;padding:0;background:#0d0a09;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif\">
<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0d0a09\"><tr><td align=\"center\" style=\"padding:28px 12px\">
<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#1a1512;border:1px solid #2c221d;border-radius:14px\">
<tr><td style=\"padding:26px 30px 6px;text-align:left\"><img src=\"https://i.ibb.co/mVSZzb5r/raqeem.png\" alt=\"Raqeem\" height=\"96\" style=\"display:block;height:96px;border:0\"></td></tr>
<tr><td style=\"padding:4px 30px 8px\">
<div dir=\"ltr\" lang=\"en\" style=\"text-align:left;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">
<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Thanks, we got your message</h1>
<p style=\"margin:0;font:400 15px/1.8 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#d9cfc8\">This is an automatic reply to let you know your email reached Raqeem Store support. A real person will read it and answer as soon as possible.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#d9cfc8\">You do not need to reply to this message. If you forgot something, send another email with the details, and include your order number if it is about an order. Never send your password or payment card details by email.</p></div>
<div style=\"height:1px;background:#2c221d;margin:18px 0 6px\"></div>
<div dir=\"rtl\" lang=\"ar\" style=\"text-align:right;font-family:'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">
<h1 style=\"margin:14px 0 8px;font:700 21px/1.4 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">شكراً، وصلتنا رسالتك</h1>
<p style=\"margin:0;font:400 15px/1.8 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#d9cfc8\">هذا رد تلقائي ليخبرك أن رسالتك وصلت إلى دعم متجر رقيم. سيقرؤها شخص حقيقي ويرد عليك في أقرب وقت.</p><p style=\"margin:14px 0 0;font:400 14px/1.8 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#d9cfc8\">لا حاجة للرد على هذه الرسالة. إذا نسيت شيئاً فأرسل رسالة جديدة بالتفاصيل، واذكر رقم الطلب إذا كانت عن طلب. لا ترسل كلمة المرور أو بيانات بطاقة الدفع بالبريد أبداً.</p></div>
<p style=\"margin:26px 0;text-align:center\"><a href=\"https://raqeem.qd.je/\" style=\"display:inline-block;padding:13px 28px;background:#e8530e;color:#ffffff;text-decoration:none;font:600 15px 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;border-radius:8px\">Visit Raqeem Store &nbsp;|&nbsp; زيارة متجر رقيم</a></p>
<p dir=\"ltr\" lang=\"en\" style=\"margin:0 0 6px;text-align:left;font:400 12.5px/1.7 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#a8998f\">This reply is automatic, and we send it once per day to the same sender.</p><p dir=\"rtl\" lang=\"ar\" style=\"margin:0 0 6px;text-align:right;font:400 12.5px/1.7 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#a8998f\">هذا الرد تلقائي، ونرسله مرة واحدة يومياً لنفس المرسل.</p>
</td></tr>
<tr><td style=\"padding:16px 30px 22px;border-top:1px solid #2c221d;font:400 12px/1.7 'Tajawal','Segoe UI',Tahoma,Arial,sans-serif;color:#8a7b71\"><div dir=\"ltr\" lang=\"en\" style=\"text-align:left\">Raqeem Store, laptop accessories delivered in Egypt.</div><div dir=\"rtl\" lang=\"ar\" style=\"text-align:right\">متجر رقيم، إكسسوارات اللابتوب مع التوصيل داخل مصر.</div></td></tr>
</table></td></tr></table></body></html>
"}};
var SKIP_SENDER = /(no-?reply|donotreply|mailer-daemon|postmaster|bounce|notification|noreply|alerts?@|newsletter)/i;

function autoReply() {
  var label = GmailApp.getUserLabelByName('autoreplied') || GmailApp.createLabel('autoreplied');
  var props = PropertiesService.getScriptProperties(), now = Date.now(), day = Math.floor(now / 86400000);
  var count = Number(props.getProperty('count-' + day) || 0);
  var query = ADDRESSES.map(function (a) { return 'to:' + a; }).join(' OR ');
  var threads = GmailApp.search('(' + query + ') in:inbox newer_than:1d -label:autoreplied -category:promotions -category:social -category:forums');
  for (var i = 0; i < threads.length && count < DAILY_CAP; i++) {
    var th = threads[i], msgs = th.getMessages(), m = msgs[msgs.length - 1];
    if (msgs.length > 1) { th.addLabel(label); continue; }                 // only a first message, never a conversation
    var from = m.getFrom(), addr = (from.match(/<([^>]+)>/) || [null, from])[1].toLowerCase();
    var mine = ADDRESSES.concat([Session.getActiveUser().getEmail().toLowerCase()]);
    var raw = m.getRawContent(), head = raw.split(/\r?\n\r?\n/)[0];
    var auto = /^(Auto-Submitted:\s*(?!no)|Precedence:\s*(bulk|junk|list)|List-Id:|List-Unsubscribe:|X-Autoreply:|X-Auto-Response-Suppress:)/mi.test(head);
    var last = Number(props.getProperty('last-' + addr) || 0);
    if (auto || SKIP_SENDER.test(addr) || mine.indexOf(addr) >= 0 || now - last < 86400000) { th.addLabel(label); continue; }
    var sendTo = ADDRESSES.filter(function (a) { return (m.getTo() + ',' + m.getCc()).toLowerCase().indexOf(a) >= 0; })[0] || ADDRESSES[0];
    var R = REPLIES[sendTo];
    GmailApp.sendEmail(addr, R.subject, 'We got your message. وصلتنا رسالتك.', { from: sendTo, name: R.name, replyTo: sendTo, htmlBody: R.html });
    props.setProperty('last-' + addr, String(now)); count++; props.setProperty('count-' + day, String(count));
    th.addLabel(label);
  }
}
