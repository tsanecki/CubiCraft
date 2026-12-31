import { displayLength, readLength, formatLength, lengthNumber } from './display-units.js';
import { countertopProfile } from './countertop-profile.mjs';
import { defaultCountertop, countertopError, radiusError } from './scene-object-data.mjs';
import { withGrainRotation } from './board-grain.mjs';

export function setupCountertopDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const message = dialog.querySelector('[data-error]');
  const limit = dialog.querySelector('[data-radius-limit]');
  const submit = form.querySelector('[type=submit]');
  let original, onSave;

  function readDimensions() {
    return Object.fromEntries(Object.keys(original.dimensions).map(name => [name, readLength(field(name))]));
  }

  function showError(text = '') {
    message.textContent = text;
    message.hidden = !text;
  }

  function updateRadius() {
    const d = readDimensions();
    const path = dialog.querySelector('[data-profile]');
    const { depth, thickness } = d;
    const validSize = depth >= 1 && depth <= 2000 && thickness >= 0.1 && thickness <= 200;
    const error = validSize ? radiusError(d) : 'Podaj poprawną grubość i głębokość blatu.';
    field('bottomRadius').setCustomValidity(error);
    limit.hidden = Boolean(error);
    showError(error);
    if (error) {
      path.removeAttribute('d');
      return;
    }
    limit.textContent = 'Suma promieni: ' + lengthNumber(d.topRadius + d.bottomRadius) + ' z ' + formatLength(thickness) + '.';
    // Show the front portion at uniform scale, using the same profile as the mesh.
    const width = Math.min(depth, thickness * 3);
    const scale = 54 / thickness;
    const points = countertopProfile({ ...d, depth: width });
    path.setAttribute('d', 'M' + points.map(([z, y]) =>
      [85 + z * scale, 59 - y * scale].join(',')).join(' L') + ' Z');
  }

  form.addEventListener('input', updateRadius);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    if (!form.reportValidity()) return;
    const data = withGrainRotation({ ...original, dimensions: readDimensions() }, 'board', field('rotateGrain').checked);
    const error = countertopError(data) || onSave(data);
    if (error) showError(error);
    else dialog.close();
  });
  for (const button of dialog.querySelectorAll('[data-cancel]')) {
    button.addEventListener('click', () => dialog.close());
  }

  return (save, data) => {
    original = data ?? defaultCountertop();
    onSave = save;
    form.reset();
    field('rotateGrain').checked = Boolean(original.rotatedGrain?.includes('board'));
    dialog.querySelector('h2').textContent = data ? 'Edytuj blat' : 'Nowy blat';
    submit.textContent = data ? 'Zapisz zmiany' : 'Wstaw blat';
    for (const [name, value] of Object.entries(original.dimensions)) {
      field(name).value = displayLength(value);
    }
    updateRadius();
    dialog.showModal();
  };
}
