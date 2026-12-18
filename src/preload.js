const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cubicraft', {
  onMenu: (channel, callback) => {
    const allowed = ['menu:new', 'menu:room', 'menu:cabinet', 'menu:open', 'menu:save', 'menu:save-as'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, () => callback());
  },
  openProject: () => ipcRenderer.invoke('project:open'),
  saveProject: (objects, saveAs) => ipcRenderer.invoke('project:save', objects, saveAs),
  resetProjectPath: () => ipcRenderer.invoke('project:reset-path'),
  confirmDiscard: () => ipcRenderer.invoke('project:confirm-discard')
});
