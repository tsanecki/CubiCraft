import { formatLength } from './display-units.js';
import { automaticNominalLength } from './drawer-nominal-length.mjs';

export function readDrawerLength(select) {
  return select.value === automaticNominalLength ? automaticNominalLength : Number(select.value);
}

export function setDrawerLengthOptions(select, lengths, preferred, first = false) {
  const longest = lengths.at(-1);
  const automatic = longest === undefined ? 'Automatyczna – brak pasującej prowadnicy'
    : `Automatyczna – najdłuższa pasująca (${formatLength(longest, 'mm')})`;
  select.replaceChildren(new Option(automatic, automaticNominalLength),
    ...lengths.map(value => new Option(formatLength(value, 'mm'), value)));
  const previous = String(preferred);
  if (previous === automaticNominalLength || lengths.some(value => String(value) === previous)) {
    select.value = previous;
  } else if (lengths.length) {
    select.value = String(first ? lengths[0] : longest);
  } else {
    // Do not silently switch a fixed-length drawer to automatic mode.
    select.selectedIndex = -1;
  }
  select.disabled = !lengths.length;
}
