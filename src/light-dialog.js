import { displayLength, formatLength, readLength } from './display-units.js';
import { lightNames, lightError } from './light-data.mjs';

export function setupLightDialog(dialog) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const error = form.querySelector('[data-error]');
  const result = form.querySelector('[data-led-result]');
  const groups = [...form.querySelectorAll('[data-light-fields]')];
  let state;

  function report(message = '') {
    error.textContent = message;
    error.hidden = !message;
  }

  function draft() {
    const { initial, plan } = state;
    const value = name => field(name).valueAsNumber;
    const data = { ...initial, enabled: field('enabled').checked, kelvin: value('kelvin'), power: value('power') };
    if (initial.kind === 'spot') {
      data.beam = value('beam');
      data.softness = value('softness');
    }
    if (initial.kind === 'led') {
      const width = readLength(field('width'));
      const planned = plan ? plan({ width, across: field('across').checked,
        inset: field('inset').value === '' ? null : readLength(field('inset')) })
        : { dimensions: { width, length: readLength(field('length')) } };
      if (planned.error) return planned;
      Object.assign(data, planned, { tilt: value('tilt') });
    }
    return { data, error: lightError(data) };
  }

  function refresh() {
    report();
    if (!state?.plan) return;
    if ([field('width'), field('inset')].some(input => !input.validity.valid)) {
      result.textContent = '';
      state.preview(null);
      return;
    }
    const candidate = draft();
    result.textContent = candidate.error || 'Długość listwy ' + formatLength(candidate.data.dimensions.length);
    state.preview(candidate.error ? null : candidate.data);
  }

  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.addEventListener('input', refresh);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert || !state) return;
    const { data, error: problem } = draft();
    const message = problem || state.save(data);
    if (message) report(message);
    else dialog.close();
  });
  dialog.addEventListener('close', () => { if (!dialog.open) state = null; });

  return (initial, save, plan, preview) => {
    state = { initial, save, plan, preview };
    form.reset();
    dialog.querySelector('h2').textContent = lightNames[initial.kind];
    for (const group of groups) {
      const visible = group.dataset.lightFields === initial.kind || (initial.kind === 'led'
        && group.dataset.lightFields === (plan ? 'mount' : 'length'));
      group.hidden = !visible;
      for (const input of group.querySelectorAll('input')) input.disabled = !visible;
    }
    form.querySelector('[data-light-power-unit]').textContent = { led: 'lm/m', directional: 'lx', point: 'lm', spot: 'lm' }[initial.kind];
    field('enabled').checked = initial.enabled;
    for (const name of ['kelvin', 'power', 'beam', 'softness', 'tilt']) field(name).value = initial[name] ?? '';
    field('width').value = initial.dimensions ? displayLength(initial.dimensions.width) : '';
    field('length').value = initial.dimensions ? displayLength(initial.dimensions.length) : '';
    refresh();
    dialog.showModal();
  };
}
