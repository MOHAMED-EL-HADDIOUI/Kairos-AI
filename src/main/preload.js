// Kairos AI - Preload Script (Secure Bridge)
const { contextBridge, ipcRenderer, shell } = require('electron');

contextBridge.exposeInMainWorld('cvgenie', {
  // File dialogs
  openCV: () => ipcRenderer.invoke('dialog:openCV'),
  saveTex: (name) => ipcRenderer.invoke('dialog:saveTex', name),
  savePDF: (name) => ipcRenderer.invoke('dialog:savePDF', name),

  // File I/O
  writeFile: (path, content, encoding) =>
    ipcRenderer.invoke('fs:writeFile', path, content, encoding),
  readFile: (path, encoding) => ipcRenderer.invoke('fs:readFile', path, encoding),
  mkdir: (path) => ipcRenderer.invoke('fs:mkdir', path),

  // LaTeX
  compileLatex: (texPath) => ipcRenderer.invoke('latex:compile', texPath),
  getPdfBase64: (pdfPath) => ipcRenderer.invoke('latex:getPdfBase64', pdfPath),

  // System
  getTempDir: () => ipcRenderer.invoke('app:getTempDir'),

  // Secure API Key Storage
  getApiKey: () => ipcRenderer.invoke('secure:getApiKey'),
  setApiKey: (key) => ipcRenderer.invoke('secure:setApiKey', key),
  clearApiKey: () => ipcRenderer.invoke('secure:clearApiKey'),

  // Shell
  openExternal: (url) => shell.openExternal(url),

  // Desktop Notifications
  showNotification: (title, body) => ipcRenderer.invoke('notify:show', { title, body }),

  // Window Controls (frameless)
  windowClose: () => ipcRenderer.invoke('window:close'),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
});
