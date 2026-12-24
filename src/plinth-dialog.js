import { displayLength, readLength } from './display-units.js';
export function setupPlinthDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const error = form.querySelector('[data-error]');
  let submit;

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.addEventListener('input', () => report());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    const message = submit({ height: readLength(field('height')), setback: readLength(field('setback')) });
    if (message) report(message);
    else dialog.close();
  });

  return (cabinet, onSave) => {
    submit = onSave;
    dialog.querySelector('[data-plinth-cabinet]').textContent = cabinet.group.name;
    const heightLimit = cabinet.data.legHeight;
    field('height').max = displayLength(heightLimit);
    field('height').value = displayLength(Math.min(heightLimit, Math.max(0.1, heightLimit - 0.5)));
    field('setback').max = displayLength(cabinet.data.dimensions.depth - cabinet.data.boardThickness);
    field('setback').value = displayLength(7);
    report();
    dialog.showModal();
  };
}
