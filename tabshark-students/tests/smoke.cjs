'use strict';
/* Real Electron: the app starts in its sandbox, the first screen draws, the analyzer loads in its frame and opens
   the sample, and nothing throws. Run with: npx electron tests/smoke.cjs */
const { app, BrowserWindow } = require('electron');
if (process.env.SMOKE_NO_SANDBOX) app.enableSandbox = () => {};
app.setPath('userData', require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'tss-')));
const bad = [], end = (code, text) => { console.log(text); if (bad.length) console.log(bad.join('\n')); app.exit(code); };
app.on('web-contents-created', (_e, wc) => { wc.on('console-message', (_x, level, m) => { if (level >= 3 && /Uncaught|is not defined|is not a function/.test(m)) bad.push(m); }); wc.on('render-process-gone', (_x, d) => bad.push('gone: ' + d.reason)); wc.on('preload-error', (_x, _p, e) => bad.push(String(e))); });
require('../main.js');
setTimeout(() => end(1, 'SMOKE: timed out'), 90000);
app.whenReady().then(async () => {
  await new Promise((r) => setTimeout(r, 6000));
  const w = BrowserWindow.getAllWindows()[0], run = (s) => w.webContents.executeJavaScript(s, true);
  const one = await run(`({ title: document.title, buttons: document.querySelectorAll('.gate .btn').length, bridge: !!window.tabshark, font: document.fonts.check('20px RB'), node: typeof require })`);
  const two = await run(`Promise.race([S.engine().then(async () => { const f = document.querySelector('#lab iframe').contentWindow; f.TabSharkGate = null; f.TabSharkApp.loadSample(); await new Promise((r) => setTimeout(r, 4000)); return { packets: (f.TabSharkInternals.state.packets || []).length, desktop: !!f.tabshark, isolated: typeof f.require }; }), new Promise((r) => setTimeout(() => r('analyzer did not load'), 45000))])`);
  console.log(JSON.stringify(one), JSON.stringify(two));
  end(one.buttons >= 2 && one.bridge && one.font && one.node === 'undefined' && two.desktop && two.isolated === 'undefined' && !bad.length ? 0 : 1, 'SMOKE: done');
}).catch((e) => end(1, 'SMOKE: ' + e));
