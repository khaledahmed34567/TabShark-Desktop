const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const { JSDOM } = require('jsdom');
test('explicit sign-in always needs the code, even with a trusted token and blocked sessionStorage', async () => {
  const dom = new JSDOM('<!doctype html><body><div id="app"></div></body>', { url: 'https://t.test/app/', runScripts: 'outside-only' });
  const w = dom.window; const calls = []; const R = (s, b) => ({ ok: s < 400, status: s, json: async () => JSON.parse(b), text: async () => b });
  w.TABSHARK_CLOUD = { apiKey: 'k', projectId: 'p', otpUrl: 'https://w.test', requireAccount: true };
  w.fetch = async (u, o) => { u = String(u); calls.push(u);
    if (u.includes('signInWithPassword')) return R(200, JSON.stringify({ idToken: 'i', refreshToken: 'r', localId: 'U1', email: 'a@b.co', expiresIn: '3600' }));
    if (u.endsWith('/device/status')) return R(200, JSON.stringify({ ok: true, trusted: !!JSON.parse(o.body).deviceToken }));
    return R(404, "{}"); };
  Object.defineProperty(w, 'sessionStorage', { get() { throw new Error('blocked'); } });
  w.eval(fs.readFileSync(path.join(__dirname, '..', 'src', 'account.js'), 'utf8'));
  const A = w.TabSharkAccount; w.localStorage.setItem('tabshark.devtok.U1', 'trusted-token');
  await A.signIn('a@b.co', 'password1');
  assert.equal(w.localStorage.getItem('tabshark.devtok.U1'), null);
  const st = await A.gateState();
  assert.equal(st, 'device');
  w.close();
});
