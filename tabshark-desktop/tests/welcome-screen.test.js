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

test('the page is the app itself: its wordmark, its name, its stylesheet, no new artwork and no network', () => {
  assert.ok(PAGE.includes('wordmark.png'), 'uses the app wordmark');
  assert.ok(/<link rel="stylesheet" href="styles.css">/.test(PAGE), 'uses the app stylesheet for its fonts and colours');
  assert.ok(!/https?:\/\//.test(PAGE.replace(/http:\/\/www\.w3\.org[^"]*/g, '')), 'no external asset or request');
  assert.ok(!/<img[^>]+src="(?!wordmark\.png)/.test(PAGE), 'no other image is invented');
});

test('English by default: the app name and the loading line', () => {
  const doc = render('');
  assert.equal(doc.documentElement.lang, 'en');
  assert.equal(doc.documentElement.dir, 'ltr');
  assert.equal(doc.getElementById('name').textContent, 'TabShark');
  assert.match(doc.getElementById('line').textContent, /Opening/);
});

test('Arabic when the app language is Arabic: same screen, right to left', () => {
  const doc = render('?lang=ar');
  assert.equal(doc.documentElement.lang, 'ar');
  assert.equal(doc.documentElement.dir, 'rtl');
  assert.equal(doc.getElementById('name').textContent, 'تابشارك');
  assert.match(doc.getElementById('line').textContent, /[\u0600-\u06FF]/);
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
