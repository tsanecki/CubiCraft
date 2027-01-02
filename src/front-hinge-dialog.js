import { displayLength, readLength, syncLengthFields } from './display-units.js';

export function setupFrontHingeFields(opening) {
  const element = document.createElement('fieldset');
  element.innerHTML = `<legend>Zawias</legend><div class="cabinet-fields">
    <label>Typ zawiasu<select data-kind><option value="">Nieokreślony</option><option value="standard">Standardowy</option><option value="parallel">Równoległy</option></select></label>
    <label>Kąt otwarcia (°)<input data-angle type="number" min="1" max="180" step="any" required></label>
    <label>Utrata światła przy otwartym froncie <span data-length-unit>mm</span><input data-intrusion data-length="mm" type="number" min="0" max="20000" step="any" required></label>
    </div><p class="panel-note">Wpisz kąt i łączną utratę światła od strony zawiasu według dokumentacji lub pomiaru (front i okucie). Nie jest to symulacja ruchu.</p>`;
  opening.closest('label').after(element);
  syncLengthFields(element);
  const kind=element.querySelector('[data-kind]'), angle=element.querySelector('[data-angle]'), intrusion=element.querySelector('[data-intrusion]');
  function refresh() {
    element.hidden = opening.disabled || !['left','right'].includes(opening.value);
    kind.disabled = element.hidden;
    angle.disabled = intrusion.disabled = element.hidden || !kind.value;
  }
  function load(spec) {
    kind.value=spec?.kind ?? ''; angle.value=spec?.angle ?? ''; intrusion.value=spec ? displayLength(spec.intrusion) : '';
    refresh();
  }
  function read() {
    return kind.disabled || !kind.value ? undefined : { kind:kind.value, angle:Number(angle.value), intrusion:readLength(intrusion) };
  }
  opening.addEventListener('change',refresh); kind.addEventListener('change',refresh);
  return { element, refresh, load, read };
}
