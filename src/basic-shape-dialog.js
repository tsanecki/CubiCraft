import { displayLength, readLength } from './display-units.js';
import { basicShapeDimensions, basicShapeError, defaultBasicShape } from './scene-object-data.mjs';

export function setupBasicShapeDialog(dialog) {
  const form = dialog.querySelector('form');
  const shape = form.elements.namedItem('shape');
  const fields = [...form.querySelectorAll('input[type=number]')];
  const message = form.querySelector('[data-error]');
  let original, save;

  function report(error = '') {
    message.textContent = error;
    message.hidden = !error;
  }

  function refreshFields() {
    const defaults = basicShapeDimensions[shape.value];
    for (const field of fields) {
      field.disabled = !Object.hasOwn(defaults, field.name);
      field.parentElement.hidden = field.disabled;
      if (!field.disabled && !field.value) field.value = displayLength(defaults[field.name]);
    }
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  shape.addEventListener('change', refreshFields);
  form.addEventListener('input', () => report());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    const dimensions = Object.fromEntries(fields.filter(field => !field.disabled).map(field => [field.name, readLength(field)]));
    const data = { ...original, shape: shape.value, dimensions };
    const error = basicShapeError(data) || save(data);
    if (error) report(error);
    else dialog.close();
  });

  return (onSave, data) => {
    original = data ?? defaultBasicShape();
    save = onSave;
    shape.value = original.shape;
    dialog.querySelector('h2').textContent = data ? 'Edytuj kształt podstawowy' : 'Nowy kształt podstawowy';
    form.querySelector('[type=submit]').textContent = data ? 'Zapisz zmiany' : 'Wstaw kształt';
    for (const field of fields) field.value = displayLength(original.dimensions[field.name] ?? '');
    refreshFields();
    report();
    dialog.showModal();
  };
}
