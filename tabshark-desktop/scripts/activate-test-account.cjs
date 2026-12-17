'use strict';
/* Confirms the activation code for the overnight test account and then exercises the
   authenticated endpoints the app's screens read. Prints statuses only. */
const fs = require('node:fs');
const API = 'https://api.tabshark.cv';
const KEY = 'AIzaSyA7BnDl8Vo_S4Mduvlf0o7H_yfzsDAY3Z8';
const CODE = process.argv[2];
const SESS = '/tmp/ts.session.json';
const DEV = '/tmp/ts.device.json';
const H = (t) => ({ 'content-type': 'application/json', 'X-TS-Client': 'desktop', authorization: 'Bearer ' + t });

(async () => {
  const s = JSON.parse(fs.readFileSync(SESS, 'utf8'));
  const d = JSON.parse(fs.readFileSync(DEV, 'utf8'));
  const out = {};

  let r = await fetch(API + '/verify/code', { method: 'POST', headers: H(s.idToken), body: JSON.stringify({ code: CODE, deviceId: d.deviceId }) });
  out.verifyCode = { status: r.status, body: await r.json().catch(() => ({})) };
  if (out.verifyCode.body && out.verifyCode.body.deviceToken) {
    d.deviceToken = out.verifyCode.body.deviceToken;
    fs.writeFileSync(DEV, JSON.stringify(d), { mode: 0o600 });
  }

  r = await fetch(API + '/v1/accounts:lookup?key=' + encodeURIComponent(KEY), { method: 'POST', headers: H(s.idToken), body: JSON.stringify({ idToken: s.idToken }) });
  out.lookup = { status: r.status, body: await r.json().catch(() => ({})) };

  for (const [name, path] of [['communityList', '/community/list'], ['sharesMine', '/shares/mine'], ['reportsMine', '/reports/mine']]) {
    r = await fetch(API + path, { method: 'GET', headers: H(s.idToken) });
    const b = await r.text();
    out[name] = { status: r.status, body: b.slice(0, 200) };
  }
  console.log(JSON.stringify(out, null, 1));
})();
