'use strict';
/* TabShark device OTP Worker (Cloudflare Workers, free plan). Secrets live ONLY in the Worker:
   BREVO_KEY (Brevo API key), HMAC_SECRET (random string). Variables: FIREBASE_API_KEY (public web key),
   MAIL_FROM (default contact@tabshark.qd.je), LOGO_URL. KV binding: OTP.
   Routes (POST, JSON, header Authorization: Bearer <Firebase ID token>):
     /device/status {deviceId, deviceToken}  -> {trusted}
     /device/send   {deviceId, lang}         -> {ok, masked, wait}
     /device/check  {deviceId, code}         -> {ok, deviceToken}
   It never receives packet data. */
const TEMPLATES = /*TEMPLATES*/ {};
const SUBJECTS = /*SUBJECTS*/ {};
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
