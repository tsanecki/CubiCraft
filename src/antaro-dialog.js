import { readDrawerLength, setDrawerLengthOptions } from './drawer-length-dialog.js';
import { formatLength, formatSize } from './display-units.js';
import { antaroHeights, antaroInnerClearance, antaroOptions, antaroNominalLength } from './antaro.mjs';

export function showAntaroDialog(item, bounds, describeSpace, onSave) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal cabinet-modal';
  dialog.setAttribute('aria-label', 'Szuflada Blum TANDEMBOX antaro');
  // Reuse the renderer's lifecycle for dynamically created equipment editors.
  dialog.dataset.divisionEditor = '';
  dialog.innerHTML = `<div class="modal-header"><h2>Szuflada Blum TANDEMBOX antaro</h2>
    <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button></div>
    <p class="modal-intro" data-space></p>
    <form><fieldset><legend>Parametry szuflady</legend><div class="cabinet-fields">
      <label>Wariant <select name="variant"><option value="standard">Zewnętrzna</option><option value="internal">Wewnętrzna – front systemowy</option></select></label>
      <label>Wysokość systemowa <select name="height" required autofocus></select></label>
      <label>Długość nominalna <select name="length" required></select></label>
    </div></fieldset><p class="modal-intro" data-info></p><p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit" class="primary-button">Zatwierdź szufladę</button></div></form>`;
  const form = dialog.querySelector('form');
  const variant = form.elements.namedItem('variant');
  variant.value = item?.internal ? 'internal' : 'standard';
  const internal = () => variant.value === 'internal';
  const clearance = h => internal() ? antaroInnerClearance[h] : antaroHeights[h].clearance;
  const height = form.elements.namedItem('height');
  const length = form.elements.namedItem('length');
  const info = dialog.querySelector('[data-info]');
  let options = [];
  const submit = form.querySelector('[type=submit]');
  const error = form.querySelector('[data-error]');
  dialog.querySelector('[data-space]').textContent = describeSpace(bounds);
  function fill(select, values, preferred, label) {
    select.replaceChildren(...values.map(v => new Option(label(v), v)));
    if (values.map(String).includes(String(preferred))) select.value = String(preferred);
  }
  function updateLengths(preferred) {
    setDrawerLengthOptions(length, options.filter(o => o.height === height.value).map(o => o.nominalLength), preferred, true);
    updateInfo();
  }
  function read() {
    return { type: 'antaro', height: height.value, nominalLength: readDrawerLength(length), ...(internal() ? { internal: true } : {}) };
  }
  function updateInfo() {
    const s = antaroHeights[height.value];
    const n = antaroNominalLength(bounds, read());
    const w = (bounds.right-bounds.left)*10;
    info.textContent = s && n ? `Prowadnica: ${formatLength(n, 'mm')}. Zabudowa: ${formatSize([clearance(height.value),n+3], 'mm')}; dno: ${formatSize([w-75,n-24], 'mm')}; tył: ${formatSize([w-87,s.back], 'mm')}. Płyta ${formatLength(16, 'mm')}.` : '';
    if (s && n && internal()) info.textContent += ` Profil frontowy: ${formatLength(w-132, 'mm')}.` + (s.gallery ? ` Reling poprzeczny: ${formatLength(w-122, 'mm')}.` : '');
    submit.disabled = !s || !n;
  }
  function updateVariant(preferredHeight, preferredLength) {
    options = antaroOptions(bounds, internal());
    fill(height, [...new Set(options.map(o => o.height))], preferredHeight, h => `${h} (min. ${formatLength(clearance(h), 'mm')})`);
    updateLengths(preferredLength);
    error.hidden = !!options.length;
    error.textContent = 'Brak pasującego wariantu w tej przestrzeni.';
  }
  updateVariant(item?.height, item?.nominalLength);
  variant.addEventListener('change', () => updateVariant(height.value, length.value));
  height.addEventListener('change', () => updateLengths(length.value));
  length.addEventListener('change', updateInfo);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (dialog.inert) return;
    const result = read();
    if (antaroNominalLength(bounds, result) === null) return;
    dialog.close();
    onSave(result);
  });
  for (const button of dialog.querySelectorAll('[data-cancel]')) button.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
