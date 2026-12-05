const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopReminder', {
  onNotice: callback => ipcRenderer.on('xm:reminder:notice', (_event, notice) => callback(notice)),
  act: (key, action) => ipcRenderer.invoke('xm:reminder:action', key, action),
});
