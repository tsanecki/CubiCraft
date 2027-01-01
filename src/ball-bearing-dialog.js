import { readDrawerLength, setDrawerLengthOptions } from './drawer-length-dialog.js';
import { displayLength, formatLength, formatSize, readLength, syncLengthFields } from './display-units.js';
import { ballBearingCutSizes, ballBearingRunners, ballBearingSpec, defaultRunnerThickness, runnerHeight } from './ball-bearing-drawer.mjs';
import { defaultDrawerInnerFront, drawerInnerFrontOpening } from './drawer-inner-front.mjs';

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
      <label class="cabinet-wide"><input name="innerFrontEnabled" type="checkbox"> Front wewnętrzny (bez uchwytu)</label>
      <fieldset class="cabinet-wide" data-inner-front hidden><legend>Front wewnętrzny</legend><div class="cabinet-fields">
        <label>Grubość <span data-length-unit>mm</span><input name="ifThickness" data-length="mm" type="number" step="any" required></label>
        <label>Wysokość <span data-length-unit>mm</span><input name="ifHeight" data-length="mm" type="number" step="any" required></label>
        <label>Luz lewy <span data-length-unit>mm</span><input name="ifLeftGap" data-length="mm" type="number" step="any" required></label>
        <label>Luz prawy <span data-length-unit>mm</span><input name="ifRightGap" data-length="mm" type="number" step="any" required></label>
        <label>Przesunięcie górnej krawędzi <span data-length-unit>mm</span><input name="ifTopOffset" data-length="mm" type="number" step="any" required></label>
        <label>Cofnięcie frontu <span data-length-unit>mm</span><input name="ifSetback" data-length="mm" type="number" step="any" required></label>
      </div></fieldset>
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
  const frontEnabled=form.elements.namedItem('innerFrontEnabled'), frontFields=dialog.querySelector('[data-inner-front]');
  const frontKeys=['thickness','height','leftGap','rightGap','topOffset','setback'];
  const frontInput=k=>form.elements.namedItem('if'+k[0].toUpperCase()+k.slice(1));
  frontEnabled.checked=!!item?.innerFront;
  let autoFrontHeight=!item?.innerFront || Math.abs(item.innerFront.height-item.height-item.innerFront.topOffset)<1e-7;
  for(const k of frontKeys) frontInput(k).value=displayLength(item?.innerFront?.[k]??(k==='height'?readLength(height,'mm'):defaultDrawerInnerFront[k]),'mm');
  const readFront=()=>frontEnabled.checked?Object.fromEntries(frontKeys.map(k=>[k,readLength(frontInput(k),'mm')])):undefined;
  const specFor=item=>{const opening=drawerInnerFrontOpening(bounds,item.innerFront);return opening?ballBearingSpec(opening,item):null;};

  function read() {
    return { type: 'ballBearing', mechanism: mechanism.value, nominalLength: readDrawerLength(length),
      height: readLength(height, 'mm'), thickness: readLength(thickness, 'mm'), slideThickness: readLength(slideThickness, 'mm'),
      ...(!frontWall.checked && { frontWall: false }), ...(readFront()&&{innerFront:readFront()}) };
  }

  function updateInfo() {
    const item = read();
    const spec = specFor(item);
    const cut = ballBearingCutSizes(bounds, item);
    const travel = ballBearingRunners[item.mechanism].travel;
    const messages = [];
    if (travel) messages.push(`Rezerwa na wciśnięcie wynosi ${formatLength(travel, 'mm')}.`);
    if (!frontWall.checked) messages.push('Boki skrzynki mocowane do frontu na mimośrody.');
    if (cut) {
      messages.push(`Prowadnica: ${formatLength(cut.length, 'mm')}. Skrzynka ma wymiary ${formatSize([cut.outerWidth, cut.height, cut.length], 'mm')} (szer. × wys. × gł.).`);
      if (cut.outerWidth > cut.length && item.mechanism !== 'standard') {
        messages.push('GTV zaleca skrzynkę o szerokości nieprzekraczającej długości prowadnicy.');
      }
    }
    if(cut?.innerFront) messages.push(`Front: ${formatSize([cut.innerFront.width,cut.innerFront.height,cut.innerFront.thickness],'mm')}. ${frontWall.checked?'Mocowanie do ścianki ręczne.':'Nawierty mimośrodów we własnym froncie.'}`);
    info.textContent = messages.join(' ');
    submit.disabled = !cut;
    error.hidden = Boolean(cut);
    if (cut) error.textContent = '';
    else if (item.innerFront) error.textContent = 'Sprawdź wymiary frontu, miejsce we wnęce i warunki jego mocowania.';
    else if (!spec) error.textContent = 'Sprawdź grubość płyty i prowadnicy. Między bokami musi pozostać miejsce na dno.';
    else if (!spec.lengths.length) error.textContent = 'Brak długości prowadnicy pasującej do głębokości tej wnęki.';
    else if (spec.maxHeight < runnerHeight) error.textContent = `Wnęka musi mieć co najmniej ${formatLength(runnerHeight, 'mm')} wysokości.`;
    else error.textContent = `Wysokość skrzynki musi mieścić się w zakresie ${formatLength(runnerHeight, 'mm')}–${formatLength(spec.maxHeight, 'mm')} i przekraczać grubość dna.`;
  }

  function updateOptions(preferredLength) {
    frontFields.hidden=!frontEnabled.checked;frontFields.disabled=frontFields.hidden;
    const frontHeight=readLength(height,'mm')+readLength(frontInput('topOffset'),'mm');
    if(autoFrontHeight&&Number.isFinite(frontHeight)) frontInput('height').value=displayLength(frontHeight,'mm');
    const { lengths = [] } = specFor(read()) ?? {};
    setDrawerLengthOptions(length, lengths, preferredLength);
    updateInfo();
  }

  updateOptions(item?.nominalLength);
  mechanism.addEventListener('change', () => updateOptions(length.value));
  frontWall.addEventListener('change', () => updateOptions(length.value));
  for (const field of [thickness, slideThickness]) field.addEventListener('input', () => updateOptions(length.value));
  frontEnabled.addEventListener('change',()=>updateOptions(length.value));
  for(const k of frontKeys) frontInput(k).addEventListener('input',()=>{if(k==='height')autoFrontHeight=false;updateOptions(length.value);});
  height.addEventListener('input',()=>updateOptions(length.value));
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
