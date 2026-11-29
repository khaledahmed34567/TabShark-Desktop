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
test('Alexandria font with a close fallback stack', () => {
  for (const kind of Object.keys(T).filter(k => !/_raqeem$/.test(k))) {
    const h = render(kind);
    assert.ok(h.includes('fonts.googleapis.com/css2?family=Alexandria'));
    assert.ok(h.includes("'Alexandria','Segoe UI',Tahoma,Arial,sans-serif"));
  }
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
