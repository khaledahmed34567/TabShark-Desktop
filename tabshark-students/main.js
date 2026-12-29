'use strict';
/* TabShark Students: main process. One window, its pages served from inside the app on app://students, a short
   list of things a page may ask for, and everything else refused. */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, clipboard, protocol, session, desktopCapturer, screen, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const takeShot = require('./exam-shot')({ desktopCapturer, screen, systemPreferences });
const siteWindow = require('./site-window');

const ORIGIN = 'app://students';
const ROOT = path.join(__dirname, 'src');
const CAPTURE_RE = /\.(pcap|pcapng|cap)$/i;
const MAX_BYTES = 1.5 * 1024 * 1024 * 1024;
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2', ttf: 'font/ttf', wasm: 'application/wasm', tflite: 'application/octet-stream' };
const NET = 'https://api.tabshark.cv https://api-v1.tabshark.cv https://tabshark.cv https://identitytoolkit.googleapis.com https://securetoken.googleapis.com';
const csp = (engine) => `default-src 'none'; script-src 'self'${engine ? " 'wasm-unsafe-eval'" : ''}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tabshark.cv; font-src 'self' data:; media-src 'self' blob: mediastream:; connect-src 'self' data: blob: ${NET}; worker-src 'self' blob:; frame-src 'self'; base-uri 'self'; form-action 'none'; object-src 'none'`;

let win = null;
const words = () => (lang === 'ar' ? { open: 'فتح ملف التقاط', big: 'الملف كبير جدًا', bigText: 'أكبر حجم للملف 1.5 جيجابايت.', fail: 'الملف معرفش يتفتح' } : { open: 'Open a capture', big: 'File too large', bigText: 'The largest file is 1.5 GB.', fail: 'Could not open the file' });
let lang = 'ar';
const site = siteWindow({ main: () => win, lang: () => lang, shot: takeShot, icon: path.join(__dirname, 'build', 'icon.png'), title: 'TabShark Students' });

/* tabshark-students://<place>: a place in the workspace, the lessons or the ambassadors (the list is in site-window.js).
   The TabShark app answers tabshark://, so somebody with both chooses which one opens. */
let ready = false, pending = '';
function placeFrom(list) { for (const x of list) { const m = /^tabshark-students:\/\/(.+)$/i.exec(String(x || '')); if (m && siteWindow.PLACE_RE.test(m[1])) return m[1]; } return ''; }
function follow(place) { if (!place) return; if (win && ready) site.open(place); else pending = place; }

app.enableSandbox();
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (process.platform === 'win32') app.setAppUserModelId('com.khaledahmed.tabshark.students');

/* a page of ours, and not something it happened to load */
const ours = (e) => !!e.senderFrame && String(e.senderFrame.url).startsWith(ORIGIN + '/');

async function serve(request) {
  const url = new URL(request.url);
  let file = '';
  try { file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))); } catch (_) { return new Response('', { status: 400 }); }
  if (url.host !== 'students' || !file.startsWith(ROOT + path.sep)) return new Response('', { status: 404 });
  try {
    const body = await fs.readFile(file), type = TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
    const headers = { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' };
    if (/\.html$/.test(file)) headers['content-security-policy'] = csp(file.startsWith(path.join(ROOT, 'engine') + path.sep));
    return new Response(body, { status: 200, headers });
  } catch (_) { return new Response('', { status: 404 }); }
}

async function openDialog(frame) {
  const w = words(), res = await dialog.showOpenDialog(win, { title: w.open, properties: ['openFile'], filters: [{ name: 'pcap, pcapng, cap', extensions: ['pcap', 'pcapng', 'cap'] }] });
  const file = !res.canceled && res.filePaths[0];
  if (!file || !CAPTURE_RE.test(file)) return false;
  try {
    if ((await fs.stat(file)).size > MAX_BYTES) { dialog.showErrorBox(w.big, w.bigText); return false; }
    frame.send('file-opened', { name: path.basename(file), data: await fs.readFile(file) });
    return true;
  } catch (err) { dialog.showErrorBox(w.fail, String((err && err.message) || err)); return false; }
}

function bridge() {
  const on = (name, fn) => ipcMain.handle(name, (e, a) => (ours(e) ? fn(e, a) : false));
  on('open-dialog', (e) => openDialog(e.senderFrame));
  on('copy-text', (_e, t) => { clipboard.writeText(String(t == null ? '' : t).slice(0, 20000)); return true; });
  on('open-external', (_e, u) => (typeof u === 'string' && /^https:\/\/[^\s]+$/i.test(u) ? shell.openExternal(u).then(() => true) : false));
  on('version', () => ({ version: app.getVersion(), store: !!process.windowsStore }));
  on('attention', () => { if (win && !win.isFocused()) win.flashFrame(true); return true; });
  /* while a file is being solved: on top of everything and out of screenshots */
  let solving = false;
  on('exam-shot', () => takeShot(win, solving));
  on('exam', (e, yes) => {
    solving = !!yes;
    win.setContentProtection(!!yes); win.setAlwaysOnTop(!!yes, 'screen-saver');
    if (yes) e.sender.once('did-start-navigation', () => { if (win && !win.isDestroyed()) { solving = false; win.setContentProtection(false); win.setAlwaysOnTop(false); } });
    return true;
  });
  ipcMain.on('set-language', (e, v) => { if (ours(e) && (v === 'ar' || v === 'en')) lang = v; });
  ipcMain.on('set-theme', () => { /* one look: light */ });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 880, minWidth: 1020, minHeight: 660, show: false, backgroundColor: '#FAF7F2', title: 'TabShark Students',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden', titleBarOverlay: process.platform === 'darwin' ? false : { color: '#262335', symbolColor: '#FAF7F2', height: 42 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, sandbox: true, spellcheck: false }
  });
  win.once('ready-to-show', () => win.show());
  win.on('focus', () => win.flashFrame(false));
  win.on('closed', () => { win = null; ready = false; const s = site.window(); if (s && !s.isDestroyed()) s.close(); });
  const wc = win.webContents;
  wc.on('did-finish-load', () => { ready = true; const p = pending; pending = ''; follow(p); });
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  const stay = (e, url) => { if (!String(url).startsWith(ORIGIN + '/')) e.preventDefault(); };
  wc.on('will-navigate', stay);
  wc.on('will-frame-navigate', (e) => stay(e, e.url));
  win.loadURL(ORIGIN + '/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } follow(placeFrom(argv)); });
  app.on('open-url', (e, url) => { e.preventDefault(); follow(placeFrom([url])); });
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    /* the picture from the camera, full screen, and a notice when the application is answered. No microphone. */
    const allowed = (p, d) => (p === 'media' ? !((d && (d.mediaTypes || [d.mediaType])) || []).includes('audio') : ['fullscreen', 'clipboard-sanitized-write', 'keyboardLock', 'notifications'].includes(p));
    session.defaultSession.setPermissionRequestHandler((wc, p, done, d) => done(!!win && wc === win.webContents && String((d && d.requestingUrl) || ORIGIN + '/').startsWith(ORIGIN) && allowed(p, d)));
    Menu.setApplicationMenu(app.isPackaged ? null : Menu.buildFromTemplate([{ role: 'viewMenu' }, { role: 'editMenu' }]));
    pending = pending || placeFrom(process.argv);
    if (app.isPackaged && process.platform === 'win32' && !process.windowsStore) { try { app.setAsDefaultProtocolClient('tabshark-students'); } catch (_) { /* the link is a shortcut, not a need */ } }
    bridge(); createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => app.quit());
}
module.exports = { csp, serve };
