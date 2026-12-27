'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { EventEmitter } = require('node:events');

/* Regression: after the Store update check passed, its window was destroyed, window-all-closed fired
   with zero windows, and the app quit before the main window was created. */
test('main process does not quit when the update-check window closes before the main window opens', async () => {
  const app = new EventEmitter(); let quits = 0, windows = 0, created = 0; const made = [];
  app.requestSingleInstanceLock = () => true; app.quit = () => { quits++; };
  app.whenReady = () => Promise.resolve(); app.enableSandbox = () => {}; app.setAppUserModelId = () => {}; app.commandLine = { appendSwitch() {} }; app.getVersion = () => '1.1.3'; app.getPath = () => require('os').tmpdir();
  class BW extends EventEmitter {
    constructor() { super(); created++; windows++; made.push(this); this.webContents = new EventEmitter(); this.webContents.setWindowOpenHandler = () => {}; this.webContents.session = { setPermissionRequestHandler() {} }; }
    once() {} loadFile(f, o) { this.loaded = f; this.opts = o || {}; } show() {} isDestroyed() { return false; }
    static getAllWindows() { return new Array(windows); }
  }
  const electron = { app, BrowserWindow: BW, Menu: { buildFromTemplate: () => ({}), setApplicationMenu() {} },
    dialog: { showErrorBox() {} }, ipcMain: { on() {}, handle() {} }, shell: {} };
  const startup = require('../store-startup');
  const origStartup = startup.enforceStoreStartup;
  startup.enforceStoreStartup = async () => { windows = 0; app.emit('window-all-closed'); return true; };
  const origLoad = Module._load;
  Module._load = function (req, ...r) { return req === 'electron' ? electron : origLoad.call(this, req, ...r); };
  delete require.cache[require.resolve('../main.js')];
  try {
    require('../main.js');
    await new Promise(r => setTimeout(r, 30));
    assert.equal(quits, 0, 'app must not quit during startup');
    assert.equal(created, 2, 'the welcome screen and then the main window');
    assert.match(String(made[0].loaded), /welcome\.html$/, 'the welcome screen opens first');
    assert.ok(/^(ar|en)$/.test(made[0].opts.query.lang), 'it is told the language');
    assert.match(String(made[1].loaded), /index\.html$/, 'then the app window');
    windows = 0; app.emit('window-all-closed');
    if (process.platform !== 'darwin') assert.equal(quits, 1, 'normal close still quits');
  } finally {
    Module._load = origLoad; startup.enforceStoreStartup = origStartup;
    delete require.cache[require.resolve('../main.js')];
  }
});
