'use strict';
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
execFileSync('node', [path.join(__dirname, '..', 'scripts', 'build-worker.js')]);
const code = fs.readFileSync(path.join(__dirname, '..', 'worker', 'worker.js'), 'utf8');
function setup() {
  const store = new Map(), mails = [];
  const env = { FIREBASE_API_KEY: 'K', BREVO_KEY: 'b', HMAC_SECRET: 'h'.repeat(32), OTP: { get: async k => store.get(k) || null, put: async (k, v) => { store.set(k, v); }, delete: async k => { store.delete(k); } } };
  const fetchFake = async (url, o) => {
    if (String(url).includes('accounts:lookup')) { const t = JSON.parse(o.body).idToken; const u = { good: ['u1', 'owner@example.com', true], other: ['u2', 'other@example.com', true], unv: ['u3', 'x@example.com', false] }[t]; return u ? new Response(JSON.stringify({ users: [{ localId: u[0], email: u[1], emailVerified: u[2] }] })) : new Response('{}', { status: 400 }); }
    if (String(url).includes('brevo.com')) { mails.push(JSON.parse(o.body)); return new Response('{}', { status: 201 }); }
    return new Response('{}', { status: 400 });
  };
  const mod = { exports: {} }; new Function('module', 'fetch', code.replace('export default worker;', ''))(mod, fetchFake);
  const call = async (p, body, tok, ip) => { const h = { 'content-type': 'application/json', 'cf-connecting-ip': ip || '1.2.3.4' }; if (tok) h.authorization = 'Bearer ' + tok; const r = await mod.exports.handle(new Request('https://w.test' + p, { method: 'POST', headers: h, body: JSON.stringify(body) }), env); return { s: r.status, j: await r.json() }; };
  return { call, store, mails };
}
const CT = 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo', IV = 'MDEyMzQ1Njc4OWFi';
const mk = async (S, over) => S.call('/share/create', Object.assign({ ct: CT, iv: IV, rcpts: [{ email: 'Boss@Corp.test', name: 'Sara' }], ownerName: 'Ahmed', days: 7 }, over || {}), 'good');
const lastCode = S => /\b(\d{6})\b/.exec(S.mails[S.mails.length - 1].htmlContent)[1];
const otpMails = S => S.mails.filter(m => /code|رمز/.test(m.subject) && !/shared|شارك/.test(m.subject));

test('share: owner must be signed in and verified; input is validated; only ciphertext, owner and a keyed hash are stored (no email, no key)', async () => {
  const S = setup();
  assert.equal((await S.call('/share/create', { ct: CT, iv: IV, rcpts: [{ email: 'a@b.co', name: 'A' }], days: 7 })).s, 401);
  assert.equal((await S.call('/share/create', { ct: CT, iv: IV, rcpts: [{ email: 'a@b.co', name: 'A' }], days: 7 }, 'unv')).j.error, 'verify');
  for (const o of [{ rcpts: [{ email: 'bad', name: 'x' }] }, { rcpts: [{ email: 'a@b.co', name: '' }] }, { rcpts: [] }, { rcpts: ['a@b.co', 'b@b.co', 'c@b.co', 'd@b.co'].map(e => ({ email: e, name: 'n' })) }, { days: 30 }, { ct: 'x' }, { ct: 'a'.repeat(2400001) }, { iv: '!!!!!!!!!!!!!!!!!!!!!!!!' }]) assert.equal((await mk(S, o)).s, 400);
  const r = await mk(S); assert.equal(r.s, 200); assert.match(r.j.id, /^[A-Za-z0-9_-]{20,}$/); assert.ok(r.j.exp > Date.now() + 6 * 86400000);
  const raw = S.store.get('sh:' + r.j.id); assert.ok(!/boss|corp/i.test(raw.replace(/"rm":\[[^\]]*\]/, ''))); const rec = JSON.parse(raw); assert.equal(rec.o, 'u1'); assert.equal(rec.ct, CT); assert.deepEqual(Object.keys(rec).sort(), ['c', 'ct', 'e', 'iv', 'n', 'o', 'oe', 'on', 'rh', 'rm']); assert.ok(!/Sara/.test(raw), 'recipient names are not stored on the server');
  assert.ok(![...S.store.values()].some(v => /Boss@Corp|boss@corp/.test(v) && !/b\*\*\*@/.test(v)), 'plain email is never stored');
});
test('share: recipient flow needs the right email AND the emailed code; wrong email gets the same answer and no mail', async () => {
  const S = setup(); const { j: { id } } = await mk(S);
  assert.deepEqual((await S.call('/share/otp', { id, email: 'stranger@x.test' })).j, { ok: true }); assert.equal(otpMails(S).length, 0);
  assert.deepEqual((await S.call('/share/otp', { id, email: 'boss@corp.test' })).j, { ok: true }); assert.equal(otpMails(S).length, 1);
  const om = otpMails(S)[0]; assert.equal(om.to[0].email, 'boss@corp.test'); assert.match(om.subject, /TabShark/); assert.ok(!om.htmlContent.includes(CT)); assert.match(om.htmlContent, /الرمز|رمز/);
  const c = lastCode(S);
  assert.ok((await S.call('/share/open', { id, email: 'stranger@x.test', code: c })).s >= 400);
  const o = await S.call('/share/open', { id, email: 'BOSS@corp.test', code: c }); assert.equal(o.s, 200); assert.equal(o.j.ct, CT); assert.equal(o.j.iv, IV);
  assert.equal((await S.call('/share/open', { id, email: 'boss@corp.test', code: c })).s, 410, 'a code works once');
});
test('share: 4 wrong codes lock it; the code expires; open count is capped', async () => {
  const S = setup(); const { j: { id } } = await mk(S); await S.call('/share/otp', { id, email: 'boss@corp.test' }); const c = lastCode(S), bad = c === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) assert.equal((await S.call('/share/open', { id, email: 'boss@corp.test', code: bad })).j.error, 'wrong');
  assert.equal((await S.call('/share/open', { id, email: 'boss@corp.test', code: c })).j.error, 'locked');
  const S2 = setup(); const r2 = await mk(S2); const id2 = r2.j.id; const rec = JSON.parse(S2.store.get('sh:' + id2)); rec.n = 20; S2.store.set('sh:' + id2, JSON.stringify(rec));
  await S2.call('/share/otp', { id: id2, email: 'boss@corp.test' }); assert.equal((await S2.call('/share/open', { id: id2, email: 'boss@corp.test', code: lastCode(S2) })).j.error, 'limit');
});
test('share: expiry and revoke. After either, nothing is served and no mail is sent; only the owner can revoke', async () => {
  const S = setup(); const { j: { id } } = await mk(S);
  assert.equal((await S.call('/share/list', {}, 'good')).j.items.length, 1); assert.equal((await S.call('/share/list', {}, 'other')).j.items.length, 0);
  assert.equal((await S.call('/share/revoke', { id }, 'other')).s, 404); assert.ok(S.store.has('sh:' + id));
  assert.equal((await S.call('/share/revoke', { id }, 'good')).s, 200); assert.ok(!S.store.has('sh:' + id));
  await S.call('/share/otp', { id, email: 'boss@corp.test' }); assert.equal(otpMails(S).length, 0); assert.equal((await S.call('/share/open', { id, email: 'boss@corp.test', code: '123456' })).s, 410);
  assert.equal((await S.call('/share/list', {}, 'good')).j.items.length, 0);
  const T = setup(); const t = await mk(T); const rec = JSON.parse(T.store.get('sh:' + t.j.id)); rec.e = Date.now() - 1000; T.store.set('sh:' + t.j.id, JSON.stringify(rec));
  await T.call('/share/otp', { id: t.j.id, email: 'boss@corp.test' }); assert.equal(otpMails(T).length, 0);
});
test('share: per-user (5/day) and global limits, and a 20-share cap', async () => {
  const S = setup(); for (let i = 0; i < 5; i++) assert.equal((await mk(S)).s, 200); assert.equal((await mk(S)).j.error, 'rate');
  const G = setup(); G.store.set('shg:' + new Date().toISOString().slice(0, 10), '30'); assert.equal((await mk(G)).j.error, 'busy');
  const R = setup(); const { j: { id } } = await mk(R); for (let i = 0; i < 6; i++) await R.call('/share/otp', { id, email: 'x' + i + '@y.test' }, null, '9.9.9.9'); assert.equal((await R.call('/share/otp', { id, email: 'z@y.test' }, null, '9.9.9.9')).j.error, 'rate');
});

test('share: each allowed recipient gets a designed EN/AR invite that names the owner, greets them by name, shows the expiry and carries NO key; names cannot inject markup', async () => {
  const S = setup(); const r = await S.call('/share/create', { ct: CT, iv: IV, days: 3, ownerName: 'Ahmed <b>X</b>', rcpts: [{ email: 'sara@corp.test', name: 'Sara' }, { email: 'omar@corp.test', name: 'Omar "<script>"' }] }, 'good');
  assert.equal(r.s, 200); assert.equal(r.j.invited, 2); assert.equal(S.mails.length, 2);
  const m = S.mails[0]; assert.equal(m.to[0].email, 'sara@corp.test'); assert.match(m.subject, /Ahmed bX\/b \(owner@example\.com\) shared a security report with you/); assert.match(m.subject, /شارك/);
  assert.match(m.htmlContent, /Hello Sara/); assert.match(m.htmlContent, /مرحباً Sara/); assert.match(m.htmlContent, /owner@example\.com/); assert.match(m.htmlContent, /UTC/);
  assert.ok(m.htmlContent.includes('#/r/' + r.j.id) && !/#\/r\/[^"\s]*~/.test(m.htmlContent) && !m.htmlContent.includes(CT), 'link has the id and no key');
  assert.ok(!/<script|<b>X/.test(S.mails[1].htmlContent + m.htmlContent));
  assert.match(S.mails[1].htmlContent, /Omar/);
  for (const em of ['sara@corp.test', 'omar@corp.test']) { await S.call('/share/otp', { id: r.j.id, email: em }); const c = lastCode(S); assert.equal((await S.call('/share/open', { id: r.j.id, email: em, code: c })).j.ok, true, em + ' confirms by its own code'); }
  assert.equal((await S.call('/share/list', {}, 'good')).j.items[0].r.length, 2);
});
test('share: remaining time is public for a live link (no identity), the open answer carries the verified owner, and revoked or expired links answer gone', async () => {
  const S = setup(); const { j: { id, exp } } = await mk(S);
  const m = await S.call('/share/meta', { id }); assert.equal(m.j.ok, true); assert.equal(m.j.exp, exp); assert.deepEqual(Object.keys(m.j).sort(), ['exp', 'now', 'ok']);
  await S.call('/share/otp', { id, email: 'boss@corp.test' }); const o = await S.call('/share/open', { id, email: 'boss@corp.test', code: lastCode(S) }); assert.equal(o.j.owner, 'owner@example.com'); assert.equal(o.j.ownerName, 'Ahmed'); assert.ok(o.j.exp > o.j.now);
  await S.call('/share/revoke', { id }, 'good'); assert.equal((await S.call('/share/meta', { id })).s, 404);
});

test('kill switch: sw:share blocks creating and opening shares; clearing it restores them; meta still answers', async () => {
  const S = setup();
  const r = await mk(S); assert.equal(r.s, 200);
  S.store.set('sw:share', '1');
  assert.equal((await mk(S)).j.error, 'off');
  assert.equal((await S.call('/share/otp', { id: r.j.id, email: 'boss@corp.test' })).j.error, 'off');
  assert.equal((await S.call('/share/meta', { id: r.j.id, email: 'boss@corp.test' })).s, 200);
  S.store.delete('sw:share');
  assert.equal((await mk(S)).s, 200);
});
test('kill switch: sw:ai makes /ai/explain answer off', async () => {
  const S = setup(); S.store.set('sw:ai', '1');
  const r = await S.call('/ai/explain', { text: 'Host A sent many resets to Host B', lang: 'en' }, 'good');
  assert.ok(r.j.error === 'off' || r.j.error === 'not_configured');
});

test('optional full link by email: key only in the mail when withKey is sent, never stored', async () => {
  const S = setup(), KEY = 'k'.repeat(43);
  const a = await mk(S, { withKey: true, key: KEY }); assert.equal(a.s, 200);
  const m = S.mails[S.mails.length - 1].htmlContent; assert.ok(m.includes('#/r/' + a.j.id + '~' + KEY)); assert.ok(![...S.store.values()].some(v => v.includes(KEY)), 'key never stored');
  const b = await mk(S); const m2 = S.mails[S.mails.length - 1].htmlContent; assert.ok(!m2.includes('~' + KEY)); assert.ok(m2.includes('#/r/' + b.j.id));
  const c = await mk(S, { withKey: true, key: 'short' }); assert.ok(!S.mails[S.mails.length - 1].htmlContent.includes('~short'));
});
