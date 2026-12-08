const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isElectron: true,
  sendMessage: (channel, data) => ipcRenderer.send(channel, data),
  onMessage: (channel, func) => ipcRenderer.on(channel, (event, ...args) => func(...args)),
  saveRecording: (filename, arrayBuffer) =>
    ipcRenderer.invoke('save-recording', { filename, buffer: Array.from(new Uint8Array(arrayBuffer)) }),
  openDownloadsFolder: () => ipcRenderer.invoke('open-downloads-folder')
});
