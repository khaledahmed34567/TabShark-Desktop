'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { T, render } = require('../scripts/build-emails');
const DIR = path.join(__dirname, '..', 'emails');

test('every email exists in Arabic and English and matches the generator', () => {
  for (const kind of Object.keys(T)) for (const lang of ['en', 'ar']) {
    const f = path.join(DIR, `${kind}.${lang}.html`);
    assert.equal(fs.readFileSync(f, 'utf8'), render(kind, lang), `${kind}.${lang} is stale, run scripts/build-emails.js`);
  }
});
test('Arabic emails are right-to-left, English left-to-right, each in its own language', () => {
  for (const kind of Object.keys(T)) {
    assert.match(render(kind, 'ar'), /<html lang="ar" dir="rtl">/); assert.match(render(kind, 'en'), /<html lang="en" dir="ltr">/);
    assert.match(T[kind].ar.body, /[\u0600-\u06FF]/); assert.ok(!/[\u0600-\u06FF]/.test(T[kind].en.body));
  }
});
test('each email has the right placeholder and nothing that runs or loads from elsewhere', () => {
  for (const lang of ['en', 'ar']) {
    assert.ok(render('activation', lang).includes('{{action_url}}'));
    assert.ok(render('reset', lang).includes('{{action_url}}'));
    assert.ok(render('support', lang).includes('{{reply_text}}') && T.support[lang].subject.includes('{{subject}}'));
    assert.ok(render('welcome', lang).includes('{{action_url}}'));
    assert.ok(render('otp', lang).includes('{{code}}') && render('otp', lang).includes('{{minutes}}'));
    assert.ok(T.otp[lang].subject.includes('{{code}}'));
    for (const kind of Object.keys(T)) {
      const h = render(kind, lang);
      assert.ok(h.includes('{{logo_url}}'));
      assert.ok(!/<script|javascript:|<link|@import|https?:\/\//i.test(h), `${kind}.${lang} must not load or run anything`);
    }
  }
});
