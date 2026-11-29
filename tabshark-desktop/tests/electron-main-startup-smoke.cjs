'use strict';
// Real Electron run of the real main.js. The Store gate is replaced by a stub that opens a
// window, closes it and says "allowed", like a passed update check. The app must stay open
// and show its main window. Regression test for the open-then-close bug.
const Module = require('node:module');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const electron = require('electron');
const { app, BrowserWindow } = electron;
app.setPath('userData', path.join(os.tmpdir(), 'tabshark-main-smoke-' + process.pid));
const root = path.join(__dirname, '..');
const gatePath = path.join(root, 'store-startup.js');
const origLoad = Module._load;
let quits = 0;
const origQuit = app.quit.bind(app);
app.quit = () => { quits++; };
Module._load = function (request, parent, ...rest) {
  const resolved = (() => { try { return Module._resolveFilename(request, parent); } catch (_) { return ''; } })();
  if (resolved === gatePath) {
    return { enforceStoreStartup: async () => {
      const gate = new BrowserWindow({ show: false });
      await gate.loadURL('about:blank');
      gate.destroy();
      return true;
    } };
  }
  return origLoad.call(this, request, parent, ...rest);
};
const timeout = setTimeout(() => { console.error('main startup smoke timed out'); app.exit(1); }, 60000);
require(path.join(root, 'main.js'));
(async () => {
  await app.whenReady();
  await new Promise(r => setTimeout(r, 6000));
  const wins = BrowserWindow.getAllWindows();
  assert.equal(wins.length, 1, 'main window must exist after the update check window closed');
  assert.equal(quits, 0, 'app must not quit during startup');
  assert.match(wins[0].getTitle() || 'TabShark', /TabShark/);
  clearTimeout(timeout);
  console.log('Real Electron main.js stayed open after the update check window closed.');
  app.exit(0);
})().catch(e => { console.error(e); app.exit(1); });
