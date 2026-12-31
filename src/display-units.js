import { fixedLength, defaultLengthUnit, isLengthUnit, lengthDigits } from './length-units.mjs';

const storageKey = 'cubicraft.length-unit';
let unit = defaultLengthUnit;
try {
  const saved = localStorage.getItem(storageKey);
  if (isLengthUnit(saved)) unit = saved;
} catch { /* The preference remains available for the session. */ }

const formatters = Object.fromEntries(Object.entries(lengthDigits).map(([name, digits]) =>
  [name, new Intl.NumberFormat('pl-PL', { maximumFractionDigits: digits })]));

export const lengthUnit = () => unit;
export const displayLength = (value, from = 'cm') => fixedLength(value, from, unit);
export const modelLength = (value, to = 'cm') => fixedLength(value, unit, to);
export const readLength = (input, to = 'cm') => modelLength(input.valueAsNumber, to);
export const lengthNumber = (value, from = 'cm') => formatters[unit].format(displayLength(value, from));
export const formatLength = (value, from = 'cm') => lengthNumber(value, from) + ' ' + unit;
export const formatSize = (values, from = 'cm') => values.map(value => lengthNumber(value, from)).join(' × ') + ' ' + unit;

export function writeLengthList(values) {
  return values.map(value => value === '*' ? value : displayLength(value)).join(',');
}

export function readLengthList(text) {
  return text.split(',').map(part => {
    const token = part.trim();
    if (token === '*') return token;
    if (!/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(token)) return NaN;
    return modelLength(Number(token));
  });
}

const baseline = new WeakMap();

export function syncLengthFields(root) {
  for (const label of root.querySelectorAll('[data-length-unit]')) label.textContent = unit;
  for (const input of root.querySelectorAll('[data-length]')) {
    if (!baseline.has(input)) {
      input.addEventListener('change', () => {
        if (Number.isFinite(input.valueAsNumber)) input.value = fixedLength(input.valueAsNumber, unit);
      }, true);
      baseline.set(input, {
        unit: input.dataset.length,
        attributes: Object.fromEntries(['min', 'max', 'step', 'value'].flatMap(name => {
          const value = input.getAttribute(name);
          return value !== null && value !== 'any' ? [[name, Number(value)]] : [];
        }))
      });
    }
    const original = baseline.get(input);
    if (original.applied === unit) continue;
    const current = input.value;
    for (const [name, value] of Object.entries(original.attributes)) {
      input.setAttribute(name, fixedLength(value, original.unit, unit));
    }
    input.value = current === '' ? '' : fixedLength(Number(current), original.applied ?? original.unit, unit);
    original.applied = unit;
  }
  for (const input of root.querySelectorAll('[data-length-example]')) {
    input.placeholder = input.dataset.lengthExample.split(',').map(token =>
      token === '*' ? token : displayLength(Number(token), 'mm')).join(',');
  }
}

export function setLengthUnit(next) {
  if (!isLengthUnit(next) || unit === next) return;
  unit = next;
  try { localStorage.setItem(storageKey, unit); } catch { /* Session only. */ }
  syncLengthFields(document);
  document.dispatchEvent(new Event('cubi-length-unit'));
}
