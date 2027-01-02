import { effectiveDrawerLength } from './drawer-length.mjs';
import { cornerSystemModel } from './corner-system-catalog.mjs';
import { cornerSystemFit } from './corner-system.mjs';
import { isAutomaticDrawer } from './drawer-nominal-length.mjs';
import { setupBuiltInObjectDialog } from './built-in-object-dialog.js';
import { displayLength, formatLength, formatSize, readLength, readLengthList, writeLengthList } from './display-units.js';
import { cabinetIssue, divisionCount, interiorBounds, interiorEdges, interiorItemsError, interiorPanelAxes } from './project-data.mjs';
import { showDivisionDialog } from './cabinet-division-dialog.js';
import { showAntaroDialog } from './antaro-dialog.js';
import { showTandemDialog } from './tandem-dialog.js';
import { showBallBearingDialog } from './ball-bearing-dialog.js';
import { ballBearingRunners } from './ball-bearing-drawer.mjs';
import { defaultShelfSideClearance } from './shelf-clearance.mjs';

export function describeItem(item, bounds) {
    if (item.type === 'cornerSystem') {
      const model = cornerSystemModel(item.modelId);
      const error = bounds && cornerSystemFit(item, bounds).error;
      return (model ? model.manufacturer + ' ' + model.name : 'Nieznany system narożny') + (error ? ' · ' + error : '');
    }
    const automatic = isAutomaticDrawer(item);
    const actual = automatic && bounds ? effectiveDrawerLength(bounds, item) : null;
    const length = () => automatic ? (actual === null ? (bounds ? 'Automatyczna (brak pasującej)' : 'Automatyczna')
      : `Automatyczna (${formatLength(actual, 'mm')})`) : formatLength(item.nominalLength, 'mm');
    const box = () => automatic ? `${formatLength(item.height, 'mm')} × ${length()}`
      : formatSize([item.height, item.nominalLength], 'mm');
    if (item.type === 'libraryObject') return [item.manufacturer, item.name].filter(Boolean).join(' ') + ' · ' + formatSize(item.dimensions);
    if (['tandem','movento'].includes(item.type) && item.variant === 'tray') return `${item.type.toUpperCase()} · tacka ${item.runnerModel} · ${length()} · płyta ${formatLength(item.thickness, 'mm')}`;
    const internal=item.innerFront?' · wewnętrzna':'';
    if (item.type === 'movento') return `MOVENTO ${item.runnerModel}${internal} · ${box()} · płyta ${formatLength(item.thickness, 'mm')}`;
    if (item.type === 'tandem') return `TANDEM${internal} · ${box()} · płyta ${formatLength(item.thickness, 'mm')}`;
    if (item.type === 'ballBearing') return `GTV ${ballBearingRunners[item.mechanism].name}${internal} · ${box()}`;
    if (item.type === 'antaro') return `TANDEMBOX antaro${item.internal ? ' · wewnętrzna' : ''} · ${item.height} · ${length()}`;
    if (item.type === 'division') return 'Podział wnętrza · ' + divisionCount(item) + ' części';
    if (item.type === 'panel') return item.axis ? 'Płyta · ' + formatLength(item.thickness) : 'Płyta · grubość z podziału';
    return 'Półki · ' + (item.mode === 'equal' ? item.count : item.gaps.length - 1);
  }

export function setupEquipmentDialogs(shelfDialog, panelDialog, api) {
  const showBuiltInObjectDialog = setupBuiltInObjectDialog(api);
  const shelfForm = shelfDialog.querySelector('form');
  const shelfError = shelfDialog.querySelector('#shelfError');
  const field = (name) => shelfForm.elements.namedItem(name);
  let shelfEditor;

  function describeSpace(bounds) {
    const sizes = [bounds.right - bounds.left, bounds.top - bounds.bottom, bounds.front - bounds.rear];
    return 'Dostępna przestrzeń (szer. × wys. × gł.) ' + formatSize(sizes);
  }

  const panelForm = panelDialog.querySelector('form');
  const panelField = name => panelForm.elements.namedItem(name);
  const panelError = panelDialog.querySelector('[data-error]');

  function updatePanelFields() {
    const labels = { x: 'Odsunięcie od lewej krawędzi', y: 'Odsunięcie od dołu', z: 'Odsunięcie od przodu' };
    panelDialog.querySelector('[data-panel-offset-label]').textContent = labels[panelField('axis').value];
  }

  panelForm.addEventListener('input', () => { panelError.hidden = true; updatePanelFields(); });
  for (const button of panelDialog.querySelectorAll('[data-cancel]')) button.onclick = () => panelDialog.close();

  function editPanel(item, bounds, boardThickness, onSave, divisionAxis) {
    const divided = Boolean(divisionAxis);
    const axis = divisionAxis ? interiorPanelAxes[divisionAxis] : item?.axis ?? 'x';
    const spans = { x: bounds.right - bounds.left, y: bounds.top - bounds.bottom, z: bounds.front - bounds.rear };
    const thickness = divided ? spans[axis] : item?.thickness ?? Math.min(boardThickness, spans[axis]);
    panelField('axis').value = axis;
    panelField('axis').disabled = divided;
    panelDialog.querySelector('[data-panel-axis-label]').textContent = divided ? 'Orientacja z podziału' : 'Orientacja';
    panelField('thickness').value = displayLength(divided ? Number(thickness.toFixed(8)) : thickness);
    panelField('thickness').readOnly = divided;
    panelDialog.querySelector('[data-panel-thickness-label]').textContent = divided ? 'Grubość z podziału' : 'Grubość';
    panelField('offset').value = displayLength(item?.offset ?? (spans[axis] - thickness) / 2);
    panelField('offset').disabled = divided;
    panelField('offset').closest('label').hidden = divided;
    panelField('grainRotated').checked = item?.grainRotated ?? false;
    panelDialog.querySelector('h2').textContent = item ? 'Edytuj płytę' : 'Dodaj płytę';
    panelDialog.querySelector('[data-net-size]').textContent = describeSpace(bounds);
    panelError.hidden = true;
    updatePanelFields();
    panelForm.onsubmit = event => {
      event.preventDefault();
      if (!panelDialog.open || panelDialog.inert) return;
      const result = {
        type: 'panel', ...(!divided && {
          axis: panelField('axis').value,
          thickness: readLength(panelField('thickness')),
          offset: readLength(panelField('offset'))
        }),
        grainRotated: panelField('grainRotated').checked
      };
      const error = interiorItemsError([result], bounds, divisionAxis);
      if (error) {
        panelError.textContent = error;
        panelError.hidden = false;
        return;
      }
      panelDialog.close();
      onSave(result);
    };
    panelDialog.showModal();
    panelField(divided ? 'grainRotated' : 'offset').focus();
  }

  function updateShelfFields() {
    const manual = field('mode').value === 'manual';
    shelfDialog.querySelector('#shelfGapsField').hidden = !manual;
    shelfDialog.querySelector('#shelfGapsHint').hidden = !manual;
    shelfDialog.querySelector('#shelfCountField').hidden = manual;
    field('gaps').disabled = !manual;
    field('count').disabled = manual;
  }

  function editShelves(item, bounds, boardThickness, onSave) {
    if (shelfDialog.open) return;
    const initialThickness = item?.thickness ?? boardThickness;
    const initialClearance = item ? (item.sideClearance ?? 0)
      : Math.min(defaultShelfSideClearance, Math.max(0, (bounds.right - bounds.left) / 4));
    shelfEditor = { item, bounds, onSave };
    shelfDialog.querySelector('#cabinetShelfTitle').textContent = item ? 'Edytuj półki' : 'Dodaj półki';
    shelfForm.reset();
    field('thickness').value = displayLength(initialThickness);
    field('sideClearance').max = displayLength(Math.max(0, Math.min(2000, (bounds.right - bounds.left) / 2)));
    field('sideClearance').value = displayLength(initialClearance);
    if (item) {
      field('mode').value = item.mode;
      if (item.mode === 'equal') field('count').value = item.count;
      else field('gaps').value = writeLengthList(item.gaps);
    }
    shelfDialog.querySelector('#shelfNetSize').textContent = describeSpace(bounds);
    updateShelfFields();
    shelfError.hidden = true;
    shelfDialog.showModal();
  }

  shelfForm.addEventListener('input', () => {
    shelfError.hidden = true;
    updateShelfFields();
  });
  shelfForm.addEventListener('change', updateShelfFields);
  shelfForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!shelfDialog.open || shelfDialog.inert) return;
    const { item: existing, bounds, onSave } = shelfEditor;
    const thickness = readLength(field('thickness'));
    const sideClearance = readLength(field('sideClearance'));
    const mode = field('mode').value;
    const item = mode === 'manual'
      ? { type: 'shelves', mode, thickness, sideClearance, gaps: readLengthList(field('gaps').value) }
      : { type: 'shelves', mode, thickness, sideClearance, count: field('count').valueAsNumber };
    const error = interiorItemsError([item], bounds);
    if (error) {
      shelfError.textContent = error;
      shelfError.hidden = false;
      return;
    }
    shelfDialog.close();
    onSave(item);
  });
  for (const id of ['closeCabinetShelf', 'cancelCabinetShelf']) {
    shelfDialog.querySelector('#' + id).addEventListener('click', () => shelfDialog.close());
  }

  return function editEquipment(type, item, bounds, boardThickness, onSave, divisionAxis) {
    if (type === 'libraryObject' || type === 'cornerSystem') showBuiltInObjectDialog(item, bounds, onSave);
    if (type === 'panel') editPanel(item, bounds, boardThickness, onSave, divisionAxis);
    if (type === 'tandem' || type === 'movento') showTandemDialog(item, bounds, describeSpace, onSave, type);
    if (type === 'ballBearing') showBallBearingDialog(item, bounds, boardThickness, describeSpace, onSave);
    if (type === 'antaro') showAntaroDialog(item, bounds, describeSpace, onSave);
    if (type === 'shelves') editShelves(item, bounds, boardThickness, onSave);
    if (type === 'division') {
      const openChild = (childType, child, childBounds, saveChild, childDivisionAxis) =>
        editEquipment(childType, child, childBounds, boardThickness, saveChild, childDivisionAxis);
      showDivisionDialog(item, bounds, { editEquipment: openChild, describeItem, describeSpace, onSave });
    }
  };
}

export function setupCabinetInterior(dialog, { readCabinet, showIssue, editEquipment }) {
  const parentForm = dialog.querySelector('form');
  const addButton = dialog.querySelector('#addInteriorItem');
  const editButton = dialog.querySelector('#editInteriorItem');
  const list = dialog.querySelector('#interiorItemList');
  const marginField = (edge) => parentForm.elements.namedItem('interiorMargin' + edge[0].toUpperCase() + edge.slice(1));
  let items = [];

  function read() {
    return {
      margins: Object.fromEntries(interiorEdges.map(edge => [edge, readLength(marginField(edge))])),
      items
    };
  }

  function renderItems(bounds) {
    const [item] = items;
    list.hidden = !item;
    addButton.disabled = Boolean(item);
    if (item) dialog.querySelector('#interiorItemName').textContent = describeItem(item, bounds);
  }

  function load(interior) {
    for (const edge of interiorEdges) marginField(edge).value = displayLength(interior.margins[edge]);
    items = interior.items.slice();
    renderItems();
  }

  function openEquipment(existing) {
    if (dialog.inert) return;
    const cabinet = readCabinet();
    const draftCabinet = { ...cabinet, interior: { ...cabinet.interior, items: [] } };
    const issue = cabinetIssue(draftCabinet);
    if (issue) {
      showIssue(issue);
      return;
    }

    showIssue(null);
    const item = existing ? items[0] : null;
    editEquipment(item?.type ?? parentForm.elements.namedItem('interiorType').value, item, interiorBounds(draftCabinet), cabinet.boardThickness, (result) => {
      items = [result];
      renderItems(interiorBounds(draftCabinet));
      editButton.focus();
    });
  }

  addButton.addEventListener('click', () => openEquipment(false));
  editButton.addEventListener('click', () => openEquipment(true));
  dialog.querySelector('#removeInteriorItem').addEventListener('click', () => {
    items = [];
    showIssue(null);
    renderItems();
    addButton.focus();
  });
  function refresh() {
    if (!isAutomaticDrawer(items[0]) && items[0]?.type !== 'cornerSystem') return;
    const cabinet = readCabinet();
    const draft = { ...cabinet, interior: { ...cabinet.interior, items: [] } };
    renderItems(cabinetIssue(draft) ? undefined : interiorBounds(draft));
  }
  return { read, load, refresh };
}
