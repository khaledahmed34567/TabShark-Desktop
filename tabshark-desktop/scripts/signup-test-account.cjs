'use strict';
/* Creates the overnight test account on the live backend through the desktop path (X-TS-Client, no captcha).
   The password is generated here, written to a file, and never printed. */
const fs = require('node:fs');
const crypto = require('node:crypto');

const API = 'https://api.tabshark.cv';
const KEY = 'AIzaSyA7BnDl8Vo_S4Mduvlf0o7H_yfzsDAY3Z8';
const EMAIL = process.argv[2];
const PW_FILE = '/tmp/ts.pw';

function makePassword() {
  const abc = 'abcdefghijkmnopqrstuvwxyz', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', num = '23456789', sym = '!@#$%^&*-_=+?';
  const pick = (s) => s[crypto.randomInt(s.length)];
  let p = pick(abc) + pick(ABC) + pick(num) + pick(sym);
  const all = abc + ABC + num + sym;
  while (p.length < 24) p += pick(all);
  return p.split('').sort(() => crypto.randomInt(3) - 1).join('');
}

(async () => {
  if (!EMAIL) { console.error('usage: node signup-test-account.cjs <email>'); process.exit(2); }
  const password = makePassword();
  fs.writeFileSync(PW_FILE, password, { mode: 0o600 });
  const res = await fetch(API + '/v1/accounts:signUp?key=' + encodeURIComponent(KEY), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-TS-Client': 'desktop' },
    body: JSON.stringify({ email: EMAIL, password, returnSecureToken: true })
  });
  const text = await res.text();
  let data = {}; try { data = JSON.parse(text); } catch (e) { /* keep raw */ }
  console.log(JSON.stringify({
    status: res.status,
    ok: !!data.localId || !!data.idToken,
    uid: data.localId || '',
    email: data.email || EMAIL,
    error: data && data.error ? (data.error.message || data.error) : '',
    passwordSavedTo: PW_FILE
  }));
})();
