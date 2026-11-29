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
test('wrong code is counted and locks after 5 tries; sending is rate limited', async () => {
  const { call } = setup();
  await call('/device/send', { deviceId: DEV });
  assert.equal((await call('/device/send', { deviceId: DEV })).s, 429);
  for (let i = 0; i < 5; i++) { const r = await call('/device/check', { deviceId: DEV, code: '000000' }); assert.equal(r.j.error, 'wrong'); }
  assert.equal((await call('/device/check', { deviceId: DEV, code: '000000' })).j.error, 'locked');
});
test('worker never stores the code in plain text', async () => {
  const { call, store, mails } = setup();
  await call('/device/send', { deviceId: DEV });
  const c = mails[0].body.subject.match(/\d{6}/)[0];
  for (const v of store.values()) assert.ok(!v.includes(c));
});
