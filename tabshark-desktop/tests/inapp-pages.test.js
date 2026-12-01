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
  const calls = { external: [], signedOut: 0, verify: 0, shown: 0 };
  w.TabSharkAccount = {
    session: () => (opts.signed ? { email: 'khaled@example.com' } : null),
    deviceId: () => 'abcdef1234567890',
    isVerified: () => !!opts.verified,
    signOut: () => { calls.signedOut++; },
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
  assert.deepEqual(calls.external, ['https://tabshark.qd.je/#/account']);
  w.TabSharkPages.open('features');
  assert.equal(w.document.querySelectorAll('#xpage').length, 1, 'opening again replaces, never stacks');
  w.document.querySelector('[data-xp="support"]').click();
  assert.deepEqual(calls.external[1], 'https://tabshark.qd.je/#/support');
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
