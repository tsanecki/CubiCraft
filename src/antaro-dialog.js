import { antaroHeights, antaroOptions } from './antaro.mjs';

export function showAntaroDialog(item, bounds, describeSpace, onSave) {
  const dialog = document.createElement('dialog');
  // Reuse the renderer's lifecycle for dynamically created equipment editors.
  dialog.dataset.divisionEditor = '';
  dialog.innerHTML = `<form><h2>Szuflada Blum TANDEMBOX antaro</h2>
    <p data-space></p><label>Wysokość systemowa <select name="height" required></select></label>
    <label>Długość nominalna <select name="length" required></select></label>
    <p data-info></p><p data-error role="alert" hidden></p>
    <button type="button" data-cancel>Anuluj</button><button type="submit">Zapisz</button></form>`;
  const form = dialog.querySelector('form');
  const height = form.elements.namedItem('height');
  const length = form.elements.namedItem('length');
  const info = dialog.querySelector('[data-info]');
  const options = antaroOptions(bounds);
  const submit = form.querySelector('[type=submit]');
  const error = form.querySelector('[data-error]');
  dialog.querySelector('[data-space]').textContent = describeSpace(bounds);
  function fill(select, values, preferred, label) {
    select.replaceChildren(...values.map(v => new Option(label(v), v)));
    if (values.map(String).includes(String(preferred))) select.value = String(preferred);
  }
  function updateLengths(preferred) {
    fill(length, options.filter(o => o.height === height.value).map(o => o.nominalLength), preferred, n => n+' mm');
    updateInfo();
  }
  function updateInfo() {
    const s = antaroHeights[height.value];
    const n = Number(length.value);
    const w = (bounds.right-bounds.left)*10;
    info.textContent = s && n ? `Zabudowa: ${s.clearance} × ${n+3} mm; dno: ${(w-75).toFixed(1)} × ${n-24} mm; tył: ${(w-87).toFixed(1)} × ${s.back} mm. Płyta 16 mm.` : '';
    submit.disabled = !s || !n;
  }
  fill(height, [...new Set(options.map(o => o.height))], item?.height, h => `${h} (min. ${antaroHeights[h].clearance} mm)`);
  updateLengths(item?.nominalLength);
  if (!options.length) { error.hidden = false; error.textContent = 'Brak pasującego wariantu w tej przestrzeni.'; }
  height.addEventListener('change', () => updateLengths(length.value));
  length.addEventListener('change', updateInfo);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (dialog.inert) return;
    const result = options.find(o => o.height === height.value && o.nominalLength === Number(length.value));
    if (!result) return;
    dialog.close();
    onSave({ type: 'antaro', ...result });
  });
  form.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
