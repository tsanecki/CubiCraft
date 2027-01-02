import { displayLength, formatSize, formatLength, readLength, syncLengthFields } from './display-units.js';
import { cornerSystemModel } from './corner-system-catalog.mjs';
import { cornerSystemFit } from './corner-system.mjs';
import { defaultLibraryObjects } from './object-library-presets.js';
import { setupObjectThumbnails } from './object-thumbnail.js';
import { builtInCatalog, catalogFitError, matchesBuiltIn, selectBuiltIn, cornerCatalogItem } from './built-in-catalog.mjs';

export function setupBuiltInObjectDialog(api) {
  const thumbnail = setupObjectThumbnails(api);
  return function showBuiltInObjectDialog(current, bounds, onSave) {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal material-editor built-in-object-editor';
    dialog.dataset.builtInObjectEditor = '';
    dialog.setAttribute('aria-labelledby', 'builtInObjectTitle');
    dialog.innerHTML = `<div class="modal-header">
      <h2 id="builtInObjectTitle"></h2>
      <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button>
    </div>
    <p class="modal-intro" data-space></p>
    <p class="material-note" data-current hidden></p>
    <label>Szukaj obiektu<input type="search" placeholder="Nazwa, producent lub model…" autofocus></label>
    <label class="built-in-filter"><input type="checkbox" data-only-fitting> Pokaż tylko pasujące obiekty</label>
    <fieldset data-corner-settings hidden>
      <legend>Systemy narożne — podgląd</legend>
      <label>Wysokość górnej półki od dna (poglądowa) <span data-length-unit>mm</span><input data-length="mm" data-corner-height type="number" min="0" step="any" placeholder="Automatycznie"></label>
      <p class="material-note">Puste pole = automatycznie. Kontrola katalogowa i model poglądowy; ruch, rzeczywiste obrysy, zakres regulacji okuć i rewizję produktu należy potwierdzić przed montażem.</p>
    </fieldset>
    <p class="material-library-status" role="status" data-status></p>
    <div class="material-list built-in-list" aria-label="Obiekty do zabudowy"></div>
    <p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="outline-button" data-retry hidden>Odśwież</button>
      <button type="button" class="outline-button" data-cancel>Anuluj</button></div>`;
    const find = selector => dialog.querySelector(selector);
    const search = find('input[type=search]'), only = find('[data-only-fitting]');
    const list = find('.built-in-list'), status = find('[data-status]'), error = find('[data-error]');
    const retry = find('[data-retry]');
    const cornerHeight = find('[data-corner-height]');
    const cornerSettings = find('[data-corner-settings]');
    cornerSettings.hidden = !bounds.cornerContext || (!bounds.cornerContext.fronts.some(front => front.opening === 'fixed') && current?.type !== 'cornerSystem');
    syncLengthFields(dialog);
    if (current?.type === 'cornerSystem' && Number.isFinite(current.upperShelfHeight)) cornerHeight.value = displayLength(current.upperShelfHeight);
    const upperShelfHeight = () => cornerHeight.validity.badInput ? NaN : cornerHeight.value === '' ? 'auto' : readLength(cornerHeight);
    let records = [], busy = false, loading = false, closed = false;
    const previews = new WeakMap();
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || !target.isConnected || closed) continue;
        observer.unobserve(target);
        thumbnail(previews.get(target)).then(image => {
          if (target.isConnected && !closed) target.src = image;
        }).catch(() => { if (target.isConnected) target.alt = 'Brak podglądu'; });
      }
    }, { root: list, rootMargin: '100px' });
    function report(message = '') {
      error.textContent = message;
      error.hidden = !message;
    }
    function setBusy(value) {
      busy = value;
      search.disabled = only.disabled = retry.disabled = cornerHeight.disabled = value;
      for (const button of dialog.querySelectorAll('[data-cancel]')) button.disabled = value;
      for (const button of list.querySelectorAll('button')) button.disabled = value || button.dataset.fits !== 'true';
    }
    function render() {
      observer.disconnect();
      list.replaceChildren();
      const matches = records.map(entry => ({ entry, issue: catalogFitError(entry, bounds, upperShelfHeight()) }))
        .filter(({ entry, issue }) => matchesBuiltIn(entry, search.value) && (!only.checked || !issue));
      status.textContent = `${matches.length} z ${records.length} obiektów do zabudowy`;
      for (const { entry, issue } of matches) {
        const row = document.createElement('div');
        row.className = 'object-library-row built-in-row';
        const image = document.createElement('img');
        image.className = 'material-thumbnail'; image.alt = ''; image.decoding = 'async';
        previews.set(image, entry);
        const description = document.createElement('div'); description.className = 'material-row-description';
        const name = document.createElement('span'); name.className = 'material-row-name';
        name.textContent = [entry.manufacturer, entry.name].filter(Boolean).join(' ');
        const dimensions = document.createElement('span'); dimensions.className = 'material-row-detail';
        dimensions.textContent = formatSize(entry.dimensions) + (entry.mountingDimensions ? " · korpus: " + formatSize(entry.mountingDimensions) + " (orientacyjnie)" : "");
        const fit = document.createElement('span'); fit.className = 'built-in-fit';
        const overhang = (entry.mountingDimensions ?? entry.dimensions)[2] - (bounds.front - bounds.rear);
        fit.dataset.fits = String(!issue);
        const corner = cornerSystemModel(entry.id);
        const result = corner && !issue ? cornerSystemFit(cornerCatalogItem(entry, upperShelfHeight()), bounds) : null;
        if (corner) {
          const door = corner.doorLabel ?? `Front ${corner.door}${corner.maxDoor ? `–${corner.maxDoor}` : ''} mm`;
          const mount = corner.magicCorner ? ' · ' + (corner.mount === 'either' ? 'wyciągany lub zawias' : corner.mount === 'pullout' ? 'wyciągany' : 'na zawiasach') : '';
          dimensions.textContent = `${door}${mount} · ${corner.revision} · model poglądowy`;
        }
        fit.textContent = issue || (result ? (corner.magicCorner
          ? `Wstępnie zgodne · światło ${formatLength(result.opening.width)}${corner.minOpening === null ? ' · brak katalogowego minimum światła' : ''} · ruch niezweryfikowany`
          : `Wstępnie zgodne · A ${formatLength(result.aperture, 'mm')} · światło ${formatLength(result.opening.width)}${result.axleRange ? ' · oś ' + result.axleRange.join('–') + ' mm' : ''} · ruch niezweryfikowany`)
          : overhang > 1e-8 ? `Pasuje · wystaje z tyłu ${formatLength(overhang)}` : 'Pasuje');
        description.append(name, dimensions, fit);
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'outline-button'; button.textContent = current ? 'Wymień' : 'Wstaw';
        button.dataset.fits = String(!issue); button.disabled = Boolean(issue) || busy;
        button.setAttribute('aria-label', button.textContent + ' ' + name.textContent);
        if (issue) button.title = issue;
        button.onclick = async () => {
          if (busy || closed || dialog.inert || issue) return;
          report(); setBusy(true);
          try {
            const item = await selectBuiltIn(entry, bounds, id => api.readLibraryObject(id), crypto.randomUUID().replaceAll('-', ''), upperShelfHeight());
            if (closed || !dialog.open || dialog.inert) return;
            const saveError = onSave(item);
            if (saveError) throw new Error(saveError);
            dialog.close();
          } catch (err) { if (!closed) report(err.message || 'Nie udało się wstawić obiektu.'); }
          finally { if (!closed) setBusy(false); }
        };
        row.append(image, description, button); list.append(row); observer.observe(image);
      }
      if (!matches.length) {
        const empty = document.createElement('p'); empty.className = 'material-list-empty';
        empty.textContent = records.length ? 'Brak obiektów spełniających kryteria.' : 'Brak obiektów oznaczonych jako do zabudowy. Zmień atrybut w bibliotece obiektów.';
        list.append(empty);
      }
    }
    async function load() {
      if (loading || busy || closed) return;
      loading = true; report(); retry.hidden = true;
      search.disabled = only.disabled = true;
      status.textContent = 'Wczytywanie biblioteki obiektów…';
      try {
        const [imported, metadata] = await Promise.all([api.listLibraryObjects(), api.listObjectMetadata()]);
        if (closed) return;
        records = builtInCatalog(defaultLibraryObjects(), imported, metadata);
        render();
      } catch (err) {
        if (!closed) { status.textContent = ''; report(err.message || 'Nie udało się odczytać biblioteki.'); retry.hidden = false; }
      } finally { loading = false; if (!closed) search.disabled = only.disabled = false; }
    }
    find('h2').textContent = current ? 'Wymień obiekt do zabudowy' : 'Wstaw obiekt do zabudowy';
    find('[data-space]').textContent = 'Dostępna przestrzeń (szer. × wys. × gł.): '
      + formatSize([bounds.right - bounds.left, bounds.top - bounds.bottom, bounds.front - bounds.rear])
      + (bounds.openRear ? ' · Obiekt może wystawać z tyłu.' : ' · Głębokość ograniczona.');
    if (current) {
      const note = find('[data-current]'); note.hidden = false;
      const model = current.type === 'cornerSystem' && cornerSystemModel(current.modelId);
      note.textContent = 'Obecny obiekt: ' + (model ? model.manufacturer + ' ' + model.name : [current.manufacturer, current.name].filter(Boolean).join(' ') + ' · ' + formatSize(current.dimensions));
      if (model) search.value = model.family;
    }
    search.addEventListener('input', () => { report(); if (!loading) render(); });
    only.addEventListener('change', () => { report(); if (!loading) render(); });
    cornerHeight.addEventListener('input', () => { report(); if (!loading) render(); });
    const onUnit = () => { if (!loading) render(); };
    document.addEventListener('cubi-length-unit', onUnit);
    retry.onclick = load;
    for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => { if (!busy) dialog.close(); };
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('close', () => { closed = true; observer.disconnect(); document.removeEventListener('cubi-length-unit', onUnit); dialog.remove(); }, { once: true });
    document.body.append(dialog); dialog.showModal(); load();
  };
}
