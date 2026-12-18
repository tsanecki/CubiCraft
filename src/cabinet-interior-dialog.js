import { cabinetIssue, divisionCount, interiorBounds, interiorEdges, interiorItemsError, parseMillimeterList } from './project-data.mjs';
import { showDivisionDialog } from './cabinet-division-dialog.js';
import { showAntaroDialog } from './antaro-dialog.js';

export function describeItem(item) {
    if (item.type === 'antaro') return `TANDEMBOX antaro · ${item.height} · ${item.nominalLength} mm`;
    if (item.type === 'division') return 'Podział wnętrza · ' + divisionCount(item) + ' części';
    return 'Półki · ' + (item.mode === 'equal' ? item.count : item.gaps.length - 1);
  }

export function setupEquipmentDialogs(shelfDialog) {
  const shelfForm = shelfDialog.querySelector('form');
  const shelfError = shelfDialog.querySelector('#shelfError');
  const field = (name) => shelfForm.elements.namedItem(name);
  const formatter = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });
  let shelfEditor;

  function describeSpace(bounds) {
    const sizes = [bounds.right - bounds.left, bounds.top - bounds.bottom, bounds.front - bounds.rear];
    return 'Dostępna przestrzeń (szer. × wys. × gł.) ' + sizes.map((size) => formatter.format(size * 10)).join(' × ') + ' mm';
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
    shelfEditor = { item, bounds, initialThickness, onSave };
    shelfDialog.querySelector('#cabinetShelfTitle').textContent = item ? 'Edytuj półki' : 'Dodaj półki';
    shelfForm.reset();
    field('thickness').value = initialThickness * 10;
    if (item) {
      field('mode').value = item.mode;
      if (item.mode === 'equal') field('count').value = item.count;
      else field('gaps').value = item.gaps.map((gap) => gap === '*' ? gap : gap * 10).join(',');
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
    const { item: existing, bounds, initialThickness, onSave } = shelfEditor;
    const millimeters = field('thickness').valueAsNumber;
    const thickness = millimeters === initialThickness * 10 ? initialThickness : millimeters / 10;
    const mode = field('mode').value;
    const item = mode === 'manual'
      ? { type: 'shelves', mode, thickness, gaps: parseMillimeterList(field('gaps').value, existing?.gaps) }
      : { type: 'shelves', mode, thickness, count: field('count').valueAsNumber };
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

  return function editEquipment(type, item, bounds, boardThickness, onSave) {
    if (type === 'antaro') showAntaroDialog(item, bounds, describeSpace, onSave);
    if (type === 'shelves') editShelves(item, bounds, boardThickness, onSave);
    if (type === 'division') {
      const openChild = (childType, child, childBounds, saveChild) =>
        editEquipment(childType, child, childBounds, boardThickness, saveChild);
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
  let original;
  let items = [];

  function read() {
    return {
      margins: Object.fromEntries(interiorEdges.map((edge) => {
        const input = marginField(edge);
        const previous = original.margins[edge];
        return [edge, input.valueAsNumber === previous * 10 ? previous : input.valueAsNumber / 10];
      })),
      items
    };
  }

  function renderItems() {
    const [item] = items;
    list.hidden = !item;
    addButton.disabled = Boolean(item);
    if (item) dialog.querySelector('#interiorItemName').textContent = describeItem(item);
  }

  function load(interior) {
    original = interior;
    for (const edge of interiorEdges) marginField(edge).value = interior.margins[edge] * 10;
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
      renderItems();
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
  return { read, load };
}
