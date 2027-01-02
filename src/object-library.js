import { formatSize } from './display-units.js';
import { cornerSystemModel } from './corner-system-catalog.mjs';
import { validLibraryEntry, validObjectMetadata, defaultObjectMetadata } from './object-library-data.mjs';
import { groupObjectLibrary, objectSubcategory, objectPath, populateObjectSubcategories } from './object-library-tree.mjs';
import { defaultLibraryObjects } from './object-library-presets.js';
import { setupObjectThumbnails } from './object-thumbnail.js';
import { setupCabinetLibrary } from './cabinet-library.js';

export function setupObjectLibrary(workspace, api, { add, insert }) {
  const panel = document.createElement('aside');
  panel.className = 'material-library object-library';
  panel.setAttribute('aria-label', 'Biblioteka obiektów');
  panel.innerHTML = `<div class="material-library-header">
    <h2 hidden>Biblioteka obiektów</h2>
    <button type="button" class="material-icon material-library-toggle" aria-expanded="false" aria-controls="objectLibraryContent"
      aria-label="Rozwiń bibliotekę obiektów" title="Rozwiń bibliotekę obiektów">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
    </button>
  </div>
  <span class="material-library-vertical" aria-hidden="true">BIBLIOTEKA OBIEKTÓW</span>
  <div id="objectLibraryContent" class="material-library-content" hidden>
    <div class="material-library-controls">
      <input type="search" placeholder="Szukaj obiektu…" aria-label="Szukaj obiektu">
      <button type="button" class="outline-button" data-add-object>+ Dodaj model z pliku</button>
      <p class="material-library-status" role="status"></p>
    </div>
    <div class="material-list" aria-label="Lista obiektów"></div>
  </div>`;
  workspace.append(panel);
  const find = selector => panel.querySelector(selector);
  const toggle = find('.material-library-toggle'), heading = find('h2'), vertical = find('.material-library-vertical');
  const content = find('#objectLibraryContent'), search = find('input[type=search]');
  const list = find('.material-list'), status = find('[role=status]'), addButton = find('[data-add-object]');
  const cabinetLibrary = setupCabinetLibrary(api, { insert, status, refresh(clearSearch = false) {
    if (clearSearch) { search.value = ''; collapsedResults.clear(); cabinetLibrary.resetSearch(); }
    render();
  } });
  const expanded = new Set(), collapsedResults = new Set();
  const local = new Map(), overrides = new Map();
  const editor = document.createElement('dialog');
  editor.className = 'modal material-editor object-metadata-editor';
  editor.dataset.objectMetadataEditor = '';
  editor.setAttribute('aria-labelledby', 'objectMetadataTitle');
  editor.innerHTML = `<div class="modal-header"><h2 id="objectMetadataTitle">Edytuj obiekt</h2></div>
    <form>
      <label>Nazwa obiektu<input name="name" required maxlength="255"></label>
      <label>Producent<input name="manufacturer" maxlength="255"></label>
      <label>Kategoria / podkategoria<select name="subcategory" required></select></label>
      <label><input type="checkbox" name="builtIn"> Obiekt do zabudowy</label>
      <p data-error role="alert" hidden></p>
      <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit">Zapisz</button></div>
    </form>`;
  document.body.append(editor);
  const form = editor.querySelector('form'), field = name => form.elements.namedItem(name);
  populateObjectSubcategories(field('subcategory'));
  const submit = form.querySelector('[type=submit]'), cancel = form.querySelector('[data-cancel]');
  const editError = form.querySelector('[data-error]');
  let editing = null, saving = false;
  function openEditor(entry) {
    if (busy || saving || document.querySelector('dialog[open]')) return;
    editing = entry.id;
    field('name').value = entry.name;
    field('manufacturer').value = entry.manufacturer;
    field('builtIn').checked = entry.builtIn;
    field('subcategory').value = objectSubcategory(entry);
    editError.hidden = true;
    editor.showModal();
  }
  cancel.onclick = () => { if (!saving) editor.close(); };
  editor.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  form.onsubmit = async event => {
    event.preventDefault();
    if (!editor.open || editor.inert || saving || !editing) return;
    const value = { name: field('name').value.trim(), manufacturer: field('manufacturer').value.trim(), builtIn: field('builtIn').checked, subcategory: field('subcategory').value };
    if (!validObjectMetadata(value)) {
      editError.textContent = 'Nieprawidłowa nazwa lub producent.'; editError.hidden = false; return;
    }
    saving = submit.disabled = cancel.disabled = true;
    try {
      const saved = await api.saveObjectMetadata(editing, value);
      if (!saved || saved.id !== editing || !validObjectMetadata(saved)) throw new Error('Nie zapisano danych obiektu.');
      overrides.set(editing, saved);
      editor.close(); revealEntry({ ...local.get(editing), ...saved, id: editing, category: saved.subcategory }); render();
    } catch (error) { editError.textContent = error.message; editError.hidden = false; }
    finally { saving = submit.disabled = cancel.disabled = false; }
  };
  const thumbnail = setupObjectThumbnails(api);
  const thumbnailEntries = new WeakMap();
  const observer = new IntersectionObserver(entries => {
    if (!open || panel.hidden) return;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected || target.closest('details:not([open])')) continue;
      observer.unobserve(target);
      thumbnail(thumbnailEntries.get(target)).then(image => {
        if (target.isConnected) target.src = image;
      }).catch(() => {});
    }
  }, { root: list, rootMargin: '100px' });
  let open = false, loaded = false, loading = false, busy = false;
  function revealEntry(entry) {
    const { category, sub, brandKey } = objectPath(entry);
    for (const path of [[category], [category, sub], [category, sub, brandKey]]) expanded.add(JSON.stringify(path));
  }

  function render() {
    observer.disconnect();
    if (!open || panel.hidden) return;
    const query = search.value.trim();
    const records = [...defaultLibraryObjects(), ...local.values()].map(entry => ({
      ...entry, ...(entry.manufacturer === undefined ? defaultObjectMetadata(entry.id, entry.name) : {}),
      ...overrides.get(entry.id)
    }));
    list.replaceChildren();
    const groups = groupObjectLibrary(records, query);
    function appendGroup(node, parent, level) {
      const group = document.createElement('details');
      group.className = 'material-group object-tree-level-' + level;
      group.open = query ? !collapsedResults.has(node.key) : expanded.has(node.key);
      group.addEventListener('toggle', () => {
        if (!group.isConnected) return;
        const state = query ? collapsedResults : expanded;
        if (query ? !group.open : group.open) state.add(node.key);
        else state.delete(node.key);
      });
      const summary = document.createElement('summary');
      summary.className = 'material-group-title';
      summary.textContent = node.label;
      group.append(summary);
      parent.append(group);
      for (const child of node.children ?? []) appendGroup(child, group, level + 1);
      for (const entry of node.entries ?? []) {
        const row = document.createElement('div');
        row.className = 'object-library-row';
        const preview = document.createElement('img');
        preview.className = 'material-thumbnail';
        preview.alt = '';
        preview.decoding = 'async';
        thumbnailEntries.set(preview, entry);
        const description = document.createElement('div');
        description.className = 'material-row-description';
        const name = document.createElement('span'), dimensions = document.createElement('span');
        name.className = 'material-row-name';
        name.textContent = [entry.manufacturer, entry.name].filter(Boolean).join(' ');
        dimensions.className = 'material-row-detail';
        dimensions.textContent = formatSize(entry.dimensions) + (entry.builtIn ? ' · Do zabudowy' : '') + (cornerSystemModel(entry.id) ? ' · Model poglądowy' : '');
        description.append(name, dimensions);
        if (entry.mountingDimensions) {
          const mount = document.createElement('span'); mount.className = 'material-row-detail';
          mount.textContent = 'Korpus (orientacyjnie): ' + formatSize(entry.mountingDimensions); description.append(mount);
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'outline-button';
        button.textContent = cornerSystemModel(entry.id) ? 'Do wnętrza szafki…' : 'Wstaw';
        button.setAttribute('aria-label', button.textContent + ' ' + entry.name);
        button.onclick = async () => {
          if (busy) return;
          busy = button.disabled = true;
          status.textContent = '';
          try { status.textContent = await insert(entry) ?? ''; }
          catch (error) { status.textContent = error.message || 'Nie udało się wstawić modelu.'; }
          finally { busy = button.disabled = false; }
        };
        const edit = document.createElement('button');
        edit.type = 'button'; edit.className = 'material-icon';
        edit.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l5-1L20 8l-5-5L4 14z"/></svg>';
        edit.title = 'Edytuj: ' + entry.name;
        edit.setAttribute('aria-label', edit.title);
        edit.disabled = !loaded;
        edit.onclick = () => openEditor(entry);
        const actions = document.createElement('div');
        actions.className = 'object-library-actions';
        actions.append(edit, button);
        row.append(preview, description, actions);
        group.append(row);
        observer.observe(preview);
      }
    }
    const hasCabinets = cabinetLibrary.render(list, query);
    for (const group of groups) appendGroup(group, list, 0);
    if (!groups.length && !hasCabinets) {
      const empty = document.createElement('p');
      empty.className = 'material-list-empty';
      empty.textContent = 'Nie znaleziono obiektów.';
      list.append(empty);
    }
  }

  async function load() {
    if (loaded || loading) return;
    loading = true;
    try {
      const [entries, metadata] = await Promise.all([api.listLibraryObjects(), api.listObjectMetadata()]);
      if (!Array.isArray(entries) || !entries.every(validLibraryEntry)) throw new Error('Nieprawidłowy katalog modeli.');
      for (const entry of entries) local.set(entry.id, entry);
      for (const entry of metadata) if (validObjectMetadata(entry)) overrides.set(entry.id, entry);
      loaded = true;
      status.textContent = '';
      render();
    } catch (error) {
      status.textContent = 'Nie udało się odczytać własnych modeli. ' + error.message;
    } finally { loading = false; }
  }

  toggle.onclick = () => {
    open = !open;
    panel.classList.toggle('is-open', open);
    content.hidden = heading.hidden = !open;
    vertical.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Zwiń bibliotekę obiektów' : 'Rozwiń bibliotekę obiektów';
    toggle.setAttribute('aria-label', toggle.title);
    if (open) { render(); load(); }
    else observer.disconnect();
  };
  addButton.onclick = () => add();
  search.addEventListener('input', () => { collapsedResults.clear(); cabinetLibrary.resetSearch(); render(); });
  document.addEventListener('cubi-length-unit', render);
  api.onMenu('menu:object-library', visible => {
    panel.hidden = !visible;
    if (visible && open) { render(); load(); }
    else observer.disconnect();
  });
  return Object.assign(entry => {
    local.set(entry.id, entry);
    search.value = '';
    collapsedResults.clear();
    revealEntry({ ...entry, ...defaultObjectMetadata(entry.id, entry.name) });
    render();
  }, { saveCabinet: cabinetLibrary.save });
}
