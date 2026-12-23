import { basicBoardError, defaultBasicBoard } from './scene-object-data.mjs';

export function setupBasicBoardDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const message = form.querySelector('[data-error]');
  const fields = [['length', 1], ['width', 1], ['thickness', 10]];
  let original, save;

  function report(error = '') {
    message.textContent = error;
    message.hidden = !error;
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.addEventListener('input', () => report());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    const dimensions = Object.fromEntries(fields.map(([name, scale]) => {
      const value = field(name).valueAsNumber;
      const previous = original.dimensions[name];
      return [name, value === previous * scale ? previous : value / scale];
    }));
    const data = { ...original, dimensions };
    const error = basicBoardError(data) || save(data);
    if (error) report(error);
    else dialog.close();
  });

  return (onSave, data) => {
    original = data ?? defaultBasicBoard();
    save = onSave;
    dialog.querySelector('h2').textContent = data ? 'Edytuj płytę podstawową' : 'Nowa płyta podstawowa';
    form.querySelector('[type=submit]').textContent = data ? 'Zapisz zmiany' : 'Wstaw płytę';
    for (const [name, scale] of fields) field(name).value = original.dimensions[name] * scale;
    report();
    dialog.showModal();
  };
}
