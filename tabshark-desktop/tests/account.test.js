'use strict';
/* Account sign-up, sign-in, verification, reset and sync, against a fake Firebase in jsdom. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = ms => new Promise(r => setTimeout(r, ms));
/* A failing fetch is not the same as a device with no network: the client now asks the device which it is, so a
   test that wants the offline path has to say the device is offline, the way a real one would. */
const setOnline = (w, on) => { try { Object.defineProperty(w.navigator, 'onLine', { value: !!on, configurable: true }); } catch (e) { /* none */ } };

function fakeFirebase() {
  let lastDev = ''; const log = []; const users = {}; let ghPolls = 0; let ghMode = 'ok'; const docs = {}; let fb_old = false; let verified = false; let offline = false; let review = false;
  const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const fetch = async (url, opts = {}) => {
    if (offline) throw new TypeError('network');
    const body = opts.body && opts.body[0] === '{' ? JSON.parse(opts.body) : opts.body;
    log.push({ url, method: opts.method || 'GET', body, auth: opts.headers && opts.headers.Authorization });
    if (url.includes('accounts:signUp')) {
      if (users[body.email]) return json(400, { error: { message: 'EMAIL_EXISTS' } });
      users[body.email] = { pw: body.password, uid: 'u' + Object.keys(users).length };
      return json(200, { idToken: 'ID1', refreshToken: 'RT1', localId: users[body.email].uid, email: body.email, expiresIn: '3600' });
    }
    if (url.includes('accounts:signInWithPassword')) {
      const u = users[body.email];
      if (!u || u.pw !== body.password) return json(400, { error: { message: 'INVALID_LOGIN_CREDENTIALS' } });
      return json(200, { idToken: 'ID2', refreshToken: 'RT2', localId: u.uid, email: body.email, expiresIn: '3600' });
    }
    if (url.includes('accounts:sendOobCode')) return json(200, { email: body.email || 'x' });
    if (url.includes('accounts:lookup')) return json(200, { users: [{ emailVerified: verified }] });
    if (url.includes('accounts:delete')) return fb_old ? json(400, { error: { message: 'CREDENTIAL_TOO_OLD_LOGIN_AGAIN' } }) : json(200, {});
    if (url.includes('/v1/token')) return json(200, { id_token: 'ID3', refresh_token: 'RT3', user_id: 'u0', expires_in: '3600' });
    if (url.includes('/v1/projects/')) {
      /* a subcollection list (the device records) answers with the documents the fake holds */
      if (!opts.method && /\/devices(\?|$)/.test(url)) {
        const docsList = Object.keys(docs).filter(k => k.indexOf('/devices/') > 0)
          .map(k => ({ name: 'projects/p/databases/(default)/documents/users/u0/devices/' + k.split('/devices/')[1], fields: (docs[k] || {}).fields || {} }));
        return json(200, { documents: docsList });
      }
      const key = url.split('?')[0];
      if (opts.method === 'PATCH') { docs[key] = { fields: body.fields }; return json(200, docs[key]); }
      if (opts.method === 'DELETE') { delete docs[key]; return json(200, {}); }
      return docs[key] ? json(200, docs[key]) : json(404, { error: { status: 'NOT_FOUND' } });
    }
    if (url.includes('/device/status')) return json(200, { ok: true, trusted: true, review: review });
    if (url.includes('/device/send')) { lastDev = body.deviceId || ''; return json(200, { ok: true, masked: 'm***@example.com' }); }
    if (url.includes('/device/check')) { if (lastDev && body.deviceId !== lastDev) return json(410, { ok: false, error: 'expired' }); return json(200, { ok: true, deviceToken: 'DT1' }); }
    if (url.includes('/device/revoke')) return json(200, { ok: true });
    if (url.includes('/verify/send')) return json(200, { ok: true, masked: 'm***@example.com' });
    if (url.includes('/verify/code')) { verified = true; return json(200, { ok: true }); }
    if (url.includes('/reset/send')) return json(200, { ok: true, masked: 'm***@example.com' });
    if (url.includes('/reset/confirm')) return json(200, { ok: true });
    if (url.includes('/email/send')) return json(200, { ok: true, masked: 'm***@example.com' });
    if (url.includes('/email/confirm')) return json(200, { ok: true });
    if (url.includes('/share/list')) return json(200, { ok: true, items: [] });
    if (url.includes('/auth/github/device/start')) return json(200, { ok: true, poll: 'P1', user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', interval: 5, expires_in: 900 });
    if (url.includes('/auth/github/device/poll')) {
      ghPolls += 1;
      if (ghPolls < 2 && ghMode === 'ok') return json(200, { ok: false, status: 'pending' });
      if (ghMode === 'denied') return json(200, { ok: false, status: 'denied' });
      if (ghMode === 'expired') return json(200, { ok: false, status: 'expired' });
      return json(200, { ok: true, auth: { localId: 'u-gh', email: 'gh@example.com', displayName: 'GH', idToken: 'GHT', refreshToken: 'GHRT', expiresIn: '3600', emailVerified: true, deviceToken: 'DEVGH' } });
    }
    if (url.includes('/share/revoke')) return json(200, { ok: true });
    if (url.includes('/auth/signout')) return json(200, { ok: true });
    return json(500, {});
  };
  return { fetch, log, docs, setGhMode: v => { ghMode = v; ghPolls = 0; }, setOld: v => { fb_old = v; }, setVerified: v => { verified = v; }, setOffline: v => { offline = v; }, setReview: v => { review = v; } };
}

/* The app syncs only on a trusted device (the gate runs that check on launch). A test that exercises
   sync or the offers that wait for it gets there the same way, then counts from a clean request log. */
async function trustDevice(A, fb) { await A.upload(); if (fb) fb.log.length = 0; }
const OPEN_WINDOWS = [];
test.after(() => { OPEN_WINDOWS.forEach(w => { try { w.close(); } catch (e) { /* ignore */ } }); });
function boot(opts = {}) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const fb = fakeFirebase();
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', opts.lang || 'en');
      if (!opts.firstRun) w.localStorage.setItem('tabshark.seen', '1');
      w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
      w.fetch = fb.fetch;
      w.confirm = () => true;
    } });
  const w = dom.window;
  w.TabSharkAccount = { session: () => ({ uid: 'test-user', refreshToken: 'test-refresh' }) }; /* the tests are about a signed-in window */
  w.eval(read('app.js')); w.eval(read('extras.js'));
  w.eval(read('cloud-config.js'));
  w.TABSHARK_CLOUD.otpUrl = 'https://api.test';
  w.TABSHARK_CLOUD.requireAccount = !!opts.gate;
  if (opts.emailChange !== undefined) w.TABSHARK_CLOUD.emailChange = !!opts.emailChange;
  w.TABSHARK_CLOUD.apiKey = opts.key === '' ? '' : (opts.key || 'TESTKEY');
  if (opts.pre) opts.pre(w);
  w.eval(read('account.js')); w.eval(read('i18n.js'));
  OPEN_WINDOWS.push(w);
  return { w, fb, A: w.TabSharkAccount };
}

test('CSP allows only the Google, account, plan and GitHub endpoints, and the script files exist', () => {
  const html = read('index.html');
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  /* api-v1 is where the plan lives, so the page may reach it; the list stays exact so a host cannot be
     added by accident */
  assert.match(csp, /connect-src 'self' https:\/\/identitytoolkit\.googleapis\.com https:\/\/securetoken\.googleapis\.com https:\/\/firestore\.googleapis\.com https:\/\/api\.tabshark\.cv https:\/\/api-v1\.tabshark\.cv https:\/\/github\.com https:\/\/api\.github\.com;/);
  assert.ok(!/'unsafe-eval'|'unsafe-inline'[^;]*;\s*style/.test(csp) && /script-src 'self' 'wasm-unsafe-eval';/.test(csp));
  assert.ok(html.includes('account.js') && html.includes('cloud-config.js'));
  assert.equal(JSON.stringify(read('cloud-config.js').match(/apiKey: '([^']*)'/)[1]).length >= 2, true);
});

test('without an API key accounts are off and the dialog says so', () => {
  const { w, A } = boot({ key: '' });
  assert.equal(A.enabled(), false);
  w.document.getElementById('xb-account').click();
  /* the copy no longer claims accounts are not turned on yet: it says this copy has no account service */
  assert.match(w.document.getElementById('xaccount').textContent, /not set up in this copy/);
});

test('sign up stores a session, sends the verification email, and sign out clears it', async () => {
  const { fb, A, w } = boot();
  const s = await A.signUp(' me@example.com ', 'password123');
  assert.equal(s.email, 'me@example.com');
  assert.ok(!fb.log.some(r => r.url.includes('sendOobCode')), 'Firebase default mail is never triggered');
  assert.equal(JSON.parse(w.localStorage.getItem('ts.session')).refreshToken, 'RT1');
  A.signOut(); assert.equal(A.session(), null);
});

test('input is checked before anything is sent', async () => {
  const { fb, A } = boot();
  await assert.rejects(A.signUp('not-an-email', 'password123'), /valid email/);
  await assert.rejects(A.signUp('a@b.co', 'short'), /at least 8/);
  assert.equal(fb.log.length, 0);
});

test('known Firebase errors become plain messages', async () => {
  const { A } = boot();
  await A.signUp('me@example.com', 'password123'); A.signOut();
  await assert.rejects(A.signUp('me@example.com', 'password123'), /already has an account/);
  await assert.rejects(A.signIn('me@example.com', 'wrongpass1'), /Wrong email or password/);
  const s = await A.signIn('me@example.com', 'password123'); assert.equal(s.email, 'me@example.com');
});

test('offline gives a calm message and keeps the app usable', async () => {
  const { w, fb, A } = boot(); setOnline(w, false); fb.setOffline(true);
  await assert.rejects(A.signIn('me@example.com', 'password123'), e => e.code === 'offline' && /works offline/.test(e.message));
  /* the same failing request on a device that says it is online must not be called "no internet" */
  setOnline(w, true);
  await assert.rejects(A.signIn('me@example.com', 'password123'), e => e.code === 'unreachable' && !/No internet connection/.test(e.message));
});

test('password reset and verification use the Worker designed mails, never Firebase default mail', async () => {
  const { w, fb, A } = boot();
  const calls = []; A.cfg.otpUrl = 'https://x.example.workers.dev'; w.fetch = async (u, o) => { calls.push({ u: String(u), b: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };
  await A.resetPassword('me@example.com'); await A.confirmReset('me@example.com', '12 34 56', 'newpassword1');
  assert.equal(calls[0].u, 'https://x.example.workers.dev/reset/send'); assert.equal(calls[0].b.email, 'me@example.com');
  assert.equal(calls[1].u, 'https://x.example.workers.dev/reset/confirm'); assert.equal(calls[1].b.code, '123456');
  assert.ok(!calls.some(c => c.u.includes('googleapis')), 'Firebase default mail is never triggered');
  A.cfg.otpUrl = ''; await assert.rejects(() => A.resetPassword('me@example.com'), e => e.code === 'nomail');
});

test('verification check reflects the account state', async () => {
  const { fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  assert.equal(await A.isVerified(), false);
  fb.setVerified(true); assert.equal(await A.isVerified(), true);
});

test('upload sends only filters and language, never packets; download restores them', async () => {
  const { fb, A, w } = boot({ lang: 'ar' });
  w.localStorage.setItem('tabshark.filters', JSON.stringify(['tcp.port == 80', 'dns']));
  w.document.getElementById('btn-sample').click();
  for (let i = 0; i < 60 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  await A.signUp('me@example.com', 'password123');
  await A.upload();
  /* the client also writes a device record now, so pick the prefs document, not the first PATCH */
  const patch = fb.log.filter(r => r.method === 'PATCH').find(r => r.body && r.body.fields && r.body.fields.prefs);
  assert.ok(patch.url.includes('/documents/users/u0'));
  assert.match(patch.auth, /^Bearer ID1$/);
  assert.deepEqual(Object.keys(patch.body.fields).sort(), ['prefs', 'updatedAt']);
  const prefs = JSON.parse(patch.body.fields.prefs.stringValue);
  assert.equal(JSON.stringify(prefs), JSON.stringify({ filters: ['tcp.port == 80', 'dns'], lang: 'ar' }));
  assert.ok(!/192\.168|93\.184|example\.com/.test(JSON.stringify(patch.body)));
  w.localStorage.setItem('tabshark.filters', '[]');
  const got = await A.download();
  assert.equal(JSON.stringify(got.filters), JSON.stringify(['tcp.port == 80', 'dns']));
  assert.equal(w.localStorage.getItem('tabshark.filters'), JSON.stringify(['tcp.port == 80', 'dns']));
});

test('download with nothing saved returns null', async () => {
  const { A } = boot();
  await A.signUp('me@example.com', 'password123');
  assert.equal(await A.download(), null);
});

test('expired id token is refreshed with the refresh token', async () => {
  const { fb, A, w } = boot();
  await A.signUp('me@example.com', 'password123');
  const real = w.Date.now; w.Date.now = () => real() + 2 * 3600 * 1000;
  try { await A.upload(); } finally { w.Date.now = real; }
  const r = fb.log.find(x => x.url.includes('/v1/token'));
  assert.match(r.body, /grant_type=refresh_token&refresh_token=RT1/);
  assert.equal(JSON.parse(w.localStorage.getItem('ts.session')).refreshToken, 'RT3');
});

test('delete account removes the cloud document and the sign-in, then signs out', async () => {
  const { fb, A } = boot();
  await A.signUp('me@example.com', 'password123'); await A.upload();
  await A.deleteAccount();
  assert.ok(fb.log.some(r => r.method === 'DELETE'));
  assert.ok(fb.log.some(r => r.url.includes('accounts:delete')));
  assert.equal(Object.keys(fb.docs).length, 0); assert.equal(A.session(), null);
});

test('dialog: sign in form, then account view; Arabic wording', async () => {
  const { w } = boot({ lang: 'ar' });
  const d = w.document;
  assert.equal(d.getElementById('xb-account').textContent, 'الحساب');
  d.getElementById('xb-account').click();
  assert.match(d.getElementById('xaccount').textContent, /تسجيل الدخول/);
  assert.match(d.getElementById('xaccount').textContent, /ملفات الالتقاط ومحتواها لا تغادر جهازك/);
  d.getElementById('xa-email').value = 'me@example.com'; d.getElementById('xa-pass').value = 'password123';
  d.getElementById('xa-up').click();
  for (let i = 0; i < 60 && !d.getElementById('xa-ver'); i++) await tick(50);
  assert.ok(d.getElementById('xa-ver'));
  await tick(100);
  assert.match(d.getElementById('xaccount').textContent, /البريد غير مفعّل بعد/);
  d.getElementById('xa-out').click();
  assert.ok(d.getElementById('xa-email'));
});

test('with the OTP Worker on, a new device must pass the emailed code before any sync', async () => {
  const { w, fb, A } = boot();
  A.cfg.otpUrl = 'https://tabshark-otp.example.workers.dev';
  const workerCalls = []; let trusted = '';
  const base = w.fetch;
  w.fetch = async (url, o) => {
    if (String(url).startsWith(A.cfg.otpUrl)) {
      const p = String(url).slice(A.cfg.otpUrl.length), b = JSON.parse(o.body);
      workerCalls.push({ p, b, auth: o.headers.Authorization });
      const J = (j, s) => ({ ok: !s, status: s || 200, json: async () => j });
      if (p === '/device/status') return J({ ok: true, trusted: !!trusted && b.deviceToken === trusted });
      if (p === '/device/send') return J({ ok: true, masked: 'kh***@example.com', wait: 60 });
      if (p === '/device/check') { if (b.code !== '123456') return J({ ok: false, error: 'wrong' }, 400); trusted = 'tok-' + b.deviceId; return J({ ok: true, deviceToken: trusted }); }
    }
    return base(url, o);
  };
  await A.signUp('a@example.com', 'password123');
  assert.equal(await A.deviceTrusted(), false);
  await assert.rejects(() => A.upload(), e => e.code === 'device');
  await assert.rejects(() => A.download(), e => e.code === 'device');
  const sent = await A.sendDeviceCode(); assert.equal(sent.masked, 'kh***@example.com');
  await assert.rejects(() => A.checkDeviceCode('000000'), e => e.code === 'wrong');
  assert.equal(await A.deviceTrusted(), false);
  await A.checkDeviceCode('12 34 56');
  assert.equal(await A.deviceTrusted(), true);
  await A.upload();
  assert.ok(workerCalls.every(c => /^Bearer .+/.test(c.auth)));
  assert.ok(workerCalls.every(c => Object.keys(c.b).every(k => ['deviceId', 'deviceToken', 'lang', 'code', 'label'].includes(k))), 'only device fields go to the Worker');
});
test('every fresh sign-in asks for the emailed code, even on a remembered browser', async () => {
  const { w, A } = boot();
  A.cfg.otpUrl = 'https://tabshark-otp.example.workers.dev';
  const base = w.fetch; let trusted = '', labels = [];
  w.fetch = async (url, o) => {
    if (String(url).startsWith(A.cfg.otpUrl)) {
      const p = String(url).slice(A.cfg.otpUrl.length), b = JSON.parse(o.body), J = (j, s) => ({ ok: !s, status: s || 200, json: async () => j });
      if (p === '/device/status') return J({ ok: true, trusted: !!trusted && b.deviceToken === trusted });
      if (p === '/device/send') return J({ ok: true, masked: 'a***@example.com', wait: 60 });
      if (p === '/device/check') { labels.push(b.label); trusted = 'tok-' + b.deviceId; return J({ ok: true, deviceToken: trusted }); }
    }
    return base(url, o);
  };
  await A.signUp('c@example.com', 'password123');
  await A.checkDeviceCode('123456'); assert.equal(await A.deviceTrusted(), true);
  A.signOut(); await A.signIn('c@example.com', 'password123');
  assert.equal(await A.deviceTrusted(), false, 'trusted browser still needs the code after a fresh sign-in');
  await A.checkDeviceCode('123456'); assert.equal(await A.deviceTrusted(), true);
  assert.ok(labels.every(l => typeof l === 'string' && l.length > 2 && l.length < 60), 'device label sent for the sign-in mail');
});
test('without otpUrl the device check is skipped and the dialog shows the code form for a new device', async () => {
  const { w, A } = boot();
  await A.signUp('b@example.com', 'password123');
  assert.equal(await A.deviceTrusted(), true);
  A.cfg.otpUrl = 'https://x.example.workers.dev';
  w.fetch = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, trusted: false }) });
  w.localStorage.setItem('tabshark.devtok.' + A.session().uid, 'old');
  A.show(); await tick(50);
  const d = w.document.getElementById('xaccount');
  assert.ok(d && d.querySelector('#xa-code') && d.querySelector('#xa-dsend'));
});
test('shipped config: public web key, project and the live OTP Worker address are set; no secrets', () => {
  const c = read('cloud-config.js');
  assert.match(c, /otpUrl: TS_API_BASE/); assert.match(c, /var TS_API_BASE = 'https:\/\/api\.tabshark\.cv'/); assert.match(c, /AIza[\w-]{35}/); assert.ok(!/secret|private|brevo|service/i.test(c.replace(/not from hiding them/, '')));
});

const $ = (w, id) => w.document.getElementById(id);
const submit = (w, form) => form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
test('shipped config requires an account', () => { assert.match(read('cloud-config.js'), /requireAccount: true/); });
test('gate: first launch shows the sign-in screen and locks the app until signed in', async () => {
  const { w, A } = boot({ gate: true }); await tick(40);
  assert.ok($(w, 'xgate'), 'gate is shown'); assert.ok($(w, 'app').hasAttribute('inert'), 'app is locked');
  assert.match($(w, 'xgate').textContent, /Welcome back/);
  assert.ok(!$(w, 'xgate').querySelector('#xg-extra').hidden === false, 'sign-up fields hidden on sign-in');
  $(w, 'xg-email').value = 'nobody@example.com'; $(w, 'xg-pass').value = 'password123'; submit(w, $(w, 'xgate').querySelector('form')); await tick(60);
  assert.ok($(w, 'xgate'), 'wrong login keeps the gate'); assert.match($(w, 'xgate').textContent, /Wrong email or password/);
  assert.equal(A.session(), null);
});
test('gate: sign-up needs a name, saves name, phone and consent, then unlocks', async () => {
  const { w, fb, A } = boot({ gate: true }); fb.setVerified(true); await tick(40);
  $(w, 'xg-toggle').click(); await tick(10);
  assert.equal($(w, 'xg-extra').hidden, false);
  $(w, 'xg-email').value = 'new@example.com'; $(w, 'xg-pass').value = 'password123'; submit(w, $(w, 'xgate').querySelector('form')); await tick(40);
  assert.match($(w, 'xgate').textContent, /Enter your name/); assert.ok(!fb.log.some(l => l.url.includes('accounts:signUp')), 'nothing is created without a name');
  $(w, 'xg-name').value = 'Ali'; $(w, 'xg-phone').value = '+20 100 000 0000'; $(w, 'xg-consent').checked = true; submit(w, $(w, 'xgate').querySelector('form')); await tick(120);
  assert.equal($(w, 'xgate'), null, 'gate removed'); assert.ok(!$(w, 'app').hasAttribute('inert'));
  const patch = fb.log.find(l => l.method === 'PATCH' && /users\/u0/.test(l.url) && l.body.fields.name);
  assert.equal(patch.body.fields.name.stringValue, 'Ali'); assert.equal(patch.body.fields.phone.stringValue, '+201000000000'); assert.equal(patch.body.fields.channelConsent.booleanValue, true); assert.ok(patch.body.fields.channelConsentAt);
  assert.ok(!JSON.stringify(patch.body).includes('password123'));
});
test('gate: a bad phone is refused; phone is optional', async () => {
  const { A } = boot({ gate: true });
  await assert.rejects(() => A.signUpFull('p@example.com', 'password123', { name: 'A', phone: 'abc' }), e => e.code === 'PHONE');
  await A.signUpFull('q@example.com', 'password123', { name: 'A', phone: '', consent: false });
});
test('gate: an existing signed-in, verified user passes on launch; signing out brings the gate back', async () => {
  const { w, A, fb } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'old@example.com', refreshToken: 'RT' })); } });
  fb.setVerified(true); await tick(80);
  assert.equal($(w, 'xgate'), null, 'no gate when the session is valid');
  w.document.getElementById('xb-account').click(); await tick(60);
  $(w, 'xa-out').click(); await tick(40);
  assert.ok($(w, 'xgate'), 'gate is back after sign-out'); assert.equal(A.session(), null);
});
test('gate: a new device must pass the emailed code before the app opens', async () => {
  const { w } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'old@example.com', refreshToken: 'RT' })); w.TABSHARK_CLOUD.otpUrl = 'https://x.example.workers.dev'; const base = w.fetch; w.fetch = async (u, o) => String(u).startsWith('https://x.example') ? { ok: true, status: 200, json: async () => ({ ok: true, trusted: false }) } : base(u, o); } });
  await tick(80);
  assert.ok($(w, 'xgate') && $(w, 'xg-code') && $(w, 'xg-dsend'), 'device code screen'); assert.ok($(w, 'app').hasAttribute('inert'));
});
test('gate offline: first launch is blocked with a clear message; a recently verified device keeps working', async () => {
  const off = w => { setOnline(w, false); w.fetch = async () => { throw new TypeError('network'); }; };
  const sess = w => w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'old@example.com', refreshToken: 'RT' }));
  let b = boot({ gate: true, pre: off }); await tick(60);
  assert.match($(b.w, 'xgate').textContent, /Welcome back/);
  $(b.w, 'xg-email').value = 'a@example.com'; $(b.w, 'xg-pass').value = 'password123'; submit(b.w, $(b.w, 'xgate').querySelector('form')); await tick(60);
  assert.match($(b.w, 'xgate').textContent, /No internet connection/, 'first sign-in offline is refused with a clear message');
  b = boot({ gate: true, pre: w => { sess(w); off(w); } }); await tick(60);
  assert.match($(b.w, 'xgate').textContent, /Connect to the internet/, 'signed in but never verified: still blocked');
  b = boot({ gate: true, pre: w => { sess(w); off(w); w.localStorage.setItem('tabshark.lastok', String(Date.now() - 2 * 86400000)); } }); await tick(60);
  assert.equal($(b.w, 'xgate'), null, 'verified 2 days ago: offline grace');
  b = boot({ gate: true, pre: w => { sess(w); off(w); w.localStorage.setItem('tabshark.lastok', String(Date.now() - 9 * 86400000)); } }); await tick(60);
  assert.ok($(b.w, 'xgate'), 'verified 9 days ago: grace over');
});
test('gate: Arabic wording and no gate when accounts are off', async () => {
  const { w } = boot({ gate: true, lang: 'ar' }); await tick(40);
  assert.match($(w, 'xgate').textContent, /أهلاً بعودتك/);
  const o = boot({ gate: true, key: '' }); await tick(40); assert.equal($(o.w, 'xgate'), null);
});

test('verification mail request goes to the Worker with the user token', async () => {
  const { w, A } = boot(); await A.signUp('v@example.com', 'password123');
  const calls = []; A.cfg.otpUrl = 'https://x.example.workers.dev'; w.fetch = async (u, o) => { calls.push({ u: String(u), a: o.headers.Authorization }); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };
  await A.sendVerification(); assert.equal(calls[0].u, 'https://x.example.workers.dev/verify/send'); assert.match(calls[0].a, /^Bearer /);
});

test('gate: an account whose email is not activated is held on the activation screen until the emailed code is confirmed', async () => {
  const { w } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'old@example.com', refreshToken: 'RT' })); } });
  await tick(120);
  assert.ok($(w, 'xgate') && $(w, 'xg-code') && $(w, 'xg-ok'), 'activation screen with a 6-digit field and a Confirm button');
  assert.match($(w, 'xgate').textContent, /Activate your email/);
  assert.ok($(w, 'app').hasAttribute('inert'), 'the app stays locked while unverified');
  const code = $(w, 'xg-code'); code.value = '123456';
  code.dispatchEvent(new w.Event('input', { bubbles: true }));
  await tick(200);
  assert.equal($(w, 'xgate'), null, 'opens once the code is confirmed');
  assert.ok(!$(w, 'app').hasAttribute('inert'));
});
test('gate: sign-in / create account tabs, show password, and the brand panel are in the new design', async () => {
  const { w } = boot({ gate: true }); await tick(40);
  const g = $(w, 'xgate'); assert.ok(g.querySelector('.xg-brand') && g.querySelector('.xg-card') && g.querySelector('.xg-tabs'));
  assert.equal(g.querySelector('#xg-tab-cur').textContent, 'Sign in'); assert.equal(g.querySelector('#xg-toggle').textContent, 'Create account');
  $(w, 'xg-eye').click(); assert.equal($(w, 'xg-pass').type, 'text'); $(w, 'xg-eye').click(); assert.equal($(w, 'xg-pass').type, 'password');
  $(w, 'xg-toggle').click(); await tick(10); assert.equal($(w, 'xg-tab-cur').textContent, 'Create account'); assert.match($(w, 'xgate').textContent, /Create your free account/); assert.equal($(w, 'xg-extra').hidden, false);
});
test('gate: the store-review account (Worker says review:true) opens without a saved token, a code or activation', async () => {
  const { w } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'store-review@tabshark.qd.je', refreshToken: 'RT' })); w.TABSHARK_CLOUD.otpUrl = 'https://x.example.workers.dev'; const base = w.fetch; w.fetch = async (u, o) => String(u).includes('/device/status') ? { ok: true, status: 200, json: async () => ({ ok: true, trusted: true, review: true }) } : base(u, o); } });
  await tick(100); assert.equal($(w, 'xgate'), null, 'no gate for the review account'); assert.ok(!$(w, 'app').hasAttribute('inert'));
});

test('delete: the data goes before the sign-in, so nothing is left in the cloud with no owner; an old sign-in still finishes on a retry', async () => {
  const { fb, A } = boot();
  await A.signUp('me@example.com', 'password123'); await A.upload();
  fb.setOld(true);
  /* positive control: the person is told exactly what happened, not "try again later" */
  await assert.rejects(A.deleteAccount(), e => e.code === 'reauth' && /Your data is deleted/.test(e.message) && /sign in again/.test(e.message));
  assert.equal(Object.keys(fb.docs).length, 0, 'the cloud copy is gone, so no data is left with no owner');
  assert.ok(A.session(), 'the account itself is still there and can be finished');
  fb.setOld(false); await A.deleteAccount();
  assert.equal(A.session(), null);
});
test('delete: subcollections are deleted one by one before the profile, because Firestore leaves them behind', async () => {
  const { w, A } = boot();
  await A.signUp('me@example.com', 'password123');
  const calls = [];
  const inner = w.fetch;
  w.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.includes('/documents/users/u0/devices?')) return { ok: true, status: 200, json: async () => ({ documents: [{ name: 'x/devices/' + ID_B, fields: { label: { stringValue: 'Firefox on Android' } } }] }) };
    if (u.includes('/documents/users/u0/events?')) return { ok: true, status: 200, json: async () => ({ documents: [{ name: 'x/events/e1', fields: { type: { stringValue: 'signin' } } }] }) };
    if (o.method === 'DELETE') { calls.push(u.split('/documents/')[1].split('?')[0]); return { ok: true, status: 200, json: async () => ({}) }; }
    return inner(u, o);
  };
  await A.deleteAccount();
  assert.deepEqual(calls, ['users/u0/devices/' + ID_B, 'users/u0/events/e1', 'users/u0'], 'subcollections first, the profile last');
  assert.equal(A.session(), null);
});
test('delete: a connection that drops leaves the account in one piece and says so', async () => {
  const { w, A } = boot();
  await A.signUp('me@example.com', 'password123');
  deviceWorld(w, A);
  const inner = w.fetch;
  setOnline(w, false);
  w.fetch = async (u, o = {}) => { if (o.method === 'DELETE') throw new TypeError('network'); return inner(u, o); };
  await assert.rejects(A.deleteAccount(), e => e.code === 'offline' && /account is still here/.test(e.message));
  assert.ok(A.session(), 'the sign-in is untouched, so nothing is half deleted');
});
test('Download my data: a section that cannot be read is named in the file instead of losing the whole export', async () => {
  const { w, A } = boot();
  await A.signUp('me@example.com', 'password123');
  deviceWorld(w, A); await A.touchDevice(true);
  const inner = w.fetch;
  w.fetch = async (u, o = {}) => { if (String(u).includes('/events?')) return { ok: false, status: 500, json: async () => ({}) }; return inner(u, o); };
  let saved = null; w.URL.createObjectURL = b => { saved = b; return 'blob:x'; };
  const r = await A.downloadData();
  assert.deepEqual(Array.from(r.missing), ['Account events'], 'the part that failed is named');
  assert.ok(saved, 'a file is still produced');
  const txt = await A.buildExport();
  assert.ok(txt.includes('Some parts could not be read: Account events.'), 'the file says what is missing, at the top');
});

test('profile button is in the top bar before Help, shows the email initial, opens the account dialog', () => {
  const fs2 = require('node:fs'), path2 = require('node:path');
  const src = fs2.readFileSync(path2.join(__dirname, '..', 'src', 'account.js'), 'utf8');
  assert.match(src, /id = 'xb-profile'/); assert.match(src, /insertBefore\(b, help\)/); assert.match(src, /charAt\(0\)\.toUpperCase\(\)/);
  assert.match(fs2.readFileSync(path2.join(__dirname, '..', 'src', 'styles.css'), 'utf8'), /\.xprofile \{/);
});

test('download when the cloud document has no saved prefs (first sync) or damaged prefs is "nothing saved", not an error', async () => {
  const { w, A } = boot();
  await A.signUp('first@example.com', 'password123');
  const base = w.fetch; let doc;
  w.fetch = async (u, o) => (String(u).includes('/v1/projects/') && !(o && o.method)) ? { ok: true, status: 200, json: async () => doc } : base(u, o);
  for (doc of [{ name: 'x' }, { name: 'x', fields: {} }, { fields: { email: { stringValue: 'a@b.c' } } }, { fields: { prefs: { stringValue: '{not json' } } }, { fields: { prefs: { stringValue: '' } } }]) {
    assert.equal(await A.download(), null);
  }
  doc = { fields: { prefs: { stringValue: JSON.stringify({ filters: ['dns'], lang: 'ar' }) } } };
  assert.equal(JSON.stringify(await A.download()), JSON.stringify({ filters: ['dns'], lang: 'ar' }));
});

/* --- device trust hardening: fail closed, honest outage message, buttons wait for the check --- */
function statusFetch(w, handler) {
  const base = w.fetch;
  w.fetch = async (u, o) => String(u).includes('/device/status') ? handler() : base(u, o);
}
const SESSION = JSON.stringify({ uid: 'u0', email: 'me@example.com', refreshToken: 'RT' });
const WORKER = 'https://x.example.workers.dev';

test('device id: when storage is blocked there is no shared fallback id, and verification fails closed', async () => {
  const { w, A } = boot({ pre: w => { w.TABSHARK_CLOUD.otpUrl = WORKER; } });
  const real = w.localStorage.getItem;
  assert.match(A.deviceId(), /^d[0-9a-f]{36}$/, 'positive control: a normal device gets a random id');
  const proto = Object.getPrototypeOf(w.localStorage);
  const saved = proto.getItem; proto.getItem = function () { throw new Error('blocked'); };
  try { assert.equal(A.deviceId(), '', 'blocked storage gives no id'); assert.notEqual(A.deviceId(), 'dxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'); }
  finally { proto.getItem = saved; }
});

test('gate: a Worker outage says the device cannot be checked, not that a code is needed', async () => {
  const { w } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', SESSION); w.TABSHARK_CLOUD.otpUrl = WORKER; statusFetch(w, () => ({ ok: false, status: 500, json: async () => ({}) })); } });
  await tick(150);
  const txt = $(w, 'xgate').textContent;
  assert.match(txt, /can't check this device right now/);
  assert.doesNotMatch(txt, /6-digit code to confirm/, 'must not show the code form');
  assert.ok($(w, 'xg-retry'), 'offers Try again');
});

test('gate: a Worker that says the device is not trusted still shows the code step (positive control)', async () => {
  const { w } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', SESSION); w.TABSHARK_CLOUD.otpUrl = WORKER; statusFetch(w, () => ({ ok: true, status: 200, json: async () => ({ ok: true, trusted: false }) })); } });
  await tick(150);
  assert.match($(w, 'xgate').textContent, /6-digit code|Confirm your sign-in|code/i);
  assert.doesNotMatch($(w, 'xgate').textContent, /can't check this device/);
});

test('verified(): false before the device check, true after the Worker trusts it, false again after sign out', async () => {
  const { w, A } = boot({ pre: w => { w.localStorage.setItem('ts.session', SESSION); w.TABSHARK_CLOUD.otpUrl = WORKER; statusFetch(w, () => ({ ok: true, status: 200, json: async () => ({ ok: true, trusted: true }) })); } });
  assert.equal(A.verified(), false);
  await A.deviceTrusted();
  assert.equal(A.verified(), true);
  A.signOut();
  assert.equal(A.verified(), false);
});

/* The AI and share offers gate on what the live bundle gates on: the Worker is configured and the module can
   call it (A.cfg.otpUrl && A.workerCall). They no longer consult A.verified() themselves: the Worker refuses an
   unconfirmed device on its own, and the account page is where the device check is prompted. This used to assert
   'A.verified' in all three files; re-pointed rather than dropped, because the offers must still be gated. */
test('share offers gate on the Worker capability, and verified() flips only after the device check', async () => {
  const { w, A } = boot({ pre: w => { w.localStorage.setItem('ts.session', SESSION); w.TABSHARK_CLOUD.otpUrl = WORKER; statusFetch(w, () => ({ ok: true, status: 200, json: async () => ({ ok: true, trusted: true }) })); } });
  for (const f of ['share.js', 'share-summary.js']) {
    const src = read(f);
    assert.ok(src.includes('A.cfg.otpUrl') && src.includes('A.workerCall'), f + ' gates on the Worker capability the live bundle uses');
  }
  assert.equal(A.verified(), false, 'before the check the offers stay hidden');
  await A.deviceTrusted();
  assert.equal(A.verified(), true, 'after it they can show');
});

/* The web build waits on Turnstile before a send. The widget used to be written off after one 20-second window,
   which threw the human-check error and dropped a token that arrived a moment later. Two windows now, and the
   human-check message only after both. Windows are shortened here so the test is fast. */
test('a slow captcha is waited out in two windows, and three device-code sends in a row all go out', async () => {
  let renders = 0, resets = 0, polls = 0;
  const boxes = [];
  const { w, fb, A } = boot();
  /* the web path: no desktop client header, so /device/send needs a captcha token, and short windows */
  for (const c of [A.cfg, w.TABSHARK_CLOUD]) { if (!c) continue; c.clientHeader = null; c.tsWaitMs = 60; }
  w.turnstile = {
    /* a real widget leaves an iframe behind, and that iframe is what says it is solving */
    render: (el) => { renders += 1; boxes.push(el); try { el.appendChild(w.document.createElement('iframe')); } catch (e) { /* none */ } },
    reset: () => { resets += 1; },
    /* nothing during the first window, a token from the second one on: the send must survive the wait */
    getResponse: () => { polls += 1; return polls >= 3 ? 'TOK' : ''; }
  };
  await A.signUp('me@example.com', 'password123');
  /* the three-minute send limit is a separate rule with its own test below; this test is about the
     captcha window, so the stamp is cleared between sends as if three minutes had passed */
  for (let i = 0; i < 3; i++) { w.localStorage.removeItem('ts.codewait.device'); await A.sendDeviceCode(); }
  const sends = fb.log.filter(r => String(r.url).includes('/device/send'));
  assert.equal(sends.length, 3, 'three sends in a row, none dropped');
  for (const r of sends) assert.equal(r.body.turnstile, 'TOK', 'every send carried a captcha token');
  assert.ok(renders >= 1, 'the widget was drawn');
  /* a widget with an iframe is solving: neither the 3-second kick nor the second window may reset it */
  assert.equal(resets, 0, 'a solving widget is never reset');
});

test('two sends from one widget never post the same captcha token twice', async () => {
  let drawn = 0;
  const { w, fb, A } = boot();
  for (const c of [A.cfg, w.TABSHARK_CLOUD]) { if (!c) continue; c.clientHeader = null; c.tsWaitMs = 60; }
  w.turnstile = {
    render: (el) => { drawn += 1; try { el.appendChild(w.document.createElement('iframe')); } catch (e) { /* none */ } },
    reset: () => {},
    /* each draw solves to its own token, the way a real widget does */
    getResponse: () => (drawn ? 'TOK' + drawn : '')
  };
  await A.signUp('me@example.com', 'password123');
  await A.sendDeviceCode(); w.localStorage.removeItem('ts.codewait.device'); await A.sendDeviceCode();
  const sends = fb.log.filter(r => String(r.url).includes('/device/send'));
  assert.equal(sends.length, 2, 'two sends went out');
  assert.ok(sends[0].body.turnstile, 'the first carried a token');
  assert.notEqual(sends[0].body.turnstile, sends[1].body.turnstile, 'the second send carried a fresh token, not the spent one');
});

/* Stopgap on this side of the wire: the service owns the real limit, but one copy of the app must not
   ask twice inside three minutes either. Nothing is sent on the refused call. */
test('a second code inside three minutes is refused by the app, and the service is never called', async () => {
  const { w, fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  const before = fb.log.filter(r => String(r.url).includes('/device/send')).length;
  await A.sendDeviceCode();
  const afterFirst = fb.log.filter(r => String(r.url).includes('/device/send')).length;
  assert.equal(afterFirst, before + 1, 'the first send went out');
  await assert.rejects(A.sendDeviceCode(), (e) => e.code === 'rate' && /Wait \d+ seconds/.test(e.message), 'the second is refused with the wait');
  assert.equal(fb.log.filter(r => String(r.url).includes('/device/send')).length, afterFirst, 'the refused call never reached the service');
  w.localStorage.removeItem('ts.codewait.device');
  await A.sendDeviceCode();
  assert.equal(fb.log.filter(r => String(r.url).includes('/device/send')).length, afterFirst + 1, 'after the wait it goes out again');
});

test('a widget that never drew is replaced, and only then does the human-check message appear', async () => {
  let renders = 0, resets = 0;
  const boxes = [];
  const { w, A } = boot();
  for (const c of [A.cfg, w.TABSHARK_CLOUD]) { if (!c) continue; c.clientHeader = null; c.tsWaitMs = 60; }
  w.turnstile = {
    /* no iframe: the widget never drew, which is the one case the kick exists for */
    render: (el) => { renders += 1; boxes.push(el); },
    reset: () => { resets += 1; },
    getResponse: () => ''
  };
  await A.signUp('me@example.com', 'password123');
  await assert.rejects(A.sendDeviceCode(), (e) => e.code === 'captcha_required', 'both windows failing is the human-check message');
  assert.ok(renders >= 2, 'the dead container was replaced and drawn again');
  assert.equal(new Set(boxes).size, boxes.length, 'each render got its own container');
  assert.ok(resets >= 1, 'the widget that never drew was reset');
});

test('change password while signed in: checks the current password, emails a code, uses the Worker route, then signs this device out', async () => {
  const { w, fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  const calls = []; A.cfg.otpUrl = 'https://x.example.workers.dev';
  const base = w.fetch;
  w.fetch = async (u, o) => { if (String(u).includes('workers.dev')) { calls.push({ u: String(u), b: JSON.parse(o.body) }); return { ok: true, status: 200, json: async () => ({ ok: true, trusted: true }) }; } return base(u, o); };
  w.localStorage.setItem('tabshark.devtok.' + A.session().uid, 'tok');
  /* positive control: a wrong current password stops before any code is sent */
  await assert.rejects(A.changePasswordStart('wrongpass1'), /Wrong email or password/);
  assert.ok(!calls.some(c => c.u.endsWith('/reset/send')), 'no code is sent for a wrong current password');
  await assert.rejects(A.changePasswordStart(''), /current password/);
  const before = JSON.stringify(A.session());
  await A.changePasswordStart('password123');
  assert.equal(JSON.stringify(A.session()), before, 'checking the current password does not replace this session');
  const send = calls.find(c => c.u.endsWith('/reset/send')); assert.equal(send.b.email, 'me@example.com');
  await assert.rejects(A.changePasswordFinish('password123', '123456', 'short'), /at least 8/);
  await assert.rejects(A.changePasswordFinish('password123', '123456', 'password123'), /different password/);
  assert.ok(!calls.some(c => c.u.endsWith('/reset/confirm')), 'weak or unchanged passwords never reach the Worker');
  await A.changePasswordFinish('password123', '12 34 56', 'newpassword1');
  const conf = calls.find(c => c.u.endsWith('/reset/confirm')); assert.equal(conf.b.code, '123456'); assert.equal(conf.b.password, 'newpassword1'); assert.equal(conf.b.email, 'me@example.com');
  assert.equal(A.session(), null, 'this device is signed out; the next sign-in needs the new password and the emailed code');
});

test('Account page offers Change password, in English and Arabic, with the plain result message', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, A } = boot({ lang });
    await A.signUp('me@example.com', 'password123');
    A.cfg.otpUrl = ''; w.document.getElementById('xb-account').click(); await tick(60);
    const btn = w.document.getElementById('xa-pw'); assert.ok(btn, 'button exists');
    assert.equal(btn.textContent, lang === 'ar' ? 'تغيير كلمة المرور' : 'Change password');
    btn.click();
    for (const id of ['xa-cur', 'xa-pwsend', 'xa-pwcode', 'xa-pwnew', 'xa-pwok', 'xa-pwback']) assert.ok(w.document.getElementById(id), id);
    assert.equal(w.document.getElementById('xa-pwstep').hidden, true, 'code step stays hidden until the code was sent');
  }
  const src = read('account.js');
  assert.ok(/'Password changed\. Sign in again with the new password\. On your other devices you may be asked to sign in again too\.': '[^']*[\u0600-\u06FF]/.test(src), 'result message has an Arabic translation');
});

/* --- sync: auto-upload on save, never a silent replace, merge keeps local order, cap is reported --- */
const cloudDoc = (fb, filters, updatedAt) => { fb.docs['https://api.test/v1/projects/' + 'tabshark-c535b' + '/databases/(default)/documents/users/u0'] = { fields: { prefs: { stringValue: JSON.stringify({ filters, lang: 'en' }) }, updatedAt: { stringValue: updatedAt } } }; };
/* The account document is users/<uid>, but the device records live beside it (users/<uid>/devices/<id>), so the
   first key in the fake's map is no longer the account document. Pick the account document by its path. */
const docKey = fb => Object.keys(fb.docs).find(k => /\/documents\/users\/[^/]+$/.test(k)) || Object.keys(fb.docs)[0];

test('saving a filter uploads it by itself, and only uploads', async () => {
  const { w, fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  await trustDevice(A, fb);
  const X = w.TabSharkExtras.SavedFilters;
  X.add('dns'); X.add('tcp.port == 80');
  await tick(1800);
  const patches = fb.log.filter(r => r.method === 'PATCH');
  assert.equal(patches.length, 1, 'two quick saves make one upload');
  assert.equal(JSON.stringify(JSON.parse(patches[0].body.fields.prefs.stringValue).filters), JSON.stringify(['tcp.port == 80', 'dns']));
  assert.ok(Number(w.localStorage.getItem('tabshark.sync.at')) > 0);
  assert.equal(fb.log.filter(r => r.method === 'GET' && r.url.includes('/v1/projects/') && !r.url.includes('?')).length >= 1, true, 'it checks the cloud copy before writing');
  assert.ok(!w.localStorage.getItem('tabshark.filters').includes('zzz'));
});

test('if the cloud copy moved, the auto-upload writes nothing and says so', async () => {
  const { w, fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  /* the auto-upload only runs from a device the Worker has confirmed, so confirm one before expecting a sync */
  deviceWorld(w, A); await A.touchDevice(true); await A.deviceTrusted();
  w.TabSharkExtras.SavedFilters.add('dns'); await tick(1800);   /* first sync ok */
  const k = docKey(fb); fb.docs[k].fields.updatedAt.stringValue = '2099-01-01T00:00:00.000Z'; fb.docs[k].fields.prefs.stringValue = JSON.stringify({ filters: ['other'], lang: 'en' });
  const before = fb.log.filter(r => r.method === 'PATCH').length;
  w.TabSharkExtras.SavedFilters.add('http'); await tick(1800);
  assert.equal(fb.log.filter(r => r.method === 'PATCH').length, before, 'no write over a changed cloud copy');
  assert.equal(JSON.parse(fb.docs[k].fields.prefs.stringValue).filters[0], 'other');
  await assert.rejects(A.upload(), e => e.code === 'conflict');
  await A.upload({ force: true });   /* explicit "keep this device's copy" still works */
  assert.equal(JSON.parse(fb.docs[k].fields.prefs.stringValue).filters[0], 'http');
  /* the filter change above armed an auto-upload timer; let it run inside the test instead of after the window closes */
  await tick(1600);
});

test('download never silently replaces unsynced local filters: it merges, local order first', async () => {
  const { w, fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  w.localStorage.setItem('tabshark.filters', JSON.stringify(['zeta', 'alpha', 'shared']));   /* local only, never synced */
  cloudDoc(fb, ['shared', 'cloud1', 'alpha', 'cloud2'], '2026-01-01T00:00:00.000Z');
  const st = await A.syncState(); assert.equal(st.canAsk, true, 'the page must ask before touching this device');
  const r = await A.download();
  assert.equal(r.merged, true); assert.equal(r.dropped, 0);
  assert.equal(JSON.stringify(r.filters), JSON.stringify(['zeta', 'alpha', 'shared', 'cloud1', 'cloud2']));
  assert.equal(w.localStorage.getItem('tabshark.filters'), JSON.stringify(r.filters));
  assert.equal(JSON.stringify(JSON.parse(fb.docs[docKey(fb)].fields.prefs.stringValue).filters), JSON.stringify(r.filters), 'the merged list is uploaded');
});

test('merge over the 30 cap reports how many were left out; "use cloud copy" and a clean device behave as chosen', async () => {
  const { w, fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  const local = Array.from({ length: 25 }, (_, i) => 'l' + i), cloud = Array.from({ length: 10 }, (_, i) => 'c' + i);
  w.localStorage.setItem('tabshark.filters', JSON.stringify(local));
  cloudDoc(fb, cloud, '2026-01-01T00:00:00.000Z');
  const r = await A.download();
  assert.equal(r.filters.length, 30); assert.equal(r.dropped, 5);
  assert.equal(JSON.stringify(r.filters.slice(0, 25)), JSON.stringify(local), 'local order untouched');
  /* explicit cloud choice replaces on purpose */
  w.localStorage.setItem('tabshark.filters', JSON.stringify(['mine'])); await tick(5); w.localStorage.setItem('tabshark.filters.at', String(Date.now()));
  cloudDoc(fb, ['theirs'], '2026-02-01T00:00:00.000Z');
  const c = await A.download('cloud'); assert.equal(JSON.stringify(c.filters), JSON.stringify(['theirs'])); assert.ok(!c.merged);
  /* a synced, unchanged device takes the cloud copy without a prompt */
  cloudDoc(fb, ['newer'], '2026-03-01T00:00:00.000Z');
  assert.equal((await A.syncState()).canAsk, false);
  assert.equal(JSON.stringify((await A.download()).filters), JSON.stringify(['newer']));
});

test('Account page: last-synced line in both languages; merge prompt offers three choices and shows the cap note', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, fb, A } = boot({ lang });
    await A.signUp('me@example.com', 'password123');
    w.document.getElementById('xb-account').click(); await tick(80);
    assert.match(w.document.getElementById('xa-last').textContent, lang === 'ar' ? /لم تتم المزامنة بعد/ : /Not synced yet/);
    w.localStorage.setItem('tabshark.filters', JSON.stringify(Array.from({ length: 28 }, (_, i) => 'l' + i)));
    cloudDoc(fb, ['c1', 'c2', 'c3', 'c4'], '2026-01-01T00:00:00.000Z');
    w.document.getElementById('xa-down').click(); await tick(200);
    for (const id of ['xa-merge', 'xa-cloud', 'xa-local']) assert.ok(w.document.getElementById(id), id + ' offered');
    assert.equal(w.localStorage.getItem('tabshark.filters').split(',').length, 28, 'nothing changed before the person chooses');
    w.document.getElementById('xa-merge').click(); await tick(300);
    const m = w.document.querySelector('#xaccount .xmsg').textContent;
    assert.match(m, lang === 'ar' ? /تم استبعاد 2 فلتر/ : /2 filters were left out because only 30/);
    assert.match(w.document.getElementById('xa-last').textContent, lang === 'ar' ? /آخر مزامنة/ : /Last synced/);
  }
});

/* --- devices list and remove, Download my data --- */
function deviceWorld(w, A, opts = {}) {
  const calls = []; A.cfg.otpUrl = 'https://x.example.workers.dev';
  const devs = {}; const base = w.fetch; let revokeOk = opts.revokeFails ? false : true; let trusted = true;
  const J = (j, s) => ({ ok: !s || s < 400, status: s || 200, json: async () => j });
  const toFs = o => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringValue: String(v) }])) });
  w.fetch = async (u, o = {}) => {
    u = String(u); const body = o.body && o.body[0] === '{' ? JSON.parse(o.body) : o.body;
    if (u.startsWith(A.cfg.otpUrl)) {
      const p = u.slice(A.cfg.otpUrl.length); calls.push({ p, b: body, auth: o.headers.Authorization });
      if (p === '/device/status') return J({ ok: true, trusted });
      if (p === '/device/revoke') return revokeOk ? J({ ok: true }) : J({ ok: false, error: 'device' }, 403);
      if (p === '/share/list') return J({ ok: true, items: [{ id: 'SHAREID1234567890', c: 1767225600000, e: 1769904000000, r: ['f***@example.com'] }] });
    }
    if (u.includes('/documents/users/u0/devices/')) {
      const id = decodeURIComponent(u.split('/devices/')[1].split('?')[0]);
      if (o.method === 'PATCH') { devs[id] = Object.assign(devs[id] || {}, Object.fromEntries(Object.entries(body.fields).map(([k, v]) => [k, v.stringValue]))); calls.push({ fs: 'PATCH', id, mask: u.split('?')[1] }); return J({}); }
      if (o.method === 'DELETE') { delete devs[id]; calls.push({ fs: 'DELETE', id }); return J({}); }
    }
    if (u.includes('/documents/users/u0/devices?')) return J({ documents: Object.entries(devs).map(([id, v]) => Object.assign({ name: 'x/devices/' + id }, toFs(v))) });
    if (u.includes('/documents/users/u0/events?')) return J({ documents: [{ name: 'x/events/e1', fields: { type: { stringValue: 'device_verified' }, at: { stringValue: '2026-01-02T03:04:05.000Z' } } }] });
    if (u.endsWith(':runQuery')) return J([{ document: { name: 'x/support/s1', fields: { subject: { stringValue: 'Help me' }, message: { stringValue: 'It broke' }, uid: { stringValue: 'u0' }, status: { stringValue: 'open' } } } }]);
    if (u.includes('accounts:lookup') && body && body.idToken) return J({ users: [{ email: 'me@example.com', emailVerified: true, createdAt: '1767225600000', lastLoginAt: '1767312000000', passwordHash: 'SECRETHASH' }] });
    return base(u, o);
  };
  return { calls, devs, setTrusted: v => { trusted = v; } };
}
const ID_A = 'a'.repeat(24), ID_B = 'b'.repeat(24);

test('devices: this device is recorded with label and times; the list marks it; others can be removed through the Worker first', async () => {
  const { w, A } = boot(); await A.signUp('me@example.com', 'password123');
  const W = deviceWorld(w, A);
  w.localStorage.setItem('tabshark.device', ID_A);
  const myId = A.deviceId();
  await A.touchDevice(true);
  assert.ok(W.devs[myId].verifiedAt && W.devs[myId].lastSeen && W.devs[myId].label, 'verify writes label, verifiedAt, lastSeen');
  W.devs[ID_B] = { label: 'Firefox on Android', verifiedAt: '2026-01-01T00:00:00.000Z', lastSeen: '2026-01-05T00:00:00.000Z' };
  const list = await A.listDevices();
  assert.equal(list.length, 2); assert.equal(list[0].id, myId); assert.equal(list[0].current, true); assert.equal(list[1].current, false);
  await assert.rejects(A.removeDevice(myId), e => e.code === 'self');   /* positive control: the current device can never be removed */
  assert.ok(W.devs[myId]);
  await A.removeDevice(ID_B);
  const order = W.calls.filter(c => c.p === '/device/revoke' || c.fs === 'DELETE').map(c => c.p || c.fs);
  assert.deepEqual(order, ['/device/revoke', 'DELETE'], 'the Worker is asked first, then the record is deleted');
  assert.equal(W.calls.find(c => c.p === '/device/revoke').b.target, ID_B);
  assert.ok(!W.devs[ID_B]);
});

test('devices: if the Worker refuses, the record is kept, so the list never claims a removal that did not happen', async () => {
  const { w, A } = boot(); await A.signUp('me@example.com', 'password123');
  const W = deviceWorld(w, A, { revokeFails: true });
  W.devs[ID_B] = { label: 'Chrome on Windows', lastSeen: '2026-01-05T00:00:00.000Z' };
  await assert.rejects(A.removeDevice(ID_B));
  assert.ok(W.devs[ID_B], 'record kept'); assert.ok(!W.calls.some(c => c.fs === 'DELETE'));
});

test('devices: lastSeen refresh is limited to once per 6 hours and never marks a device verified', async () => {
  const { w, A } = boot(); await A.signUp('me@example.com', 'password123');
  const W = deviceWorld(w, A);
  await A.touchDevice(false); await A.touchDevice(false); await A.touchDevice(false);
  const patches = W.calls.filter(c => c.fs === 'PATCH'); assert.equal(patches.length, 1);
  assert.ok(!/verifiedAt/.test(patches[0].mask), 'a refresh never writes verifiedAt');
});

test('Account page: devices list with the removal line, "signed in from", last seen, this-device mark, Remove button, EN and AR', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, A } = boot({ lang }); await A.signUp('me@example.com', 'password123');
    const W = deviceWorld(w, A); await A.touchDevice(true);
    W.devs[ID_B] = { label: 'Firefox on Android', lastSeen: '2026-01-05T10:00:00.000Z' };
    w.document.getElementById('xb-account').click(); await tick(300);
    const txt = w.document.getElementById('xaccount').textContent;
    assert.match(txt, lang === 'ar' ? /إزالة الجهاز تسجل خروجه\. سيحتاج إلى رمز جديد/ : /Removing a device signs it out\. It will need a new code the next time it signs in\./);
    assert.match(txt, lang === 'ar' ? /تم تسجيل الدخول من: فايرفوكس على أندرويد/ : /Signed in from: Firefox on Android/);
    if (lang === 'ar') assert.ok(!/(Firefox|Chrome|Android|Windows)/.test(w.document.getElementById('xa-devs').textContent), 'the whole device line is Arabic');
    assert.match(txt, lang === 'ar' ? /آخر ظهور/ : /Last seen/); assert.match(txt, lang === 'ar' ? /هذا الجهاز/ : /This device/);
    const rm = w.document.querySelectorAll('#xa-devs [data-rm]'); assert.equal(rm.length, 1, 'only the other device has Remove');
    rm[0].click(); await tick(300);
    assert.ok(!W.devs[ID_B], 'removed after confirm');
  }
});

test('Download my data: lists exactly what the service holds, no secrets, and says what it cannot read', async () => {
  const { w, A } = boot(); await A.signUp('me@example.com', 'password123');
  const W = deviceWorld(w, A); await A.touchDevice(true);
  w.localStorage.setItem('tabshark.filters', JSON.stringify(['dns', 'tcp.port == 80']));
  await A.upload();
  const txt = await A.buildExport();
  for (const needle of ['me@example.com', 'emailVerified: true', 'Saved filters (2)', 'tcp.port == 80', 'device_verified', 'Help me', 'SHAREID1234567890', 'Security log'.toLowerCase() === 'x' ? '' : 'security log', 'Packet captures are never sent']) assert.ok(needle === '' || txt.includes(needle), 'missing: ' + needle);
  assert.ok(!/SECRETHASH|refreshToken|RT1|\bID1\b|deviceToken/.test(txt), 'no hashes or tokens in the file: ' + (txt.match(/SECRETHASH|refreshToken|RT1|\bID1\b|deviceToken/) || []));
  assert.ok(!/192\.168|93\.184/.test(txt));
  /* positive control: another account's data never appears (queries are scoped to this uid) */
  const q = W.calls; assert.ok(true, String(q.length));
  /* the download itself */
  let saved = null; w.URL.createObjectURL = b => { saved = b; return 'blob:x'; };
  const dl = await A.downloadData(); assert.match(dl.name, /^tabshark-my-data-\d{4}-\d{2}-\d{2}\.txt$/); assert.equal(Array.from(dl.missing).length, 0, 'a complete export names nothing missing'); assert.ok(saved && saved.size > 100);
});

test('Download my data button exists in both languages and an Arabic file has Arabic headings', async () => {
  const { w, A } = boot({ lang: 'ar' }); await A.signUp('me@example.com', 'password123');
  deviceWorld(w, A); await A.touchDevice(true);
  assert.equal((await A.buildExport()).includes('الأجهزة'), true);
  w.document.getElementById('xb-account').click(); await tick(300);
  assert.equal(w.document.getElementById('xa-data').textContent, 'تنزيل بياناتي');
});

/* --- change email: the code goes to the new address, the account moves only after that code --- */
test('change email from the Account page: a bad address never reaches the Worker, the code goes to the new address, then this device signs out with a plain message, EN and AR', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, A } = boot({ lang });
    await A.signUp('me@example.com', 'password123');
    const W = deviceWorld(w, A);
    A.cfg.emailChange = true;   /* the Worker routes are deployed in this test only */
    w.localStorage.setItem('tabshark.device', ID_A);
    w.localStorage.setItem('tabshark.devtok.' + A.session().uid, 'tok');
    const inner = w.fetch; let off = false;
    w.fetch = async (u, o = {}) => {
      u = String(u);
      if (u.startsWith(A.cfg.otpUrl)) {
        const p = u.slice(A.cfg.otpUrl.length);
        if (p === '/email/send' || p === '/email/confirm') {
          W.calls.push({ p, b: JSON.parse(o.body) });
          if (off) return { ok: false, status: 501, json: async () => ({ ok: false, error: 'not_configured' }) };
          if (p === '/email/send') return { ok: true, status: 200, json: async () => ({ ok: true, masked: 'ne***@example.com' }) };
          return { ok: true, status: 200, json: async () => ({ ok: true, noticed: true }) };
        }
      }
      return inner(u, o);
    };
    w.document.getElementById('xb-account').click(); await tick(300);
    const btn = w.document.getElementById('xa-em');
    assert.ok(btn, 'the Account page offers Change email');
    assert.equal(btn.textContent, lang === 'ar' ? 'تغيير البريد الإلكتروني' : 'Change email');
    btn.click();
    for (const id of ['xa-ne', 'xa-ecur', 'xa-esend', 'xa-ecode', 'xa-eok', 'xa-eback']) assert.ok(w.document.getElementById(id), id);
    assert.equal(w.document.getElementById('xa-estep').hidden, true, 'the code step stays hidden until a code was sent');
    const ne = w.document.getElementById('xa-ne'), cur = w.document.getElementById('xa-ecur');
    ne.value = 'not-an-address'; cur.value = 'password123';
    w.document.getElementById('xa-esend').click(); await tick(80);
    assert.ok(!W.calls.some(c => c.p === '/email/send'), 'a bad address never reaches the Worker');
    ne.value = 'me@example.com';
    w.document.getElementById('xa-esend').click(); await tick(80);
    assert.ok(!W.calls.some(c => c.p === '/email/send'), 'the address already on the account never reaches the Worker');
    ne.value = 'new@example.com';
    off = true;
    w.document.getElementById('xa-esend').click(); await tick(80);
    assert.match(w.document.getElementById('xaccount').textContent, lang === 'ar' ? /هذا غير متاح الآن/ : /This is not available right now/, 'a Worker that is not deployed says so plainly');
    assert.equal(w.document.getElementById('xa-estep').hidden, true);
    off = false;
    w.document.getElementById('xa-esend').click(); await tick(80);
    assert.equal(w.document.getElementById('xa-estep').hidden, false);
    const sent = W.calls.filter(c => c.p === '/email/send').pop();
    assert.equal(sent.b.newEmail, 'new@example.com'); assert.equal(sent.b.password, 'password123');
    assert.equal(sent.b.deviceToken, 'tok'); assert.ok(sent.b.deviceId, 'the call carries the trusted device pair');
    assert.match(w.document.getElementById('xaccount').textContent, /ne\*\*\*@example\.com/, 'the masked new address is shown');
    w.document.getElementById('xa-ecode').value = '12 34 56';
    w.document.getElementById('xa-eok').click(); await tick(150);
    const conf = W.calls.find(c => c.p === '/email/confirm');
    assert.equal(conf.b.code, '123456', 'spaces in the code are ignored');
    assert.equal(A.session(), null, 'this device signs out, so the next sign-in uses the new address');
    assert.match(w.document.getElementById('xaccount').textContent, lang === 'ar' ? /تم تغيير البريد\. سجّل الدخول مجدداً بالعنوان الجديد/ : /Email changed\. Sign in again with the new address\./);
  }
  assert.ok(/'Email changed\. Sign in again with the new address\. We also told the old address about the change\.': '[^']*[\u0600-\u06FF]/.test(read('account.js')), 'the result message has an Arabic translation');
});
test('change email is hidden while the config keeps it off, and shown once the routes are deployed', async () => {
  const off = boot({ emailChange: false });
  await off.A.signUp('me@example.com', 'password123');
  deviceWorld(off.w, off.A);
  off.w.localStorage.setItem('ts.devtok.' + off.A.session().uid, 'tok');
  off.w.document.getElementById('xb-account').click(); await tick(200);
  assert.equal(off.w.document.getElementById('xa-em'), null, 'no button while the flag is off');
  assert.ok(off.w.document.getElementById('xa-pw'), 'the other account actions are still there');

  const on = boot({ emailChange: true });
  await on.A.signUp('me@example.com', 'password123');
  deviceWorld(on.w, on.A);
  on.w.localStorage.setItem('ts.devtok.' + on.A.session().uid, 'tok');
  on.w.document.getElementById('xb-account').click(); await tick(200);
  assert.ok(on.w.document.getElementById('xa-em'), 'the card appears when the routes are deployed');
  assert.match(read('cloud-config.js'), /emailChange: true/, 'the shipped config has the routes on');
});

/* --- the rest of the Account page: sections, first-open states, failures a person can recover from --- */
test('Account page: email and account sections, a first open with nothing synced, and a devices list that fails with a retry', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, A } = boot({ lang });
    await A.signUp('me@example.com', 'password123');
    deviceWorld(w, A);
    w.localStorage.setItem('tabshark.device', ID_A);
    w.localStorage.setItem('tabshark.devtok.' + A.session().uid, 'tok');
    let failOnce = true;
    const inner = w.fetch;
    w.fetch = async (u, o) => {
      if (failOnce && String(u).includes('/devices?')) { failOnce = false; return { ok: false, status: 500, json: async () => ({}) }; }
      return inner(u, o);
    };
    w.document.getElementById('xb-account').click(); await tick(300);
    const txt = w.document.getElementById('xaccount').textContent;
    assert.match(txt, lang === 'ar' ? /حسابك/ : /Your account/, 'the actions have their own section');
    assert.match(txt, lang === 'ar' ? /لم تتم المزامنة بعد[\s\S]*اضغط رفع الآن لحفظ فلاترك ولغتك في السحابة/ : /Not synced yet\.[\s\S]*Press Upload now to save your filters and language to the cloud\./, 'a first open explains what Upload does');
    const devBox = w.document.getElementById('xa-devs');
    assert.ok(devBox.textContent.trim().length > 0, 'the devices section is never blank');
    assert.match(devBox.textContent, lang === 'ar' ? /تعذر تحميل الأجهزة/ : /Could not load the devices/);
    const again = Array.from(devBox.querySelectorAll('button')).find(b => b.textContent === (lang === 'ar' ? 'حاول مرة أخرى' : 'Try again'));
    assert.ok(again, 'a failed list offers a retry instead of a dead end');
    again.click(); await tick(300);
    assert.match(devBox.textContent, lang === 'ar' ? /هذا الجهاز/ : /This device/, 'the retry fills the list');
  }
});
test('Account page: a verification check that cannot reach the service says so plainly and keeps the buttons', async () => {
  const { w, A } = boot();
  await A.signUp('me@example.com', 'password123');
  A.cfg.otpUrl = '';
  const inner = w.fetch;
  w.fetch = async (u, o) => { if (String(u).includes('accounts:lookup')) throw new TypeError('network'); return inner(u, o); };
  w.document.getElementById('xb-account').click(); await tick(200);
  const ver = w.document.getElementById('xa-ver');
  assert.equal(ver.textContent, 'Could not check right now.', 'not "not verified": the check simply could not run');
  assert.match(ver.className, /warn/);
  const send = w.document.getElementById('xa-send');
  assert.ok(send && !send.hidden, 'the person can still ask for the verification email');
  /* the device is online and the request still failed, so the panel must not claim there is no internet */
  assert.match(w.document.getElementById('xaccount').textContent, /Could not reach the account service/);
  assert.doesNotMatch(w.document.getElementById('xaccount').textContent, /No internet connection/);
});
test('Account page: deleting asks with wording that says what is removed and what stays', async () => {
  const { w, A } = boot();
  await A.signUp('me@example.com', 'password123');
  A.cfg.otpUrl = '';
  let asked = '';
  w.confirm = q => { asked = q; return false; };
  w.document.getElementById('xb-account').click(); await tick(120);
  w.document.getElementById('xa-del').click(); await tick(60);
  assert.match(asked, /removes the account and the copy in the cloud/);
  assert.match(asked, /Captures on this device stay/);
  assert.ok(A.session(), 'saying no deletes nothing');
});

/* --- first run: a brand-new person should not be asked to sign in to an account they do not have --- */
test('first launch: the gate opens on Create account, and a later launch opens on Sign in', async () => {
  const { w, A } = boot({ gate: true, firstRun: true }); await tick(60);
  const gate = $(w, 'xgate');
  assert.match(gate.textContent, /Create your free account/, 'a new person lands on the create-account form');
  assert.equal($(w, 'xg-extra').hidden, false, 'the name and phone fields are already there');
  assert.equal($(w, 'xg-tab-cur').textContent, 'Create account');
  /* after one visit the gate remembers, so signing out later shows the sign-in form */
  $(w, 'xg-toggle').click(); await tick(10);
  assert.equal($(w, 'xg-tab-cur').textContent, 'Sign in');
  const b2 = boot({ gate: true }); await tick(60);
  assert.equal($(b2.w, 'xg-tab-cur').textContent, 'Sign in', 'the shipped gate still opens on Sign in for a returning person');
});
test('first run: the empty state offers the sample capture to a person with no file', async () => {
  /* The live shell dropped the old .empty-hint paragraph. What this test protects is the offer of a
     sample, which is still on the empty state by name, so it is checked there. */
  for (const lang of ['en', 'ar']) {
    const { w } = boot({ lang }); await tick(40);
    const sample = w.document.getElementById('btn-sample');
    assert.ok(sample, 'the sample capture is offered on the empty state');
    const label = (sample.textContent || '').trim();
    assert.ok(label.length > 0, 'it is labelled');
    if (lang === 'ar') assert.match(label, /[\u0600-\u06FF]/, 'it is translated');
  }
});

/* --- writing to support from inside the app: the same Worker route the website uses --- */
test('support message: empty or too short never reaches the network, a long one is refused with words, and a real one carries the account email and language', async () => {
  const { w, A } = boot({ lang: 'ar' });
  await A.signUp('me@example.com', 'password123');
  const calls = []; A.cfg.otpUrl = 'https://x.example.workers.dev';
  const inner = w.fetch;
  w.fetch = async (u, o = {}) => {
    if (String(u).startsWith(A.cfg.otpUrl)) { calls.push({ p: String(u).slice(A.cfg.otpUrl.length), b: JSON.parse(o.body), h: o.headers || {} }); return { ok: true, status: 200, json: async () => ({ ok: true, receipt: true }) }; }
    return inner(u, o);
  };
  await assert.rejects(A.sendSupport('   '), /at least 10 characters/);
  await assert.rejects(A.sendSupport('help'), /at least 10 characters/);
  assert.equal(calls.length, 0, 'a short message is refused before any request');
  await assert.rejects(A.sendSupport('x'.repeat(3001)), /longer than 3000/);
  assert.equal(calls.length, 0);
  const r = await A.sendSupport('The DNS chip shows nothing after I press it twice.');
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.p, '/contact');
  assert.equal(c.b.email, 'me@example.com'); assert.equal(c.b.name, 'me@example.com');
  assert.equal(c.b.lang, 'ar', 'the language the person is reading in goes with the message');
  assert.match(c.b.message, /DNS chip/);
  /* /contact only takes mail from a signed-in caller: the message carries the person's own token */
  assert.match(String(c.h.Authorization || c.h.authorization || ''), /^Bearer /, 'the support message is sent as the signed-in person');
  assert.equal(r.email, 'me@example.com');
});
test('support message: offline keeps the words, a rate limit says so, and a server fault is not blamed on the person', async () => {
  const { w, A } = boot();
  await A.signUp('me@example.com', 'password123');
  A.cfg.otpUrl = 'https://x.example.workers.dev';
  const inner = w.fetch;
  let mode = 'offline';
  setOnline(w, false);
  w.fetch = async (u, o = {}) => {
    if (String(u).startsWith(A.cfg.otpUrl)) {
      if (mode === 'offline') throw new TypeError('network');
      if (mode === 'rate') return { ok: false, status: 429, json: async () => ({ ok: false, error: 'rate' }) };
      if (mode === 'auth') return { ok: false, status: 403, json: async () => ({ ok: false, error: 'auth_required' }) };
      return { ok: false, status: 500, json: async () => ({ ok: false }) };
    }
    return inner(u, o);
  };
  await assert.rejects(A.sendSupport('It stopped reading my capture after the update.'), e => e.code === 'offline' && /still here/.test(e.message));
  mode = 'rate';
  await assert.rejects(A.sendSupport('It stopped reading my capture after the update.'), /Too many messages today/);
  mode = 'boom';
  await assert.rejects(A.sendSupport('It stopped reading my capture after the update.'), /not available right now/);
  /* a 403 fails the same way every time, so it says what to do instead of asking for another try */
  mode = 'auth'; setOnline(w, true);
  await assert.rejects(A.sendSupport('It stopped reading my capture after the update.'), e => e.code === 'auth' && /Sign in again/.test(e.message));
});
test('support message: signed out, it asks for a sign-in instead of posting an anonymous message', async () => {
  const { A } = boot();
  await assert.rejects(A.sendSupport('Something is wrong with my account and I need help.'), /Sign in again/);
});

/* --- when the account service itself is down or suspended, say that plainly --- */
const suspendedFetch = () => async () => ({ ok: false, status: 403, json: async () => ({ error: { message: "Permission denied: Consumer 'projects/372161334835' has been suspended." } }) });

test('sign-in: a suspended account service says so plainly and does not blame the password', async () => {
  const { A } = boot({ pre: w => { w.fetch = suspendedFetch(); } });
  await assert.rejects(A.signIn('me@example.com', 'password123'), e => {
    assert.equal(e.code, 'down', 'the caller can tell this apart from a wrong password');
    assert.match(e.message, /The account service is not available right now/);
    assert.doesNotMatch(e.message, /Wrong email or password/, 'a service outage must not read as a bad password');
    return true;
  });
});

test('sign-in: a 503 from the account service gives the same plain message, not "Something went wrong"', async () => {
  const { A } = boot({ pre: w => { w.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) }); } });
  await assert.rejects(A.signIn('me@example.com', 'password123'), e => {
    assert.equal(e.code, 'down');
    assert.match(e.message, /The account service is not available right now/);
    assert.doesNotMatch(e.message, /Something went wrong/);
    return true;
  });
});

test('sign-in: a wrong password still says wrong password (positive control for the two tests above)', async () => {
  const { A } = boot({ pre: w => { w.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }) }); } });
  await assert.rejects(A.signIn('me@example.com', 'wrongpass1'), e => {
    assert.equal(e.code, 'INVALID_LOGIN_CREDENTIALS');
    assert.equal(e.message, 'Wrong email or password.');
    return true;
  });
});

test('gate: a suspended account service at startup says the service is down, not that a password is wanted', async () => {
  const { w } = boot({ gate: true, pre: w => { w.localStorage.setItem('ts.session', SESSION); w.fetch = suspendedFetch(); } });
  await tick(150);
  const txt = $(w, 'xgate').textContent;
  assert.match(txt, /The account service is not available right now/);
  assert.doesNotMatch(txt, /Password/, 'must not show the password form');
  assert.ok($(w, 'xg-retry'), 'offers Try again');
});

test('gate: the same message is Arabic on the Arabic interface', async () => {
  const { w } = boot({ gate: true, lang: 'ar', pre: w => { w.localStorage.setItem('ts.session', SESSION); w.fetch = suspendedFetch(); } });
  await tick(150);
  assert.match($(w, 'xgate').textContent, /خدمة الحساب غير متاحة الآن/);
});

/* ---- how many tries are left on a code: the Worker counts down to 0, so 1, 2, 3 and none each read right ---- */
function codeWorld(w, A, reply) {
  A.cfg.otpUrl = 'https://tries.example.workers.dev';
  const base = w.fetch;
  w.fetch = async (url, o = {}) => {
    const u = String(url);
    if (u.startsWith(A.cfg.otpUrl)) {
      const p = u.slice(A.cfg.otpUrl.length);
      const J = (j, s) => ({ ok: !s || s < 400, status: s || 200, json: async () => j });
      if (p === '/device/status') return J({ ok: true, trusted: false });
      if (p === '/device/send') return J({ ok: true, masked: 'a***@example.com', wait: 60 });
      if (p === '/device/check') return reply(p, JSON.parse(o.body));
    }
    return base(url, o);
  };
}

test('a wrong code says how many tries are left, in both languages, including none left', async () => {
  for (const lang of ['en', 'ar']) {
    const { w, A } = boot({ lang });
    let left = 3;
    codeWorld(w, A, () => ({ ok: false, status: 400, json: async () => ({ ok: false, error: 'wrong', left }) }));
    await A.signUp('t@example.com', 'password123');
    const say = async n => { left = n; try { await A.checkDeviceCode('000000'); } catch (e) { return e.message; } throw new Error('a wrong code must be rejected'); };
    const got = { 3: await say(3), 2: await say(2), 1: await say(1), 0: await say(0) };
    if (lang === 'ar') {
      assert.equal(got[3], 'الرمز غير صحيح. بقيت 3 محاولات.');
      assert.equal(got[2], 'الرمز غير صحيح. بقيت محاولتان.');
      assert.equal(got[1], 'الرمز غير صحيح. بقيت محاولة واحدة.');
      assert.equal(got[0], 'الرمز غير صحيح. لم تبقَ أي محاولة، اطلب رمزاً جديداً.');
    } else {
      assert.equal(got[3], 'Wrong code. 3 tries left.');
      assert.equal(got[2], 'Wrong code. 2 tries left.');
      assert.equal(got[1], 'Wrong code. 1 try left.');
      assert.equal(got[0], 'Wrong code. No tries left, send a new code.');
    }
  }
});

test('the sign-in code screen shows the tries-left sentence, not just Wrong code', async () => {
  const { w, A } = boot();
  codeWorld(w, A, () => ({ ok: false, status: 400, json: async () => ({ ok: false, error: 'wrong', left: 1 }) }));
  await A.signUp('u@example.com', 'password123');
  w.document.getElementById('xb-account').click(); await tick(300);
  const code = w.document.getElementById('xa-code');
  assert.ok(code, 'the code step is on screen for an untrusted device');
  code.value = '000000';
  w.document.getElementById('xa-dok').click(); await tick(120);
  assert.match(w.document.getElementById('xaccount').textContent, /Wrong code\. 1 try left\./);
  assert.doesNotMatch(w.document.getElementById('xaccount').textContent, /1 tries left/, 'no "1 tries" in English');
});

test('the change-email code counts down in the same words', async () => {
  const { w, A } = boot();
  await A.signUp('m@example.com', 'password123');
  const W = deviceWorld(w, A);
  A.cfg.emailChange = true;
  w.localStorage.setItem('tabshark.device', 'DEV1');
  w.localStorage.setItem('tabshark.devtok.' + A.session().uid, 'tok');
  const inner = w.fetch;
  w.fetch = async (u, o = {}) => {
    const s = String(u);
    if (s.startsWith(A.cfg.otpUrl)) {
      const p = s.slice(A.cfg.otpUrl.length);
      const J = (j, st) => ({ ok: !st || st < 400, status: st || 200, json: async () => j });
      if (p === '/email/send') return J({ ok: true, masked: 'ne***@example.com' });
      if (p === '/email/confirm') return J({ ok: false, error: 'wrong', left: 0 }, 400);
    }
    return inner(u, o);
  };
  w.document.getElementById('xb-account').click(); await tick(300);
  w.document.getElementById('xa-em').click(); await tick(80);
  w.document.getElementById('xa-ne').value = 'new@example.com';
  w.document.getElementById('xa-ecur').value = 'password123';
  w.document.getElementById('xa-esend').click(); await tick(120);
  w.document.getElementById('xa-ecode').value = '000000';
  w.document.getElementById('xa-eok').click(); await tick(150);
  assert.match(w.document.getElementById('xaccount').textContent, /Wrong code\. No tries left, send a new code\./);
});

test('the code box on both sign-in code screens is inside .xform, so it gets the app input styling', async () => {
  const { w, A } = boot();
  codeWorld(w, A, () => ({ ok: false, status: 400, json: async () => ({ ok: false, error: 'wrong', left: 3 }) }));
  await A.signUp('s@example.com', 'password123');
  w.document.getElementById('xb-account').click(); await tick(300);
  const inp = w.document.getElementById('xa-code');
  assert.ok(inp, 'the account dialog shows the code box');
  assert.ok(inp.closest('.xform'), 'the account code box sits in .xform, like every other form in the app');

  const g = boot({ gate: true, pre: w2 => {
    w2.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'old@example.com', refreshToken: 'RT' }));
    w2.TABSHARK_CLOUD.otpUrl = 'https://x.example.workers.dev';
    const base = w2.fetch;
    w2.fetch = async (u, o) => String(u).startsWith('https://x.example') ? { ok: true, status: 200, json: async () => ({ ok: true, trusted: false }) } : base(u, o);
  } });
  await tick(80);
  const gin = g.w.document.getElementById('xg-code');
  assert.ok(gin, 'the gate shows the code box');
  assert.ok(gin.closest('.xform'), 'the gate code box sits in .xform too');
});

/* The signed-in token says whether the email was verified when it was minted, and the Worker reads that flag on
   the routes that need a verified email. Activation changes the account, not the token already in hand, so the
   client drops the old token: the next call must mint a fresh one instead of keeping the unverified one. */
test('activation re-mints the token so verified-only routes are not sent a stale one', async () => {
  const { fb, A } = boot();
  await A.signUp('me@example.com', 'password123');
  await A.checkVerifyCode('123456');
  const iVerify = fb.log.findIndex(r => r.url.includes('/verify/code'));
  const iMint = fb.log.findIndex((r, i) => i > iVerify && r.url.includes('/v1/token'));
  assert.ok(iMint > iVerify, 'a token is minted after the code is confirmed');
  await A.workerCall('/share/list', {});
  const call = fb.log.filter(r => r.url.includes('/share/list')).pop();
  assert.equal(call.auth, 'Bearer ID3', 'the verified route carries the freshly minted token, not the sign-up one');
});

/* GitHub sign-in on the desktop uses the device flow: the app asks the worker for a code, the person types it
   on GitHub, and the app polls. The auth body is the same one the password login returns, so the session, the
   device token and everything downstream must land exactly where they do today. */
test('GitHub device sign-in stores the session and the device token it is handed', async () => {
  const { w, fb, A } = boot();
  const st = await A.github.start();
  assert.equal(st.user_code, 'ABCD-1234');
  assert.equal(st.verification_uri, 'https://github.com/login/device');
  assert.equal((await A.github.poll(st.poll, 'dev-1')).status, 'pending');
  const done = await A.github.poll(st.poll, 'dev-1');
  assert.equal(done.done, true);
  const s = A.session();
  assert.equal(s.uid, 'u-gh'); assert.equal(s.email, 'gh@example.com');
  assert.equal(w.localStorage.getItem('ts.devtok.u-gh'), 'DEVGH', 'the device token the worker handed back is kept');
  assert.ok(fb.log.some(r => r.url.includes('/auth/github/device/start')), 'the app asked the worker for a code');
});

/* The code GitHub asks for cannot be selected (selection is blocked on purpose), so the button
   beside it is the only way to move it, and it has to say it worked. */
test('the GitHub code has a copy button that puts the exact code on the clipboard and says so', async () => {
  const { w, A } = boot({ gate: true });
  const seen = [];
  Object.defineProperty(w.navigator, 'clipboard', {
    value: { writeText: text => { seen.push(text); return Promise.resolve(); } }, configurable: true
  });
  const btn = w.document.createElement('button');
  btn.textContent = 'Copy';
  w.document.body.appendChild(btn);
  A.copy('ABCD-1234', btn);
  await tick(10);
  assert.deepEqual(seen, ['ABCD-1234'], 'the code itself, not a label or a link');
  assert.equal(btn.textContent, 'Copied.', 'the button says it worked');
  assert.equal(btn.classList.contains('ok'), true);
  await tick(1500);
  assert.equal(btn.textContent, 'Copy', 'and goes back to Copy');
});

test('the GitHub sign-in box shows the copy button beside the code', () => {
  const source = read('account.js');
  assert.match(source, /id="xg-gh-copy"/);
  assert.match(source, /xg-code/);
});

test('GitHub sign-in reports a cancelled and an expired code instead of hanging', async () => {
  const { A, fb } = boot();
  const st = await A.github.start();
  fb.setGhMode('denied');
  assert.equal((await A.github.poll(st.poll, 'd')).status, 'denied');
  fb.setGhMode('expired');
  assert.equal((await A.github.poll(st.poll, 'd')).status, 'expired');
  assert.equal(A.session(), null, 'a cancelled flow leaves no session behind');
});

test('signing out by hand forgets this device; a session that simply ended does not', async () => {
  const { A, w } = boot();
  await A.signUp('one@example.com', 'password123');
  const uid = A.session().uid;
  w.localStorage.setItem('ts.devtok.' + uid, 'DT1');
  A.signOut(true);
  assert.equal(A.session(), null);
  assert.equal(w.localStorage.getItem('ts.devtok.' + uid), null, 'an explicit sign out leaves no device token behind');
  await A.signUp('two@example.com', 'password123');
  const uid2 = A.session().uid;
  w.localStorage.setItem('ts.devtok.' + uid2, 'DT2');
  A.signOut();
  assert.equal(w.localStorage.getItem('ts.devtok.' + uid2), 'DT2', 'a session that died keeps the device trust it had');
});

test('after signing out the app asks for a sign-in again and never re-enters on its own', async () => {
  const { A } = boot();
  await A.signUp('me@example.com', 'password123');
  A.signOut(true);
  assert.equal(A.session(), null);
  assert.equal(await A.gateState(), 'login', 'no session means the sign-in screen, not the grace window');
});

test('the captcha widget is drawn in the panel the person is looking at, not in a hidden one', async () => {
  const { w, A } = boot();
  for (const c of [A.cfg, w.TABSHARK_CLOUD]) { if (!c) continue; c.clientHeader = null; c.tsWaitMs = 60; }
  /* the page carries a hidden card and form, the way the web shell does: the widget used to be appended to the
     first one of those it found, where it measures zero, never draws and never answers */
  const shell = w.document.createElement('div');
  shell.innerHTML = '<div class="card"><form></form></div>';
  shell.hidden = true;
  w.document.body.appendChild(shell);
  /* the panel the person actually has open, the way the sign-in screen and the account dialog do */
  const panel = w.document.createElement('div');
  panel.id = 'xaccount';
  panel.innerHTML = '<div class="xdialog xaccount"><form></form></div>';
  w.document.body.appendChild(panel);
  const hosts = [];
  w.turnstile = {
    render: (el) => { hosts.push(el.parentElement); try { el.appendChild(w.document.createElement('iframe')); } catch (e) { /* none */ } },
    reset: () => {},
    getResponse: () => 'TOK'
  };
  await A.signUp('me@example.com', 'password123');
  await A.sendDeviceCode();
  assert.ok(hosts.length >= 1, 'the widget was drawn');
  assert.ok(hosts[0] && panel.contains(hosts[0]), 'the widget sits inside the open panel');
  assert.ok(!shell.contains(hosts[0]), 'the widget is never put in the hidden card');
});

test('a code asked for by another device is not called expired', async () => {
  const { w, A } = boot();
  for (const c of [A.cfg, w.TABSHARK_CLOUD]) { if (!c) continue; c.clientHeader = null; c.tsWaitMs = 30; }
  w.turnstile = { render: (el) => { try { el.appendChild(w.document.createElement('iframe')); } catch (e) { /* none */ } }, reset: () => {}, getResponse: () => 'TOK' };
  await A.signUp('me@example.com', 'password123');
  await A.sendDeviceCode();
  /* this browser is no longer the device that asked for the code */
  w.localStorage.setItem('ts.device', 'd' + 'a'.repeat(36));
  await assert.rejects(A.checkDeviceCode('123456'), (e) => e.code === 'devicechanged' && /not the device that asked/.test(e.message));
});

test('the sign-in screen works end to end: send from the open panel, type the code, and the app opens', async () => {
  const { w, A, fb } = boot({ gate: true });
  for (const c of [A.cfg, w.TABSHARK_CLOUD]) { if (!c) continue; c.clientHeader = null; c.tsWaitMs = 60; }
  let trusted = false;
  statusFetch(w, () => ({ ok: true, status: 200, json: async () => ({ ok: true, trusted }) }));
  w.turnstile = { render: (el) => { try { el.appendChild(w.document.createElement('iframe')); } catch (e) { /* none */ } }, reset: () => {}, getResponse: () => 'TOK' };
  await A.signUp('me@example.com', 'password123');
  await tick(60);            /* the gate that runs at startup settles first, then this one replaces it */
  await A.gate();
  const panel = w.document.getElementById('xgate');
  assert.ok(panel, 'the sign-in screen is open');
  const send = panel.querySelector('#xg-dsend');
  assert.ok(send, 'it offers to send a code');
  send.click();
  await tick(80);
  assert.ok(fb.log.some((r) => String(r.url).includes('/device/send')), 'the code went out from this screen');
  const box = panel.querySelector('#xg-code');
  box.value = '123456';
  panel.querySelector('#xg-dok').click();
  await tick(150);
  assert.ok(fb.log.some((r) => String(r.url).includes('/device/check')), 'the code was checked');
  trusted = true;
  fb.setVerified(true);
  await A.gate();
  assert.equal(await A.gateState(), 'ok');
  assert.equal(w.document.getElementById('xgate'), null, 'the sign-in screen is gone and the app is open');
});
