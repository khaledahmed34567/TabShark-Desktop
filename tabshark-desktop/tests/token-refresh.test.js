'use strict';
/* A token the service rejects is refreshed once and the call is retried.
   The account service's tokens last exactly one hour and an older one answers 401 auth; before this
   the person saw "sign in again" on a screen that could have kept working. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = ms => new Promise(r => setTimeout(r, ms));

function boot() {
  const calls = [];
  let tokenCalls = 0, statusCalls = 0;
  const json = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const fetch = async (url, opts = {}) => {
    calls.push({ url, auth: (opts.headers || {}).Authorization || '' });
    if (url.includes('/v1/token')) {
      tokenCalls++;
      return json(200, { id_token: 'FRESH', refresh_token: 'RT2', user_id: 'u0', expires_in: '3600' });
    }
    if (url.includes('/device/status')) {
      statusCalls++;
      const auth = (opts.headers || {}).Authorization || '';
      if (auth === 'Bearer STALE') return json(401, { ok: false, error: 'auth' });
      return json(200, { ok: true, trusted: true });
    }
    if (url.includes('/v1/accounts:lookup')) return json(200, { users: [{ emailVerified: true }] });
    if (url.includes('/v1/projects/')) return json(200, { fields: {} });
    return json(200, { ok: true });
  };
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function () {};
      w.localStorage.setItem('tabshark.lang', 'en');
      w.localStorage.setItem('ts.session', JSON.stringify({ uid: 'u0', email: 'me@example.com', refreshToken: 'RT1' }));
      w.localStorage.setItem('ts.device', 'd0123456789abcdef0123456789abcdef');
      w.localStorage.setItem('ts.devtok.u0', 'DEVTOK');
      w.fetch = fetch;
    } });
  const w = dom.window;
  w.eval(read('app.js')); w.eval(read('extras.js')); w.eval(read('cloud-config.js'));
  w.TABSHARK_CLOUD.otpUrl = 'https://api.test';
  w.TABSHARK_CLOUD.requireAccount = true;
  /* A token the module believes is still valid but the service rejects: that is the 401 path. The expiry has to be
     set too, or the module refreshes before the first call and never exercises the retry. */
  w.eval(read('account.js').replace("var idToken = '', idExp = 0;", "var idToken = 'STALE', idExp = Date.now() + 3600000;"));
  w.eval(read('i18n.js'));
  return { w, calls, counts: () => ({ tokenCalls, statusCalls }) };
}

test('a 401 from the account service is refreshed once and the call is retried with the new token', async () => {
  const { w, calls, counts } = boot();
  const A = w.TabSharkAccount;
  await tick(50);
  /* any authenticated call reaches the wrapper; the device check is the one that runs on load */
  const r = await A.deviceTrustedForTest ? A.deviceTrustedForTest() : null;
  if (r === null) {
    /* the module does not expose it: drive the same path through the account panel instead */
    const btn = w.document.getElementById('xb-account');
    if (btn) btn.click();
    await tick(300);
  }
  const statuses = calls.filter(c => c.url.includes('/device/status'));
  assert.ok(statuses.length >= 1, 'the device check reached the service');
  assert.equal(statuses[0].auth, 'Bearer STALE', 'the first call carried the old token');
  assert.ok(statuses.length >= 2, 'the call was retried after the refresh');
  assert.equal(statuses[1].auth, 'Bearer FRESH', 'the retry carried the refreshed token');
  assert.equal(counts().tokenCalls, 1, 'the refresh happened exactly once');
  w.close();
});
