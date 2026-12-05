const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('versionUpdates', {
  invoke: action => ipcRenderer.invoke('xm:update', action),
  onState: callback => ipcRenderer.on('xm:update-state', (_event, state) => callback(state)),
});
