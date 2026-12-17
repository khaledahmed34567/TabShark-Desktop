'use strict';
/* Signs in on the live backend through the desktop path and asks for the activation code.
   Uses the password file written by signup-test-account.cjs; never prints it. */
const fs = require('node:fs');
const crypto = require('node:crypto');

const API = 'https://api.tabshark.cv';
const KEY = 'AIzaSyA7BnDl8Vo_S4Mduvlf0o7H_yfzsDAY3Z8';
const EMAIL = process.argv[2];
const PW_FILE = '/tmp/ts.pw';
const SESS = '/tmp/ts.session.json';
const DEV = '/tmp/ts.device.json';
const H = { 'content-type': 'application/json', 'X-TS-Client': 'desktop' };

function device() {
  try { return JSON.parse(fs.readFileSync(DEV, 'utf8')); } catch (e) { /* new */ }
  const d = { deviceId: 'd' + crypto.randomBytes(18).toString('hex') };
  fs.writeFileSync(DEV, JSON.stringify(d), { mode: 0o600 });
  return d;
}

(async () => {
  const password = fs.readFileSync(PW_FILE, 'utf8');
  const { deviceId } = device();
  const out = {};
  let r = await fetch(API + '/v1/accounts:signInWithPassword?key=' + encodeURIComponent(KEY), { method: 'POST', headers: H, body: JSON.stringify({ email: EMAIL, password, returnSecureToken: true }) });
  const signin = await r.json().catch(() => ({}));
  out.signIn = { status: r.status, ok: !!signin.idToken, error: (signin.error && signin.error.message) || '' };
  if (!signin.idToken) { console.log(JSON.stringify(out)); return; }
  fs.writeFileSync(SESS, JSON.stringify({ uid: signin.localId, email: signin.email, idToken: signin.idToken, refreshToken: signin.refreshToken }), { mode: 0o600 });
  const auth = { 'content-type': 'application/json', 'X-TS-Client': 'desktop', authorization: 'Bearer ' + signin.idToken };

  r = await fetch(API + '/verify/send', { method: 'POST', headers: auth, body: JSON.stringify({ deviceId }) });
  const vs = await r.json().catch(() => ({}));
  out.verifySend = { status: r.status, body: vs };
  console.log(JSON.stringify(out));
})();
