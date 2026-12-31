import { displayLength, formatSize, readLength } from './display-units.js';
import { openingLengths, openingNames, wallOpeningError, wallOpeningSpan } from './wall-openings.mjs';

export function setupWallOpeningDialog(dialog, save, focusSelection) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const error = form.querySelector('[data-error]');
  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.oninput = () => { error.hidden = true; };

  return (room, wall, initial, materialId) => {
    const span = wallOpeningSpan(room.dimensions, room.outline, wall.id);
    const peers = room.wallOpenings;
    const height = room.dimensions.height;
    const editing = peers.some(item => item.id === initial.id);
    dialog.querySelector('h2').textContent = openingNames[initial.type] + ' · ' + wall.name;
    dialog.querySelector('[data-size]').textContent = formatSize([span, height]);
    form.querySelector('[type=submit]').textContent = editing ? 'Zapisz' : 'Dodaj';
    for (const key of openingLengths) field(key).value = displayLength(initial[key]);
    for (const key of ['hinge', 'swing']) {
      field(key).parentElement.hidden = initial.type === 'opening';
      field(key).value = initial[key] ?? '';
    }
    error.hidden = true;
    form.onsubmit = event => {
      event.preventDefault();
      if (!dialog.open || dialog.inert) return;
      const entry = { ...initial };
      for (const key of openingLengths) entry[key] = readLength(field(key));
      if (entry.type !== 'opening') {
        entry.hinge = field('hinge').value;
        entry.swing = field('swing').value;
      }
      const problem = wallOpeningError(entry, span, height, peers) || save(entry, materialId);
      if (problem) {
        error.textContent = problem;
        error.hidden = false;
      } else {
        dialog.close();
        focusSelection();
      }
    };
    dialog.showModal();
    field('offset').select();
  };
}
