'use strict';
/* What the site's pages may ask of the app when they open in its window: who is signed in, and what an exam needs. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('TabSharkWindow', {
  account: () => ipcRenderer.invoke('site-account'),
  exam: (on) => ipcRenderer.invoke('site-exam', !!on),
  screenshot: () => ipcRenderer.invoke('site-shot')
});
