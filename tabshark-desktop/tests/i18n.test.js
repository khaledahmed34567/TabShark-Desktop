'use strict';
/* Arabic support and the first-launch language choice, run against the real page in jsdom. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const SRC = path.join(__dirname, '..', 'src');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');

function boot(savedLang) {
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) {
      STUBS(w);
      if (savedLang) w.localStorage.setItem('tabshark.lang', savedLang);
    } });
  dom.window.eval(read('app.js'));
  dom.window.eval(read('i18n.js'));
  return dom.window;
}
const STUBS = w => {
  w.ResizeObserver = class { observe() {} disconnect() {} };
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  w.HTMLElement.prototype.scrollIntoView = function () {};
};
const latinOnly = t => /[A-Za-z]{3,}/.test(t) && !/[\u0600-\u06FF]/.test(t);
function untranslated(win) {
  const out = [];
  const w = win.document.createTreeWalker(win.document.body, 4);
  let n;
  while ((n = w.nextNode())) {
    const t = n.nodeValue.trim();
    if (!t || !latinOnly(t)) continue;
    const el = n.parentElement;
    if (el.closest('script,style,code,kbd,#vrows,#tree,#hex,#fi-name,#fi-format,#fi-link,#splash-hex,#langgate,#chips')) continue;
    out.push(t);
  }
  return out;
}

test('first launch shows the language choice and nothing is translated yet', () => {
  const win = boot('');
  assert.equal(win.document.getElementById('langgate').hidden, false);
  assert.equal(win.document.documentElement.classList.contains('ar'), false);
  assert.equal(win.document.getElementById('empty-open').textContent.trim(), 'Open capture');
});

test('choosing Arabic saves the choice, hides the screen and translates the whole interface', () => {
  const win = boot('');
  win.document.getElementById('lang-ar').click();
  assert.equal(win.localStorage.getItem('tabshark.lang'), 'ar');
  assert.equal(win.document.getElementById('langgate').hidden, true);
  assert.equal(win.document.documentElement.lang, 'ar');
  assert.equal(win.document.getElementById('empty-open').textContent.trim(), 'فتح ملف التقاط');
  const left = untranslated(win).filter(t => !/^(English|DNS|Frame|Ethernet|IPv4 \/ IPv6|TCP \/ UDP|Flags|Server Name|tcp|dns|error|tcp\.port == 80|ip\.addr == 93\.184\.216\.34 && http|frame\.len > 200)$/.test(t));
  assert.deepEqual(left, []);
});

test('choosing English keeps the English text', () => {
  const win = boot('');
  win.document.getElementById('lang-en').click();
  assert.equal(win.localStorage.getItem('tabshark.lang'), 'en');
  assert.equal(win.document.getElementById('langgate').hidden, true);
  assert.equal(win.document.documentElement.lang, 'en');
  assert.equal(win.document.getElementById('empty-open').textContent.trim(), 'Open capture');
});

test('a saved Arabic choice is applied at start without asking again', () => {
  const win = boot('ar');
  assert.equal(win.document.getElementById('langgate').hidden, true);
  assert.equal(win.document.getElementById('btn-help').textContent.trim(), 'طريقة الاستخدام');
  assert.match(win.document.querySelector('.detail').textContent, /ما هو ملف الالتقاط/);
});

test('text the app adds later is translated: status bar, counts, toasts and the how-to steps', async () => {
  const win = boot('ar');
  const d = win.document;
  d.getElementById('st-main').textContent = 'Packets: 27   Displayed: 12   Selected: frame 5, 74 bytes';
  d.getElementById('list-meta').textContent = '12 of 27 packets';
  d.getElementById('hex-meta').textContent = '74 bytes';
  const t = d.createElement('div'); t.textContent = 'This capture contains no packets.'; d.getElementById('toasts').appendChild(t);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(d.getElementById('st-main').textContent, 'الحزم: 27   المعروضة: 12   المحددة: الإطار 5، 74 بايت');
  assert.equal(d.getElementById('list-meta').textContent, '12 من 27 حزمة');
  assert.equal(d.getElementById('hex-meta').textContent, '74 بايت');
  assert.equal(t.textContent, 'هذا الملف لا يحتوي على حزم.');
  assert.equal(d.querySelector('#steps .step h3').textContent, 'اسحب وأفلت، خصوصية كاملة 100%');
  assert.equal(d.getElementById('step-next').textContent.trim(), 'التالي');
  assert.equal(d.getElementById('filter').getAttribute('placeholder').startsWith('فلتر العرض'), true);
});

test('packet data is never translated', async () => {
  const win = boot('ar');
  const row = win.document.createElement('div'); row.textContent = 'Time'; win.document.getElementById('vrows').appendChild(row);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(row.textContent, 'Time');
});

test('page reports the language to the desktop shell', () => {
  const sent = [];
  const html = read('index.html').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true,
    beforeParse(w) { STUBS(w); w.tabshark = { setLanguage: l => sent.push(l) }; } });
  dom.window.eval(read('app.js')); dom.window.eval(read('i18n.js'));
  dom.window.document.getElementById('lang-ar').click();
  assert.deepEqual(sent, ['ar']);
});
