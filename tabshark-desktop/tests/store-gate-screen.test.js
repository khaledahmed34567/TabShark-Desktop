'use strict';
/* The forced-update screen, run in jsdom with a fake bridge, in each language. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const GATE = path.join(__dirname, '..', 'gate');

async function screen(lang, state) {
  const html = fs.readFileSync(path.join(GATE, 'store-gate.html'), 'utf8').replace(/<script[^>]*><\/script>/, '');
  const calls = [];
  let push;
  const dom = new JSDOM(html, { url: 'http://localhost/store-gate.html' + (lang ? '?lang=' + lang : ''), runScripts: 'outside-only',
    beforeParse(w) {
      w.storeGate = { state: async () => state, onState: cb => { push = cb; }, onOpenError: () => {}, retry: () => calls.push('retry'), openStore: () => calls.push('store'), exit: () => calls.push('exit') };
    } });
  dom.window.eval(fs.readFileSync(path.join(GATE, 'store-gate-renderer.js'), 'utf8'));
  await new Promise(r => setTimeout(r, 10));
  return { d: dom.window.document, calls, push };
}
const txt = (d, id) => d.getElementById(id).textContent;

test('Arabic: update required screen has the title, the message and the update button, right to left', async () => {
  const { d, calls } = await screen('ar', { status: 'update_available', allowed: false });
  assert.equal(d.documentElement.dir, 'rtl');
  assert.equal(txt(d, 'heading'), 'يرجى تحديث التطبيق');
  assert.match(txt(d, 'message'), /يجب تحديث التطبيق/);
  assert.equal(txt(d, 'store'), 'تحديث التطبيق');
  assert.equal(d.getElementById('store').disabled, false);
  assert.ok(d.getElementById('logo').getAttribute('src').endsWith('wordmark.png'));
  assert.equal(txt(d, 'second'), '');
  d.getElementById('store').click(); d.getElementById('exit').click();
  assert.deepEqual(calls, ['store', 'exit']);
});

test('English: update required screen', async () => {
  const { d } = await screen('en', { status: 'update_available', allowed: false });
  assert.equal(d.documentElement.dir, 'ltr');
  assert.equal(txt(d, 'heading'), 'Please update the app');
  assert.equal(txt(d, 'store'), 'Update now');
});

test('no language chosen yet: Arabic first with the English text under it', async () => {
  const { d } = await screen('', { status: 'update_available', allowed: false });
  assert.equal(txt(d, 'heading'), 'يرجى تحديث التطبيق');
  assert.match(txt(d, 'second'), /^Please update the app\./);
});

test('checking disables the buttons, and a failed check says so and keeps retry available', async () => {
  const c = await screen('ar', { status: 'checking', allowed: false });
  assert.equal(c.d.getElementById('store').disabled, true);
  assert.equal(c.d.getElementById('retry').disabled, true);
  const e = await screen('en', { status: 'error', allowed: false, code: 'offline' });
  assert.equal(txt(e.d, 'heading'), 'Could not check for updates');
  assert.equal(txt(e.d, 'detail'), 'offline');
  assert.equal(e.d.getElementById('retry').disabled, false);
});
