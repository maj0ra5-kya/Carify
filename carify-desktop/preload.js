// Espone all'app Carify solo le funzioni desktop necessarie (vedi carify-app/src/lib/desktop.ts)
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('carifyDesktop', {
  isDesktop: true,
  version: '1.1.0',
  savePdf: (html, fileName) => ipcRenderer.invoke('carify:save-pdf', String(html), String(fileName || '')),
  printHtml: (html) => ipcRenderer.invoke('carify:print', String(html)),
  focus: () => ipcRenderer.send('carify:focus'),
  exportBackup: () => ipcRenderer.invoke('carify:export-backup'),
  importBackup: () => ipcRenderer.invoke('carify:import-backup'),
  // accesso con Google nel browser predefinito: { idToken }, { error: codice } oppure null (annullato / 5 minuti)
  googleSignIn: () => ipcRenderer.invoke('carify:google-sign-in'),
});
