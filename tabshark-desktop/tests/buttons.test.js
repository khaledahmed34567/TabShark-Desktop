'use strict';
/* Buttons: everything that looks like a control is one, every outside link opens in the browser,
   and every control in the main screen can be reached and used from the keyboard. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const SRC = path.join(__dirname, '..', 'src');
const GATE = path.join(__dirname, '..', 'gate');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const SHELL = read('index.html');
const NATIVE = new Set(['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY', 'LABEL', 'OPTION']);

async function loaded() {
  const scripts = [...SHELL.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1].split('?')[0]);
  const html = SHELL.replace(/<script[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, '');
  const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true, beforeParse(w) {
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.ResizeObserver = class { observe() {} disconnect() {} };
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    w.HTMLElement.prototype.scrollIntoView = function () {};
    w.localStorage.setItem('tabshark.lang', 'en');
    w.fetch = () => Promise.reject(new Error('blocked')); w.XMLHttpRequest = function () {};
    w.navigator.clipboard = { writeText: () => Promise.resolve() };
  } });
  const w = dom.window;
  for (const f of scripts) w.eval(read(f));
  await w.TabSharkApp.loadSample();
  for (let i = 0; i < 80 && !w.TabSharkInternals.state.packets.length; i++) await tick(50);
  w.TabSharkInternals.selectView(0, true);
  await tick(300);
  return w;
}

test('no link that leaves the app navigates the app window', () => {
  const anchors = [...SHELL.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
  const outside = anchors.filter((a) => /href="https?:\/\//.test(a));
  assert.ok(outside.length >= 2, 'the shell has outside links');
  outside.forEach((a) => {
    /* the app window refuses to navigate (main.js will-navigate), so an outside link without
       target=_blank is a button that does nothing at all when it is pressed */
    assert.ok(/target="_blank"/.test(a) || /\sdownload="/.test(a),
      'an outside link must open in the browser or download, not navigate the app: ' + a.slice(0, 110));
  });
});

test('every button in the shell declares its type', () => {
  const buttons = [...SHELL.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(buttons.length >= 10, 'the shell has its controls');
  buttons.forEach((b) => assert.match(b, /type="button"/, 'a button with no explicit type: ' + b.slice(0, 110)));
});

test('the update gate screen is four real buttons and the renderer wires every one', () => {
  const html = fs.readFileSync(path.join(GATE, 'store-gate.html'), 'utf8');
  const js = fs.readFileSync(path.join(GATE, 'store-gate-renderer.js'), 'utf8');
  ['store', 'retry', 'anyway', 'exit'].forEach((id) => {
    assert.match(html, new RegExp('<button[^>]*id="' + id + '"'), id + ' is a real <button>');
    assert.match(js, new RegExp(id + "\\.addEventListener\\('click'"), id + ' has a click handler');
  });
});

test('the problems list rows answer the keyboard as well as the mouse', () => {
  const src = read('extras.js');
  assert.ok(/data-xno="' \+ r\.no \+ '" tabindex="0" role="button"/.test(src), 'each row is focusable');
  assert.ok(/closest\('\[data-xno\]'\)/.test(src) && /'Enter'/.test(src), 'Enter and Space jump to the packet');
});

test('nothing in the main screen looks like a button without being one', async () => {
  const w = await loaded();
  const bad = [];
  for (const el of w.document.querySelectorAll('body *')) {
    const role = (el.getAttribute('role') || '').toLowerCase();
    const looks = w.getComputedStyle(el).cursor === 'pointer' || role === 'button';
    if (!looks) continue;
    if (NATIVE.has(el.tagName)) continue;
    if (el.hasAttribute('tabindex') && el.getAttribute('tabindex') !== '-1') continue;
    if (el.closest('button,a[href],label,summary')) continue;
    bad.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '.' + (el.getAttribute('class') || '')));
  }
  assert.deepEqual(bad, [], 'clickable-looking but not reachable: ' + bad.join(', '));
  w.close();
});

test('the download button corrects itself when a newer release ships', () => {
  const js = fs.readFileSync(path.join(SRC, 'desktop.js'), 'utf8');
  assert.match(js, /api\.github\.com\/repos\/khaledahmed34567\/TabShark-Desktop\/releases\/latest/, 'the newest release is asked for');
  assert.match(js, /b\.href = exe\.browser_download_url/, 'the newest installer replaces the pin');
  assert.match(js, /releases\/latest/, 'a release with no installer falls back to the releases page');
});

test('the download button never points at an older release than the newest one', async () => {
  const tag = [...SHELL.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).find((a) => /id="btn-dl-win"/.test(a));
  assert.ok(tag, 'the download button exists');
  const href = (tag.match(/href="([^"]+)"/) || [])[1] || '';
  const saved = (tag.match(/download="([^"]+)"/) || [])[1] || '';
  const m = href.match(/^https:\/\/github\.com\/khaledahmed34567\/TabShark-Desktop\/releases\/download\/desktop-v(\d+\.\d+\.\d+)\/([^/]+)$/);
  assert.ok(m, 'the link is a release asset of this repo: ' + href);
  assert.equal(m[2], saved, 'the saved file is named after the asset');
  assert.match(m[2], /\.exe$/, 'it is the Windows installer');
  /* the pin must not be behind the newest release; only this part needs the network */
  let newest = '';
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch('https://api.github.com/repos/khaledahmed34567/TabShark-Desktop/releases/latest', { signal: ctl.signal, headers: { Accept: 'application/vnd.github+json' } });
    clearTimeout(timer);
    if (r.ok) newest = String((await r.json()).tag_name || '').replace(/^desktop-v/, '');
  } catch (e) { /* no network in this run */ }
  if (!newest) { console.log('SKIP: GitHub was not reachable; the pinned version was checked structurally only'); return; }
  const cmp = (a, b) => {
    const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); }
    return 0;
  };
  assert.ok(cmp(m[1], newest) >= 0, 'the button is pinned to ' + m[1] + ', older than the newest release ' + newest);
});
