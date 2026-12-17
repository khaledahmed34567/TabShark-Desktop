'use strict';
/* Sweeps the live backend endpoints the app's account/report/community screens read,
   using the overnight test account. Prints status + a short body per endpoint. */
const fs = require('node:fs');
const API = 'https://api.tabshark.cv';
const SESS = '/tmp/ts.session.json';
const DEV = '/tmp/ts.device.json';

(async () => {
  const s = JSON.parse(fs.readFileSync(SESS, 'utf8'));
  const d = JSON.parse(fs.readFileSync(DEV, 'utf8'));
  const H = { 'content-type': 'application/json', 'X-TS-Client': 'desktop', authorization: 'Bearer ' + s.idToken };
  const calls = [
    ['community/me', '/community/me', {}],
    ['community/people', '/community/people', { q: 'a' }],
    ['community/d/list', '/community/d/list', {}],
    ['share/list', '/share/list', {}],
    ['notify/list', '/notify/list', {}],
    ['tg/status', '/tg/status', {}],
    ['device/status', '/device/status', { deviceId: d.deviceId, deviceToken: d.deviceToken || '' }],
    ['community/code', '/community/code', {}]
  ];
  const out = [];
  for (const [name, path, body] of calls) {
    const t0 = Date.now();
    let status = 0, txt = '';
    try {
      const r = await fetch(API + path, { method: 'POST', headers: H, body: JSON.stringify(body) });
      status = r.status; txt = await r.text();
    } catch (e) { txt = 'FETCH_ERROR ' + e.message; }
    let summary = txt.slice(0, 200);
    try { const j = JSON.parse(txt); summary = JSON.stringify(j).slice(0, 200); } catch (e) { /* raw */ }
    out.push({ name, status, ms: Date.now() - t0, keys: summary });
  }
  console.log(JSON.stringify(out, null, 1));
})();
