export const defaultLengthUnit = 'mm';
const exponents = { mm: 1, cm: 0, m: -2 };

export const isLengthUnit = unit => typeof unit === 'string' && Object.hasOwn(exponents, unit);

export function convertLength(value, from, to) {
  if (!Number.isFinite(value) || from === to) return value;
  // Shift the decimal exponent so catalogue values and boundary dimensions
  // round-trip without errors from multiplying by a binary approximation of 0.01.
  const [digits, exponent = '0'] = String(value).split('e');
  return Number(digits + 'e' + (Number(exponent) + exponents[to] - exponents[from]));
}
