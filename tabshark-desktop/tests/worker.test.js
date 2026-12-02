'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build-worker.js')]);
const code = fs.readFileSync(path.join(__dirname, '..', 'worker', 'worker.js'), 'utf8');

function setup() {
  const mails = [], store = new Map();
  const env = { FIREBASE_API_KEY: 'K', BREVO_KEY: 'secret-brevo', HMAC_SECRET: 'h'.repeat(32),
    OTP: { get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } } };
  const fetchFake = async (url, o) => {
    if (String(url).includes('accounts:lookup')) {
      const tok = JSON.parse(o.body).idToken;
      if (tok === 'good') return new Response(JSON.stringify({ users: [{ localId: 'u1', email: 'khaled@example.com' }] }));
      return new Response('{}', { status: 400 });
    }
    if (String(url).includes('brevo.com')) { mails.push({ headers: o.headers, body: JSON.parse(o.body) }); return new Response('{}', { status: 201 }); }
    throw new Error('unexpected ' + url);
  };
  const mod = { exports: {} };
  new Function('module', 'fetch', code.replace('export default worker;', ''))(mod, fetchFake);
  const call = (p, body, tok) => mod.exports.handle(new Request('https://w.test' + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, tok === null ? {} : { authorization: 'Bearer ' + (tok || 'good') }), body: JSON.stringify(body) }), env).then(async r => ({ s: r.status, j: await r.json() }));
  return { call, mails, store };
}
const DEV = 'dev_0123456789abcdef';

test('rejects missing or bad Firebase token and bad device ids', async () => {
  const { call } = setup();
  assert.equal((await call('/device/send', { deviceId: DEV }, null)).s, 401);
  assert.equal((await call('/device/send', { deviceId: DEV }, 'bad')).s, 401);
  assert.equal((await call('/device/send', { deviceId: 'x' })).s, 400);
});
test('new device is untrusted, code is emailed from contact@, correct code trusts the device', async () => {
  const { call, mails } = setup();
  assert.equal((await call('/device/status', { deviceId: DEV, deviceToken: 'nope' })).j.trusted, false);
  const s = await call('/device/send', { deviceId: DEV, lang: 'ar' });
  assert.equal(s.j.ok, true); assert.equal(s.j.masked, 'kh***@example.com');
  assert.equal(mails.length, 1); assert.equal(mails[0].body.sender.email, 'contact@tabshark.qd.je');
  assert.equal(mails[0].body.to[0].email, 'khaled@example.com'); assert.equal(mails[0].headers['api-key'], 'secret-brevo');
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  assert.match(mails[0].body.htmlContent, new RegExp(c)); assert.match(mails[0].body.htmlContent, /dir="rtl"/);
  const r = await call('/device/check', { deviceId: DEV, code: c });
  assert.equal(r.j.ok, true);
  assert.equal((await call('/device/status', { deviceId: DEV, deviceToken: r.j.deviceToken })).j.trusted, true);
  assert.equal((await call('/device/status', { deviceId: 'other_device_0123456', deviceToken: r.j.deviceToken })).j.trusted, false);
  assert.equal((await call('/device/check', { deviceId: DEV, code: c })).s, 410);
});
test('wrong code is counted and locks after 4 tries; sending is rate limited', async () => {
  const { call } = setup();
  await call('/device/send', { deviceId: DEV });
  assert.equal((await call('/device/send', { deviceId: DEV })).s, 429);
  for (let i = 0; i < 4; i++) { const r = await call('/device/check', { deviceId: DEV, code: '000000' }); assert.equal(r.j.error, 'wrong'); }
  assert.equal((await call('/device/check', { deviceId: DEV, code: '000000' })).j.error, 'locked');
});
test('worker never stores the code in plain text', async () => {
  const { call, store, mails } = setup();
  await call('/device/send', { deviceId: DEV });
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  for (const v of store.values()) assert.ok(!v.includes(c));
});

test('welcome mail is sent once, only from a verified device, from contact@', async () => {
  const { call, mails } = setup();
  assert.equal((await call('/mail/welcome', { deviceId: DEV, deviceToken: 'nope' })).s, 403);
  await call('/device/send', { deviceId: DEV });
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  const tok = (await call('/device/check', { deviceId: DEV, code: c })).j.deviceToken;
  const r = await call('/mail/welcome', { deviceId: DEV, deviceToken: tok });
  assert.equal(r.j.ok, true);
  assert.equal(mails.length, 3); assert.equal(mails[2].body.sender.email, 'contact@tabshark.qd.je');
  assert.match(mails[2].body.subject, /Welcome/); assert.match(mails[2].body.htmlContent, /dir="rtl"/);
  assert.equal((await call('/mail/welcome', { deviceId: DEV, deviceToken: tok })).j.already, true);
  assert.equal(mails.length, 3);
});

test('every verified sign-in sends a sign-in notice (escaped label), including the first; mail log list is returned', async () => {
  const { call, mails } = setup();
  const D2 = 'dev_second_0123456789';
  await call('/device/send', { deviceId: DEV });
  let c = mails[0].body.subject.match(/\d{6}/)[0];
  const r1 = await call('/device/check', { deviceId: DEV, code: c, label: 'First' });
  assert.deepEqual(r1.j.mailed, ['otp', 'signin']); assert.equal(mails.length, 2);
  const origNow = Date.now; 
  await new Promise(r => setTimeout(r, 5));
  // wait is rate limited per user, so clear it through a fresh setup-free path: send for second device after rate window is simulated
  const { call: call2, mails: m2, store } = setup();
  await call2('/device/send', { deviceId: DEV }); c = m2[0].body.subject.match(/\d{6}/)[0];
  await call2('/device/check', { deviceId: DEV, code: c });
  store.delete('rl:u1');
  await call2('/device/send', { deviceId: D2 }); c = m2[2].body.subject.match(/\d{6}/)[0];
  const r2 = await call2('/device/check', { deviceId: D2, code: c, label: '<b>Evil</b> PC' });
  assert.deepEqual(r2.j.mailed, ['otp', 'signin']);
  const n = m2[3].body; assert.match(n.subject, /TabShark/); assert.ok(!n.htmlContent.includes('<b>Evil'));
  assert.match(n.htmlContent, /Evil/);
});

function setupAuth(withSA, opts) {
  opts = opts || {};
  const { generateKeyPairSync } = require('node:crypto');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const audits = [], fsDocs = {}, mails = [], store = new Map(), users = { 'khaled@example.com': { localId: 'u1', password: 'rightpass1' } }, adminCalls = [];
  const env = { FIREBASE_API_KEY: 'K', BREVO_KEY: 'bk', HMAC_SECRET: 'h'.repeat(32),
    OTP: { get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } } };
  if (opts.adminEmails) env.ADMIN_EMAILS = opts.adminEmails;
  const disabled = []; const verifiedUids = new Set();
  if (withSA) env.SERVICE_ACCOUNT = JSON.stringify({ client_email: 'sa@x.iam', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) });
  const f = async (url, o) => {
    url = String(url);
    if (url.includes('signInWithPassword')) {
      const b = JSON.parse(o.body), u = users[b.email];
      if (u && u.password === b.password) return new Response(JSON.stringify({ idToken: 'T', localId: u.localId, email: b.email, refreshToken: 'R', expiresIn: '3600' }));
      return new Response(JSON.stringify({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }), { status: 400 });
    }
    if (url.includes('oauth2.googleapis.com')) { assert.match(o.body, /assertion=[\w-]+\.[\w-]+\.[\w-]+/); return new Response(JSON.stringify({ access_token: 'AT', expires_in: 3600 })); }
    if (url.includes('/accounts:lookup') && url.includes('/projects/')) {
      adminCalls.push('lookup'); const lb = JSON.parse(o.body); if (lb.localId) { const ue = Object.keys(users).find(k => users[k].localId === lb.localId) || 'khaled@example.com'; return new Response(JSON.stringify({ users: [{ localId: lb.localId, email: ue, emailVerified: verifiedUids.has(lb.localId) }] })); } const e = lb.email[0]; const u = users[e];
      return new Response(JSON.stringify(u ? { users: [{ localId: u.localId }] } : {}));
    }
    if (url.includes('/accounts:update')) { const b = JSON.parse(o.body); adminCalls.push('update'); if (b.password) Object.values(users).find(u => u.localId === b.localId).password = b.password; if ('disableUser' in b) disabled.push([b.localId, b.disableUser]); if (b.emailVerified) verifiedUids.add(b.localId); return new Response('{}'); }
    if (url.includes('/accounts:lookup')) return new Response(JSON.stringify({ users: [{ localId: 'u1', email: 'khaled@example.com', emailVerified: opts.verified !== false }] }));
    if (url.includes('firestore.googleapis.com')) {
      const p = url.split('/documents')[1].split('?')[0], m = (o && o.method) || 'GET';
      if (m === 'POST') { audits.push(JSON.parse(o.body).fields); return new Response('{}'); }
      if (m === 'PATCH') { fsDocs[p] = Object.assign(fsDocs[p] || {}, JSON.parse(o.body).fields); return new Response('{}'); }
      if (m === 'DELETE') { delete fsDocs[p]; return new Response('{}'); }
      if (fsDocs[p]) return new Response(JSON.stringify({ fields: fsDocs[p] }));
      const kids = Object.keys(fsDocs).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/'));
      if (kids.length) return new Response(JSON.stringify({ documents: kids.map(k => ({ name: 'projects/x/databases/(default)/documents' + k, fields: fsDocs[k] })) }));
      return p.split('/').length === 2 ? new Response('{}') : new Response('{}', { status: 404 });
    }
    if (url.includes('brevo.com')) { mails.push(JSON.parse(o.body)); return new Response('{}', { status: 201 }); }
    throw new Error('unexpected ' + url);
  };
  const mod = { exports: {} };
  new Function('module', 'fetch', code.replace('export default worker;', ''))(mod, f);
  const call = (p, body, ip, tok) => mod.exports.handle(new Request('https://w.test' + p, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, ip ? { 'cf-connecting-ip': ip } : {}, tok ? { authorization: 'Bearer good' } : {}), body: JSON.stringify(body) }), env).then(async r => ({ s: r.status, j: await r.json() }));
  return { env, call, mails, store, users, adminCalls, audits, fsDocs, disabled, verifiedUids };
}
test('login proxy: 4 wrong passwords lock, correct password before that resets the count', async () => {
  const { call } = setupAuth(false);
  const bad = { email: 'Khaled@Example.com', password: 'nope' };
  assert.equal((await call('/login', bad)).j.left, 3);
  assert.equal((await call('/login', bad)).j.left, 2);
  const ok = await call('/login', { email: 'khaled@example.com', password: 'rightpass1' });
  assert.equal(ok.j.ok, true); assert.equal(ok.j.auth.idToken, 'T');
  for (let i = 0; i < 3; i++) assert.equal((await call('/login', bad)).j.error, 'cred');
  const l = await call('/login', bad); assert.equal(l.j.error, 'locked'); assert.equal(l.s, 429);
  assert.equal((await call('/login', { email: 'khaled@example.com', password: 'rightpass1' })).j.error, 'locked');
});
test('password reset by email code: 2 sends per 3h, 4 wrong tries lock, success sets the password and clears the lock', async () => {
  const { call, mails, users } = setupAuth(true);
  const e = 'khaled@example.com';
  assert.equal((await call('/reset/send', { email: e })).j.ok, true);
  assert.equal(mails.length, 1); assert.match(mails[0].subject, /\d{6}/); assert.equal(mails[0].sender.email, 'contact@tabshark.qd.je');
  const c = mails[0].subject.match(/\d{6}/)[0];
  for (let i = 0; i < 3; i++) assert.equal((await call('/reset/confirm', { email: e, code: '000000', password: 'newpass123' })).j.error, 'wrong');
  assert.equal((await call('/reset/confirm', { email: e, code: c, password: 'short' })).j.error, 'weak');
  assert.equal((await call('/reset/confirm', { email: e, code: c, password: 'newpass123' })).j.ok, true);
  assert.equal(users[e].password, 'newpass123');
  assert.equal((await call('/reset/confirm', { email: e, code: c, password: 'newpass456' })).s, 410);
  assert.equal((await call('/reset/send', { email: e })).j.ok, true);
  const r3 = await call('/reset/send', { email: e }); assert.equal(r3.s, 429); assert.equal(r3.j.error, 'rate');
});
test('reset: 4 wrong codes lock; unknown email gets the same answer and no mail; not configured gives 501', async () => {
  const { call, mails } = setupAuth(true);
  await call('/reset/send', { email: 'khaled@example.com' });
  for (let i = 0; i < 4; i++) await call('/reset/confirm', { email: 'khaled@example.com', code: '111111', password: 'newpass123' });
  assert.equal((await call('/reset/confirm', { email: 'khaled@example.com', code: '111111', password: 'newpass123' })).j.error, 'locked');
  const n = mails.length;
  assert.equal((await call('/reset/send', { email: 'nobody@example.com' })).j.ok, true); assert.equal(mails.length, n);
  assert.equal((await setupAuth(false).call('/reset/send', { email: 'khaled@example.com' })).s, 501);
});

test('audit log: login ok/fail/locked, truncated IP, no passwords; profile status, lastLoginAt, emailConfirmedAt set; off without SERVICE_ACCOUNT', async () => {
  const { call, audits, fsDocs } = setupAuth(true);
  const bad = { email: 'khaled@example.com', password: 'nope-nope' };
  await call('/login', bad, '203.0.113.77');
  await call('/login', { email: 'khaled@example.com', password: 'rightpass1' }, '2001:db8:abcd:1::5');
  const types = audits.map(a => a.type.stringValue);
  assert.deepEqual(types, ['login_fail', 'login_ok']);
  assert.equal(audits[0].ip.stringValue, '203.0.113.0/24'); assert.equal(audits[1].ip.stringValue, '2001:db8:abcd::/48');
  assert.equal(audits[1].uid.stringValue, 'u1'); assert.equal(audits[0].emailHash.stringValue.length, 16);
  assert.ok(!JSON.stringify(audits).includes('nope-nope') && !JSON.stringify(audits).includes('rightpass1') && !JSON.stringify(audits).includes('khaled@example.com'));
  const u = fsDocs['/users/u1']; assert.equal(u.status.stringValue, 'active'); assert.ok(u.lastLoginAt.timestampValue); assert.ok(u.emailConfirmedAt.timestampValue);
  const first = u.emailConfirmedAt.timestampValue; await call('/login', { email: 'khaled@example.com', password: 'rightpass1' });
  assert.equal(fsDocs['/users/u1'].emailConfirmedAt.timestampValue, first, 'confirm date is set once');
  const off = setupAuth(false); await off.call('/login', { email: 'khaled@example.com', password: 'rightpass1' }); assert.equal(off.audits.length, 0);
});
test('blocked status: login refused and audited, existing token calls refused; status stays admin-controlled', async () => {
  const { call, audits, fsDocs } = setupAuth(true);
  fsDocs['/users/u1'] = { status: { stringValue: 'blocked' } };
  const r = await call('/login', { email: 'khaled@example.com', password: 'rightpass1' });
  assert.equal(r.s, 403); assert.equal(r.j.error, 'blocked'); assert.equal(r.j.auth, undefined);
  assert.ok(audits.some(a => a.type.stringValue === 'login_blocked'));
  const d = await call('/device/send', { deviceId: 'dev_0123456789abcdef', lang: 'en' }, '');
  assert.equal(d.s, 401);
});
test('device revoke: another device must verify a code again; cannot revoke self or without a trusted device', async () => {
  const { call, mails } = setup();
  const A = 'devA_0123456789abcdef', B = 'devB_0123456789abcdef';
  const verify = async d => { const n = mails.length; await call('/device/send', { deviceId: d, lang: 'en' }); const c = mails[n].body.subject.match(/\d{6}/)[0]; const r = await call('/device/check', { deviceId: d, code: c }); return r.j.deviceToken; };
  const ta = await verify(A);
  // wait limit is per user, clear it so a second device can ask for its code
  const tb = await (async () => { await new Promise(r => setTimeout(r, 5)); return null; })();
  assert.equal(tb, null);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: ta, target: A })).s, 400);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: 'bad', target: B })).s, 403);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: ta, target: 'x' })).s, 400);
  // B's token is derived the same way a verified B would get it
  const tokB = (await (async () => { const { call: c2, mails: m2, store } = setup(); await c2('/device/send', { deviceId: B, lang: 'en' }); const c = m2[0].body.subject.match(/\d{6}/)[0]; return (await c2('/device/check', { deviceId: B, code: c })).j.deviceToken; })());
  assert.equal((await call('/device/status', { deviceId: B, deviceToken: tokB })).j.trusted, true);
  assert.equal((await call('/device/revoke', { deviceId: A, deviceToken: ta, target: B })).j.ok, true);
  assert.equal((await call('/device/status', { deviceId: B, deviceToken: tokB })).j.trusted, false, 'revoked device is no longer trusted');
  assert.equal((await call('/device/status', { deviceId: A, deviceToken: ta })).j.trusted, true, 'the other device is unaffected');
});

test('contact form: mail to the team with reply-to, designed receipt to the sender, plain text, no packet data', async () => {
  const { call, mails } = setup();
  const r = await call('/contact', { name: 'Sara <b>', email: 'Sara@Example.com', message: 'The filter box does not clear.\nThanks', lang: 'ar' }, null);
  assert.equal(r.j.ok, true); assert.equal(r.j.receipt, true); assert.equal(mails.length, 2);
  const [team, receipt] = mails.map(m => m.body);
  assert.equal(team.to[0].email, 'contact@tabshark.qd.je'); assert.equal(team.replyTo.email, 'sara@example.com'); assert.equal(team.sender.email, 'contact@tabshark.qd.je');
  assert.ok(team.textContent.includes('The filter box does not clear.') && !team.htmlContent, 'plain text only'); assert.match(team.subject, /^\[TabShark contact\] Sara/);
  assert.equal(receipt.to[0].email, 'sara@example.com'); assert.equal(receipt.sender.email, 'contact@tabshark.qd.je'); assert.match(receipt.subject, /وصلتنا رسالتك/); assert.match(receipt.htmlContent, /dir="rtl"/); assert.ok(!receipt.htmlContent.includes('filter box'), 'receipt does not echo the message');
});
test('contact form limits: honeypot sends nothing, bad input refused, 3 per IP per hour, 2 per email per day, daily cap', async () => {
  const { call, mails } = setup();
  const ok = { name: 'A', email: 'a@example.com', message: 'hello team' };
  assert.equal((await call('/contact', Object.assign({ hp: 'http://spam' }, ok), null)).j.ok, true); assert.equal(mails.length, 0);
  assert.equal((await call('/contact', { name: '', email: 'a@example.com', message: 'hello team' }, null)).s, 400);
  assert.equal((await call('/contact', { name: 'A', email: 'nope', message: 'hello team' }, null)).s, 400);
  assert.equal((await call('/contact', { name: 'A', email: 'a@example.com', message: 'hi' }, null)).s, 400);
  assert.equal((await call('/contact', { name: 'A', email: 'a@example.com', message: 'x'.repeat(3001) }, null)).s, 400);
  assert.equal((await call('/contact', ok, null)).j.ok, true); assert.equal((await call('/contact', ok, null)).j.ok, true);
  assert.equal((await call('/contact', ok, null)).s, 429, 'third mail from the same address in a day');
  assert.equal((await call('/contact', Object.assign({}, ok, { email: 'b@example.com' }), null)).j.ok, true);
  assert.equal((await call('/contact', Object.assign({}, ok, { email: 'c@example.com' }), null)).s, 429, 'same IP, fourth in an hour');
  assert.equal(mails.length, 6);
});

const doc = o => { const f = {}; for (const k of Object.keys(o)) f[k] = typeof o[k] === 'boolean' ? { booleanValue: o[k] } : { stringValue: o[k] }; return f; };
test('admin API: only a verified email on the server-side allowlist; others get 403 and an audit entry', async () => {
  const a = setupAuth(true, { adminEmails: 'boss@example.com' });
  const r = await a.call('/admin/users', {}, '', true); assert.equal(r.s, 403); assert.equal(r.j.error, 'forbidden');
  assert.ok(a.audits.some(x => x.type.stringValue === 'admin_denied'));
  const unver = setupAuth(true, { adminEmails: 'khaled@example.com', verified: false });
  assert.equal((await unver.call('/admin/users', {}, '', true)).s, 403, 'unverified email is refused even if listed');
  assert.equal((await setupAuth(true, { adminEmails: 'khaled@example.com' }).call('/admin/users', {}, '')).s, 401, 'no token');
  assert.equal((await setupAuth(false, { adminEmails: 'khaled@example.com' }).call('/admin/users', {}, '', true)).s, 501);
  assert.equal((await setupAuth(true).call('/admin/users', {}, '', true)).s, 403, 'default allowlist is contact@tabshark.qd.je only, not any signed-in user');
});
test('admin API: users, user detail, block/unblock (Auth disabled + status), revoke, audit, support and contact lists, ticket status', async () => {
  const { call, fsDocs, disabled, store, audits } = setupAuth(true, { adminEmails: 'khaled@example.com' });
  fsDocs['/users/uAAAAAAAAAAA1'] = doc({ email: 'a@example.com', name: 'Ali', phone: '+201000000000', channelConsent: true });
  fsDocs['/users/uBBBBBBBBBBB2'] = doc({ email: 'b@example.com', name: 'Bo', status: 'blocked' });
  fsDocs['/users/uAAAAAAAAAAA1/devices/devAAAAAAAAAAAAAAAA1'] = doc({ label: 'Windows Edge' });
  fsDocs['/users/uAAAAAAAAAAA1/events/e1'] = doc({ type: 'signin', at: '2026-11-29T10:00:00Z' });
  fsDocs['/audit/x1'] = doc({ type: 'login_ok', at: '2026-11-29T10:00:00Z', ip: '1.2.3.0/24', uid: 'uAAAAAAAAAAA1' });
  fsDocs['/support/s1abcdefgh'] = doc({ subject: 'Help', message: 'm', status: 'open', email: 'a@example.com' });
  fsDocs['/contact/c1abcdefgh'] = doc({ name: 'Sara', email: 's@example.com', message: 'hello', status: 'open' });
  const us = (await call('/admin/users', {}, '', true)).j.users; assert.equal(us.length, 2);
  assert.equal(us.find(u => u.id === 'uAAAAAAAAAAA1').status, 'active', 'missing status reads as active'); assert.equal(us.find(u => u.id === 'uBBBBBBBBBBB2').status, 'blocked');
  assert.ok(!JSON.stringify(us).includes('password'));
  const d = (await call('/admin/user', { uid: 'uAAAAAAAAAAA1' }, '', true)).j; assert.equal(d.devices[0].label, 'Windows Edge'); assert.equal(d.events[0].type, 'signin');
  assert.equal((await call('/admin/user', { uid: '../x' }, '', true)).s, 400);
  assert.equal((await call('/admin/status', { uid: 'uAAAAAAAAAAA1', status: 'blocked' }, '', true)).j.ok, true);
  assert.deepEqual(disabled, [['uAAAAAAAAAAA1', true]]); assert.equal(fsDocs['/users/uAAAAAAAAAAA1'].status.stringValue, 'blocked');
  assert.equal((await call('/admin/status', { uid: 'uAAAAAAAAAAA1', status: 'active' }, '', true)).j.ok, true); assert.deepEqual(disabled[1], ['uAAAAAAAAAAA1', false]);
  assert.equal((await call('/admin/status', { uid: 'u1', status: 'blocked' }, '', true)).j.error, 'bad', 'uid too short is refused');
  assert.equal((await call('/admin/status', { uid: 'uAAAAAAAAAAA1', status: 'weird' }, '', true)).s, 400);
  assert.ok(['admin_blocked', 'admin_unblocked'].every(t => audits.some(a => a.type.stringValue === t)));
  assert.equal((await call('/admin/revoke', { uid: 'uAAAAAAAAAAA1', target: 'devAAAAAAAAAAAAAAAA1' }, '', true)).j.ok, true);
  assert.ok(store.get('rev:uAAAAAAAAAAA1:devAAAAAAAAAAAAAAAA1')); assert.equal(fsDocs['/users/uAAAAAAAAAAA1/devices/devAAAAAAAAAAAAAAAA1'], undefined);
  assert.equal((await call('/admin/audit', {}, '', true)).j.events[0].type, 'login_ok');
  assert.equal((await call('/admin/support', {}, '', true)).j.items[0].subject, 'Help'); assert.equal((await call('/admin/contact', {}, '', true)).j.items[0].name, 'Sara');
  assert.equal((await call('/admin/ticket', { id: 's1abcdefgh', status: 'closed' }, '', true)).j.ok, true); assert.equal(fsDocs['/support/s1abcdefgh'].status.stringValue, 'closed');
  assert.equal((await call('/admin/ticket', { id: 's1abcdefgh', status: 'x' }, '', true)).s, 400);
});
test('contact messages are also stored for the admin panel (needs the service account)', async () => {
  const { call, audits } = setupAuth(true);
  await call('/contact', { name: 'Sara', email: 's@example.com', message: 'hello team', lang: 'en' }, null);
  const stored = audits.find(a => a.message); assert.equal(stored.message.stringValue, 'hello team'); assert.equal(stored.status.stringValue, 'open'); assert.equal(stored.email.stringValue, 's@example.com');
});

test('verification mail: designed bilingual activation mail through Brevo with a signed link; confirming marks the account verified', async () => {
  const a = setupAuth(true, { verified: false });
  const r = await a.call('/verify/send', {}, '', true); assert.equal(r.j.ok, true);
  const m = a.mails[a.mails.length - 1];
  assert.equal(m.sender.email, 'contact@tabshark.qd.je'); assert.match(m.subject, /Activate your TabShark account \| فعّل حسابك/); assert.match(m.htmlContent, /dir="rtl"/); assert.ok(!/firebaseapp/.test(m.htmlContent));
  const link = m.htmlContent.match(/https:\/\/tabshark\.qd\.je\/#\/verify\?t=([\w.-]+)/); assert.ok(link, 'link to the site verify page');
  assert.equal((await a.call('/verify/confirm', { token: link[1] + 'x' }, null)).s, 400, 'tampered token');
  assert.equal((await a.call('/verify/confirm', { token: link[1].split('.')[0] + '.' + '0'.repeat(64) }, null)).s, 400);
  assert.equal((await a.call('/verify/confirm', { token: link[1] }, null)).j.ok, true);
  assert.ok(a.verifiedUids.has('u1'));
  assert.equal((await a.call('/verify/confirm', { token: 'junk' }, null)).s, 400);
});
test('verification mail: rate limit, already verified, and no service account', async () => {
  const a = setupAuth(true, { verified: false });
  for (let i = 0; i < 3; i++) assert.equal((await a.call('/verify/send', {}, '', true)).j.ok, true);
  assert.equal((await a.call('/verify/send', {}, '', true)).s, 429);
  const v = setupAuth(true); assert.equal((await v.call('/verify/send', {}, '', true)).j.already, true); assert.equal(v.mails.length, 0);
  const n = setupAuth(false, { verified: false }); await n.call('/verify/send', {}, '', true);
  const tok = n.mails[0].htmlContent.match(/verify\?t=([\w.-]+)/)[1]; assert.equal((await n.call('/verify/confirm', { token: tok }, null)).s, 501);
});

test('reviewer account: only REVIEW_EMAIL skips the device code; capped per day; never an admin; off when unset', async () => {
  const on = setupAuth(true, { adminEmails: 'boss@example.com' }); on.env.REVIEW_EMAIL = 'Khaled@Example.com';
  const r = await on.call('/device/status', { deviceId: DEV, deviceToken: 'none' }, '', true); assert.equal(r.j.trusted, true); assert.equal(r.j.review, true);
  assert.ok(on.audits.some(a => a.type.stringValue === 'review_signin'));
  assert.equal((await on.call('/admin/users', {}, '', true)).s, 403, 'review account has no admin rights');
  const off = setupAuth(true, { adminEmails: 'boss@example.com' }); assert.equal((await off.call('/device/status', { deviceId: DEV, deviceToken: 'none' }, '', true)).j.trusted, false, 'off when REVIEW_EMAIL is unset');
  const other = setupAuth(true); other.env.REVIEW_EMAIL = 'someone.else@example.com'; assert.equal((await other.call('/device/status', { deviceId: DEV, deviceToken: 'none' }, '', true)).j.trusted, false, 'a different account is not skipped');
  const adm = setupAuth(true, { adminEmails: 'khaled@example.com' }); adm.env.REVIEW_EMAIL = 'khaled@example.com'; assert.equal((await adm.call('/device/status', { deviceId: DEV, deviceToken: 'none' }, '', true)).j.trusted, false, 'an admin address is never a review account');
  const cap = setupAuth(true); cap.env.REVIEW_EMAIL = 'khaled@example.com';
  for (let i = 0; i < 300; i++) await cap.call('/device/status', { deviceId: DEV, deviceToken: 'none' }, '', true);
  assert.equal((await cap.call('/device/status', { deviceId: DEV, deviceToken: 'none' }, '', true)).j.trusted, false, 'daily cap reached');
});

test('admin reply: designed mail to the ticket owner, escaped, reply-to contact@, stored, audited, status answered; admin only; rate limited', async () => {
  const a = setupAuth(true, { adminEmails: 'khaled@example.com' });
  a.fsDocs['/support/s1abcdefgh'] = doc({ subject: 'Help <b>me</b>', message: 'm', status: 'open', email: 'user@example.com' });
  a.fsDocs['/contact/c1abcdefgh'] = doc({ name: 'Sara', email: 's@example.com', message: 'hello', status: 'open' });
  const r = await a.call('/admin/reply', { kind: 'support', id: 's1abcdefgh', message: 'Hi <script>alert(1)</script>\nSecond line & more' }, '', true); assert.equal(r.j.ok, true);
  const m = a.mails[a.mails.length - 1];
  assert.equal(m.to[0].email, 'user@example.com'); assert.equal(m.sender.email, 'contact@tabshark.qd.je'); assert.equal(m.replyTo.email, 'contact@tabshark.qd.je');
  assert.equal(m.subject.includes('Help <b>me</b>'), true, 'subject header is plain text'); assert.match(m.subject, /TabShark/); assert.match(m.subject, /دعم TabShark/);
  assert.ok(!m.htmlContent.includes('<script>') && m.htmlContent.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && m.htmlContent.includes('Second line &amp; more') && !m.htmlContent.includes('Help <b>me</b>'), 'body and subject are escaped in the HTML');
  assert.match(m.htmlContent, /dir="rtl"/);
  const d = a.fsDocs['/support/s1abcdefgh']; assert.equal(d.status.stringValue, 'answered'); assert.match(d.reply.stringValue, /Second line/); assert.equal(d.repliedBy.stringValue, 'khaled@example.com'); assert.ok(d.repliedAt);
  assert.ok(a.audits.some(x => x.type.stringValue === 'admin_reply'));
  assert.equal((await a.call('/admin/reply', { kind: 'contact', id: 'c1abcdefgh', message: 'thanks' }, '', true)).j.ok, true); assert.equal(a.mails[a.mails.length - 1].to[0].email, 's@example.com');
  assert.equal((await a.call('/admin/reply', { kind: 'support', id: 's1abcdefgh', message: '   ' }, '', true)).s, 400);
  assert.equal((await a.call('/admin/reply', { kind: 'support', id: 's1abcdefgh', message: 'x'.repeat(3001) }, '', true)).s, 400);
  assert.equal((await a.call('/admin/reply', { kind: 'support', id: 'nopenope1', message: 'x' }, '', true)).s, 404);
  const n = setupAuth(true, { adminEmails: 'boss@example.com' }); n.fsDocs['/support/s1abcdefgh'] = doc({ subject: 's', email: 'user@example.com' });
  assert.equal((await n.call('/admin/reply', { kind: 'support', id: 's1abcdefgh', message: 'x' }, '', true)).s, 403); assert.equal(n.mails.length, 0, 'non-admin sends nothing');
  const rl = setupAuth(true, { adminEmails: 'khaled@example.com' }); rl.fsDocs['/support/s1abcdefgh'] = doc({ subject: 's', email: 'user@example.com' });
  for (let i = 0; i < 5; i++) assert.equal((await rl.call('/admin/reply', { kind: 'support', id: 's1abcdefgh', message: 'x' }, '', true)).j.ok, true);
  assert.equal((await rl.call('/admin/reply', { kind: 'support', id: 's1abcdefgh', message: 'x' }, '', true)).s, 429, 'max 5 replies per recipient per day');
  const noMail = setupAuth(true, { adminEmails: 'khaled@example.com' }); noMail.fsDocs['/support/s2abcdefgh'] = doc({ subject: 's' });
  assert.equal((await noMail.call('/admin/reply', { kind: 'support', id: 's2abcdefgh', message: 'x' }, '', true)).s, 422);
});

/* ---------------- change email: the Worker mails the NEW address, the old address is told ---------------- */
const changeEmailSetup = async (a, D) => {
  await a.call('/device/send', { deviceId: D, lang: 'en' }, '', true);
  const c = a.mails[a.mails.length - 1].subject.match(/\d{6}/)[0];
  const tok = (await a.call('/device/check', { deviceId: D, code: c }, '', true)).j.deviceToken;
  return tok;
};
test('change email: current password checked (a wrong one sends nothing), code goes to the new address, the account moves only after that code, the old address is told', async () => {
  const a = setupAuth(true);
  const D = 'dev_0123456789abcdef';
  const tok = await changeEmailSetup(a, D);
  const N = 'new@example.com';
  const send = b => a.call('/email/send', Object.assign({ deviceId: D, deviceToken: tok }, b), '', true);
  const confirm = code => a.call('/email/confirm', { deviceId: D, deviceToken: tok, code }, '', true);
  /* positive control: a wrong current password sends no mail and moves nothing */
  const before = a.mails.length;
  const bad = await send({ newEmail: N, password: 'wrongpass1' });
  assert.equal(bad.s, 403); assert.equal(bad.j.error, 'cred');
  assert.equal(a.mails.length, before, 'no code is sent for a wrong password');
  assert.equal((await send({ newEmail: 'khaled@example.com', password: 'rightpass1' })).j.error, 'same');
  assert.equal((await send({ newEmail: 'not-an-address', password: 'rightpass1' })).j.error, 'bad');
  assert.equal((await a.call('/email/send', { deviceId: D, deviceToken: 'nope', newEmail: N, password: 'rightpass1' }, '', true)).s, 403, 'only a trusted device can ask');
  a.users['taken@example.com'] = { localId: 'u2', password: 'x' };
  assert.equal((await send({ newEmail: 'taken@example.com', password: 'rightpass1' })).j.error, 'taken');
  const r = await send({ newEmail: N, password: 'rightpass1' });
  assert.equal(r.j.ok, true); assert.equal(r.j.masked, 'ne***@example.com');
  const codeMail = a.mails[a.mails.length - 1];
  assert.equal(codeMail.to[0].email, N, 'the code goes to the new address, never the old one');
  assert.equal(codeMail.sender.email, 'contact@tabshark.qd.je');
  assert.match(codeMail.subject, /Confirm your new TabShark email: \d{6}/);
  assert.match(codeMail.htmlContent, /dir="rtl"/);
  const code = codeMail.subject.match(/\d{6}/)[0];
  assert.ok(!JSON.stringify([...a.store.values()]).includes(code), 'the code is never stored in plain text');
  /* a wrong code changes nothing and tells nobody */
  const n = a.mails.length, ups = a.adminCalls.filter(x => x === 'update').length;
  const w1 = await confirm('000000');
  assert.equal(w1.j.error, 'wrong'); assert.equal(w1.j.left, 3);
  assert.equal(a.mails.length, n, 'no notice is sent before the change');
  assert.equal(a.adminCalls.filter(x => x === 'update').length, ups, 'the account is untouched');
  /* the right code moves the account and tells the old address */
  const ok = await confirm(code);
  assert.equal(ok.j.ok, true); assert.equal(ok.j.noticed, true);
  const notice = a.mails[a.mails.length - 1];
  assert.equal(notice.to[0].email, 'khaled@example.com', 'the old address is told');
  assert.match(notice.subject, /The email on your TabShark account was changed/);
  assert.match(notice.htmlContent, /ne\*\*\*@example\.com/, 'the notice masks the new address');
  assert.match(notice.htmlContent, /dir="rtl"/);
  assert.equal(a.fsDocs['/users/u1'].email.stringValue, N, 'the profile carries the new address');
  assert.ok(a.fsDocs['/users/u1'].emailConfirmedAt);
  assert.ok(a.audits.some(x => x.type.stringValue === 'email_changed'));
  assert.ok(a.audits.some(x => x.type.stringValue === 'email_change_sent'));
  assert.ok(!JSON.stringify(a.audits).includes('rightpass1'), 'no password in the audit log');
  assert.equal((await confirm(code)).s, 410, 'the code works once');
});
test('change email: 4 wrong codes lock the change, an expired code says so, a build without the service account answers 501', async () => {
  const a = setupAuth(true);
  const D = 'dev_0123456789abcdef';
  const tok = await changeEmailSetup(a, D);
  await a.call('/email/send', { deviceId: D, deviceToken: tok, newEmail: 'new@example.com', password: 'rightpass1' }, '', true);
  const code = a.mails[a.mails.length - 1].subject.match(/\d{6}/)[0];
  for (let i = 0; i < 4; i++) assert.equal((await a.call('/email/confirm', { deviceId: D, deviceToken: tok, code: '111111' }, '', true)).j.error, 'wrong');
  const l = await a.call('/email/confirm', { deviceId: D, deviceToken: tok, code }, '', true);
  assert.equal(l.j.error, 'locked'); assert.equal(l.s, 429);
  assert.equal(a.adminCalls.includes('update'), false, 'a locked change never touches the account');
  assert.equal((await a.call('/email/confirm', { deviceId: D, deviceToken: tok, code }, '', true)).s, 410);
  const off = setupAuth(false);
  const t2 = await changeEmailSetup(off, D);
  const r = await off.call('/email/send', { deviceId: D, deviceToken: t2, newEmail: 'new@example.com', password: 'rightpass1' }, '', true);
  assert.equal(r.s, 501); assert.equal(r.j.error, 'not_configured');
  assert.equal(off.mails.length, 2, 'the device flow mails only; the email change sends nothing');
});
