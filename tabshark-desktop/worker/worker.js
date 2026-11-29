'use strict';
/* TabShark device OTP Worker (Cloudflare Workers, free plan). Secrets live ONLY in the Worker:
   BREVO_KEY (Brevo API key), HMAC_SECRET (random string). Variables: FIREBASE_API_KEY (public web key),
   MAIL_FROM (default contact@tabshark.qd.je), LOGO_URL. KV binding: OTP.
   Routes (POST, JSON, header Authorization: Bearer <Firebase ID token>):
     /device/status {deviceId, deviceToken}  -> {trusted}
     /device/send   {deviceId, lang}         -> {ok, masked, wait}
     /device/check  {deviceId, code}         -> {ok, deviceToken}
   It never receives packet data. */
const TEMPLATES = {"otp.en":"<!doctype html>\n<html lang=\"en\" dir=\"ltr\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Your TabShark code: {{code}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 8px;text-align:left\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td dir=\"ltr\" style=\"padding:10px 30px 8px;text-align:left;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:10px 0 12px;font:700 22px/1.3 'Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">Your sign-in code</h1>\n<p style=\"margin:0;font:400 15px/1.7 'Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">Enter this code in TabShark to continue. It works for {{minutes}} minutes and only once.</p>\n<div dir=\"ltr\" style=\"margin:22px 0;padding:16px 0;text-align:center;font:700 34px/1 Consolas,Menlo,monospace;letter-spacing:10px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px\">{{code}}</div>\n<p style=\"margin:0 0 6px;font:400 12.5px/1.6 'Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">TabShark will never ask you for this code by email or chat. If you did not try to sign in, ignore this message.</p>\n</td></tr>\n<tr><td dir=\"ltr\" style=\"padding:16px 30px 24px;text-align:left;border-top:1px solid #232d2f;font:400 12px 'Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\">TabShark, a packet analyzer that runs on your device.</td></tr>\n</table></td></tr></table></body></html>\n","otp.ar":"<!doctype html>\n<html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>رمز TabShark الخاص بك: {{code}}</title></head>\n<body style=\"margin:0;padding:0;background:#0b0f10\">\n<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#0b0f10\"><tr><td align=\"center\" style=\"padding:28px 12px\">\n<table role=\"presentation\" width=\"560\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:560px;width:100%;background:#151b1c;border:1px solid #232d2f;border-radius:14px\">\n<tr><td style=\"padding:26px 30px 8px;text-align:right\"><img src=\"{{logo_url}}\" alt=\"TabShark\" height=\"30\" style=\"display:block;height:30px;border:0\"></td></tr>\n<tr><td dir=\"rtl\" style=\"padding:10px 30px 8px;text-align:right;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:#e7eeee\">\n<h1 style=\"margin:10px 0 12px;font:700 22px/1.3 'Segoe UI',Tahoma,Arial,sans-serif;color:#ffffff\">رمز تسجيل الدخول</h1>\n<p style=\"margin:0;font:400 15px/1.7 'Segoe UI',Tahoma,Arial,sans-serif;color:#b9c6c6\">اكتب هذا الرمز في TabShark للمتابعة. يعمل لمدة {{minutes}} دقائق ولمرة واحدة فقط.</p>\n<div dir=\"ltr\" style=\"margin:22px 0;padding:16px 0;text-align:center;font:700 34px/1 Consolas,Menlo,monospace;letter-spacing:10px;color:#3ecf9c;background:#0e1415;border:1px solid #1f2a2c;border-radius:10px\">{{code}}</div>\n<p style=\"margin:0 0 6px;font:400 12.5px/1.6 'Segoe UI',Tahoma,Arial,sans-serif;color:#8a9a9a\">لن يطلب منك TabShark هذا الرمز عبر البريد أو المحادثة. إذا لم تحاول تسجيل الدخول فتجاهل هذه الرسالة.</p>\n</td></tr>\n<tr><td dir=\"rtl\" style=\"padding:16px 30px 24px;text-align:right;border-top:1px solid #232d2f;font:400 12px 'Segoe UI',Tahoma,Arial,sans-serif;color:#6f7f7f\">TabShark، محلل حزم يعمل على جهازك.</td></tr>\n</table></td></tr></table></body></html>\n"};
const SUBJECTS = {"otp":{"en":"Your TabShark code: {{code}}","ar":"رمز TabShark الخاص بك: {{code}}"}};
const CODE_TTL = 600, MAX_TRIES = 5, WAIT = 60;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS' };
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
  return u && u.localId && u.email ? { uid: u.localId, email: u.email } : null;
}
const okDevice = d => typeof d === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(d);
const mask = e => { const [n, d] = e.split('@'); return n.slice(0, 2) + '***@' + d; };
function fill(s, v) { return s.replace(/\{\{(\w+)\}\}/g, (_, k) => (v[k] != null ? v[k] : '')); }
async function sendMail(env, to, lang, code) {
  const l = lang === 'ar' ? 'ar' : 'en', v = { code, minutes: String(CODE_TTL / 60), logo_url: env.LOGO_URL || 'https://tabshark.qd.je/logo.png', email: to, action_url: '' };
  const r = await fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': env.BREVO_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ sender: { name: 'TabShark', email: env.MAIL_FROM || 'contact@tabshark.qd.je' }, to: [{ email: to }], subject: fill(SUBJECTS.otp[l], v), htmlContent: fill(TEMPLATES['otp.' + l], v) }) });
  return r.ok;
}
async function handle(req, env) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'method' }, 405);
  const path = new URL(req.url).pathname;
  const me = await who(req, env);
  if (!me) return json({ ok: false, error: 'auth' }, 401);
  let b = {}; try { b = await req.json(); } catch (e) { return json({ ok: false, error: 'bad' }, 400); }
  if (!okDevice(b.deviceId)) return json({ ok: false, error: 'bad' }, 400);
  const trust = await hmac(env.HMAC_SECRET, 'dev|' + me.uid + '|' + b.deviceId);
  if (path === '/device/status') return json({ ok: true, trusted: same(String(b.deviceToken || ''), trust) });
  if (path === '/device/send') {
    const rl = await env.OTP.get('rl:' + me.uid);
    if (rl) return json({ ok: false, error: 'rate', wait: WAIT }, 429);
    await env.OTP.put('rl:' + me.uid, '1', { expirationTtl: WAIT });
    const n = new Uint32Array(1); crypto.getRandomValues(n);
    const code = String(n[0] % 1000000).padStart(6, '0');
    await env.OTP.put('otp:' + me.uid + ':' + b.deviceId, JSON.stringify({ h: await hmac(env.HMAC_SECRET, 'otp|' + me.uid + '|' + b.deviceId + '|' + code), tries: 0 }), { expirationTtl: CODE_TTL });
    if (!(await sendMail(env, me.email, b.lang, code))) return json({ ok: false, error: 'mail_failed' }, 502);
    return json({ ok: true, masked: mask(me.email), wait: WAIT });
  }
  if (path === '/device/check') {
    const key = 'otp:' + me.uid + ':' + b.deviceId, raw = await env.OTP.get(key);
    if (!raw) return json({ ok: false, error: 'expired' }, 410);
    const rec = JSON.parse(raw);
    if (rec.tries >= MAX_TRIES) { await env.OTP.delete(key); return json({ ok: false, error: 'locked' }, 429); }
    const h = await hmac(env.HMAC_SECRET, 'otp|' + me.uid + '|' + b.deviceId + '|' + String(b.code || ''));
    if (!same(h, rec.h)) { rec.tries++; await env.OTP.put(key, JSON.stringify(rec), { expirationTtl: CODE_TTL }); return json({ ok: false, error: 'wrong', left: MAX_TRIES - rec.tries }, 400); }
    await env.OTP.delete(key);
    return json({ ok: true, deviceToken: trust });
  }
  return json({ ok: false, error: 'route' }, 404);
}
const worker = { fetch: (req, env) => handle(req, env).catch(() => json({ ok: false, error: 'server' }, 500)) };
if (typeof module !== 'undefined') module.exports = { worker, handle };
export default worker;
