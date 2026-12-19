'use strict';
const path = require('path');
const fs = require('fs');
const { StoreGate, queryStore } = require('./store-update');
const GATE_DIR = path.join(__dirname, 'gate');
const STORE_URI = 'ms-windows-store://pdp/?ProductId=9PMF7SDQF0ZZ';

// A Store build embeds a policy marker separately from app.asar. No environment
// variable or command-line switch can opt a Store build out of this gate.
function needsStoreGate(platform, windowsStore, resourcesPath) {
  return platform === 'win32' && (windowsStore === true || fs.existsSync(path.join(resourcesPath, 'store-gate.json')));
}

/* the language the user picked in the app (main.js saves it to userData/lang.json), or '' if none yet */
function savedTheme(userData) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(userData, 'theme.json'), 'utf8')).theme;
    return v === 'light' || v === 'dark' ? v : '';
  } catch (_) { return ''; }
}
function savedLanguage(userData) {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(userData, 'lang.json'), 'utf8')).lang;
    return v === 'ar' || v === 'en' ? v : '';
  } catch (_) { return ''; }
}

/* Not async on purpose: the caller must hold the very promise the gate publishes its
   final state on. An async wrapper would hand back a different promise, and the state
   behind the decision would be invisible to whoever awaited it. */
function enforceStoreStartup({ app, BrowserWindow, ipcMain, shell, dialog = null, resourcesPath = process.resourcesPath }) {
  if (!needsStoreGate(process.platform, process.windowsStore, resourcesPath)) return true;
  let errorPolicy = 'block';
  try {
    const policy = JSON.parse(fs.readFileSync(path.join(resourcesPath, 'store-gate.json'), 'utf8'));
    if (policy.errorPolicy !== 'block') throw new Error('Invalid policy');
    errorPolicy = policy.errorPolicy;
  } catch (_) { /* Missing/corrupt Store configuration must not silently bypass. */ }
  let gateWindow;
  let finish;
  let settled = false;
  let lastState = null;
  const done = new Promise(resolve => { finish = resolve; });
  const latchPath = path.join(app.getPath('userData'), 'store-update-required.json');
  const gate = new StoreGate({
    installedVersion: app.getVersion(), errorPolicy,
    query: () => {
      const handle = gateWindow.getNativeWindowHandle();
      const hwnd = handle.length === 8 ? handle.readBigUInt64LE().toString() : String(handle.readUInt32LE());
      return queryStore(path.join(resourcesPath, 'native', 'store-update-check.exe'), app.getVersion(), undefined, ['--window-handle', hwnd]);
    },
    readLatch: () => fs.existsSync(latchPath) ? JSON.parse(fs.readFileSync(latchPath, 'utf8')) : null,
    writeLatch: latch => {
      fs.writeFileSync(latchPath + '.tmp', JSON.stringify(latch), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(latchPath + '.tmp', latchPath);
    },
    onChange: state => {
      if (gateWindow && !gateWindow.isDestroyed()) gateWindow.webContents.send('store-gate:state', state);
    }
  });
  gateWindow = new BrowserWindow({
    width: 640, height: 560, useContentSize: true, resizable: false, maximizable: false, show: false,
    title: 'TabShark', backgroundColor: '#121212', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(GATE_DIR, 'preload.js'), sandbox: true,
      contextIsolation: true, nodeIntegration: false, devTools: false
    }
  });
  gateWindow.setMenu(null);
  gateWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  gateWindow.webContents.on('will-navigate', event => event.preventDefault());
  const trusted = event => !gateWindow.isDestroyed() && event.sender === gateWindow.webContents && event.senderFrame === gateWindow.webContents.mainFrame;
  const cleanup = () => {
    ipcMain.removeListener('store-gate:retry', retry);
    ipcMain.removeListener('store-gate:store', openStore);
    ipcMain.removeListener('store-gate:exit', exit);
    ipcMain.removeListener('store-gate:anyway', anyway);
    ipcMain.removeHandler('store-gate:state');
  };
  /* `done` resolves to whether the app may start. The state behind that decision is published on
     the promise itself, before it resolves and before the window closes, so a caller (and the
     Electron smoke test) never has to race the screen to learn why the gate decided what it did. */
  const resolve = (allowed, state) => {
    if (settled) return;
    settled = true;
    cleanup();
    done.finalState = state || lastState || { status: allowed ? 'current' : 'error', allowed: !!allowed };
    finish(allowed);
    if (!gateWindow.isDestroyed()) gateWindow.destroy();
    if (!allowed) app.quit();
  };
  /* The app is already open because the check could not answer: keep asking quietly,
     and offer a confirmed update instead of forcing it on a running session. The
     latch the gate writes makes the next launch require it. */
  const offerUpdate = async () => {
    const ar = savedLanguage(app.getPath('userData')) !== 'en';
    const copy = ar
      ? { message: 'يتوفر تحديث لـ TabShark', detail: 'أغلق التطبيق وحدّثه من متجر Microsoft لتستمر بأحدث نسخة. التحديث مطلوب في التشغيل القادم.', update: 'تحديث الآن', later: 'لاحقاً' }
      : { message: 'A TabShark update is available', detail: 'Close the app and update it from Microsoft Store to get the latest version. The next launch requires it.', update: 'Update now', later: 'Later' };
    let dlg = dialog;
    if (!dlg) { try { dlg = require('electron').dialog; } catch (_) { dlg = null; } }
    if (!dlg || typeof dlg.showMessageBox !== 'function') return;
    try {
      const answer = await dlg.showMessageBox({
        type: 'info', title: 'TabShark', message: copy.message, detail: copy.detail,
        buttons: [copy.update, copy.later], defaultId: 0, cancelId: 1, noLink: true
      });
      if (answer && answer.response === 0) { await shell.openExternal(STORE_URI); app.quit(); }
    } catch (_) { /* the next launch still requires the update */ }
  };
  const retryInBackground = attempt => {
    const delays = [60000, 300000, 900000];
    if (attempt >= delays.length) return;
    const timer = setTimeout(async () => {
      let state = null;
      try { state = await gate.check(); } catch (_) { state = null; }
      if (state && state.status === 'update_available') return offerUpdate();
      retryInBackground(attempt + 1);
    }, delays[attempt]);
    if (timer && typeof timer.unref === 'function') timer.unref();
  };
  const check = async () => {
    let state;
    try { state = await gate.check(); } catch (_) { state = { status: 'error', allowed: true, code: 'gate_error' }; }
    if (settled) return;
    lastState = state;
    // No renderer message can authorize entry. Only the main-process Store
    // query result, combined with the explicit owner-selected policy, can.
    if (state.allowed) {
      resolve(true, state);
      // The check failed: the app is open, and the question is asked again later.
      if (state.status === 'error') retryInBackground(0);
    }
  };
  const retry = event => { if (trusted(event)) check(); };
  const openStore = async event => {
    if (!trusted(event) || gate.state.status === 'checking') return;
    try {
      await shell.openExternal(STORE_URI);
      // Exit fully, not to tray, so Store can replace the running executable.
      resolve(false);
    } catch (_) {
      if (!gateWindow.isDestroyed()) gateWindow.webContents.send('store-gate:open-error');
    }
  };
  const exit = event => { if (trusted(event)) resolve(false); };
  /* The screen's last resort: a person can always get into their own app when the
     check itself is what failed. It never bypasses a confirmed update, because that
     state does not show the button. */
  const anyway = event => { if (trusted(event)) resolve(true); };
  ipcMain.on('store-gate:retry', retry);
  ipcMain.on('store-gate:anyway', anyway);
  ipcMain.on('store-gate:store', openStore);
  ipcMain.on('store-gate:exit', exit);
  ipcMain.handle('store-gate:state', event => trusted(event) ? gate.state : null);
  gateWindow.on('closed', () => { if (!settled) resolve(false); });
  gateWindow.once('ready-to-show', () => { gateWindow.show(); check(); });
  gateWindow.webContents.once('did-fail-load', () => resolve(false));
  const userData = app.getPath('userData');
  gateWindow.loadFile(path.join(GATE_DIR, 'store-gate.html'), { query: { lang: savedLanguage(userData), theme: savedTheme(userData) } })
    .catch(() => resolve(false));
  return done;
}
module.exports = { needsStoreGate, enforceStoreStartup, savedLanguage, savedTheme };
