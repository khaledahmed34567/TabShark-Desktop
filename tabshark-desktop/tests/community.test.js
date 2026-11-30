'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) { w.ResizeObserver = class { observe() {} disconnect() {} }; w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.localStorage.setItem('tabshark.lang', lang || 'en'); w.localStorage.setItem('tabshark.session', JSON.stringify({ refreshToken: 'r', uid: 'u', email: 'a@example.com' })); } });
  const w = dom.window;
  w.eval('window.TABSHARK_CLOUD = { apiKey: "k", projectId: "p", otpUrl: "https://w.test", requireAccount: false };');
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'account.js', 'community.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  return w;
}
const ME = { me: { handle: 'amy_1', name: 'Amy', findable: true, notify: true }, following: [{ handle: 'bob_k', name: 'Bob <img src=x onerror=alert(1)>' }], followers: [{ handle: 'cat_c', name: 'Cat' }], blocked: [] };

test('community: registered in Session and notes, view lists handles only and escapes markup', () => {
  const w = boot('en'); const C = w.TabSharkCommunity; assert.ok(C);
  const tool = w.TabSharkToolbox.tools.find(x => x.id === 'community'); assert.equal(tool.g, 's'); assert.match(tool.out({}), /data-community-open/);
  const html = C.view(ME); assert.match(html, /@bob_k/); assert.match(html, /@cat_c/); assert.ok(!/<img/.test(html)); assert.ok(!/@example\.com/.test(html));
  assert.match(html, /data-cm="block"/); assert.match(html, /data-cm="unfollow"/); assert.match(html, /data-cm="remove"/);
  assert.match(C.joinView(), /xcm-handle/); assert.match(C.joinView(), /xcm-find"\s*type="checkbox"> /); assert.ok(!/xcm-find[^>]*checked/.test(C.joinView()), 'findable is off by default');
});
test('community: Arabic texts exist for the whole dialog', () => {
  const w = boot('ar'); const html = w.TabSharkCommunity.view(ME);
  assert.match(html, /أتابعهم/); assert.match(html, /المتابعون/); assert.match(html, /حظر/); assert.match(w.TabSharkCommunity.joinView(), /انضم/);
});
test('community: share picker toggles people (max 3) and exposes handles, never emails', async () => {
  const w = boot('en'); const C = w.TabSharkCommunity;
  w.TabSharkAccount.workerCall = async () => ({ ok: true, me: ME.me, following: [{ handle: 'a_a', name: 'A' }, { handle: 'b_b', name: 'B' }, { handle: 'c_c', name: 'C' }], followers: [{ handle: 'd_d', name: 'D' }], blocked: [] });
  const el = w.document.createElement('div'); el.innerHTML = '<div><input data-rn="0"></div>'; w.document.body.appendChild(el);
  await C.mountPicker(el, el.firstChild);
  const bs = el.querySelectorAll('[data-cmpick]'); assert.equal(bs.length, 4);
  bs.forEach(b => b.click()); assert.equal(C.selected(el).length, 3);
  bs[0].click(); assert.equal(C.selected(el).length, 2); assert.equal(JSON.stringify(C.selected(el).map(x => x.handle)), JSON.stringify(['b_b', 'c_c']));
  assert.ok(!/@[^"]*\.[a-z]/.test(el.querySelector('.xcm-pick').textContent.replace(/@[a-z_]+/g, '')));
});
test('community: both share dialogs send the chosen handles and accept zero typed emails', () => {
  for (const f of ['share.js', 'share-summary.js']) { const s = read(f); assert.match(s, /handles: hs\.map/); assert.match(s, /\(!rc\.length && !hs\.length\)/); assert.match(s, /TabSharkCommunity\.selected\(el\)/); }
  assert.match(read('share.js'), /mountPicker\(el, row\)/);
});
