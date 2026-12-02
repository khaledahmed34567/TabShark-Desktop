'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { T, render, subjectOf } = require('../scripts/build-emails');
const DIR = path.join(__dirname, '..', 'emails');

test('one bilingual email per kind, files match the generator', () => {
  for (const kind of Object.keys(T)) {
    assert.equal(fs.readFileSync(path.join(DIR, `${kind}.html`), 'utf8').replace(/\r\n/g, '\n'), render(kind), `${kind} is stale, run scripts/build-emails.js`);
    assert.ok(!fs.existsSync(path.join(DIR, `${kind}.en.html`)), 'no separate per-language files');
    assert.equal(JSON.parse(fs.readFileSync(path.join(DIR, 'subjects.json'), 'utf8'))[kind], subjectOf(kind));
  }
});
test('each email has an English left-to-right part and an Arabic right-to-left part', () => {
  for (const kind of Object.keys(T)) {
    const h = render(kind);
    assert.match(h, /<div dir="ltr" lang="en"/); assert.match(h, /<div dir="rtl" lang="ar"/);
    assert.match(T[kind].ar.body, /[\u0600-\u06FF]/); assert.ok(!/[\u0600-\u06FF]/.test(T[kind].en.body));
    assert.match(subjectOf(kind), /[\u0600-\u06FF]/); assert.match(subjectOf(kind), / \| /);
  }
});
test('branded frame kept: logo, dark header and footer, Alexandria with the original fallback chain, explicit colours', () => {
  for (const kind of Object.keys(T).filter(k => !/_raqeem$/.test(k))) {
    const h = render(kind);
    assert.ok(h.includes("'Alexandria','Segoe UI',Tahoma,Arial,sans-serif") && h.includes('family=Alexandria'), kind + ' keeps the font and its fallback chain');
    assert.ok(h.includes('{{logo_url}}') && h.includes('background:#0b0f10') && h.includes('background:#151b1c') && h.includes('background:#1fa595') || !T[kind].en.button, kind + ' keeps the dark frame and the blue accent');
    assert.ok(h.includes('name="color-scheme" content="dark light"'), kind + ' declares its colour scheme so clients do not invert it');
  }
});
test('sign-in code email: large code, lifetime, preheader, never-ask line, both languages', () => {
  const h = render('otp');
  assert.match(h, /font:700 40px[^"]*"[^>]*>\{\{code\}\}/);
  assert.ok(h.includes('{{minutes}} minutes') && h.includes('{{minutes}} دقائق'));
  assert.ok(h.includes('Nobody from TabShark will ever ask you for this code') && h.includes('لن يطلب منك أحد من TabShark هذا الرمز أبداً'));
  assert.match(h, /display:none;max-height:0[^>]*>Your TabShark sign-in code is \{\{code\}\}/, 'phone preview text carries the code');
  assert.ok(!render('welcome').includes('display:none'), 'only the code email has a preheader');
});
test('welcome email: says what the account is for, that every sign-in sends a code, and carries the support address and no other', () => {
  const h = render('welcome');
  assert.ok(h.includes('Every sign-in asks for a short code') && h.includes('كل تسجيل دخول يطلب رمزاً'));
  assert.ok(!/New devices ask/.test(h) && !/real person/i.test(h));
  assert.equal((h.match(/<a href="mailto:contact@tabshark\.qd\.je"/g) || []).length, 2, 'support address linked in both languages');
  const addrs = (h.match(/[\w.+-]+@[\w-]+\.[\w.-]+/g) || []).filter(x => x !== 'contact@tabshark.qd.je');
  assert.deepEqual(addrs, []);
});
test('Raqeem emails keep their own look', () => {
  const r = render('autoreply_raqeem');
  assert.ok(r.includes("'Tajawal','Segoe UI',Tahoma,Arial,sans-serif") && r.includes('family=Tajawal') && !r.includes('Alexandria') && !/TabShark/.test(r) && r.includes('#e8530e'));
});
test('placeholders and nothing that runs or loads except the font and logo', () => {
  assert.ok(render('activation').includes('{{action_url}}') && render('reset').includes('{{action_url}}') && render('welcome').includes('{{action_url}}'));
  assert.ok(render('otp').includes('{{code}}') && render('otp').includes('{{minutes}}') && subjectOf('otp').includes('{{code}}'));
  assert.ok(render('resetcode').includes('{{code}}') && subjectOf('resetcode').includes('{{code}}'));
  assert.ok(render('newdevice').includes('{{device}}') && render('newdevice').includes('{{time}}'));
  assert.ok(render('autoreply').includes('{{action_url}}') && !render('autoreply').includes('{{code}}'));
  assert.ok(render('support').includes('{{reply_text}}') && subjectOf('support').includes('{{subject}}'));
  for (const kind of Object.keys(T)) {
    const h = render(kind);
    assert.ok(h.includes('{{logo_url}}'));
    assert.ok(!/<script|javascript:|@import/i.test(h));
    const urls = h.match(/https?:\/\/[^"')\s]+/g) || [];
    assert.deepEqual(urls.filter(u => !u.startsWith('https://fonts.googleapis.com/')), []);
  }
});

test('new-email code and the email-changed notice: placeholders, the never-ask line, and the way back for the old address', () => {
  const c = render('emailcode');
  assert.match(subjectOf('emailcode'), /\{\{code\}\}/);
  assert.ok(c.includes('{{code}}') && c.includes('{{minutes}}'));
  assert.match(c, /font:700 40px[^"]*"[^>]*>\{\{code\}\}/, 'the code is shown large, like the other code emails');
  assert.ok(c.includes('Nobody from TabShark will ever ask you for this code') && c.includes('لن يطلب منك أحد من TabShark هذا الرمز أبداً'));
  assert.ok(c.includes('If you did not ask to change your email, ignore this message'), 'the person who did not ask is told nothing changes');
  const ch = render('emailchanged');
  assert.ok(ch.includes('{{newemail}}') && ch.includes('{{time}}') && ch.includes('{{action_url}}'));
  assert.ok(ch.includes('If it was not you, reply to this email right away') && ch.includes('إذا لم تكن أنت فرد على هذه الرسالة فوراً'), 'the old address has a way back');
  assert.match(subjectOf('emailchanged'), / \| /);
  assert.ok(ch.includes('{{newemail}}') && !/\{\{code\}\}/.test(ch), 'the notice never carries a code');
});
