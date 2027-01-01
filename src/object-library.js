import { formatSize } from './display-units.js';
import { objectCategories, validLibraryEntry } from './object-library-data.mjs';
import { defaultLibraryObjects } from './object-library-presets.js';
import { setupObjectThumbnails } from './object-thumbnail.js';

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
  const expanded = new Set(), collapsedResults = new Set();
  const local = new Map();
  const thumbnail = setupObjectThumbnails(api);
  const thumbnailEntries = new WeakMap();
  const observer = new IntersectionObserver(entries => {
    if (!open || panel.hidden) return;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected || !target.closest('details')?.open) continue;
      observer.unobserve(target);
      thumbnail(thumbnailEntries.get(target)).then(image => {
        if (target.isConnected) target.src = image;
      }).catch(() => {});
    }
  }, { root: list, rootMargin: '100px' });
  let open = false, loaded = false, loading = false, busy = false;
  const normalize = value => value.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');

  function render() {
    observer.disconnect();
    if (!open || panel.hidden) return;
    const query = normalize(search.value.trim());
    const records = [...defaultLibraryObjects(), ...local.values()];
    list.replaceChildren();
    let matches = 0;
    for (const [category, label] of Object.entries(objectCategories)) {
      const entries = records.filter(record => record.category === category
        && normalize(record.name + ' ' + label).includes(query));
      if (query && !entries.length) continue;
      matches += entries.length;
      const group = document.createElement('details');
      group.className = 'material-group';
      group.open = query ? !collapsedResults.has(category) : expanded.has(category);
      group.addEventListener('toggle', () => {
        if (!group.isConnected) return;
        const state = query ? collapsedResults : expanded;
        if (query ? !group.open : group.open) state.add(category);
        else state.delete(category);
      });
      const summary = document.createElement('summary');
      summary.className = 'material-group-title';
      summary.textContent = label;
      group.append(summary);
      for (const entry of entries) {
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
        name.textContent = entry.name;
        dimensions.className = 'material-row-detail';
        dimensions.textContent = formatSize(entry.dimensions);
        description.append(name, dimensions);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'outline-button';
        button.textContent = 'Wstaw';
        button.setAttribute('aria-label', 'Wstaw ' + entry.name);
        button.onclick = async () => {
          if (busy) return;
          busy = button.disabled = true;
          status.textContent = '';
          try { status.textContent = await insert(entry) ?? ''; }
          catch (error) { status.textContent = error.message || 'Nie udało się wstawić modelu.'; }
          finally { busy = button.disabled = false; }
        };
        row.append(preview, description, button);
        group.append(row);
        observer.observe(preview);
      }
      list.append(group);
    }
    if (!matches) {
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
      const entries = await api.listLibraryObjects();
      if (!Array.isArray(entries) || !entries.every(validLibraryEntry)) throw new Error('Nieprawidłowy katalog modeli.');
      for (const entry of entries) local.set(entry.id, entry);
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
  search.addEventListener('input', () => { collapsedResults.clear(); render(); });
  document.addEventListener('cubi-length-unit', render);
  api.onMenu('menu:object-library', visible => {
    panel.hidden = !visible;
    if (visible && open) { render(); load(); }
    else observer.disconnect();
  });
  return entry => {
    local.set(entry.id, entry);
    search.value = '';
    collapsedResults.clear();
    expanded.add(entry.category);
    render();
  };
}
