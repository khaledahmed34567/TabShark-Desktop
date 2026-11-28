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
  openFile: () => ipcRenderer.invoke('open-dialog'),
  /* called with { name, data } whenever a capture is opened from the OS */
  onFileOpened: (cb) => { ipcRenderer.on('file-opened', (_e, payload) => cb(payload)); },
  /* called with 'sample' | 'close' | 'help' from the application menu */
  onMenu: (cb) => { ipcRenderer.on('menu', (_e, action) => cb(action)); }
});
