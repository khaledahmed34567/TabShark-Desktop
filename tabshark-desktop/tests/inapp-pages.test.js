'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const PAGE = fs.readFileSync(path.join(SRC, 'inapp-pages.js'), 'utf8');

function boot(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!DOCTYPE html><body><div id="app"></div></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const AR = {};
  w.TabSharkToolbox = {
    tools: new Array(opts.tools || 84).fill(0).map((_, i) => ({ id: 't' + i })),
    esc: s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    addAR: m => Object.assign(AR, m),
    t: s => (opts.lang === 'ar' && AR[s]) || s
  };
  const calls = { external: [], signedOut: 0, forget: null, gated: 0, verify: 0, shown: 0 };
  w.TabSharkAccount = {
    session: () => (opts.signed ? { email: 'khaled@example.com' } : null),
    deviceId: () => 'abcdef1234567890',
    isVerified: () => !!opts.verified,
    signOut: (forget) => { calls.signedOut++; calls.forget = !!forget; },
    required: () => !!opts.required,
    gate: () => { calls.gated++; return Promise.resolve(); },
    sendVerification: () => { calls.verify++; },
    show: () => { calls.shown++; }
  };
  w.tabshark = { isDesktop: true, openExternal: u => { calls.external.push(u); }, onMenu: () => {} };
  w.eval(PAGE);
  return { w, calls };
}

test('signed in: email, verified badge, this device and the buttons', () => {
  const { w } = boot({ signed: true, verified: true });
  const html = w.TabSharkPages.accountHTML();
  assert.ok(html.includes('khaled@example.com'));
  assert.ok(html.includes('Verified email'));
  assert.ok(html.includes('abcdef12'));
  assert.ok(html.includes('data-xp="signout"'));
  assert.ok(!html.includes('data-xp="verify"'), 'no verify button when already verified');
  assert.ok(!html.includes('data-xp="signin"'));
  w.close();
});

test('signed in but unverified offers the verification button', () => {
  const { w } = boot({ signed: true, verified: false });
  const html = w.TabSharkPages.accountHTML();
  assert.ok(html.includes('Email not verified yet'));
  assert.ok(html.includes('data-xp="verify"'));
  w.close();
});

test('signed out offers sign in', () => {
  const { w } = boot({});
  const html = w.TabSharkPages.accountHTML();
  assert.ok(html.includes('You are not signed in'));
  assert.ok(html.includes('data-xp="signin"'));
  assert.ok(!html.includes('khaled@example.com'));
  w.close();
});

test('features page lists the promises and the tool count', () => {
  const { w } = boot({ tools: 84 });
  const html = w.TabSharkPages.featuresHTML();
  for (const s of ['Private by design', 'One free account, app and web', 'Arabic and English', 'Safe sign-in on every device', 'Works offline']) assert.ok(html.includes(s), s);
  assert.ok(html.includes('84 - '));
  w.close();
});

test('Arabic page renders the Arabic labels', () => {
  const { w } = boot({ signed: true, verified: true, lang: 'ar' });
  const html = w.TabSharkPages.accountHTML();
  assert.ok(html.includes('الحساب'));
  assert.ok(html.includes('بريد مؤكَّد'));
  assert.ok(html.includes('تسجيل الخروج'));
  const f = w.TabSharkPages.featuresHTML();
  assert.ok(f.includes('خاص بالتصميم'));
  assert.ok(f.includes('العربية والإنجليزية'));
  w.close();
});

test('open() renders into the window and external links go to the browser', () => {
  const { w, calls } = boot({ signed: true, verified: true });
  const el = w.TabSharkPages.open('account');
  assert.ok(el && w.document.getElementById('xpage'));
  assert.equal(w.document.querySelectorAll('#xpage').length, 1);
  w.document.querySelector('[data-xp="devices"]').click();
  assert.deepEqual(calls.external, ['https://tabshark.cv/#/account']);
  w.TabSharkPages.open('features');
  assert.equal(w.document.querySelectorAll('#xpage').length, 1, 'opening again replaces, never stacks');
  w.document.querySelector('[data-xp="support"]').click();
  assert.deepEqual(calls.external.length, 1, 'writing to us stays in the app now, only the devices link goes out');
  assert.ok(w.document.getElementById('xp-msg'), 'the support page is rendered in the window');
  w.document.querySelector('[data-xp="close"]').click();
  assert.equal(w.document.getElementById('xpage'), null);
  assert.equal(w.location.href, 'http://localhost/', 'the window never navigates');
  w.close();
});

test('sign out and verify call the account module', () => {
  const { w, calls } = boot({ signed: true, verified: false });
  w.TabSharkPages.open('account');
  w.document.querySelector('[data-xp="verify"]').click();
  assert.equal(calls.verify, 1);
  w.TabSharkPages.open('account');
  w.document.querySelector('[data-xp="signout"]').click();
  assert.equal(calls.signedOut, 1);
  assert.equal(w.document.getElementById('xpage'), null);
  w.close();
});

test('the features button, the profile avatar and the menu open the pages', () => {
  const dom = new JSDOM('<!DOCTYPE html><body><button id="btn-features"></button><button id="xb-account"></button><button id="xb-profile"></button></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  let menu = null, shown = 0;
  w.TabSharkToolbox = { tools: [], esc: s => String(s), addAR: () => {}, t: s => s };
  w.TabSharkAccount = { session: () => null, deviceId: () => '', isVerified: () => false, show: () => { shown++; } };
  w.tabshark = { isDesktop: true, openExternal: () => {}, onMenu: cb => { menu = cb; } };
  /* the old dialog listens on the same buttons; the page must win and the dialog must not open */
  w.document.getElementById('xb-profile').addEventListener('click', () => { shown++; });
  w.eval(PAGE);
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  assert.ok(menu, 'the menu bridge is wired');
  w.document.getElementById('xb-account').click();
  assert.ok(w.document.getElementById('xpage'));
  assert.ok(w.document.getElementById('xpage').textContent.includes('You are not signed in'));
  assert.equal(shown, 0, 'the old account dialog does not also open');
  w.TabSharkPages.close();
  w.document.getElementById('xb-profile').click();
  assert.ok(w.document.getElementById('xpage').textContent.includes('Account'));
  assert.equal(shown, 0);
  w.TabSharkPages.close();
  w.document.getElementById('btn-features').click();
  assert.ok(w.document.getElementById('xpage').textContent.includes('Features'));
  w.TabSharkPages.close();
  menu('account');
  assert.ok(w.document.getElementById('xpage').textContent.includes('Account'));
  dom.window.close();
});

test('the settings row hands over to the full account dialog', () => {
  const { w, calls } = boot({ signed: true, verified: true });
  w.TabSharkPages.open('account');
  assert.ok(w.document.querySelector('[data-xp="settings"]'), 'sync, delete and the device code stay one tap away');
  w.document.querySelector('[data-xp="settings"]').click();
  assert.equal(calls.shown, 1);
  assert.equal(w.document.getElementById('xpage'), null);
  w.close();
});

/* ---------------------------- Telegram ---------------------------- */
function tgBoot(opts) {
  opts = opts || {};
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  const AR = {}, calls = [], copied = [];
  const status = opts.status || { linked: false, otp: false, sub: false, bot: 'tabshark_bot' };
  w.TabSharkToolbox = { tools: [], esc: s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), addAR: m => Object.assign(AR, m), t: s => s };
  w.TabSharkAccount = {
    session: () => ({ email: 'khaled@example.com', uid: 'u1' }), deviceId: () => 'abcdef1234567890', isVerified: () => true,
    sendVerification: () => {}, signOut: () => {}, show: () => {},
    /* the real shape account.js exports: { call, devTok } */
    tg: { devTok: () => 'devtok', call: (path, body) => {
      calls.push([path, body]);
      if (path === '/tg/status') return Promise.resolve(status);
      if (path === '/tg/code') return Promise.resolve({ code: 'ABCD2345', minutes: 10, bot: 'tabshark_bot' });
      if (path === '/tg/prefs') return Promise.resolve({ otp: !!(body && body.otp) });
      return Promise.resolve({ ok: true });
    } }
  };
  w.tabshark = { isDesktop: true, openExternal: u => calls.push(['open', u]), copyText: t => copied.push(t), onMenu: () => {} };
  w.confirm = () => !!opts.confirm;
  w.eval(PAGE);
  return { w, calls, copied };
}
const flush = async () => { for (let i = 0; i < 4; i++) await Promise.resolve(); };

test('an unlinked account offers the link button and asks the worker for the status', async () => {
  const { w, calls } = tgBoot();
  w.TabSharkPages.open('account');
  await flush();
  assert.equal(calls[0][0], '/tg/status');
  assert.ok(w.document.getElementById('xp-tg-linkrow').hidden === false);
  assert.ok(w.document.getElementById('xp-tg-codebox').hidden);
  assert.ok(w.document.getElementById('xp-tg-on').hidden);
  assert.ok(w.document.getElementById('xp-tg-otp').checked === false, 'codes in the bot are off by default');
  w.close();
});

test('the code, the copy button and the deep link use the bot address, never the app origin', async () => {
  const { w, calls, copied } = tgBoot();
  w.TabSharkPages.open('account');
  await flush();
  w.document.querySelector('[data-xp="tg-code"]').click();
  await flush();
  assert.equal(JSON.stringify(calls[1]), JSON.stringify(['/tg/code', { lang: 'en' }]));
  assert.equal(w.document.getElementById('xp-tg-code').textContent, 'ABCD2345');
  assert.ok(w.document.getElementById('xp-tg-linkrow').hidden, 'the link button gives way to the code');
  assert.ok(w.document.getElementById('xp-tg-codebox').hidden === false);
  w.document.querySelector('[data-xp="tg-copy"]').click();
  assert.equal(JSON.stringify(copied), JSON.stringify(['ABCD2345']));
  const open = w.document.querySelector('[data-xp="tg-open"]');
  assert.equal(open.getAttribute('data-href'), 'https://t.me/tabshark_bot?start=ABCD2345');
  open.click();
  assert.equal(JSON.stringify(calls[calls.length - 1]), JSON.stringify(['open', 'https://t.me/tabshark_bot?start=ABCD2345']));
  w.close();
});

test('a linked account shows the unlink button and unlinks only after the confirm', async () => {
  const { w, calls } = tgBoot({ status: { linked: true, otp: true, sub: false, bot: 'tabshark_bot' }, confirm: false });
  w.TabSharkPages.open('account');
  await flush();
  assert.ok(w.document.getElementById('xp-tg-on').hidden === false);
  assert.ok(w.document.getElementById('xp-tg-linkrow').hidden);
  assert.ok(w.document.getElementById('xp-tg-otp').checked, 'the saved preference is shown');
  w.document.querySelector('[data-xp="tg-unlink"]').click();
  await flush();
  assert.ok(!calls.some(c => c[0] === '/tg/unlink'), 'declining the confirm sends nothing');
  w.confirm = () => true;
  w.document.querySelector('[data-xp="tg-unlink"]').click();
  await flush();
  assert.ok(calls.some(c => c[0] === '/tg/unlink'));
  assert.ok(w.document.getElementById('xp-tg-on').hidden, 'back to the link button');
  w.close();
});

test('the two switches save through the worker', async () => {
  const { w, calls } = tgBoot({ status: { linked: true, otp: false, sub: false, bot: 'tabshark_bot' } });
  w.TabSharkPages.open('account');
  await flush();
  const otp = w.document.getElementById('xp-tg-otp');
  otp.checked = true; otp.dispatchEvent(new w.Event('change', { bubbles: true }));
  await flush();
  assert.equal(JSON.stringify(calls.filter(c => c[0] === '/tg/prefs').pop()), JSON.stringify(['/tg/prefs', { otp: true }]));
  const news = w.document.getElementById('xp-tg-news');
  news.checked = true; news.dispatchEvent(new w.Event('change', { bubbles: true }));
  await flush();
  assert.equal(JSON.stringify(calls.filter(c => c[0] === '/tg/news').pop()), JSON.stringify(['/tg/news', { sub: true, lang: 'en' }]));
  w.close();
});

test('a bot address from the worker is turned into an absolute t.me link', async () => {
  const { w } = tgBoot({ status: { linked: true, otp: false, sub: false, bot: '@tabshark_bot' } });
  w.TabSharkPages.open('account');
  await flush();
  assert.equal(w.document.querySelector('[data-xp="tg-bot"]').getAttribute('data-href'), 'https://t.me/tabshark_bot');
  w.close();
});

test('the link button reaches the worker through the { call } bridge account.js really exports', async () => {
  const { w, calls } = tgBoot();
  w.TabSharkPages.open('account');
  await flush();
  const before = calls.length;
  w.document.querySelector('[data-xp="tg-code"]').click();
  await flush();
  const sent = calls.slice(before).find(c => c[0] === '/tg/code');
  assert.ok(sent, 'the link button sent a request through the bridge: ' + JSON.stringify(calls.slice(before)));
  assert.equal(w.document.getElementById('xp-tg-codebox').hidden, false, 'the code box opened');
  assert.equal(w.document.getElementById('xp-tg-code').textContent, 'ABCD2345');
  w.close();
});

test('a bridge without a call function reports the failure instead of throwing', async () => {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.TabSharkToolbox = { tools: [], esc: s => String(s), addAR: () => {}, t: s => s };
  w.TabSharkAccount = { session: () => ({ email: 'a@b.c' }), deviceId: () => 'abcdef1234567890', isVerified: () => true, tg: {}, show: () => {}, signOut: () => {}, sendVerification: () => {} };
  w.tabshark = { isDesktop: true, openExternal: () => {}, copyText: () => {}, onMenu: () => {} };
  w.eval(PAGE);
  w.TabSharkPages.open('account');
  await flush();
  assert.doesNotThrow(() => w.document.querySelector('[data-xp="tg-code"]').click());
  await flush();
  assert.match(w.document.getElementById('xp-tg-note').textContent, /not available right now/);
  dom.window.close();
});

test('a worker that is not deployed says so quietly instead of failing the page', async () => {
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.TabSharkToolbox = { tools: [], esc: s => String(s), addAR: () => {}, t: s => s };
  const err = new Error('off'); err.code = 'off';
  w.TabSharkAccount = { session: () => ({ email: 'a@b.c' }), deviceId: () => 'abcdef1234567890', isVerified: () => true, tg: { call: () => Promise.reject(err), devTok: () => 'devtok' }, show: () => {}, signOut: () => {}, sendVerification: () => {} };
  w.tabshark = { isDesktop: true, openExternal: () => {}, copyText: () => {}, onMenu: () => {} };
  w.eval(PAGE);
  w.TabSharkPages.open('account');
  await flush();
  assert.match(w.document.getElementById('xp-tg-note').textContent, /not available right now/);
  assert.ok(w.document.getElementById('xp-tg-codebox').hidden, 'no code box when the bot is off');
  dom.window.close();
});

/* --- support: written inside the app, one send at a time, the text is never lost --- */
function supportBoot(opts) {
  const b = boot(opts || { signed: true });
  b.w.TabSharkAccount.sendSupport = opts && opts.sendSupport ? opts.sendSupport : (() => Promise.resolve({ ok: true, email: 'khaled@example.com' }));
  const el = b.w.TabSharkPages.open('support');
  return Object.assign(b, { el });
}
test('support: the page opens inside the app, not in a browser, with a bounded box and the account email', () => {
  const { w, calls, el } = supportBoot({ signed: true });
  assert.deepEqual(calls.external, [], 'nothing is sent to the browser any more');
  const box = el.querySelector('#xp-msg');
  assert.ok(box, 'there is a message box');
  assert.equal(box.getAttribute('maxlength'), '3000', 'the box cannot grow past the limit the service accepts');
  assert.match(el.textContent, /khaled@example\.com/, 'the person sees which address the answer will reach');
  assert.ok(el.querySelector('[data-xp="sendmsg"]'), 'a Send button');
  const count = el.querySelector('#xp-count');
  assert.equal(count.getAttribute('dir'), 'ltr', 'the counter keeps its digits in order on the Arabic page too');
});
test('support: a double click sends once, and a successful send clears the box and says where the answer goes', async () => {
  let sent = 0;
  const { w, el } = supportBoot({ signed: true, sendSupport: t => { sent++; return Promise.resolve({ ok: true, email: 'khaled@example.com' }); } });
  const box = el.querySelector('#xp-msg'), btn = el.querySelector('[data-xp="sendmsg"]');
  box.value = 'The filter box does not clear after Escape.';
  btn.click(); btn.click(); btn.click();
  assert.equal(btn.disabled, true, 'the button locks while the message is in flight');
  await new Promise(r => setTimeout(r, 20));
  assert.equal(sent, 1, 'three clicks, one message');
  assert.equal(box.value, '', 'the box is cleared only after the send worked');
  assert.match(el.querySelector('#xp-msgout').textContent, /We answer by email at khaled@example\.com/);
  assert.match(el.querySelector('#xp-msgout').className, /ok/);
});
test('support: a failed send keeps the words the person wrote and shows the reason', async () => {
  const { el } = supportBoot({ signed: true, sendSupport: () => Promise.reject(new Error('No internet connection. Your message is still here; send it when you are online.')) });
  const box = el.querySelector('#xp-msg'), btn = el.querySelector('[data-xp="sendmsg"]');
  box.value = 'It broke while I was filtering DNS.';
  btn.click();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(box.value, 'It broke while I was filtering DNS.', 'the message is not thrown away');
  assert.match(el.querySelector('#xp-msgout').textContent, /No internet connection/);
  assert.match(el.querySelector('#xp-msgout').className, /err/);
  assert.equal(btn.disabled, false, 'the person can try again');
});

/* --- keyboard use: Escape, focus back to the opener, Tab stays inside the page --- */
test('keyboard: Escape closes the page and puts focus back on the button that opened it', () => {
  const b = boot({ signed: true });
  const opener = b.w.document.createElement('button');
  opener.id = 'opener';
  b.w.document.body.appendChild(opener);
  opener.focus();
  assert.equal(b.w.document.activeElement, opener, 'positive control: the opener has focus before opening');
  b.w.TabSharkPages.open('support');
  assert.ok(b.w.document.getElementById('xpage'), 'the page is open');
  b.w.document.dispatchEvent(new b.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(b.w.document.getElementById('xpage'), null, 'Escape closes it');
  assert.equal(b.w.document.activeElement, opener, 'focus is back on the button the person used');
});

test('keyboard: Tab from the last control stays inside the page instead of walking out behind it', () => {
  const { w, el } = supportBoot({ signed: true });
  const f = el.querySelectorAll('button, [href], input, select, textarea');
  const first = f[0], last = f[f.length - 1];
  last.focus();
  assert.equal(w.document.activeElement, last, 'positive control: focus is on the last control');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
  assert.equal(w.document.activeElement, first, 'Tab wraps to the first control inside the page');
});

test('keyboard: the page is labelled by its own title, so a screen reader says what opened', () => {
  const { el } = supportBoot({ signed: true });
  const title = el.querySelector('h2');
  assert.ok(title && title.textContent.trim(), 'there is a title');
  assert.equal(el.getAttribute('aria-labelledby'), title.id, 'the dialog points at that title');
});

test('signing out from the account page returns to the sign-in screen', async () => {
  const { w, calls } = boot({ signed: true, verified: true, required: true });
  w.TabSharkPages.open('account');
  w.document.querySelector('[data-xp="signout"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(calls.signedOut, 1);
  assert.equal(calls.forget, true, 'the page forgets this device, like the account panel');
  assert.equal(calls.gated, 1, 'the sign-in screen is shown again');
  assert.equal(w.document.getElementById('xpage'), null);
  w.close();
});
