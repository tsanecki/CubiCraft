import { createDivisionPreview } from './division-preview.js';
import { displayLength, readLength, readLengthList, syncLengthFields, writeLengthList } from './display-units.js';
import { divisionCount, divisionParts, interiorEdges, interiorItemsError, zeroInteriorMargins } from './project-data.mjs';

export function showDivisionDialog(item, bounds, { editEquipment, describeItem, describeSpace, onSave }) {
  const template = document.getElementById('cabinetDivisionTemplate');
  const dialog = template.content.firstElementChild.cloneNode(true);
  syncLengthFields(dialog);
  const form = dialog.querySelector('form');
  const field = (name) => form.elements.namedItem(name);
  const find = (key) => dialog.querySelector('[data-' + key + ']');
  const picker = find('cell');
  const message = find('error');
  const initial = item ?? { margins: zeroInteriorMargins(), mode: 'equal', axis: 'horizontal', count: 2, cells: [] };
  const cells = initial.cells.slice();
  let optionCount = -1;
  const preview = createDivisionPreview(find('division-preview'), index => {
    picker.selectedIndex = index;
    report();
    renderCell();
  });

  function nestedParts(item, space, axis) {
    if (item?.type !== 'division' || (item.axis === 'depth') !== (axis === 'depth')) return [];
    const parts = divisionParts(space, item) ?? [];
    return parts.flatMap((part, i) => [part, ...nestedParts(item.cells[i]?.[0], part, axis)]);
  }
  function renderPreview() {
    const settings = readSettings();
    const parts = divisionParts(bounds, settings);
    preview.render({ bounds, parts, axis: settings.axis, selected: picker.selectedIndex,
      labels: i => 'Część ' + (i+1) + ' · ' + (cells[i]?.[0] ? describeItem(cells[i][0], parts?.[i]) : 'Pusta'),
      occupied: i => Boolean(cells[i]?.[0]),
      shortLabel: i => cells[i]?.[0] ? describeItem(cells[i][0], parts?.[i]).split(' · ')[0] : 'Pusta',
      nested: i => nestedParts(cells[i]?.[0], parts?.[i], settings.axis) });
  }

  function report(error = '') {
    message.textContent = error;
    message.hidden = !error;
  }

  function readSizes() {
    return readLengthList(field('sizes').value);
  }

  function readSettings() {
    const mode = field('mode').value;
    return {
      type: 'division',
      axis: field('axis').value,
      mode,
      margins: Object.fromEntries(interiorEdges.map((edge) => {
        return [edge, readLength(field(edge))];
      })),
      ...(mode === 'equal' ? { count: field('count').valueAsNumber } : { sizes: readSizes() })
    };
  }

  function renderCell() {
    const index = picker.selectedIndex;
    const equipment = cells[index]?.[0];
    const valid = index >= 0 && index < divisionCount(readSettings());
    find('item-name').textContent = equipment ? describeItem(equipment, divisionParts(bounds, readSettings())?.[index]) : '';
    find('add').hidden = Boolean(equipment);
    find('add').disabled = !valid;
    find('edit').hidden = !equipment;
    find('edit').disabled = !valid;
    find('remove').hidden = !equipment;
    preview.select(index);
  }

  function render() {
    const manual = field('mode').value === 'manual';
    find('count').hidden = manual;
    find('sizes').hidden = !manual;
    find('manual-hint').hidden = !manual;
    field('count').disabled = manual;
    field('sizes').disabled = !manual;

    let lastOccupied = cells.length - 1;
    while (lastOccupied >= 0 && !cells[lastOccupied]?.length) lastOccupied--;
    const count = divisionCount(readSettings());
    const total = Math.max(count, lastOccupied + 1);
    if (total !== optionCount || picker.dataset.count !== String(count)) {
      const current = Math.max(0, picker.selectedIndex);
      const options = Array.from({ length: total }, (_unused, index) => {
        const option = document.createElement('option');
        option.textContent = 'Część ' + (index + 1) + (index >= count ? ' · poza podziałem' : '');
        return option;
      });
      picker.replaceChildren(...options);
      picker.selectedIndex = Math.min(current, total - 1);
      picker.dataset.count = count;
      optionCount = total;
    }
    renderCell();
    renderPreview();
  }

  function openCell(existing) {
    if (dialog.inert) return;
    if (!form.reportValidity()) return;
    const settings = readSettings();
    const parts = divisionParts(bounds, settings);
    const index = picker.selectedIndex;
    if (!parts?.[index]) {
      report('Najpierw ustaw podział, który mieści się w dostępnej przestrzeni.');
      return;
    }
    const current = existing ? cells[index][0] : null;
    editEquipment(current?.type ?? find('type').value, current, parts[index], (result) => {
      cells[index] = [result];
      report();
      render();
      find('edit').focus();
    }, settings.axis);
  }

  picker.addEventListener('change', () => { report(); renderCell(); });
  find('add').addEventListener('click', () => openCell(false));
  find('edit').addEventListener('click', () => openCell(true));
  find('remove').addEventListener('click', () => {
    cells[picker.selectedIndex] = [];
    report();
    render();
  });
  form.addEventListener('input', event => {
    if (event.target === picker || event.target === find('type')) return;
    report();
    render();
  });
  form.addEventListener('change', event => {
    if (event.target !== picker && event.target !== find('type')) render();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (dialog.inert) return;
    const settings = readSettings();
    const count = divisionCount(settings);
    if (cells.slice(count).some((cell) => cell?.length)) {
      report('Usuń wyposażenie z części poza nowym podziałem albo zwiększ liczbę części.');
      return;
    }
    const result = { ...settings, cells: Array.from({ length: count }, (_unused, index) => cells[index] ?? []) };
    const error = interiorItemsError([result], bounds);
    if (error) {
      report(error);
      return;
    }
    dialog.close();
    onSave(result);
  });

  for (const button of dialog.querySelectorAll('[data-cancel]')) {
    button.addEventListener('click', () => dialog.close());
  }
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  field('axis').value = initial.axis;
  field('mode').value = initial.mode;
  if (initial.mode === 'equal') field('count').value = initial.count;
  else field('sizes').value = writeLengthList(initial.sizes);
  for (const edge of interiorEdges) field(edge).value = displayLength(initial.margins[edge]);
  find('net-size').textContent = describeSpace(bounds);
  render();
  document.body.append(dialog);
  dialog.showModal();
}
