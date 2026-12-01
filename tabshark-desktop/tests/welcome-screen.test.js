'use strict';
/* The welcome screen: shown on every launch, in the language the user picked, and it can
   never hold the app back. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const SRC = path.join(__dirname, '..', 'src');
const PAGE = fs.readFileSync(path.join(SRC, 'welcome.html'), 'utf8');
const MAIN = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');

function render(query) {
  const dom = new JSDOM(PAGE, { url: 'http://localhost/welcome.html' + query, runScripts: 'dangerously', pretendToBeVisual: true });
  return dom.window.document;
}

test('the page is the app itself: its light wordmark, its stylesheet, its light theme, no new artwork and no network', () => {
  assert.ok(PAGE.includes('wordmark-light.png'), 'uses the light-ink wordmark of the app');
  assert.ok(/<link rel="stylesheet" href="styles.css">/.test(PAGE), 'uses the app stylesheet for its fonts and palette');
  assert.ok(/data-theme="light"/.test(PAGE), 'the app light theme, not the dark one');
  assert.ok(!/#262335/i.test(PAGE), 'nothing of the dark palette is left');
  assert.ok(!/https?:\/\//.test(PAGE.replace(/http:\/\/www\.w3\.org[^"]*/g, '')), 'no external asset or request');
});

test('English by default: the app name, the morning greeting and the loading line', () => {
  const doc = render('?h=9');
  assert.equal(doc.documentElement.lang, 'en');
  assert.equal(doc.documentElement.dir, 'ltr');
  assert.equal(doc.getElementById('name').textContent, 'TabShark');
  assert.equal(doc.getElementById('hello').textContent, 'Good morning, Khaled');
  assert.equal(doc.getElementById('back').textContent, 'Welcome back');
  assert.match(doc.getElementById('line').textContent, /Opening/);
});

test('English in the evening: the greeting changes, the rest stays', () => {
  const doc = render('?h=20');
  assert.equal(doc.getElementById('hello').textContent, 'Good evening, Khaled');
  assert.equal(doc.getElementById('back').textContent, 'Welcome back');
});

test('Arabic in the morning: right to left, his name, the same screen', () => {
  const doc = render('?lang=ar&h=7');
  assert.equal(doc.documentElement.lang, 'ar');
  assert.equal(doc.documentElement.dir, 'rtl');
  assert.equal(doc.getElementById('name').textContent, 'تابشارك');
  assert.equal(doc.getElementById('hello').textContent, 'صباح الخير يا خالد');
  assert.equal(doc.getElementById('back').textContent, 'مرحبا بعودتك');
  assert.match(doc.getElementById('line').textContent, /[\u0600-\u06FF]/);
});

test('Arabic in the evening: the greeting changes, the rest stays', () => {
  const doc = render('?lang=ar&h=21');
  assert.equal(doc.getElementById('hello').textContent, 'مساء الخير يا خالد');
  assert.equal(doc.getElementById('back').textContent, 'مرحبا بعودتك');
});

test('the main process shows it on every launch, before the app window', () => {
  const ready = MAIN.slice(MAIN.indexOf('app.whenReady()'));
  assert.ok(ready.indexOf('createSplash()') >= 0, 'the welcome screen is created at startup');
  assert.ok(ready.indexOf('createSplash()') < ready.indexOf('createWindow()'), 'and before the app window');
  assert.ok(/query: \{ lang: lang \|\| 'en' \}/.test(MAIN), 'it is told the language the user picked');
});

test('it can never hold the app back: a failed load closes it, and a hard cap shows the window anyway', () => {
  assert.ok(/did-fail-load/.test(MAIN), 'a broken asset closes the welcome screen');
  assert.ok(/splashCap = setTimeout\(\(\) => \{ closeSplash\(\); if \(win && !win\.isVisible\(\)\) win\.show\(\); \}, 10000\)/.test(MAIN), 'a slow start still opens the app');
  assert.ok(/splashCap\.unref/.test(MAIN), 'the safety timer never keeps the process alive');
});
