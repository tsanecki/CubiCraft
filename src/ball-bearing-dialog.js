import { displayLength, formatLength, formatSize, readLength, syncLengthFields } from './display-units.js';
import { ballBearingCutSizes, ballBearingRunners, ballBearingSpec, defaultRunnerThickness, runnerHeight } from './ball-bearing-drawer.mjs';

export function showBallBearingDialog(item, bounds, boardThickness, describeSpace, onSave) {
  const dialog = document.createElement('dialog');
  dialog.className = 'modal cabinet-modal';
  dialog.dataset.divisionEditor = '';
  dialog.setAttribute('aria-label', 'Szuflada na prowadnicach kulkowych GTV');
  dialog.innerHTML = `<div class="modal-header"><h2>Szuflada na prowadnicach kulkowych GTV</h2>
    <button type="button" class="close-button" data-cancel aria-label="Zamknij">×</button></div>
    <p class="modal-intro" data-space></p>
    <form><fieldset><legend>Skrzynka i prowadnice boczne</legend><div class="cabinet-fields">
      <label>Mechanizm<select name="mechanism" required autofocus></select></label>
      <label>Długość nominalna prowadnicy<select name="length" required></select></label>
      <label>Grubość prowadnicy na stronę <span data-length-unit>mm</span><input name="slideThickness" data-length="mm" type="number" step="any" required></label>
      <label>Grubość płyty <span data-length-unit>mm</span><input name="thickness" data-length="mm" type="number" min="1" step="any" required></label>
      <label>Wysokość skrzynki <span data-length-unit>mm</span><input name="height" data-length="mm" type="number" min="45" step="any" required></label>
      <label class="cabinet-wide"><input name="frontWall" type="checkbox" checked> Przednia ścianka skrzynki</label>
    </div></fieldset><p class="modal-intro" data-info></p><p class="form-error" data-error role="alert" hidden></p>
    <div class="modal-actions"><button type="button" class="outline-button" data-cancel>Anuluj</button>
      <button type="submit" class="primary-button">Zatwierdź szufladę</button></div></form>`;
  syncLengthFields(dialog);
  const form = dialog.querySelector('form');
  const { mechanism, height, thickness, slideThickness, frontWall } = form.elements;
  const length = form.elements.namedItem('length');
  const info = dialog.querySelector('[data-info]');
  const error = dialog.querySelector('[data-error]');
  const submit = form.querySelector('[type=submit]');
  dialog.querySelector('[data-space]').textContent = describeSpace(bounds);
  mechanism.replaceChildren(...Object.entries(ballBearingRunners).map(([id, runner]) =>
    new Option(`${runner.label} · ${runner.name}`, id)));
  mechanism.value = item?.mechanism ?? 'standard';
  height.value = displayLength(item?.height ?? Math.min(150, (bounds.top - bounds.bottom) * 10), 'mm');
  thickness.value = displayLength(item?.thickness ?? boardThickness * 10, 'mm');
  slideThickness.value = displayLength(item?.slideThickness ?? defaultRunnerThickness, 'mm');
  frontWall.checked = item?.frontWall ?? true;

  function read() {
    return { type: 'ballBearing', mechanism: mechanism.value, nominalLength: Number(length.value),
      height: readLength(height, 'mm'), thickness: readLength(thickness, 'mm'), slideThickness: readLength(slideThickness, 'mm'),
      ...(!frontWall.checked && { frontWall: false }) };
  }

  function updateInfo() {
    const item = read();
    const spec = ballBearingSpec(bounds, item);
    const cut = ballBearingCutSizes(bounds, item);
    const travel = ballBearingRunners[item.mechanism].travel;
    const messages = [];
    if (travel) messages.push(`Rezerwa na wciśnięcie wynosi ${formatLength(travel, 'mm')}.`);
    if (!frontWall.checked) messages.push('Boki skrzynki mocowane do frontu na mimośrody.');
    if (cut) {
      messages.push(`Skrzynka ma wymiary ${formatSize([cut.outerWidth, cut.height, cut.length], 'mm')} (szer. × wys. × gł.).`);
      if (cut.outerWidth > cut.length && item.mechanism !== 'standard') {
        messages.push('GTV zaleca skrzynkę o szerokości nieprzekraczającej długości prowadnicy.');
      }
    }
    info.textContent = messages.join(' ');
    submit.disabled = !cut;
    error.hidden = Boolean(cut);
    if (cut) error.textContent = '';
    else if (!spec) error.textContent = 'Sprawdź grubość płyty i prowadnicy. Między bokami musi pozostać miejsce na dno.';
    else if (!spec.lengths.length) error.textContent = 'Brak długości prowadnicy pasującej do głębokości tej wnęki.';
    else if (spec.maxHeight < runnerHeight) error.textContent = `Wnęka musi mieć co najmniej ${formatLength(runnerHeight, 'mm')} wysokości.`;
    else error.textContent = `Wysokość skrzynki musi mieścić się w zakresie ${formatLength(runnerHeight, 'mm')}–${formatLength(spec.maxHeight, 'mm')} i przekraczać grubość dna.`;
  }

  function updateOptions(preferredLength) {
    const { lengths = [] } = ballBearingSpec(bounds, read()) ?? {};
    length.replaceChildren(...lengths.map(value => new Option(formatLength(value, 'mm'), value)));
    length.disabled = !lengths.length;
    if (lengths.length) length.value = String(lengths.includes(preferredLength) ? preferredLength : lengths.at(-1));
    updateInfo();
  }

  updateOptions(item?.nominalLength);
  mechanism.addEventListener('change', () => updateOptions(Number(length.value)));
  frontWall.addEventListener('change', () => updateOptions(Number(length.value)));
  for (const field of [thickness, slideThickness]) field.addEventListener('input', () => updateOptions(Number(length.value)));
  height.addEventListener('input', updateInfo);
  length.addEventListener('change', updateInfo);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!dialog.open || dialog.inert) return;
    const item = read();
    if (!ballBearingCutSizes(bounds, item)) { updateInfo(); return; }
    dialog.close();
    onSave(item);
  });
  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
