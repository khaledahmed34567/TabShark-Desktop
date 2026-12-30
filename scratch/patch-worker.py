import io

SRC = '/downloads/tabshark-otp-LIVE-production-18f8c18f-720b12bb.js'
OUT = '/downloads/tabshark-otp-patched.js'
s = io.open(SRC, encoding='utf-8', newline='').read()

# ---------------------------------------------------------------- 1. CORS, both blocks
a = "'Access-Control-Allow-Headers': 'authorization, content-type',"
b = "'Access-Control-Allow-Headers': 'authorization, content-type, x-ts-device-id, x-ts-device-token',"
assert s.count(a) == 1
s = s.replace(a, b)
c = "const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };"
d = "const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type,x-ts-device-id,x-ts-device-token', 'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS' };"
assert s.count(c) == 1
s = s.replace(c, d)

# ---------------------------------------------------------------- 2. Brevo sender must be MAIL_FROM while it is set
e = "const _bp = env.MAIL_FROM_FALLBACK ? Object.assign({}, _p, { sender: { name: 'TabShark', email: String(env.MAIL_FROM_FALLBACK) }, replyTo: { email: 'contact@tabshark.cv', name: 'TabShark Support' } }) : _p;"
f = ("/* The fallback is for a deployment with no MAIL_FROM at all. While MAIL_FROM is set it has to be the sender, or every\n"
     "     Brevo message leaves from the fallback address: that is how the contact confirmation went out from qd.je. */\n"
     "  const _bp = (!env.MAIL_FROM && env.MAIL_FROM_FALLBACK) ? Object.assign({}, _p, { sender: { name: 'TabShark', email: String(env.MAIL_FROM_FALLBACK) }, replyTo: { email: 'contact@tabshark.cv', name: 'TabShark Support' } }) : _p;")
assert s.count(e) == 1
s = s.replace(e, f)

# 2b. Brevo had no plain-text part at all: the field is textContent and it was never set
g1 = "  const _brevoSend = async () => await fetch('https://api.brevo.com/v3/smtp/email'"
g2 = "  /* Brevo's field for the plain-text alternative. Without it the message is HTML only, which filters distrust. */\n  _bp.textContent = _text;\n  const _brevoSend = async () => await fetch('https://api.brevo.com/v3/smtp/email'"
assert s.count(g1) == 1
s = s.replace(g1, g2)

# ---------------------------------------------------------------- 3. the hollow-mail fallback in amKind
old_fallback = """  if (!spec) return amMail('tabshark', { titleAr: 'TabShark', bodyAr: '', subject: 'TabShark' });"""
new_specs = """  if (kind === 'security' || kind === 'signin') {
    /* The notice kinds were never given a spec, so amKind fell through to the empty shell below and the mail
       arrived as the brand strip with no body. Every kind this worker sends now has real content in both
       languages, and a kind that somehow has none throws instead of sending a hollow message. */
    const signin = kind === 'signin';
    spec = {
      kickerAr: 'تنبيه أمان',
      titleAr: signin ? 'تسجيل دخول جديد إلى حسابك' : 'حدث أمني على حسابك',
      bodyAr: (signin ? 'تم تسجيل الدخول إلى حسابك في TabShark' : 'سجّل حسابك في TabShark حدثاً أمنياً') +
        (dev ? ' من: ' + dev : '') + (tm ? '، بتاريخ ' + tm + ' (UTC).' : '.') + (signin ? ' وقد اجتاز التحقق برمز البريد.' : ''),
      rows: dev || tm ? [[signin ? 'الجهاز' : 'التفاصيل', dev || ''], ['الوقت (UTC)', tm || '']] : [],
      button: { label: 'افتح TabShark', url: act },
      noteAr: 'إذا كنت أنت فلا يلزم أي إجراء. إذا لم تكن أنت فغيّر كلمة المرور الآن ورد على هذه الرسالة لنساعدك.',
      en: { k: signin ? 'New sign-in to your account' : 'A security event on your account',
        b: (signin ? 'Someone signed in to your TabShark account' : 'Your TabShark account had a security event') +
          (dev ? ' from: ' + dev : '') + (tm ? ', on ' + tm + ' (UTC).' : '.') + (signin ? ' It passed the email code check.' : ''),
        n: 'If this was you, there is nothing to do. If it was not you, change your password now and reply to this email so we can help.' }
    };
  } else if (kind === 'tgon') {
    spec = {
      kickerAr: 'تيليجرام', titleAr: 'تم ربط بوت TabShark بحسابك',
      bodyAr: 'حسابك الآن مرتبط ببوت TabShark على تيليجرام، وستصلك هناك نفس تنبيهات الحساب التي تصلك بالبريد. رموز التحقق تبقى على البريد إلا إذا فعّلتها من البوت بالأمر /codes.',
      rows: tm ? [['الوقت (UTC)', tm]] : [],
      button: { label: 'افتح TabShark', url: act },
      noteAr: 'إذا لم تقم بهذا الربط فافتح البوت وأرسل /unlink ثم غيّر كلمة المرور.',
      en: { k: 'Your TabShark bot is linked', b: 'Your account is now linked to the TabShark bot on Telegram, and you will get the same account notices there as by email. Verification codes stay on email unless you turn them on from the bot with /codes.', n: 'If you did not link it, open the bot, send /unlink, then change your password.' }
    };
  } else if (kind === 'xfer') {
    spec = {
      kickerAr: 'نقل ملف', titleAr: 'رابط ملف TabShark',
      bodyAr: 'هذا رابط لملف TabShark' + (exp ? ' صالح حتى ' + exp + ' (UTC).' : '.') + ' افتحه من الزر أدناه.',
      rows: exp ? [['ينتهي في (UTC)', exp]] : [],
      button: { label: 'افتح الرابط', url: act },
      noteAr: 'إذا لم تطلب هذا الرابط فتجاهل الرسالة ولا تشاركها مع أحد.',
      en: { k: 'Your TabShark file link', b: 'This is a link to a TabShark file' + (exp ? ', valid until ' + exp + ' (UTC).' : '.') + ' Open it with the button below.', n: 'If you did not ask for this link, ignore this email and do not share it.' }
    };
  } else if (kind === 'shareopened') {
    spec = {
      kickerAr: 'مشاركة تقرير', titleAr: 'تم فتح التقرير الذي شاركته',
      bodyAr: (own ? own + ' فتح' : 'تم فتح') + ' التقرير الذي شاركته من TabShark' + (tm ? ' بتاريخ ' + tm + ' (UTC).' : '.'),
      rows: [[own ? 'المشارك' : 'التقرير', own || ''], ['الوقت (UTC)', tm || '']],
      button: { label: 'افتح TabShark', url: act },
      noteAr: 'إن لم تكن تتوقع هذا فيمكنك إلغاء المشاركة من صفحة المشاركات في التطبيق.',
      en: { k: 'Your shared report was opened', b: (own || 'Someone') + ' opened the report you shared from TabShark' + (tm ? ' on ' + tm + ' (UTC).' : '.'), n: 'If you did not expect this, you can revoke the share from the shares page in the app.' }
    };
  } else if (kind === 'cmreq' || kind === 'cmfollow' || kind === 'cmwelcome') {
    const isReq = kind === 'cmreq';
    spec = {
      kickerAr: 'مجتمع TabShark',
      titleAr: isReq ? 'لديك طلب جديد في المجتمع' : (kind === 'cmfollow' ? 'متابع جديد على TabShark' : 'أهلاً بك في مجتمع TabShark'),
      bodyAr: isReq ? ((own || 'أحد الأعضاء') + ' يريد ' + (nm || 'متابعتك') + ' على TabShark.') : (kind === 'cmfollow' ? (own || 'أحد الأعضاء') + ' بدأ متابعتك على TabShark.' : 'تمت إضافتك إلى مجتمع TabShark. افتح التطبيق لترى المنشورات.'),
      rows: own ? [['العضو', own]] : [],
      button: { label: 'افتح المجتمع', url: act },
      noteAr: 'يمكنك إدارة المتابعة والطلبات من صفحة المجتمع في التطبيق.',
      en: { k: isReq ? 'You have a new community request' : (kind === 'cmfollow' ? 'A new follower on TabShark' : 'Welcome to the TabShark community'),
        b: isReq ? ((own || 'A member') + ' wants to ' + (nm || 'follow you') + ' on TabShark.') : (kind === 'cmfollow' ? (own || 'A member') + ' started following you on TabShark.' : 'You have been added to the TabShark community. Open the app to see the posts.'),
        n: 'You can manage follows and requests from the community page in the app.' }
    };
  }
  /* A kind with no spec must never be sent: a rendered mail with an empty body trains people to ignore the ones
     that matter, and this is exactly how the security and bot-linked notices went out hollow. */
  if (!spec) throw new Error('no mail spec for kind ' + kind);"""
assert s.count(old_fallback) == 1
s = s.replace(old_fallback, new_specs)

io.open(OUT, 'w', encoding='utf-8', newline='').write(s)
print('patched:', OUT, len(s), 'bytes')
