import { defaultCountertop, countertopError, maxFrontRadius } from './scene-object-data.mjs';

export function setupCountertopDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const message = dialog.querySelector('[data-error]');
  const limit = dialog.querySelector('[data-radius-limit]');
  const submit = form.querySelector('[type=submit]');
  let original, onSave;

  function readDimensions() {
    return Object.fromEntries(['length', 'depth', 'thickness', 'frontRadius'].map(name => {
      const scale = ['thickness', 'frontRadius'].includes(name) ? 10 : 1;
      const value = field(name).valueAsNumber;
      const previous = original.dimensions[name];
      return [name, value === previous * scale ? previous : value / scale];
    }));
  }

  function showError(text = '') {
    message.textContent = text;
    message.hidden = !text;
  }

  function updateRadius() {
    const d = readDimensions();
    const maximum = maxFrontRadius(d) * 10;
    if (Number.isFinite(maximum) && maximum >= 0) {
      field('frontRadius').max = String(maximum);
      limit.textContent = 'Dopuszczalny promień R: 0–' + new Intl.NumberFormat('pl-PL', {
        maximumFractionDigits: 3
      }).format(maximum) + ' mm. R = 0 oznacza prostą krawędź.';
    } else {
      field('frontRadius').removeAttribute('max');
      limit.textContent = 'Podaj grubość i głębokość blatu.';
    }
  }

  form.addEventListener('input', () => {
    showError();
    updateRadius();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    if (!form.reportValidity()) return;
    const data = { ...original, dimensions: readDimensions() };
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
    dialog.querySelector('h2').textContent = data ? 'Edytuj blat' : 'Nowy blat';
    submit.textContent = data ? 'Zapisz zmiany' : 'Wstaw blat';
    for (const [name, value] of Object.entries(original.dimensions)) {
      field(name).value = value * (['thickness', 'frontRadius'].includes(name) ? 10 : 1);
    }
    updateRadius();
    showError();
    dialog.showModal();
  };
}
