'use strict';
/* TabShark desktop: main process.
   Window, native file dialog, file association (.pcap / .pcapng / .cap), menu. */
const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');

const CAPTURE_RE = /\.(pcap|pcapng|cap)$/i;
const MAX_BYTES = 1.5 * 1024 * 1024 * 1024; /* the page reads the whole file into memory */

let win = null;
let pageReady = false;
let pendingPath = null;

app.enableSandbox();

/* a capture path passed on the command line (Windows and Linux file association) */
function pathFromArgv(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2);
  return args.find((a) => !a.startsWith('-') && CAPTURE_RE.test(a)) || null;
}

async function sendFile(filePath) {
  if (!win || !pageReady) { pendingPath = filePath; return; }
  try {
    const stat = await fs.stat(filePath);
    if (stat.size > MAX_BYTES) {
      dialog.showErrorBox('File too large', 'TabShark loads the whole capture into memory. This file is larger than 1.5 GB.');
      return;
    }
    const data = await fs.readFile(filePath);
    win.webContents.send('file-opened', { name: path.basename(filePath), data });
    app.addRecentDocument(filePath);
  } catch (err) {
    dialog.showErrorBox('Could not open the file', String(err && err.message ? err.message : err));
  }
}

async function openDialog() {
  const res = await dialog.showOpenDialog(win, {
    title: 'Open capture',
    properties: ['openFile'],
    filters: [
      { name: 'Packet captures', extensions: ['pcap', 'pcapng', 'cap'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  if (!res.canceled && res.filePaths[0]) await sendFile(res.filePaths[0]);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600,
    backgroundColor: '#121212', title: 'TabShark', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false
    }
  });
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  win.webContents.on('did-finish-load', () => {
    pageReady = true;
    if (pendingPath) { const p = pendingPath; pendingPath = null; sendFile(p); }
  });
  /* the page is local and self-contained: never navigate away, open web links in the browser */
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) e.preventDefault();
  });
  win.on('closed', () => { win = null; pageReady = false; });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const send = (action) => { if (win) win.webContents.send('menu', action); };
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Open capture...', accelerator: 'CmdOrCtrl+O', click: () => openDialog() },
      { label: 'Load sample capture', click: () => send('sample') },
      { label: 'Close capture', accelerator: 'CmdOrCtrl+W', click: () => send('close') },
      { type: 'separator' },
      isMac ? { role: 'close' } : { role: 'quit' }
    ] },
    { label: 'View', submenu: [
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
      ...(app.isPackaged ? [] : [{ type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }])
    ] },
    { label: 'Help', submenu: [
      { label: 'How to use TabShark', accelerator: 'F1', click: () => send('help') },
      { label: 'About TabShark', click: () => dialog.showMessageBox(win, {
        type: 'info', title: 'About TabShark', message: 'TabShark ' + app.getVersion(),
        detail: 'A PCAP dissector that runs entirely on your device.\nNothing is uploaded.\n\nBuilt by Khaled Ahmed Abdel Razek.'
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
  });

  /* macOS file association: can fire before the app is ready */
  app.on('open-file', (e, p) => { e.preventDefault(); if (win && pageReady) sendFile(p); else pendingPath = p; });

  ipcMain.handle('open-dialog', () => openDialog());

  app.whenReady().then(() => {
    pendingPath = pendingPath || pathFromArgv(process.argv);
    buildMenu();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
