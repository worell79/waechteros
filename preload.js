'use strict';

const { contextBridge, ipcRenderer } = require('electron');

// Schmale, fest definierte Brücke zwischen Oberfläche (Renderer) und
// Hauptprozess. Die Oberfläche bekommt keinen direkten Node-Zugriff.
contextBridge.exposeInMainWorld('waechter', {
  loadState: () => ipcRenderer.invoke('state:load'),
  saveState: (state) => ipcRenderer.invoke('state:save', state),
  exportState: (state) => ipcRenderer.invoke('state:export', state),
  importState: () => ipcRenderer.invoke('state:import'),
  pickAttachment: (docId) => ipcRenderer.invoke('attachment:pick', docId),
  openAttachment: (relPath) => ipcRenderer.invoke('attachment:open', relPath),
  print: () => ipcRenderer.invoke('app:print'),
  toggleFullscreen: () => ipcRenderer.invoke('app:toggle-fullscreen'),
  setFullscreen: (value) => ipcRenderer.invoke('app:set-fullscreen', Boolean(value)),
  getVersion: () => ipcRenderer.invoke('app:version'),
  getDataPath: () => ipcRenderer.invoke('app:data-path'),
  checkUpdate: (token) => ipcRenderer.invoke('app:check-update', token),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
});
