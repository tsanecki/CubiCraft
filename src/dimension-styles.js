import { lengthUnit, setLengthUnit } from './display-units.js';
import { angleRadians, dimensionDefaults, dimensionLabel, dimensionLabelLimit, initialStyles,
  validDimensionOverride, validNamedStyle } from './dimension-data.mjs';
import { drawAngle, drawDimension } from './dimension-drawing.js';

const storageKey = 'cubicraft.dimension-styles.v2';
const normalized = name => name.trim().toLocaleLowerCase('pl-PL');

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

export function setupStyles(dialog, select, apply, historyDepth) {
  const form = dialog.querySelector('form');
  const field = name => form.elements.namedItem(name);
  const name = field('name');
  const showUnitField = field('showUnit');
  const sample = dialog.querySelector('svg');
  const title = dialog.querySelector('h2');
  const chooser = dialog.querySelector('[data-styles]');
  const unitPicker = dialog.querySelector('[data-project-unit]');
  const historyField = dialog.querySelector('[data-history-depth]');
  const remove = dialog.querySelector('[data-delete]');
  const globalControls = dialog.querySelectorAll('[data-global-style]');
  const overrideLabel = dialog.querySelector('[data-dimension-label]');
  const override = overrideLabel.querySelector('input');
  override.maxLength = dimensionLabelLimit;
  const defaults = initialStyles(load('cubicraft.dimension-style.v1'));
  const saved = load(storageKey);
  let styles = defaults, current = 0;
  if (Array.isArray(saved?.styles) && saved.styles.length && saved.styles.every(validNamedStyle)
      && new Set(saved.styles.map(s => normalized(s.name))).size === saved.styles.length) {
    styles = saved.styles.map(style => ({ extension: 'solid', ...style }));
    if (Number.isInteger(saved.current) && styles[saved.current]) current = saved.current;
  }
  let drafts, editing, target;

  function options(control, values, index) {
    control.replaceChildren(...values.map((style, i) => new Option(style.name, String(i))));
    control.selectedIndex = index;
    control.title = values[index].name;
  }
  function commit() {
    options(select, styles, current);
    try { localStorage.setItem(storageKey, JSON.stringify({ styles, current })); }
    catch { /* Session only. */ }
    apply();
  }
  options(select, styles, current);
  select.onchange = () => { current = select.selectedIndex; commit(); };

  function read() {
    const draft = Object.fromEntries(new FormData(form));
    draft.name = draft.name.trim();
    draft.unit = target?.item.style.unit ?? drafts[editing].unit;
    draft.width = Number(draft.width);
    draft.font = Number(draft.font);
    draft.showUnit = showUnitField.checked;
    const duplicate = !target && drafts.some((s, i) => i !== editing && normalized(s.name) === normalized(draft.name));
    name.setCustomValidity(!draft.name ? 'Wpisz nazwę stylu.' : duplicate ? 'Taki styl już istnieje.' : '');
    return draft;
  }

  function preview() {
    const draft = read();
    if (!validNamedStyle(draft)) return;
    let item = { a: [0,0,0], b: [60,0,0] };
    if (target) {
      const text = override.value.trim();
      override.setCustomValidity(!text || validDimensionOverride(text) ? '' : 'Wpisz opis w jednym wierszu.');
      override.placeholder = dimensionLabel(target.item, lengthUnit(), draft.showUnit);
      item = { ...target.item, labelOverride: text || undefined };
    } else {
      chooser.options[editing].text = draft.name;
      chooser.title = draft.name;
    }
    sample.replaceChildren();
    const unit = target ? lengthUnit() : unitPicker.value;
    if (item.angle) {
      const center = { x: 195, y: 58 };
      const interior = angleRadians(item);
      const sweep = item.angle.exterior ? 2 * Math.PI - interior : -interior;
      const point = (angle, radius) => ({ x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius });
      const arc = Array.from({ length: 49 }, (_, i) => point(sweep * i / 48, 28));
      drawAngle(sample, { center, arc, arms: [point(0, 40), point(sweep, 40)] }, { ...item, style: draft }, { zoom: 1, unit });
      return;
    }
    const above = draft.side === 'above';
    const y = above ? 105 : 11;
    drawDimension(sample, {x: 24, y}, {x: 366, y}, item, draft, { shift: above ? -46 : 46, unit });
  }

  function show(index) {
    editing = index;
    options(chooser, drafts, editing);
    remove.disabled = drafts.length === 1;
    write(drafts[index]);
  }

  function write({ showUnit = dimensionDefaults.showUnit, extension = dimensionDefaults.extension, unit, ...values }) {
    showUnitField.checked = showUnit;
    field('extension').value = extension;
    for (const [key, value] of Object.entries(values)) field(key).value = value;
    preview();
  }

  function storeDraft() {
    const draft = read();
    if (!form.reportValidity() || !validNamedStyle(draft)) return false;
    drafts[editing] = draft;
    return true;
  }

  form.oninput = preview;
  chooser.onchange = () => {
    const next = chooser.selectedIndex;
    if (target) {
      chooser.title = chooser.options[next].text;
      write(next === 0 ? target.item.style : styles[next - 1]);
      return;
    }
    if (storeDraft()) show(next);
    else chooser.selectedIndex = editing;
  };
  dialog.querySelector('[data-add]').onclick = () => {
    if (!storeDraft()) return;
    let n = 1;
    while (drafts.some(s => normalized(s.name) === 'styl ' + n)) n++;
    drafts.push({ ...drafts[editing], name: 'Styl ' + n });
    show(drafts.length - 1);
    name.select();
  };
  remove.onclick = () => {
    if (drafts.length <= 1) return;
    drafts.splice(editing, 1);
    show(Math.min(editing, drafts.length - 1));
  };
  dialog.querySelector('[data-reset]').onclick = () => write(dimensionDefaults);
  for (const button of dialog.querySelectorAll('[data-cancel]')) button.onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    if (target) {
      const style = read();
      const text = override.value.trim();
      if (!validNamedStyle(style) || (text && !validDimensionOverride(text))) return;
      const { save } = target;
      dialog.close();
      save(style, text);
      return;
    }
    if (!storeDraft()) return;
    styles = drafts;
    current = editing;
    dialog.close();
    setLengthUnit(unitPicker.value);
    historyDepth.set(historyField.valueAsNumber);
    commit();
  };

  function showMode(editingDimension) {
    title.textContent = editingDimension ? 'Edytuj wymiar' : 'Ustawienia';
    chooser.setAttribute('aria-label', editingDimension ? 'Styl wymiaru' : 'Edytowany styl');
    for (const control of globalControls) control.hidden = editingDimension;
    historyField.disabled = editingDimension;
    overrideLabel.hidden = !editingDimension;
    override.disabled = !editingDimension;
    override.setCustomValidity('');
  }

  return {
    get style() { return styles[current]; },
    legacy: defaults[0],
    open() {
      target = null;
      unitPicker.value = lengthUnit();
      historyField.value = historyDepth.get();
      showMode(false);
      drafts = styles.map(style => ({ ...style }));
      show(current);
      dialog.showModal();
    },
    openForDimension(item, save) {
      target = { item, save };
      showMode(true);
      options(chooser, [{ name: 'Bieżący styl wymiaru' }, ...styles], 0);
      override.value = item.labelOverride ?? '';
      write(item.style);
      dialog.showModal();
    }
  };
}
