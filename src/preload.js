const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cubicraft', {
  onMenu: (channel, callback) => {
    const allowed = ['menu:new', 'menu:settings', 'menu:room', 'menu:cabinet', 'menu:countertop', 'menu:basic-board', 'menu:basic-shape', 'menu:external-object', 'menu:plinth', 'menu:light', 'menu:lighting', 'menu:fit-object', 'menu:open', 'menu:open-recent', 'menu:save', 'menu:save-as', 'menu:unbanded', 'menu:walls-xray', 'menu:auto-hide-walls', 'menu:front-openings', 'menu:cut-list', 'menu:group', 'menu:ungroup', 'menu:place-on-wall', 'menu:undo', 'menu:redo', 'menu:copy', 'menu:paste', 'menu:duplicate', 'menu:material-library', 'menu:object-library'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (_event, value) => callback(value));
  },
  updateObjectMenu: (canGroup, canUngroup, canPlaceOnWall, canCopy, canPaste) =>
    ipcRenderer.send('object:menu-state', canGroup, canUngroup, canPlaceOnWall, canCopy, canPaste),
  updateEditMenu: (canUndo, canRedo) => ipcRenderer.send('edit:menu-state', canUndo, canRedo),
  openProject: recentPath => ipcRenderer.invoke('project:open', recentPath),
  finishOpenProject: opened => ipcRenderer.invoke('project:finish-open', opened),
  openExternalObject: () => ipcRenderer.invoke('object:open'),
  listCabinetLibrary: () => ipcRenderer.invoke('cabinet-library:list'),
  addCabinetLibraryCategory: (parent, name) => ipcRenderer.invoke('cabinet-library:category', parent, name),
  removeCabinetLibraryCategory: path => ipcRenderer.invoke('cabinet-library:remove-category', path),
  saveCabinetLibrary: (metadata, record) => ipcRenderer.invoke('cabinet-library:save', metadata, record),
  editCabinetLibrary: (id, metadata) => ipcRenderer.invoke('cabinet-library:edit', id, metadata),
  readCabinetLibrary: id => ipcRenderer.invoke('cabinet-library:read', id),
  removeCabinetLibrary: id => ipcRenderer.invoke('cabinet-library:remove', id),
  readCabinetLibraryThumbnail: id => ipcRenderer.invoke('cabinet-library:thumbnail', id),
  saveCabinetLibraryThumbnail: (id, image) => ipcRenderer.invoke('cabinet-library:save-thumbnail', id, image),
  listLibraryObjects: () => ipcRenderer.invoke('library-objects:list'),
  listObjectMetadata: () => ipcRenderer.invoke('library-objects:metadata'),
  saveObjectMetadata: (id, value) => ipcRenderer.invoke('library-objects:save-metadata', id, value),
  readLibraryObject: id => ipcRenderer.invoke('library-objects:read', id),
  saveLibraryObject: (metadata, bytes) => ipcRenderer.invoke('library-objects:save', metadata, bytes),
  readObjectThumbnail: id => ipcRenderer.invoke('library-objects:thumbnail', id),
  saveObjectThumbnail: (id, image) => ipcRenderer.invoke('library-objects:save-thumbnail', id, image),
  saveProject: (objects, saveAs, unit) => ipcRenderer.invoke('project:save', objects, saveAs, unit),
  exportCutList: (rows, unit) => ipcRenderer.invoke('export:cut-list', rows, unit),
  listMaterials: () => ipcRenderer.invoke('materials:list'),
  saveMaterial: record => ipcRenderer.invoke('materials:save', record),
  materialCatalogImage: id => ipcRenderer.invoke('materials:catalog-image', id),
  resetProjectPath: () => ipcRenderer.invoke('project:reset-path'),
  confirmChanges: closing => ipcRenderer.invoke('project:confirm-changes', closing),
  onCloseRequest: callback => { ipcRenderer.on('project:close-requested', () => callback()); },
  finishClose: approved => ipcRenderer.send('project:finish-close', approved),
  projectReady: () => ipcRenderer.send('project:ready')
});
