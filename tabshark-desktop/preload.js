'use strict';
/* Preload: the only bridge between the page and the main process.
   The page never gets Node or Electron APIs, only these members. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tabshark', {
  isDesktop: true,
  platform: process.platform,
  /* ask the main process to show the native "Open" dialog */
  /* tell the main process which language the user chose ('ar' or 'en') */
  setLanguage: (lang) => ipcRenderer.send('set-language', lang),
  /* the theme the user chose, so the update screen before the app opens can match it */
  setTheme: (theme) => ipcRenderer.send('set-theme', theme),
  openFile: () => ipcRenderer.invoke('open-dialog'),
  /* called with { name, data } whenever a capture is opened from the OS */
  onFileOpened: (cb) => { ipcRenderer.on('file-opened', (_e, payload) => cb(payload)); },
  /* called with { go: 'open' | 'account' | 'plans' | 'refresh' } or { go: 'tool', id } from a tabshark:// link */
  onLink: (cb) => { ipcRenderer.on('link', (_e, link) => cb(link)); },
  /* the site's own pages in a window of the app: 'workspace', 'learn', 'ambassadors' */
  openSite: (place) => ipcRenderer.invoke('site-open', String(place || '')),
  siteAccount: (uid) => ipcRenderer.send('site-uid', String(uid || '')),
  /* 'send to my phone' in the menu of that window: the page answers with the words to show there */
  onSiteSend: (cb) => { ipcRenderer.on('site-send', async (_e, id, page) => { let t = ''; try { t = await cb(page); } catch (_) { t = ''; } ipcRenderer.send('site-sent', id, String(t || '')); }); },
  onSiteWho: (cb) => { ipcRenderer.on('site-who', async (_e, id) => { let a = null; try { a = await cb(); } catch (_) { a = null; } ipcRenderer.send('site-who-is', id, a); }); },
  /* open a web link in the system browser, never inside the app window */
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  version: () => ipcRenderer.invoke('version'),
  /* copy text to the system clipboard (the Telegram link code) */
  copyText: (text) => ipcRenderer.invoke('copy-text', text),
  /* while a training file is being solved: the window stays on top and cannot be captured */
  exam: (on) => ipcRenderer.invoke('exam', !!on),
  screenshot: () => ipcRenderer.invoke('exam-shot'),
  /* called with 'sample' | 'close' | 'help' | 'account' | 'features' from the application menu */
  onMenu: (cb) => { ipcRenderer.on('menu', (_e, action) => cb(action)); }
});
