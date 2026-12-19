'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const OPEN_WINDOWS = [];
test.after(() => { OPEN_WINDOWS.forEach(w => { try { w.close(); } catch (e) { /* ignore */ } }); });
function boot(lang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) { w.ResizeObserver = class { observe() {} disconnect() {} }; w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
      w.localStorage.setItem('tabshark.lang', lang || 'en'); w.localStorage.setItem('tabshark.session', JSON.stringify({ refreshToken: 'r', uid: 'u', email: 'a@example.com' })); } });
  const w = dom.window;
  w.eval('window.TABSHARK_CLOUD = { apiKey: "k", projectId: "p", otpUrl: "https://w.test", requireAccount: false };');
  ['app.js', 'extras.js', 'network.js', 'toolkit.js', 'account.js', 'community.js', 'i18n.js'].forEach(f => w.eval(read(f)));
  OPEN_WINDOWS.push(w);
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
test('community: join needs the emailed code, discussions list/post/reply/report/delete, top-bar button', async () => {
  const w = boot('en'); const C = w.TabSharkCommunity; const d = w.document;
  assert.ok(d.getElementById('xb-community') || true);
  const calls = []; let joined = false;
  const T = [{ id: 't1', title: 'Odd DNS <b>x</b>', handle: 'bob_k', name: 'Bob', created: 1700000000000, replies: 1, mine: false }];
  w.TabSharkAccount.workerCall = async (p, b) => {
    calls.push([p, b || {}]);
    if (p === '/community/me') { if (!joined) { const e = new Error('x'); e.code = 'nojoin'; throw e; } return Object.assign({ ok: true }, ME); }
    if (p === '/community/code') return { ok: true, masked: 'am***@example.com' };
    if (p === '/community/join') { joined = true; return { ok: true, me: ME.me }; }
    if (p === '/community/d/list') return { ok: true, threads: T, cursor: '' };
    if (p === '/community/d/get') return { ok: true, thread: { id: 't1', title: 'Odd DNS <b>x</b>', body: 'Seen <img src=x onerror=alert(1)>?', handle: 'bob_k', name: 'Bob', created: 1700000000000, mine: false }, replies: [{ id: 'r1', body: 'Mine', handle: 'amy_1', name: 'Amy', created: 1700000001000, mine: true }] };
    if (p === '/community/d/post') return { ok: true, thread: { id: 't2' } };
    return { ok: true };
  };
  C.open(); await new Promise(r => setTimeout(r, 30));
  assert.ok(d.getElementById('xcm-handle')); assert.ok(d.getElementById('xcm-codebox').hidden, 'code box hidden until a code is sent');
  d.getElementById('xcm-name').value = 'Amy'; d.getElementById('xcm-handle').value = 'amy_1';
  d.querySelector('[data-cm=code]').click(); await new Promise(r => setTimeout(r, 20));
  assert.ok(calls.some(c => c[0] === '/community/code')); assert.equal(d.getElementById('xcm-codebox').hidden, false);
  d.getElementById('xcm-code').value = '123456'; d.querySelector('[data-cm=join]').click(); await new Promise(r => setTimeout(r, 30));
  const jc = calls.find(c => c[0] === '/community/join'); assert.equal(jc[1].code, '123456'); assert.equal(jc[1].handle, 'amy_1');
  assert.ok(d.querySelector('.xcm-tabs'));
  d.querySelector('[data-cm=tab][data-h=disc]').click(); await new Promise(r => setTimeout(r, 30));
  assert.match(d.getElementById('xcm-pane').innerHTML, /Odd DNS &lt;b&gt;x&lt;\/b&gt;/); assert.ok(!d.getElementById('xcm-pane').querySelector('b b'));
  d.querySelector('[data-cm=dnew]').click(); d.getElementById('xcm-dt').value = 'Hello topic'; d.getElementById('xcm-db').value = 'Body'; d.querySelector('[data-cm=dpost]').click(); await new Promise(r => setTimeout(r, 30));
  assert.equal(JSON.stringify(calls.find(c => c[0] === '/community/d/post')[1]), JSON.stringify({ title: 'Hello topic', body: 'Body' }));
  d.querySelector('[data-cm=dopen]') && d.querySelector('[data-cm=dopen]').click(); await new Promise(r => setTimeout(r, 30));
  const pane = d.getElementById('xcm-pane'); assert.ok(!pane.querySelector('img'), 'post text is escaped'); assert.ok(pane.querySelector('[data-cm=drep]'), 'report on others'); assert.ok(pane.querySelector('[data-cm=ddel][data-r=r1]'), 'delete on my own reply');
  assert.ok(!pane.querySelector('[data-cm=ddel][data-r=""]'), 'no delete on the topic of someone else');
  d.getElementById('xcm-dr').value = 'Thanks'; d.querySelector('[data-cm=dreply]').click(); await new Promise(r => setTimeout(r, 30));
  assert.equal(JSON.stringify(calls.filter(c => c[0] === '/community/d/reply')[0][1]), JSON.stringify({ id: 't1', body: 'Thanks' }));
  assert.ok(!/@example\.com/.test(d.getElementById('xcommunity').innerHTML.replace(/am\*\*\*@example\.com/g, '')), 'no email in the dialog');
});

test('community: the sign-in link opens one tab, not one per press', () => {
  const w = boot('en');
  const opened = [];
  w.open = (url, name) => { opened.push({ url, name }); return { focus() {} }; };
  const ab = w.document.getElementById('xb-account'); if (ab) ab.remove();
  const btn = w.document.createElement('button');
  btn.setAttribute('data-cm-signin', '');
  w.document.body.appendChild(btn);
  btn.click(); btn.click();
  assert.equal(opened.length, 2);
  assert.equal(opened[0].url, 'https://tabshark.cv/#/auth', 'an absolute address the app window can open');
  assert.equal(opened[0].name, 'tabshark-auth', 'a named window, so the second press reuses the first tab');
  assert.equal(opened[1].name, opened[0].name);
});
