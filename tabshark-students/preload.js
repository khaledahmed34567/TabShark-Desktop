'use strict';
/* The only bridge between a page and the main process, the same in the app's own page and in the analyzer's frame.
   The analyzer knows these names from the TabShark desktop app. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tabshark', {
  isDesktop: true,
  platform: process.platform,
  setLanguage: (l) => ipcRenderer.send('set-language', l),
  setTheme: () => {},
  openFile: () => ipcRenderer.invoke('open-dialog'),
  onFileOpened: (cb) => { ipcRenderer.on('file-opened', (_e, payload) => cb(payload)); },
  onLink: () => {},
  /* the site's own pages in a window of the app: 'workspace', 'learn', 'ambassadors' */
  openSite: (place) => ipcRenderer.invoke('site-open', String(place || '')),
  siteAccount: (uid) => ipcRenderer.send('site-uid', String(uid || '')),
  /* 'send to my phone' in the menu of that window: the page answers with the words to show there */
  onSiteSend: (cb) => { ipcRenderer.on('site-send', async (_e, id, page) => { let t = ''; try { t = await cb(page); } catch (_) { t = ''; } ipcRenderer.send('site-sent', id, String(t || '')); }); },
  onSiteWho: (cb) => { ipcRenderer.on('site-who', async (_e, id) => { let a = null; try { a = await cb(); } catch (_) { a = null; } ipcRenderer.send('site-who-is', id, a); }); },
  onMenu: () => {},
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  copyText: (text) => ipcRenderer.invoke('copy-text', text),
  exam: (on) => ipcRenderer.invoke('exam', !!on),
  screenshot: () => ipcRenderer.invoke('exam-shot'),
  version: () => ipcRenderer.invoke('version'),
  attention: () => ipcRenderer.invoke('attention')
});
