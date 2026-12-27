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
  onMenu: () => {},
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  copyText: (text) => ipcRenderer.invoke('copy-text', text),
  exam: (on) => ipcRenderer.invoke('exam', !!on),
  screenshot: () => ipcRenderer.invoke('exam-shot'),
  version: () => ipcRenderer.invoke('version'),
  attention: () => ipcRenderer.invoke('attention')
});
