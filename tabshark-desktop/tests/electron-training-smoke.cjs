'use strict';
// Real Electron run of the training library over a stub account: the shelf, the camera, the check, full screen,
// the capture in the analyzer, and answers sent. Run it with a camera picture that has a person in it:
//   xvfb-run -a npx electron --no-sandbox tests/electron-training-smoke.cjs <person.mjpeg> [screenshot.png]
const Module = require('node:module');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { app, BrowserWindow } = require('electron');
const args = process.argv.filter((a) => /\.(mjpeg|png)$/.test(a));
app.setPath('userData', path.join(os.tmpdir(), 'tabshark-training-smoke-' + process.pid));
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-file-for-fake-video-capture', args[0]);
const root = path.join(__dirname, '..');
const gatePath = path.join(root, 'store-startup.js');
const load = Module._load;
Module._load = function (request, parent, ...rest) {
  let at = ''; try { at = Module._resolveFilename(request, parent); } catch (e) { /* not a file */ }
  return at === gatePath ? { enforceStoreStartup: async () => true } : load.call(this, request, parent, ...rest);
};
const timeout = setTimeout(() => { console.error('training smoke timed out'); app.exit(1); }, 55000);
require(path.join(root, 'main.js'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await app.whenReady();
  let win; for (let i = 0; i < 60 && !win; i++) { await wait(250); win = BrowserWindow.getAllWindows().find((w) => /index\.html/.test(w.webContents.getURL())); }
  win.show();
  const run = (code) => win.webContents.executeJavaScript(code, true);
  const until = async (code, what) => { for (let i = 0; i < 80; i++) { if (await run(code)) return; await wait(250); } throw new Error('never: ' + what + ' ' + await run("(document.querySelector('.tr-err')||{}).textContent||''")); };
  await until('!!(window.TabSharkTraining&&window.TabSharkApp&&window.TabSharkAccount)', 'loaded');
  const cap = Buffer.concat([Buffer.from('d4c3b2a1020004000000000000000000ffff000001000000', 'hex'), Buffer.from('01000000000000002a0000002a000000', 'hex'), Buffer.from('ffffffffffff02005e00000108060001080006040001' + '02005e000001c0a80101' + '000000000000c0a80114', 'hex')]).toString('base64');
  await run(`(() => { const item = { n: 1, level: 1, minutes: 10, packets: 1, seconds: 1, title: ['One','واحد'], text: ['t','t'], questions: 1, state: 'ready', noted: false, score: null };
    window.__calls = []; window.TabSharkAccount.training = async (p, b) => { window.__calls.push(p);
      if (p === '') return { ok: true, solving: true, pass: true, until: new Date().toISOString(), pro: false, solved: 0, total: 1, gifts: [], items: [item] };
      if (p === '/1') return { ok: true, ...item, about: ['a','a'], story: [['s','s']], look: [['arp','x','x']], notes: [['n','n']], note: '', note_saved: true, may: { ok: true } };
      if (p === '/1/start') return { ok: true, attempt: 't_x', run: 'r', strikes: 0, max: 3, now: Date.now(), ends: Date.now() + 6e5, resumed: 0, questions: [{ id: 0, q: ['Q','س'], o: [['A','A'],['B','B']] }], capture: '${cap}' };
      if (p === '/attempt/submit') return { ok: true, score: 1, total: 1, passed: true, month: true, until: Date.now() + 864e5, results: [{ id: 0, ok: true, why: ['w','w'] }] };
      return { ok: true }; };
    window.TabSharkTraining.open(); })()`);
  await until("!!document.querySelector('.tr-card [data-open]')", 'shelf');
  assert.ok(await run("new Promise((r) => { const i = document.querySelector('.tr-card img'); i.complete ? r(i.naturalWidth > 0) : (i.onload = () => r(true), i.onerror = () => r(false)); })"), 'cover picture loads');
  await run("document.querySelector('.tr-card [data-open]').click()");
  await until("!!document.querySelector('[data-agree]')", 'the deal');
  await run("document.querySelector('[data-agree]').click(); document.querySelector('[data-cam]').click()");
  await until("!!document.querySelector('[data-start]:not([disabled])')", 'camera and check ready');
  await run("document.querySelector('[data-start]').click()");
  await until("!!document.querySelector('.tr-win') && !!document.fullscreenElement && window.TabSharkInternals.state.packets.length === 1", 'capture open in full screen');
  assert.equal(win.isAlwaysOnTop(), true, 'the window stays on top while solving');
  const pic = await run('window.tabshark.screenshot()'); assert.match(pic, /^data:image\/jpeg;base64,/, 'a picture of the screen for the reviewer'); assert.ok(pic.length > 5000 && pic.length <= 350000, 'of a size the server takes');
  if (args[1]) fs.writeFileSync(args[1] + '.screen.jpg', Buffer.from(pic.split(',')[1], 'base64'));
  await wait(1500);
  if (args[1]) fs.writeFileSync(args[1], (await win.webContents.capturePage()).toPNG());
  await run("document.exitFullscreen()"); await until("!document.querySelector('.tr-cover').hidden", 'covered outside full screen');
  assert.ok(await run("window.__calls.includes('/attempt/seen')"), 'the moment was reported');
  await run("document.querySelector('.tr-cover button').click()"); await until("document.querySelector('.tr-cover').hidden", 'uncovered');
  await run("document.querySelector('.tr-q input').click(); document.querySelector('[data-sure]').click(); document.querySelector('[data-yes]').click()");
  await until("!!document.querySelector('.tr-res')", 'the result');
  assert.equal(await run("window.TabSharkInternals.state.packets.length"), 0, 'the capture is closed');
  assert.equal(win.isAlwaysOnTop(), false, 'and is an ordinary window again');
  assert.equal(await run('window.tabshark.screenshot()'), '', 'no picture outside a file');
  clearTimeout(timeout); console.log('Training library works in the desktop app.'); app.exit(0);
})().catch((e) => { console.error(e); app.exit(1); });
