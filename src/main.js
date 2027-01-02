const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const { createReadStream } = require('node:fs');
const { lstat, mkdir, readFile, rename, unlink, writeFile } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { readProject, writeProject } = require('./project-file');

let mainWindow;
let projectSession;
let recentProjects = [];
let recentWrite = Promise.resolve();
const recentLimit = 10;
const recentFile = () => path.join(app.getPath('userData'), 'recent-projects.json');
const projectFilters = [{ name: 'Projekt CubiCraft', extensions: ['cubi'] }];

function recentPathKey(file) {
  const resolved = path.resolve(file);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

async function loadRecentProjects() {
  try {
    const stored = JSON.parse(await readFile(recentFile(), 'utf8'));
    if (!Array.isArray(stored)) return;
    const seen = new Set();
    for (const file of stored) {
      if (typeof file !== 'string' || !path.isAbsolute(file) || file.includes('\0')) continue;
      const key = recentPathKey(file);
      if (seen.has(key)) continue;
      seen.add(key);
      recentProjects.push(file);
      if (recentProjects.length === recentLimit) break;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Nie udało się odczytać ostatnich projektów.', error.message);
  }
}

function setRecentProjects(files) {
  recentProjects = files;
  buildMenu();
  const stored = JSON.stringify(files) + '\n';
  recentWrite = recentWrite.then(async () => {
    const file = recentFile();
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(temp, stored, { flag: 'wx', mode: 0o600 });
      await rename(temp, file);
    } finally {
      await unlink(temp).catch(() => {});
    }
  }).catch(error => console.warn('Nie udało się zapisać ostatnich projektów.', error.message));
  return recentWrite;
}

async function rememberProject(file) {
  const key = recentPathKey(file);
  if (recentProjects[0] === file) return;
  await setRecentProjects([file, ...recentProjects.filter(other => recentPathKey(other) !== key)].slice(0, recentLimit));
}

function canCloseWindow() {
  return !projectSession.ready || projectSession.allowClose || mainWindow.webContents.isCrashed();
}

function requestClose(quit = false) {
  if (quit) projectSession.quitRequested = true;
  if (projectSession.closePending) return;
  projectSession.closePending = true;
  sendToRenderer('project:close-requested');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    backgroundColor: '#111827',
    icon: path.join(__dirname, 'assets', 'cubicraft-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  projectSession = {};
  mainWindow.on('close', event => {
    if (canCloseWindow()) return;
    event.preventDefault();
    requestClose();
  });
  mainWindow.webContents.on('did-start-navigation', (event) => {
    if (event.isMainFrame && !event.isSameDocument) {
      projectSession = {};
      updateObjectMenu(false, false, false);
      updateEditMenu(false, false);
    }
  });
  mainWindow.webContents.on('did-finish-load', () => {
    const menu = Menu.getApplicationMenu();
    for (const [id, channel] of [['show-unbanded', 'menu:unbanded'], ['walls-xray', 'menu:walls-xray'],
      ['auto-hide-walls', 'menu:auto-hide-walls'], ['front-openings', 'menu:front-openings'],
      ['show-material-library', 'menu:material-library'], ['show-object-library', 'menu:object-library']]) {
      const item = menu?.getMenuItemById(id);
      if (item) mainWindow.webContents.send(channel, item.checked);
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

function sendToRenderer(channel, ...args) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, ...args);
}

function updateObjectMenu(canGroup, canUngroup, canPlaceOnWall, canCopy = false, canPaste = false) {
  const menu = Menu.getApplicationMenu();
  menu.getMenuItemById('group-objects').enabled = canGroup;
  menu.getMenuItemById('ungroup-objects').enabled = canUngroup;
  menu.getMenuItemById('place-on-wall').enabled = canPlaceOnWall;
  for (const prefix of ['', 'object-']) {
    menu.getMenuItemById(prefix + 'copy').enabled = canCopy;
    menu.getMenuItemById(prefix + 'duplicate').enabled = canCopy;
    menu.getMenuItemById(prefix + 'paste').enabled = canPaste;
  }
}

function updateEditMenu(canUndo, canRedo) {
  const menu = Menu.getApplicationMenu();
  menu.getMenuItemById('undo-project').enabled = canUndo;
  menu.getMenuItemById('redo-project').enabled = canRedo;
}

function fromProjectWindow(event) {
  return mainWindow && !mainWindow.isDestroyed() && event.sender === mainWindow.webContents
    && event.senderFrame === mainWindow.webContents.mainFrame;
}

ipcMain.on('object:menu-state', (event, canGroup, canUngroup, canPlaceOnWall, canCopy, canPaste) => {
  if (!fromProjectWindow(event)) return;
  updateObjectMenu(canGroup === true, canUngroup === true, canPlaceOnWall === true, canCopy === true, canPaste === true);
});

ipcMain.on('edit:menu-state', (event, canUndo, canRedo) => {
  if (fromProjectWindow(event)) updateEditMenu(canUndo === true, canRedo === true);
});

ipcMain.on('project:ready', event => {
  if (fromProjectWindow(event)) projectSession.ready = true;
});

ipcMain.on('project:finish-close', (event, approved) => {
  if (!fromProjectWindow(event) || !projectSession.closePending) return;
  const quit = projectSession.quitRequested;
  projectSession.closePending = false;
  projectSession.quitRequested = false;
  if (approved !== true) return;
  projectSession.allowClose = true;
  if (quit) app.quit();
  else mainWindow.close();
});

function handleProjectCommand(channel, handler) {
  ipcMain.handle(channel, (event, ...args) => {
    if (!fromProjectWindow(event)) return null;
    return handler(mainWindow, projectSession, ...args);
  });
}

// The material library is shared between projects, but local to this installation.
const materialStore = require('./material-library-store.cjs');
const materialRoot = () => path.join(app.getPath('userData'), 'material-library');
handleProjectCommand('materials:list', () => materialStore.listMaterials(materialRoot()));
handleProjectCommand('materials:save', (_window, _session, record) => materialStore.saveMaterial(materialRoot(), record));
handleProjectCommand('materials:catalog-image', (_window, _session, id) => materialStore.catalogImage(materialRoot(), id));
const objectStore = require('./object-library-store.cjs');
const objectRoot = () => path.join(app.getPath('userData'), 'object-library');
const cabinetLibrary = require('./cabinet-library-store.cjs');
handleProjectCommand('cabinet-library:list', () => cabinetLibrary.list(objectRoot()));
handleProjectCommand('cabinet-library:category', (_window, _session, parent, name) => cabinetLibrary.addCategory(objectRoot(), parent, name));
handleProjectCommand('cabinet-library:remove-category', (_window, _session, path) => cabinetLibrary.removeCategory(objectRoot(), path));
handleProjectCommand('cabinet-library:save', (_window, _session, metadata, record) => cabinetLibrary.save(objectRoot(), metadata, record));
handleProjectCommand('cabinet-library:edit', (_window, _session, id, metadata) => cabinetLibrary.edit(objectRoot(), id, metadata));
handleProjectCommand('cabinet-library:read', (_window, _session, id) => cabinetLibrary.read(objectRoot(), id));
handleProjectCommand('cabinet-library:remove', (_window, _session, id) => cabinetLibrary.remove(objectRoot(), id));
handleProjectCommand('cabinet-library:thumbnail', (_window, _session, id) => cabinetLibrary.readThumbnail(objectRoot(), id));
handleProjectCommand('cabinet-library:save-thumbnail', (_window, _session, id, image) => cabinetLibrary.saveThumbnail(objectRoot(), id, image));
handleProjectCommand('library-objects:list', () => objectStore.listObjects(objectRoot()));
handleProjectCommand('library-objects:metadata', () => objectStore.listMetadata(objectRoot()));
handleProjectCommand('library-objects:save-metadata', (_window, _session, id, value) => objectStore.saveMetadata(objectRoot(), id, value));
handleProjectCommand('library-objects:read', (_window, _session, id) => objectStore.readObject(objectRoot(), id));
handleProjectCommand('library-objects:save', (_window, _session, metadata, bytes) => objectStore.saveObject(objectRoot(), metadata, bytes));
handleProjectCommand('library-objects:thumbnail', (_window, _session, id) => objectStore.readThumbnail(objectRoot(), id));
handleProjectCommand('library-objects:save-thumbnail', (_window, _session, id, image) => objectStore.saveThumbnail(objectRoot(), id, image));

async function showFileError(window, message, error) {
  if (window.isDestroyed()) return;
  await dialog.showMessageBox(window, { type: 'error', message, detail: error.message });
}

handleProjectCommand('object:open', async window => {
  try {
    const result = await dialog.showOpenDialog(window, {
      title: 'Wybierz model 3D',
      properties: ['openFile'],
      filters: [{ name: 'Modele 3D (DAE, OBJ)', extensions: ['dae', 'obj'] }]
    });
    if (result.canceled || window.isDestroyed()) return null;
    const [file] = result.filePaths;
    const extension = path.extname(file);
    const format = extension.slice(1).toLowerCase();
    if (format !== 'obj' && format !== 'dae') throw new Error('Wybierz plik DAE lub OBJ.');
    const limit = 32 * 1024 * 1024;
    const chunks = [];
    for await (const chunk of createReadStream(file, { end: limit })) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    if (bytes.length > limit) throw new Error('Plik modelu przekracza limit 32 MiB.');
    const utf16 = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : null;
    const text = new TextDecoder(utf16 ?? 'utf-8', { fatal: true }).decode(bytes);
    return { name: path.basename(file, extension), format, text };
  } catch (error) {
    await showFileError(window, 'Nie udało się odczytać modelu.', error);
    return null;
  }
});

async function chooseSavePath(window, previousPath) {
  const result = await dialog.showSaveDialog(window, {
    title: 'Zapisz projekt',
    defaultPath: previousPath ?? 'Projekt.cubi',
    filters: projectFilters
  });
  if (result.canceled) return null;
  if (path.extname(result.filePath).toLowerCase() === '.cubi') return result.filePath;

  const filePath = result.filePath + '.cubi';
  try {
    await lstat(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') return filePath;
    throw error;
  }
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    message: `Zastąpić plik „${path.basename(filePath)}”?`,
    buttons: ['Anuluj', 'Zastąp'],
    defaultId: 0,
    cancelId: 0
  });
  return response === 1 ? filePath : null;
}

handleProjectCommand('project:open', async (window, session, recentPath) => {
  delete session.pendingPath;
  let filePath;
  try {
    if (recentPath !== undefined) {
      if (!recentProjects.includes(recentPath)) return null;
      filePath = recentPath;
    } else {
      const result = await dialog.showOpenDialog(window, {
        title: 'Otwórz projekt',
        defaultPath: session.filePath,
        properties: ['openFile'],
        filters: projectFilters
      });
      if (result.canceled) return null;
      [filePath] = result.filePaths;
    }
    const objects = await readProject(filePath);
    if (window.isDestroyed()) return null;
    session.pendingPath = filePath;
    return { name: path.basename(filePath), objects };
  } catch (error) {
    if (recentPath !== undefined && (error.code === 'ENOENT' || error.code === 'ENOTDIR')) {
      await setRecentProjects(recentProjects.filter(file => file !== recentPath));
    }
    await showFileError(window, 'Nie udało się otworzyć projektu.', error);
    return null;
  }
});

handleProjectCommand('project:finish-open', async (_window, session, opened) => {
  const file = session.pendingPath;
  delete session.pendingPath;
  if (opened === true && file) {
    session.filePath = file;
    await rememberProject(file);
  }
});

handleProjectCommand('project:save', async (window, session, objects, saveAs, unit) => {
  try {
    const filePath = !session.filePath || saveAs
      ? await chooseSavePath(window, session.filePath)
      : session.filePath;
    if (!filePath || window.isDestroyed()) return null;
    await writeProject(filePath, objects, unit);
    if (window.isDestroyed()) return null;
    session.filePath = filePath;
    await rememberProject(filePath);
    return path.basename(filePath);
  } catch (error) {
    await showFileError(window, 'Nie udało się zapisać projektu.', error);
    return null;
  }
});

handleProjectCommand('project:reset-path', (_window, session) => { delete session.filePath; });

handleProjectCommand('project:confirm-changes', async (window, closing) => {
  const { response } = await dialog.showMessageBox(window, {
    type: 'warning',
    message: 'Projekt zawiera niezapisane zmiany.',
    detail: closing === true ? 'Czy zapisać zmiany przed zamknięciem?' : 'Czy zapisać zmiany przed zmianą projektu?',
    buttons: ['Zapisz', 'Nie zapisuj', 'Anuluj'],
    defaultId: 0,
    cancelId: 2,
    noLink: true
  });
  return ['save', 'discard', 'cancel'][response] ?? 'cancel';
});

handleProjectCommand('export:cut-list', async (window, session, rows, unit) => {
  try {
    const { validateRows, writeCutList } = require('./cut-list-ods.cjs');
    validateRows(rows);
    if (!rows.length) {
      await dialog.showMessageBox(window, { type: 'info', message: 'Brak płyt do wyeksportowania.' });
      return false;
    }
    const result = await dialog.showSaveDialog(window, {
      title: 'Eksport rozkroju płyt',
      defaultPath: session.filePath ? `${path.parse(session.filePath).name} - Rozkrój.ods` : 'Rozkrój płyt.ods',
      filters: [{ name: 'Arkusz OpenDocument (LibreOffice Calc)', extensions: ['ods'] }]
    });
    if (result.canceled || window.isDestroyed()) return false;
    let target = result.filePath;
    if (path.extname(target).toLowerCase() !== '.ods') {
      target += '.ods';
      let exists = false;
      try { await lstat(target); exists = true; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (exists) {
        const { response } = await dialog.showMessageBox(window, { type: 'warning',
          message: `Zastąpić plik „${path.basename(target)}”?`, buttons: ['Anuluj', 'Zastąp'], defaultId: 0, cancelId: 0 });
        if (response !== 1) return false;
      }
    }
    await writeCutList(target, rows, unit);
    return true;
  } catch (error) {
    await showFileError(window, 'Nie udało się wyeksportować rozkroju płyt.', error);
    return false;
  }
});

function buildMenu() {
  const previous = Menu.getApplicationMenu();
  const recentNames = recentProjects.map(file => path.basename(file));
  // The renderer handles these keys so text fields keep their own undo and redo.
  const macMenu = process.platform === 'darwin';
  function copyCommands(prefix = '') {
    return [['copy', 'Kopiuj', 'C'], ['paste', 'Wklej…', 'V'], ['duplicate', 'Duplikuj…', 'D']].map(([id, label, key]) => ({
      id: prefix + id, label: macMenu ? label + ' (⌘' + key + ')' : label,
      accelerator: macMenu ? undefined : 'CmdOrCtrl+' + key, registerAccelerator: false,
      enabled: previous?.getMenuItemById(id)?.enabled ?? false, click: () => sendToRenderer('menu:' + id)
    }));
  }
  const template = [
    {
      label: 'Plik',
      submenu: [
        { label: 'Nowy', accelerator: 'CmdOrCtrl+N', click: () => sendToRenderer('menu:new') },
        { label: 'Otwórz…', accelerator: 'CmdOrCtrl+O', click: () => sendToRenderer('menu:open') },
        { label: 'Otwórz ostatnie', id: 'recent-projects', enabled: recentProjects.length > 0,
          submenu: recentProjects.map((file, index) => {
            const name = recentNames[index];
            const label = recentNames.indexOf(name) === recentNames.lastIndexOf(name) ? name : name + ' · ' + path.dirname(file);
            return { label: label.replaceAll('&', '&&'), click: () => sendToRenderer('menu:open-recent', file) };
          }) },
        { type: 'separator' },
        { label: 'Zapisz', accelerator: 'CmdOrCtrl+S', click: () => sendToRenderer('menu:save') },
        { label: 'Zapisz jako…', accelerator: 'CmdOrCtrl+Shift+S', click: () => sendToRenderer('menu:save-as') },
        { type: 'separator' },
        { label: 'Eksport', submenu: [
          { label: 'Rozkrój płyt', click: () => sendToRenderer('menu:cut-list') }
        ] },
        { type: 'separator' },
        { label: 'Ustawienia…', click: () => sendToRenderer('menu:settings') },
        { type: 'separator' },
        { label: 'Zakończ', role: 'quit' }
      ]
    },
    { label: 'Edycja', submenu: [
      { label: macMenu ? 'Cofnij (⌘Z)' : 'Cofnij', id: 'undo-project',
        accelerator: macMenu ? undefined : 'CmdOrCtrl+Z', registerAccelerator: false,
        enabled: previous?.getMenuItemById('undo-project')?.enabled ?? false,
        click: () => sendToRenderer('menu:undo') },
      { label: macMenu ? 'Powtórz (⇧⌘Z)' : 'Powtórz', id: 'redo-project',
        accelerator: macMenu ? undefined : 'CmdOrCtrl+Shift+Z', registerAccelerator: false,
        enabled: previous?.getMenuItemById('redo-project')?.enabled ?? false,
        click: () => sendToRenderer('menu:redo') },
      { type: 'separator' },
      ...copyCommands()
    ] },
    {
      label: 'Wstaw',
      submenu: [
        { label: 'Pomieszczenie', accelerator: 'CmdOrCtrl+Shift+R', click: () => sendToRenderer('menu:room') },
        { label: 'Szafka…', accelerator: 'CmdOrCtrl+Shift+B', click: () => sendToRenderer('menu:cabinet') },
        { label: 'Blat…', click: () => sendToRenderer('menu:countertop') },
        { label: 'Płyta podstawowa…', click: () => sendToRenderer('menu:basic-board') },
        { label: 'Kształt podstawowy…', click: () => sendToRenderer('menu:basic-shape') },
        { label: 'Obiekt…', click: () => sendToRenderer('menu:external-object') },
        { label: 'Cokół', click: () => sendToRenderer('menu:plinth') },
        { label: 'Światło', submenu: [
          { label: 'Punktowe…', click: () => sendToRenderer('menu:light', 'point') },
          { label: 'Reflektor…', click: () => sendToRenderer('menu:light', 'spot') },
          { label: 'Kierunkowe…', click: () => sendToRenderer('menu:light', 'directional') },
          { label: 'Listwa LED', click: () => sendToRenderer('menu:light', 'led') },
          { type: 'separator' },
          { label: 'Oświetlenie otoczenia…', click: () => sendToRenderer('menu:lighting') }
        ] }
      ]
    },
    { label: 'Obiekt', submenu: [
      ...copyCommands('object-'),
      { type: 'separator' },
      { label: macMenu ? 'Grupuj (⌘G)' : 'Grupuj', id: 'group-objects', enabled: previous?.getMenuItemById('group-objects')?.enabled ?? false,
        accelerator: macMenu ? undefined : 'CmdOrCtrl+G', registerAccelerator: false,
        click: () => sendToRenderer('menu:group') },
      { label: macMenu ? 'Rozgrupuj (⇧⌘G)' : 'Rozgrupuj', id: 'ungroup-objects', enabled: previous?.getMenuItemById('ungroup-objects')?.enabled ?? false,
        accelerator: macMenu ? undefined : 'CmdOrCtrl+Shift+G', registerAccelerator: false,
        click: () => sendToRenderer('menu:ungroup') },
      { type: 'separator' },
      { label: 'Wstaw na ścianę', id: 'place-on-wall', enabled: previous?.getMenuItemById('place-on-wall')?.enabled ?? false,
        click: () => sendToRenderer('menu:place-on-wall') },
      { label: 'Wsadź obiekt', click: () => sendToRenderer('menu:fit-object') }
    ] },
    { label: 'Widok', submenu: [
      { label: 'Biblioteka materiałów', type: 'checkbox', id: 'show-material-library',
        checked: previous?.getMenuItemById('show-material-library')?.checked ?? true,
        click: item => sendToRenderer('menu:material-library', item.checked) },
      { label: 'Biblioteka obiektów', type: 'checkbox', id: 'show-object-library',
        checked: previous?.getMenuItemById('show-object-library')?.checked ?? true,
        click: item => sendToRenderer('menu:object-library', item.checked) },
      { type: 'separator' },
      { label: 'Pokaż nieoklejone brzegi', type: 'checkbox', id: 'show-unbanded', checked: previous?.getMenuItemById('show-unbanded')?.checked ?? false,
        click: item => {
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('menu:unbanded', item.checked);
        } },
      { label: 'Pokaż kierunek otwierania frontów', type: 'checkbox', id: 'front-openings',
        checked: previous?.getMenuItemById('front-openings')?.checked ?? false,
        click: item => sendToRenderer('menu:front-openings', item.checked) },
      { label: 'Ściany RTG', type: 'checkbox', id: 'walls-xray', checked: previous?.getMenuItemById('walls-xray')?.checked ?? true,
        click: item => {
          if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('menu:walls-xray', item.checked);
        } },
      { label: 'Automatycznie ukrywaj ściany', type: 'checkbox', id: 'auto-hide-walls',
        checked: previous?.getMenuItemById('auto-hide-walls')?.checked ?? false,
        click: item => sendToRenderer('menu:auto-hide-walls', item.checked) },
      { type: 'separator' }, { role: 'reload' }, { role: 'toggledevtools' }
    ] }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(async () => {
  await loadRecentProjects();
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('before-quit', event => {
  if (!mainWindow || mainWindow.isDestroyed() || canCloseWindow()) return;
  event.preventDefault();
  requestClose(true);
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
