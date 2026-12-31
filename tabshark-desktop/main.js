'use strict';
/* TabShark desktop: main process.
   Window, native file dialog, file association (.pcap / .pcapng / .cap), menu. */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell, clipboard, desktopCapturer, screen, systemPreferences } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const { enforceStoreStartup } = require('./store-startup');
const takeShot = require('./exam-shot')({ desktopCapturer, screen, systemPreferences });
const siteWindow = require('./site-window');

const CAPTURE_RE = /\.(pcap|pcapng|cap)$/i;
const MAX_BYTES = 1.5 * 1024 * 1024 * 1024; /* the page reads the whole file into memory */

let win = null;
let pageReady = false;
let pendingPath = null;
let lang = 'en';
const site = siteWindow({ main: () => win, lang: () => lang, shot: takeShot, icon: path.join(__dirname, 'build', 'icon.png'), title: 'TabShark' });
/* true until the main window exists: closing the update-check window must not quit the app (that was the open-then-close bug) */
let starting = true;

/* the language the user chose in the app is kept in userData/lang.json so the menu and the update screen can use it */
const LANG_FILE = () => path.join(app.getPath('userData'), 'lang.json');
/* the first launch is marked once the app window has loaded, so the welcome screen can greet a new
   person instead of saying "welcome back" to someone who has never opened the app */
const SEEN_FILE = () => path.join(app.getPath('userData'), 'seen.json');
function isFirstRun() { try { fsSync.accessSync(SEEN_FILE()); return false; } catch (_) { return true; } }
function markSeen() { try { fsSync.mkdirSync(app.getPath('userData'), { recursive: true }); fsSync.writeFileSync(SEEN_FILE(), JSON.stringify({ first: new Date().toISOString() }), 'utf8'); } catch (_) { /* only the greeting depends on it */ } }
/* the theme the user chose in the app, kept the same way so the update screen can match it */
const THEME_FILE = () => path.join(app.getPath('userData'), 'theme.json');
function loadLang() {
  try { const v = JSON.parse(fsSync.readFileSync(LANG_FILE(), 'utf8')).lang; if (v === 'ar' || v === 'en') lang = v; } catch (_) { /* none yet */ }
}
function saveLang(v) {
  try { fsSync.mkdirSync(app.getPath('userData'), { recursive: true }); fsSync.writeFileSync(LANG_FILE(), JSON.stringify({ lang: v }), 'utf8'); } catch (_) { /* menu still follows this session */ }
}
const MENU_AR = {
  file: 'ملف', open: 'فتح ملف التقاط...', sample: 'تحميل ملف تجريبي', close: 'إغلاق الملف', quit: 'خروج',
  view: 'عرض', help: 'مساعدة', howto: 'كيفية استخدام TabShark', about: 'حول TabShark',
  account: 'الحساب', features: 'الميزات',
  aboutDetail: 'محلل ملفات PCAP يعمل بالكامل على جهازك.\nلا يتم رفع أي شيء.\n\nتطوير خالد أحمد عبد الرازق.',
  tooLargeTitle: 'الملف كبير جدًا', tooLarge: 'يحمّل TabShark الملف كاملًا في الذاكرة. هذا الملف أكبر من 1.5 جيجابايت.', openFail: 'تعذّر فتح الملف'
};
const tr = (key, en) => (lang === 'ar' && MENU_AR[key]) || en;

app.enableSandbox();

/* a capture path passed on the command line (Windows and Linux file association) */
function pathFromArgv(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  return args.find((a) => !a.startsWith('-') && CAPTURE_RE.test(a)) || null;
}

/* tabshark:// links from the site. A link can name one of these words, or a place in the workspace, the lessons or the
   ambassadors by its id (site-window.js has that list), and nothing else: it never carries a file, an address or a
   command, and whatever does not match is dropped here. */
const LINK_RE = /^tabshark:\/\/(open|account|plans|refresh|tool\/([a-z][a-z0-9]{1,30}))\/?$/i;
let pendingLink = null;
function linkFrom(text) {
  const m = LINK_RE.exec(String(text || ''));
  if (!m) { const p = /^tabshark:\/\/(.+)$/i.exec(String(text || '')); return p && siteWindow.PLACE_RE.test(p[1]) ? { go: 'site', place: p[1] } : null; }
  return m[2] ? { go: 'tool', id: m[2].toLowerCase() } : { go: m[1].toLowerCase() };
}
function linkFromArgv(argv) { return argv.map(linkFrom).find(Boolean) || null; }
function sendLink(link) {
  if (!link) return;
  if (win && link.go !== 'site') { if (win.isMinimized()) win.restore(); win.focus(); }
  if (!win || !pageReady) { pendingLink = link; return; }
  if (link.go === 'site') site.open(link.place); else win.webContents.send('link', link);
}

async function sendFile(filePath) {
  if (!win || !pageReady) { pendingPath = filePath; return; }
  try {
    const stat = await fs.stat(filePath);
    if (stat.size > MAX_BYTES) {
      dialog.showErrorBox(tr('tooLargeTitle', 'File too large'), tr('tooLarge', 'TabShark loads the whole capture into memory. This file is larger than 1.5 GB.'));
      return;
    }
    const data = await fs.readFile(filePath);
    win.webContents.send('file-opened', { name: path.basename(filePath), data });
    app.addRecentDocument(filePath);
  } catch (err) {
    dialog.showErrorBox(tr('openFail', 'Could not open the file'), String(err && err.message ? err.message : err));
  }
}

/* a web link the page asks for opens in the system browser, not inside the app window */
/* the copy button on the in-app account page: the page has no Node access, so it asks here */
ipcMain.handle('copy-text', (_e, text) => { clipboard.writeText(String(text == null ? '' : text).slice(0, 4096)); return true; });

const inExam = new WeakSet();
ipcMain.handle('exam-shot', (e) => { const win = BrowserWindow.fromWebContents(e.sender); return takeShot(win, !!win && inExam.has(win)); });
ipcMain.handle('exam', (e, on) => {
  const win = BrowserWindow.fromWebContents(e.sender); if (!win) return false;
  if (on) inExam.add(win); else inExam.delete(win);
  win.setContentProtection(!!on); win.setAlwaysOnTop(!!on, 'screen-saver');
  /* a page that is reloaded in the middle starts from an ordinary window again */
  if (on) e.sender.once('did-start-navigation', () => { if (!win.isDestroyed()) { inExam.delete(win); win.setContentProtection(false); win.setAlwaysOnTop(false); } });
  return true;
});
ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('open-external', (_e, url) => {
  if (typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url)) return shell.openExternal(url);
  return false;
});

async function openDialog() {
  const res = await dialog.showOpenDialog(win, {
    title: tr('open', 'Open capture').replace('...', ''),
    properties: ['openFile'],
    filters: [
      { name: 'Packet captures', extensions: ['pcap', 'pcapng', 'cap'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  if (!res.canceled && res.filePaths[0]) await sendFile(res.filePaths[0]);
}

/* The welcome screen: shown on every launch, before the main window, and never able to
   hold the app back - a failed load or a slow main window closes it, it never waits. */
let splash = null, splashAt = 0, splashCap = null;

function createSplash() {
  try {
    splash = new BrowserWindow({
      width: 480, height: 320, frame: false, resizable: false, movable: true, center: true,
      show: true, backgroundColor: '#262335', title: 'TabShark', skipTaskbar: true,
      webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
    });
    splashAt = Date.now();
    let first = false; try { first = isFirstRun(); } catch (_) { first = false; }
    splash.loadFile(path.join(__dirname, 'src', 'welcome.html'), { query: { lang: lang || 'en', first: first ? '1' : '0' } });
    /* a missing or broken asset closes the welcome screen instead of leaving an empty box */
    splash.webContents.on('did-fail-load', () => closeSplash());
    splash.on('closed', () => { splash = null; });
    splashCap = setTimeout(() => { closeSplash(); if (win && !win.isVisible()) win.show(); }, 10000);
    if (splashCap.unref) splashCap.unref();
  } catch (_) { splash = null; }
}

function closeSplash() {
  if (splashCap) { clearTimeout(splashCap); splashCap = null; }
  const s = splash;
  splash = null;
  if (s && !s.isDestroyed()) s.close();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: '#262335', title: 'TabShark', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false
    }
  });
  win.once('ready-to-show', () => {
    /* the welcome screen stays just long enough not to flash, then hands over to the app */
    const wait = splash ? Math.max(0, 900 - (Date.now() - splashAt)) : 0;
    if (splash) setTimeout(() => { closeSplash(); win.show(); }, wait);
    else win.show();
  });
  /* The page may use the camera, and only the picture: the training library asks for it while a file is being
     solved. The microphone and everything else a page can ask for stay refused, apart from full screen and
     writing to the clipboard. */
  const allowed = (permission, details) => {
    if (permission === 'media') { const t = (details && (details.mediaTypes || [details.mediaType])) || []; return !t.includes('audio'); }
    return ['fullscreen', 'clipboard-sanitized-write', 'keyboardLock'].includes(permission);
  };
  win.webContents.session.setPermissionRequestHandler((_wc, permission, done, details) => done(allowed(permission, details)));
  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  win.webContents.on('did-finish-load', () => {
    pageReady = true;
    markSeen();
    if (pendingPath) { const p = pendingPath; pendingPath = null; sendFile(p); }
    if (pendingLink) { const l = pendingLink; pendingLink = null; sendLink(l); }
  });
  /* the page is local and self-contained: never navigate away, open web links in the browser */
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  win.on('closed', () => { win = null; pageReady = false; const s = site.window(); if (s && !s.isDestroyed()) s.close(); });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const send = (action) => { if (win) win.webContents.send('menu', action); };
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: tr('file', 'File'), submenu: [
      { label: tr('open', 'Open capture...'), accelerator: 'CmdOrCtrl+O', click: () => openDialog() },
      { label: tr('sample', 'Load sample capture'), click: () => send('sample') },
      { label: tr('close', 'Close capture'), accelerator: 'CmdOrCtrl+W', click: () => send('close') },
      { type: 'separator' },
      isMac ? { role: 'close' } : { role: 'quit', label: tr('quit', 'Quit') }
    ] },
    { label: tr('view', 'View'), submenu: [
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
      ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }])
    ] },
    { label: tr('help', 'Help'), submenu: [
      { label: tr('howto', 'How to use TabShark'), accelerator: 'F1', click: () => send('help') },
      { type: 'separator' },
      { label: tr('account', 'Account'), click: () => send('account') },
      { label: tr('features', 'Features'), click: () => send('features') },
      { label: tr('about', 'About TabShark'), click: () => dialog.showMessageBox(win, {
        type: 'info', title: tr('about', 'About TabShark'), message: 'TabShark ' + app.getVersion(),
        detail: tr('aboutDetail', 'A PCAP dissector that runs entirely on your device.\nNothing is uploaded.\n\nBuilt by Khaled Ahmed Abdel Razek.')
      }) }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/* one window only: opening another capture reuses it */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
    const p = pathFromArgv(argv);
    if (p) sendFile(p);
    sendLink(linkFromArgv(argv));
  });

  /* macOS file association: can fire before the app is ready */
  app.on('open-file', (e, p) => { e.preventDefault(); if (win && pageReady) sendFile(p); else pendingPath = p; });

  /* macOS hands a tabshark:// link over here; Windows and Linux put it on the command line */
  app.on('open-url', (e, url) => { e.preventDefault(); sendLink(linkFrom(url)); });

  ipcMain.handle('open-dialog', () => openDialog());
  /* the page tells us which language the user picked, so the menu and the update screen match */
  ipcMain.on('set-language', (event, v) => {
    if (!win || event.sender !== win.webContents || (v !== 'ar' && v !== 'en')) return;
    lang = v; saveLang(v); buildMenu();
  });
  ipcMain.on('set-theme', (event, v) => {
    if (!win || event.sender !== win.webContents || (v !== 'light' && v !== 'dark')) return;
    try { fsSync.mkdirSync(app.getPath('userData'), { recursive: true }); fsSync.writeFileSync(THEME_FILE(), JSON.stringify({ theme: v })); } catch (_) { /* the screen falls back to dark */ }
  });

  app.whenReady().then(async () => {
    /* Store builds: the app does not open until Microsoft Store confirms this is the latest version */
    try {
      if (!(await enforceStoreStartup({ app, BrowserWindow, ipcMain, shell }))) return;
    } catch (_) {
      dialog.showErrorBox('TabShark', 'Could not run the Microsoft Store update check. Please open the app again.\nتعذّر فحص التحديث. افتح التطبيق مرة أخرى.');
      app.quit();
      return;
    }
    loadLang();
    pendingPath = pendingPath || pathFromArgv(process.argv);
    pendingLink = pendingLink || linkFromArgv(process.argv);
    /* the installed app answers the site's "Open in the app" button; the Store and macOS packages declare it themselves */
    if (app.isPackaged && process.platform === 'win32' && !process.windowsStore) { try { app.setAsDefaultProtocolClient('tabshark'); } catch (_) { /* the button is a shortcut, not a need */ } }
    buildMenu();
    createSplash();
    createWindow();
    starting = false;
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { if (!starting && process.platform !== 'darwin') app.quit(); });
}
